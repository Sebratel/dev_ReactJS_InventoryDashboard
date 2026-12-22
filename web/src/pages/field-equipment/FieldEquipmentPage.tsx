import { FilterBar, type FilterField } from '../../components/filters/FilterBar';
import { DataTable, type Column } from '../../components/tables/DataTable';
import { MatrixTable } from '../../components/tables/MatrixTable';
import { ExportButton } from '../../components/ui/ExportButton';
import { Kpi } from '../../components/ui/Kpi';
import { ErrorBanner, Loading } from '../../components/ui/States';
import { Visual } from '../../components/ui/Visual';
import { useDefaultFilters } from '../../hooks/useDefaultFilters';
import { useReport } from '../../hooks/useReport';
import { useUrlFilters } from '../../hooks/useUrlFilters';
import type { FieldEquipmentDetailRow } from '../../services/types';
import { int, labelDate, pct, todayIso } from '../../utils/format';

/**
 * Um filtro de tempo só (o período, com os atalhos "este mês", "este ano"…):
 * o Ano e o Mês do Power BI repetiam o que o período já faz.
 */
const FIELDS: FilterField[] = [
  { type: 'period', label: 'Data de envio' },
  { type: 'list', key: 'equipment', label: 'Equipamento' },
];

const detailColumns = (descriptionTitle: string): Column<FieldEquipmentDetailRow>[] => [
  { key: 'count', title: 'QTD.', value: (r) => r.count, align: 'center' },
  { key: 'date', title: 'DATA', value: (r) => r.date, render: (r) => labelDate(r.date), align: 'center' },
  { key: 'equipment', title: 'EQUIPAMENTO', value: (r) => r.equipment, wrap: true },
  { key: 'description', title: descriptionTitle, value: (r) => r.description, wrap: true },
];
const NEW_COLUMNS = detailColumns('DESCRIÇÃO MOVIMENTAÇÃO');
const USED_COLUMNS = detailColumns('DESCRIÇÃO OCORRÊNCIA');

const shown = (rows: number, total: number) => (rows < total
  ? `${int(rows)} de ${int(total)} linhas na tela — o CSV leva todas`
  : `${int(total)} linhas`);

export type FieldEquipmentView = 'summary' | 'daily' | 'packings';

/**
 * "CTR - MOVIMENTAÇÃO EQUIPAMENTOS PARA CAMPO": ONUs e roteadores enviados a
 * campo — NOVOS (primeiro romaneio do patrimônio) e USADOS (saída do
 * almoxarifado depois do laboratório). Dados da carga horária.
 *
 * No Power BI era UMA página com nove visuais; aqui são três visões da mesma
 * consulta, trocadas no seletor da barra (os filtros vão junto):
 *  - Resumo: cartões, por data e por tipo, e novos/usados por mês;
 *  - Dia a dia: as duas matrizes por dia do mês;
 *  - Romaneios: o detalhe de cada romaneio, com CSV.
 *
 * Como no Power BI, a tela abre no ano corrente (o relatório salvava o filtro
 * de data em 2026), agora como período visível na barra. Limpar mostra tudo.
 */
export default function FieldEquipmentPage({ view }: { view: FieldEquipmentView }) {
  const filters = useUrlFilters();
  // entrada sem filtro (aba ou capa): o ano corrente marcado antes da primeira consulta
  const pendingDefault = useDefaultFilters(filters, { startDate: `${new Date().getFullYear()}-01-01`, endDate: todayIso() });
  const { data, error, isPending } = useReport('field-equipment', filters.query, { enabled: !pendingDefault });
  const novos = data?.pie.find((p) => p.key === 'Novos')?.value ?? 0;
  const usados = data?.pie.find((p) => p.key === 'Usados')?.value ?? 0;
  const total = novos + usados;

  return (
    <main className="page">
      <FilterBar fields={FIELDS} filters={filters} options={data?.options} />
      {error && <ErrorBanner error={error} />}
      {(pendingDefault || (isPending && !data)) && <Loading text="Carregando a movimentação de equipamentos…" />}
      {data && view === 'summary' && (
        <>
          <div className="grid linha-ctr-topo">
            <div className="col-kpi">
              <Kpi value={int(total)} label="Enviados a campo" description="novos + usados no período" />
              <Kpi value={int(novos)} label="Novos" description={`${pct(total ? novos / total : null)} · primeiro romaneio do patrimônio`} />
              <Kpi value={int(usados)} label="Usados" description={`${pct(total ? usados / total : null)} · saída depois do laboratório`} />
            </div>
            <Visual title="Enviados a campo por data" subtitle="ano > mês > dia · + abre o nível" className="v-grafico" flush>
              <MatrixTable matrix={data.byDate} rowHeader="ANO / MÊS / DIA" totalHeader="TOTAL" />
            </Visual>
            <Visual title="Enviados a campo por modelo" subtitle="ano > modelo" className="v-grafico" flush>
              <MatrixTable matrix={data.byType} rowHeader="ANO / MODELO" totalHeader="TOTAL" />
            </Visual>
          </div>
          <div className="grid linha-50-50">
            <Visual title="Novos por mês" subtitle="por modelo · mais enviados primeiro" className="v-tabela-baixa" flush>
              <MatrixTable matrix={data.newByMonth} rowHeader="MODELO" />
            </Visual>
            <Visual title="Usados por mês" subtitle="por modelo e ocorrência" className="v-tabela-baixa" flush>
              <MatrixTable matrix={data.usedByMonth} rowHeader="MODELO / OCORRÊNCIA" />
            </Visual>
          </div>
        </>
      )}
      {data && view === 'daily' && (
        <>
          <Visual title="Novos · dia a dia" subtitle="mês > modelo, por dia do mês" className="v-tabela-baixa" flush>
            <MatrixTable matrix={data.newDaily} rowHeader="MÊS / MODELO" />
          </Visual>
          <Visual title="Usados · dia a dia" subtitle="mês > modelo > ocorrência, por dia do mês" className="v-tabela-baixa" flush>
            <MatrixTable matrix={data.usedDaily} rowHeader="MÊS / MODELO / OCORRÊNCIA" />
          </Visual>
        </>
      )}
      {data && view === 'packings' && (
        <div className="grid linha-50-50">
          <Visual
            title="Romaneios de equipamentos novos"
            subtitle={shown(data.newDetail.rows.length, data.newDetail.total)}
            className="v-matriz"
            flush
            actions={<ExportButton report="field-equipment" table="new-detail" query={filters.query} />}
          >
            <DataTable
              columns={NEW_COLUMNS}
              rows={data.newDetail.rows}
              total={data.newDetail.total}
              rowKey={(r, i) => `${r.date}|${r.equipment}|${i}`}
              footer={{ count: int(data.newDetail.totals.count), date: 'Total' }}
            />
          </Visual>
          <Visual
            title="Romaneios de equipamentos usados"
            subtitle={shown(data.usedDetail.rows.length, data.usedDetail.total)}
            className="v-matriz"
            flush
            actions={<ExportButton report="field-equipment" table="used-detail" query={filters.query} />}
          >
            <DataTable
              columns={USED_COLUMNS}
              rows={data.usedDetail.rows}
              total={data.usedDetail.total}
              rowKey={(r, i) => `${r.date}|${r.equipment}|${i}`}
              footer={{ count: int(data.usedDetail.totals.count), date: 'Total' }}
            />
          </Visual>
        </div>
      )}
    </main>
  );
}
