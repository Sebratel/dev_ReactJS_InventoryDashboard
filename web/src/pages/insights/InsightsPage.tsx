import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FilterBar, type FilterField } from '../../components/filters/FilterBar';
import { ForecastChart, type ForecastDatum } from '../../components/insights/ForecastChart';
import { AiAnalysisDialog } from '../../components/insights/AiAnalysisDialog';
import { DataTable, type Column } from '../../components/tables/DataTable';
import { Icon } from '../../components/ui/Icon';
import { Kpi } from '../../components/ui/Kpi';
import { Segmented } from '../../components/ui/Segmented';
import { Empty, ErrorBanner, Loading } from '../../components/ui/States';
import { Visual } from '../../components/ui/Visual';
import { useInsights, useAiStatus } from '../../hooks/useSettings';
import { useUrlFilters } from '../../hooks/useUrlFilters';
import type {
  AbcClass, DemandPattern, InsightCard, InsightsReport, MonthlySeries, RiskLevel, SkuInsight, TransferSuggestion, XyzClass,
} from '../../services/types';
import { saveBlob } from '../../utils/download';
import { brl, dec1, int, labelDate, labelDay, labelMonth, pct, signedPct, todayIso } from '../../utils/format';

export type InsightsView = 'overview' | 'replenishment' | 'stagnant' | 'field';

const FIELDS: FilterField[] = [
  { type: 'list', key: 'base', label: 'Base' },
  { type: 'list', key: 'kind', label: 'Tipo' },
  { type: 'list', key: 'category', label: 'Categoria' },
  { type: 'list', key: 'risk', label: 'Risco' },
  { type: 'list', key: 'abc', label: 'Curva ABC' },
  { type: 'search', key: 'product', label: 'Produto' },
];

const RISK_CLASS: Record<RiskLevel, string | undefined> = {
  RUPTURA: 'risco risco-ruptura',
  'ROMPE ANTES DA REPOSIÇÃO': 'risco risco-rompe',
  'ABAIXO DO PONTO DE PEDIDO': 'risco risco-ponto',
  OK: undefined,
};

const PATTERN_LABEL: Record<DemandPattern, string> = {
  REGULAR: 'Regular',
  IRREGULAR: 'Irregular',
  INTERMITENTE: 'Intermitente',
  ESPORADICO: 'Esporádico',
  SEM_GIRO: 'Sem giro',
};
const PATTERN_HELP: Record<DemandPattern, string> = {
  REGULAR: 'sai quase toda semana, em quantidades parecidas — previsão confiável',
  IRREGULAR: 'sai quase toda semana, mas a quantidade varia muito — estoque de segurança maior',
  INTERMITENTE: 'sai de vez em quando, em quantidades parecidas — previsto pelo método de Croston (SBA)',
  ESPORADICO: 'sai de vez em quando e em quantidades muito diferentes — o mais difícil de prever; comprar sob demanda',
  SEM_GIRO: 'nenhuma saída nas últimas 26 semanas',
};

/** Número com sufixo curto para o eixo (R$ 1,2 mi). */
const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
const brlShort = (v: number) => `R$ ${compact.format(v)}`;
const qty = (v: number | null | undefined) => (v === null || v === undefined ? '—' : Math.abs(v) >= 100 ? int(v) : dec1(v));
const days = (v: number | null | undefined) => (v === null || v === undefined ? '—' : v >= 999 ? '999+' : int(v));

const sku = (r: SkuInsight) => `${r.productCode} · ${r.description}`;
/** "BASE OPERACIONAL - CANOAS" → "CANOAS": a sigla quando há, senão o nome sem o prefixo comum. */
const shortBase = (name: string) => name.replace(/^BASE OPERACIONAL\s*-\s*/i, '');
const baseShort = (r: { base: string; baseAcronym?: string | null }) => r.baseAcronym ?? shortBase(r.base);

// ------------------------------------------------------------------ CSV no navegador (as tabelas já vêm inteiras até 400 linhas)

function downloadCsv<T>(name: string, columns: Column<T>[], rows: T[]): void {
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : typeof v === 'number' ? String(v).replace('.', ',') : String(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [columns.map((c) => esc(c.title)).join(';'), ...rows.map((r) => columns.map((c) => esc(c.value(r))).join(';'))];
  saveBlob(`${name}_${todayIso()}.csv`, new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' }));
}

function CsvButton<T>({ name, columns, rows }: { name: string; columns: Column<T>[]; rows: T[] }) {
  return (
    <button type="button" className="btn-exportar" onClick={() => downloadCsv(name, columns, rows)} disabled={!rows.length} title="Exportar as linhas da tabela em CSV">
      <Icon name="baixar" size={13} /> CSV
    </button>
  );
}

// ------------------------------------------------------------------ colunas

const RISK_COLUMNS: Column<SkuInsight>[] = [
  { key: 'risk', title: 'RISCO', value: (r) => r.risk, cellClass: (r) => RISK_CLASS[r.risk], align: 'center' },
  { key: 'item', title: 'ITEM', value: sku, wrap: true },
  { key: 'base', title: 'BASE', value: baseShort, align: 'center' },
  { key: 'units', title: 'SALDO', value: (r) => r.units, render: (r) => qty(r.units) },
  {
    key: 'dailyRate',
    title: 'SAÍDA/DIA',
    value: (r) => r.dailyRate,
    render: (r) => <span title={`previsto ${dec1(r.dailyRate)} · média das últimas 26 semanas ${dec1(r.historyDailyRate)}`}>{dec1(r.dailyRate)}</span>,
  },
  { key: 'coverageDays', title: 'COBERTURA (DIAS)', value: (r) => r.coverageDays, render: (r) => days(r.coverageDays) },
  { key: 'stockoutDate', title: 'ACABA EM', value: (r) => r.stockoutDate, render: (r) => labelDate(r.stockoutDate), align: 'center' },
  {
    key: 'leadTimeDays',
    title: 'PRAZO',
    value: (r) => r.leadTimeDays,
    render: (r) => <span title={r.leadTimeAssumed ? 'Sem lead time no controle de estoque: prazo padrão' : 'Lead time do controle de estoque'}>{int(r.leadTimeDays)}{r.leadTimeAssumed ? '*' : ''}</span>,
  },
  {
    key: 'onOrder',
    title: 'EM PEDIDO',
    value: (r) => r.onOrder,
    render: (r) => (r.onOrder > 0 ? <span title={r.expectedDate ? `previsto para ${labelDate(r.expectedDate)}` : undefined}>{qty(r.onOrder)}</span> : '—'),
  },
  {
    key: 'arrivesInTime',
    title: 'CHEGA A TEMPO?',
    value: (r) => (r.arrivesInTime === null ? '' : r.arrivesInTime ? 'Sim' : 'Não'),
    cellClass: (r) => (r.arrivesInTime === false ? 'risco risco-rompe' : undefined),
    align: 'center',
  },
  { key: 'reorderPoint', title: 'PONTO DE PEDIDO', value: (r) => r.reorderPoint, render: (r) => qty(r.reorderPoint) },
  { key: 'suggestedOrder', title: 'COMPRAR', value: (r) => r.suggestedOrder, render: (r) => (r.suggestedOrder ? int(r.suggestedOrder) : '—'), databar: true },
  { key: 'orderValue', title: 'VALOR DA COMPRA', value: (r) => (r.unitCost === null ? null : r.suggestedOrder * r.unitCost), render: (r) => (r.unitCost === null || !r.suggestedOrder ? '—' : brl(r.suggestedOrder * r.unitCost)) },
  { key: 'pattern', title: 'DEMANDA', value: (r) => PATTERN_LABEL[r.pattern], render: (r) => <span title={PATTERN_HELP[r.pattern]}>{PATTERN_LABEL[r.pattern]}</span>, align: 'center' },
  { key: 'abc', title: 'CURVA', value: (r) => `${r.abc ?? '-'}${r.xyz ?? ''}`, align: 'center' },
];

const TRANSFER_COLUMNS: Column<TransferSuggestion>[] = [
  { key: 'item', title: 'ITEM', value: (r) => `${r.productCode} · ${r.description}`, wrap: true },
  { key: 'from', title: 'DE', value: (r) => shortBase(r.from) },
  { key: 'to', title: 'PARA', value: (r) => shortBase(r.to) },
  { key: 'units', title: 'QTD.', value: (r) => r.units, render: (r) => int(r.units), databar: true },
  { key: 'toCoverageDays', title: 'COBERTURA DESTINO', value: (r) => r.toCoverageDays, render: (r) => `${days(r.toCoverageDays)} d` },
  { key: 'fromCoverageDays', title: 'COBERTURA ORIGEM', value: (r) => r.fromCoverageDays, render: (r) => `${days(r.fromCoverageDays)} d` },
  { key: 'value', title: 'COMPRA EVITADA', value: (r) => r.value, render: (r) => brl(r.value) },
];

const TOP_COLUMNS: Column<SkuInsight>[] = [
  { key: 'item', title: 'ITEM', value: sku, wrap: true },
  { key: 'base', title: 'BASE', value: baseShort, align: 'center' },
  { key: 'next30', title: '30 DIAS', value: (r) => r.next30, render: (r) => qty(r.next30) },
  { key: 'next90', title: '90 DIAS', value: (r) => r.next90, render: (r) => qty(r.next90) },
  { key: 'value90', title: 'R$ 90 DIAS', value: (r) => (r.unitCost === null ? null : r.next90 * r.unitCost), render: (r) => (r.unitCost === null ? '—' : brl(r.next90 * r.unitCost)), databar: true },
  {
    key: 'trend',
    title: 'TENDÊNCIA',
    value: (r) => r.trend,
    render: (r) => <span title="saída dos últimos 90 dias contra os 90 anteriores">{signedPct(r.trend)}</span>,
    cellClass: (r) => (r.trend !== null && r.trend >= 0.5 ? 'risco risco-ponto' : undefined),
  },
];

const STAGNANT_COLUMNS: Column<SkuInsight>[] = [
  { key: 'item', title: 'ITEM', value: sku, wrap: true },
  { key: 'base', title: 'BASE', value: baseShort, align: 'center' },
  { key: 'kind', title: 'TIPO', value: (r) => r.kind, align: 'center' },
  { key: 'units', title: 'SALDO', value: (r) => r.units, render: (r) => qty(r.units) },
  { key: 'stockValue', title: 'VALOR', value: (r) => r.stockValue, render: (r) => brl(r.stockValue), databar: true },
  { key: 'lastOutflow', title: 'ÚLTIMA SAÍDA', value: (r) => r.lastOutflow, render: (r) => (r.lastOutflow ? labelDate(r.lastOutflow) : 'nenhuma no histórico'), align: 'center' },
  { key: 'daysWithoutOutflow', title: 'DIAS SEM SAÍDA', value: (r) => r.daysWithoutOutflow, render: (r) => (r.daysWithoutOutflow === null ? '—' : int(r.daysWithoutOutflow)) },
  { key: 'category', title: 'CATEGORIA', value: (r) => r.category },
];

// ------------------------------------------------------------------ peças

const TONE_ICON: Record<InsightCard['tone'], string> = { critico: 'alerta', alerta: 'relogio', bom: 'brilho', info: 'grafico' };

function InsightList({ cards }: { cards: InsightCard[] }) {
  if (!cards.length) return <Empty text="Nada fora do normal no recorte" />;
  return (
    <ul className="insight-lista">
      {cards.map((c) => (
        <li key={c.title} className={`insight insight-${c.tone}`}>
          <Icon name={TONE_ICON[c.tone]} size={15} />
          <div>
            <b>{c.title}</b>
            <p>{c.detail}{c.link && <> <Link to={c.link}>Abrir a tela</Link></>}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function monthlyData(series: MonthlySeries): ForecastDatum[] {
  const history = series.history.slice(-18).map((p) => ({ key: p.month, actual: p.value }));
  const forecast = series.forecast.map((p, i) => ({
    key: p.month,
    forecast: p.value,
    band: [p.low, p.high] as [number, number],
    // o mês aberto: o realizado até ontem na mesma coluna, mais claro
    ...(i === 0 && p.month === series.currentMonth.month ? { partial: series.currentMonth.toDate } : {}),
  }));
  // a linha da previsão nasce no último realizado, para não ficar solta
  const last = history[history.length - 1];
  if (last && last.actual !== undefined) Object.assign(last, { forecast: last.actual, band: [last.actual, last.actual] });
  return [...history, ...forecast];
}

function accuracyText(s: MonthlySeries): string {
  const a = s.accuracy;
  if (a.wape === null) return 'história curta para medir o acerto';
  const beats = a.naiveWape !== null && a.wape < a.naiveWape;
  return `errou ${pct(a.wape)} nos últimos ${a.months} meses (repetir o mês anterior erraria ${pct(a.naiveWape)})${beats ? '' : ' — use a faixa'}`;
}

function AbcMatrix({ cells }: { cells: InsightsReport['abcXyz'] }) {
  const max = Math.max(...cells.map((c) => c.stockValue), 1);
  const cell = (abc: AbcClass, xyz: XyzClass) => cells.find((c) => c.abc === abc && c.xyz === xyz);
  const XYZ_HELP: Record<XyzClass, string> = { X: 'X · consumo estável', Y: 'Y · varia', Z: 'Z · imprevisível' };
  const ABC_HELP: Record<AbcClass, string> = { A: 'A · 80% do valor', B: 'B · 15%', C: 'C · 5%' };
  const ACTION: Record<string, string> = {
    AX: 'reposição automática, estoque enxuto', AY: 'revisar mínimo todo mês', AZ: 'comprar sob demanda, negociar prazo',
    BX: 'reposição automática', BY: 'ponto de pedido padrão', BZ: 'estoque de segurança maior',
    CX: 'lote econômico, pouca atenção', CY: 'lote econômico', CZ: 'candidato a deixar de estocar',
  };
  return (
    <table className="abc-matriz">
      <thead>
        <tr><th />{(['X', 'Y', 'Z'] as XyzClass[]).map((x) => <th key={x}>{XYZ_HELP[x]}</th>)}</tr>
      </thead>
      <tbody>
        {(['A', 'B', 'C'] as AbcClass[]).map((a) => (
          <tr key={a}>
            <th>{ABC_HELP[a]}</th>
            {(['X', 'Y', 'Z'] as XyzClass[]).map((x) => {
              const c = cell(a, x);
              const share = c ? c.stockValue / max : 0;
              return (
                <td key={x} title={`${a}${x}: ${ACTION[`${a}${x}`]}`} style={{ ['--intensidade' as string]: share.toFixed(2) }}>
                  <b>{int(c?.skus ?? 0)}</b> itens
                  <span>{brl(c?.stockValue ?? 0)} em estoque</span>
                  <small>{ACTION[`${a}${x}`]}</small>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ------------------------------------------------------------------ a tela

/**
 * INSIGHTS E PREVISÕES — o que vai faltar, quando, quanto comprar, o que
 * transferir entre bases, o que está parado e quanto o almoxarifado vai
 * movimentar nos próximos dias, meses e no ano que vem. Quatro visões da
 * mesma consulta (o seletor da barra troca entre elas e leva os filtros).
 *
 * Os filtros recortam os ITENS (produto × base). As séries agregadas
 * (previsão mensal, equipamentos para campo, laboratório) são sempre da casa
 * inteira: previsão de um recorte pequeno é ruído.
 */
export default function InsightsPage({ view }: { view: InsightsView }) {
  const filters = useUrlFilters();
  const { data, error, isPending } = useInsights(filters.query);
  const ai = useAiStatus();
  const [seriesKey, setSeriesKey] = useState<MonthlySeries['key']>('value');
  const [aiOpen, setAiOpen] = useState(false);

  const series = data?.monthly.find((s) => s.key === seriesKey);
  const chartData = useMemo(() => (series ? monthlyData(series) : []), [series]);
  const seriesFormat = (v: number) => (series?.unit === 'R$' ? brl(v) : `${int(v)} ${series?.unit ?? ''}`);
  const recorte = Object.entries(filters.query).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`).join('; ');

  const aiButton = ai.data?.configured ? (
    <button type="button" className="btn-exportar" onClick={() => setAiOpen(true)} title={`Pedir à IA (${ai.data.model}) a leitura dos números desta tela`}>
      <Icon name="brilho" size={13} /> Leitura da IA
    </button>
  ) : null;

  return (
    <main className="page">
      <FilterBar fields={FIELDS} filters={filters} options={data?.options} />
      {error && <ErrorBanner error={error} />}
      {isPending && !data && <Loading text="Calculando as previsões…" />}

      {data && view === 'overview' && (
        <>
          <div className="kpi-faixa">
            <Kpi value={int(data.kpis.ruptureNow)} label="Em ruptura" description="saldo zero com saída prevista" tone={data.kpis.ruptureNow ? 'minimo' : 'default'} />
            <Kpi
              value={int(data.kpis.ruptureBeforeReplenish)}
              label="Acabam antes da reposição"
              description="cobertura menor que o prazo de entrega"
              tone={data.kpis.ruptureBeforeReplenish ? 'alerta' : 'default'}
            />
            <Kpi value={int(data.kpis.belowReorderPoint)} label="Abaixo do ponto de pedido" description={`nível de serviço ${data.parameters.serviceLevel}`} />
            <Kpi value={brl(data.kpis.suggestedOrderValue)} label="Compra sugerida" description="para cobrir prazo + 30 dias" />
            <Kpi value={brl(data.kpis.next30Value)} label="Saída prevista · 30 dias" description="material para técnicos, no recorte" />
            <Kpi
              value={data.kpis.forecastAccuracy === null ? '—' : pct(data.kpis.forecastAccuracy)}
              label="Acerto da previsão"
              description="1 − erro médio dos últimos meses (casa inteira)"
              title="Backtest: cada mês previsto só com a história anterior a ele e comparado ao que aconteceu"
            />
          </div>
          <div className="grid linha-insights">
            <Visual
              title="O que os dados dizem"
              subtitle="conclusões calculadas sobre o recorte, das mais urgentes às informativas"
              actions={aiButton}
              className="v-grafico v-rolavel"
            >
              <InsightList cards={data.insights} />
            </Visual>
            <Visual
              title={`Previsão mensal · ${series?.label ?? ''}`}
              subtitle={series ? (
                <>
                  {accuracyText(series)}
                  {series.nextYear && <> · <b>{series.nextYear.year}: {seriesFormat(series.nextYear.value)}</b> ({seriesFormat(series.nextYear.low)} a {seriesFormat(series.nextYear.high)})</>}
                </>
              ) : undefined}
              actions={(
                <Segmented
                  value={seriesKey}
                  onChange={setSeriesKey}
                  options={[{ id: 'value', label: 'Valor' }, { id: 'patrimonies', label: 'Patrimônios' }, { id: 'cables', label: 'Cabos (m)' }]}
                  title="Série da previsão (a casa inteira, sem o filtro)"
                />
              )}
              className="v-grafico"
            >
              {series && series.forecast.length ? (
                <div className="com-legenda">
                  <span className="legenda-inline"><i className="leg-real" />realizado <i className="leg-parcial" />mês aberto, até ontem <i className="leg-prev" />previsto <i className="leg-faixa" />faixa de 80%</span>
                  <ForecastChart data={chartData} labelOf={labelMonth} format={seriesFormat} axisFormat={series.unit === 'R$' ? brlShort : (v) => compact.format(v)} />
                </div>
              ) : <Empty text="Sem história suficiente para prever esta série" />}
            </Visual>
          </div>
        </>
      )}

      {data && view === 'replenishment' && (
        <>
          <Visual
            title={`Itens em risco · ${int(data.risksTotal)}`}
            subtitle={`ruptura primeiro, depois quem acaba mais cedo · cobertura = saldo ÷ saída prevista · ponto de pedido = saída × prazo + estoque de segurança (${data.parameters.serviceLevel}) · * prazo padrão de ${data.parameters.defaultLeadTimeDays} dias${data.risksTotal > data.risks.length ? ` · ${int(data.risks.length)} na tela` : ''}`}
            actions={<CsvButton name="itens-em-risco" columns={RISK_COLUMNS} rows={data.risks} />}
            className="v-tabela-55"
            flush
          >
            {data.risks.length ? <DataTable columns={RISK_COLUMNS} rows={data.risks} rowKey={(r) => r.key} virtual /> : <Empty text="Nenhum item em risco no recorte" />}
          </Visual>
          <div className="grid linha-50-50">
            <Visual
              title={`Transferir entre bases · ${int(data.transfers.length)}`}
              subtitle="a outra base tem sobra além do próprio ponto de pedido: transferir chega antes e evita compra"
              actions={<CsvButton name="transferencias" columns={TRANSFER_COLUMNS} rows={data.transfers} />}
              className="v-tabela-baixa"
              flush
            >
              {data.transfers.length ? <DataTable columns={TRANSFER_COLUMNS} rows={data.transfers} rowKey={(r) => `${r.productCode}|${r.from}|${r.to}`} /> : <Empty text="Nenhuma falta resolvível com transferência" />}
            </Visual>
            <Visual
              title="Maior saída prevista"
              subtitle="os 25 itens com mais valor previsto para os próximos 90 dias · tendência = últimos 90 dias contra os 90 anteriores"
              className="v-tabela-baixa"
              flush
            >
              <DataTable columns={TOP_COLUMNS} rows={data.topDemand} rowKey={(r) => r.key} />
            </Visual>
          </div>
        </>
      )}

      {data && view === 'stagnant' && (
        <>
          <div className="grid linha-abc">
            <div className="col-kpi">
              <Kpi value={brl(data.kpis.stagnantValue)} label="Parado" description={`${int(data.kpis.stagnantSkus)} itens sem saída há ${data.parameters.stagnantDays}+ dias`} tone={data.kpis.stagnantValue ? 'alerta' : 'default'} />
              <Kpi value={brl(data.kpis.excessValue)} label="Excesso" description="saldo além de 180 dias de cobertura" />
              <Kpi value={brl(data.kpis.stockValue)} label="Em estoque" description={`custo conhecido em ${pct(data.kpis.costCoverage)} dos itens com saída`} />
              <Kpi value={data.kpis.medianCoverageDays === null ? '—' : `${int(data.kpis.medianCoverageDays)} d`} label="Cobertura mediana" description="dos itens com saída" />
            </div>
            <Visual
              title="Curva ABC × XYZ"
              subtitle="ABC = participação no valor consumido em 12 meses · XYZ = variação do consumo mês a mês · cor = valor em estoque · passe o mouse para a ação recomendada"
              className="v-grafico"
            >
              <AbcMatrix cells={data.abcXyz} />
            </Visual>
            <Visual title="Padrão da demanda" subtitle="como cada item sai — decide o método de previsão" className="v-grafico" flush>
              <table className="tabela-simples">
                <thead><tr><th>PADRÃO</th><th>ITENS</th><th>EM ESTOQUE</th></tr></thead>
                <tbody>
                  {data.patterns.map((p) => (
                    <tr key={p.pattern} title={PATTERN_HELP[p.pattern]}>
                      <td>{PATTERN_LABEL[p.pattern]}<small>{PATTERN_HELP[p.pattern]}</small></td>
                      <td>{int(p.skus)}</td>
                      <td>{brl(p.stockValue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Visual>
          </div>
          <Visual
            title={`Estoque parado · ${int(data.stagnantTotal)}`}
            subtitle={`saldo positivo sem romaneio para técnico há mais de ${data.parameters.stagnantDays} dias (histórico desde ${labelDate(data.parameters.demandSince)}) · maior valor primeiro · candidatos a remanejar, devolver ou baixar`}
            actions={<CsvButton name="estoque-parado" columns={STAGNANT_COLUMNS} rows={data.stagnant} />}
            className="v-tabela-baixa"
            flush
          >
            {data.stagnant.length ? <DataTable columns={STAGNANT_COLUMNS} rows={data.stagnant} rowKey={(r) => r.key} virtual /> : <Empty text="Nada parado no recorte" />}
          </Visual>
        </>
      )}

      {data && view === 'field' && <FieldAndLab data={data} />}

      {aiOpen && <AiAnalysisDialog filters={filters.query} recorte={recorte} onClose={() => setAiOpen(false)} />}
    </main>
  );
}

function FieldAndLab({ data }: { data: InsightsReport }) {
  const weekly: ForecastDatum[] = data.field.weekly.map((w) => (w.forecast
    ? { key: w.week, forecast: w.value, band: [w.low ?? w.value, w.high ?? w.value] as [number, number] }
    : { key: w.week, actual: w.value }));
  const lastActual = [...weekly].reverse().find((w) => w.actual !== undefined);
  if (lastActual?.actual !== undefined) Object.assign(lastActual, { forecast: lastActual.actual, band: [lastActual.actual, lastActual.actual] });
  const next14 = data.field.daily.reduce((s, d) => s + d.value, 0);
  const dailyColumns: Column<InsightsReport['field']['daily'][number]>[] = [
    { key: 'day', title: 'DIA', value: (r) => r.day, render: (r) => `${['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(`${r.day}T12:00:00`).getDay()]} ${labelDay(r.day)}`, align: 'center' },
    { key: 'value', title: 'PREVISTO', value: (r) => r.value, render: (r) => int(r.value), databar: true },
    { key: 'band', title: 'FAIXA 80%', value: (r) => r.low, render: (r) => `${int(r.low)} a ${int(r.high)}`, align: 'center' },
  ];
  const lab = data.lab;
  const labData: ForecastDatum[] = lab.projection.map((p, i) => (i === 0 ? { key: p.week, actual: p.value, forecast: p.value } : { key: p.week, forecast: p.value }));
  const net = lab.entriesPerWeek - lab.exitsPerWeek;
  return (
    <>
      <div className="grid linha-65-30">
        <Visual
          title="Equipamentos para campo · por semana"
          subtitle={`novos + usados · semanas de segunda a domingo (rótulo = segunda) · erro do modelo nas últimas 8 semanas: ${pct(data.field.wape)}`}
          className="v-grafico"
        >
          {weekly.length ? (
            <div className="com-legenda">
              <span className="legenda-inline"><i className="leg-real" />realizado <i className="leg-prev" />previsto <i className="leg-faixa" />faixa de 80%</span>
              <ForecastChart data={weekly} labelOf={labelDay} format={(v) => int(v)} />
            </div>
          ) : <Empty text="Sem envios para campo no histórico" />}
        </Visual>
        <Visual title={`Próximos 14 dias · ${int(next14)}`} subtitle="a semana prevista aberta pelo peso de cada dia da semana nas últimas 12" className="v-grafico" flush>
          {data.field.daily.length ? <DataTable columns={dailyColumns} rows={data.field.daily} rowKey={(r) => r.day} /> : <Empty />}
        </Visual>
      </div>
      <div className="grid linha-lab-topo">
        <div className="col-kpi">
          <Kpi value={int(lab.backlog)} label="Na fila do laboratório" description={`${int(lab.over90)} há mais de 90 dias`} tone={lab.over90 ? 'alerta' : 'default'} />
          <Kpi value={`${dec1(lab.entriesPerWeek)} / ${dec1(lab.exitsPerWeek)}`} label="Entram / saem por semana" description="média das últimas 8 semanas" />
          <Kpi
            value={lab.weeksToClear !== null ? `${int(lab.weeksToClear)} sem.` : net > 0 ? `+${dec1(net)}/sem.` : '—'}
            label={lab.weeksToClear !== null ? 'Para zerar a fila' : 'Fila cresce'}
            description="no ritmo atual"
            tone={net > 0 ? 'minimo' : 'default'}
          />
          <Kpi value={pct(data.field.usedShare)} label="Reaproveitados" description={`usados nas saídas para campo · ${data.field.usedShareTrend === null ? '' : `${data.field.usedShareTrend >= 0 ? '+' : '−'}${dec1(Math.abs(data.field.usedShareTrend * 100))} p.p.`}`} />
        </div>
        <Visual title="Fila do laboratório · próximas 12 semanas" subtitle="projeção pelo saldo de entradas e saídas das últimas 8 semanas" className="v-tabela-baixa">
          <ForecastChart data={labData} labelOf={labelDay} format={(v) => int(v)} />
        </Visual>
      </div>
    </>
  );
}
