import { useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Customized, Legend, Line, Tooltip, XAxis, YAxis } from 'recharts';
import { AutoSizer } from '../../components/charts/AutoSizer';
import { ChartTooltip } from '../../components/charts/ChartTooltip';
import { ColumnLabels, LABELS_TOP } from '../../components/charts/ColumnLabels';
import { ComparisonBody, ComparisonCard } from '../../components/management/ComparisonCard';
import { PersonCard } from '../../components/management/PersonCard';
import { ScreenBar } from '../../components/layout/PageNav';
import { Icon } from '../../components/ui/Icon';
import { ErrorBanner, Loading } from '../../components/ui/States';
import { Visual } from '../../components/ui/Visual';
import { useTheme } from '../../context/ThemeContext';
import { useReport } from '../../hooks/useReport';
import type { PeriodValues, ProductivityMonth } from '../../services/types';
import { dec1 } from '../../utils/format';

const NO_FILTERS = {};
const DOT_RADIUS = 5;
const PACKINGS = [{ key: 'packings', label: 'Romaneios' }];
const PATRIMONIES = [{ key: 'patrimonies', label: 'Patrimônios' }];

type MonthLabel = { key: string; label: string };

/** Os dois meses de uma medida, no formato dos cartões de comparação. */
function comparisonOf(labels: MonthLabel[], values: ProductivityMonth[], measure: keyof ProductivityMonth) {
  const period = (i: number): PeriodValues => {
    const total = values[i]?.[measure] ?? 0;
    return { key: labels[i]?.key ?? String(i), label: labels[i]?.label ?? '', total, values: { [measure]: total } };
  };
  return { previous: period(0), current: period(1) };
}

/**
 * Colunas de romaneios e linha de patrimônios, cada uma com o valor e a
 * variação entre os meses. As duas escalas partem do zero, mas em faixas
 * separadas — colunas embaixo, linha no terço de cima — para os rótulos de uma
 * não caírem sobre a outra.
 */
function ProductivityChart({ months, values }: { months: MonthLabel[]; values: ProductivityMonth[] }) {
  const { colors } = useTheme();
  const rows = months.map((m, i) => ({ key: m.key, label: m.label, packings: values[i]?.packings ?? 0, patrimonies: values[i]?.patrimonies ?? 0 }));
  const maxPatrimonies = Math.max(...rows.map((r) => r.patrimonies), 1);
  return (
    <AutoSizer>
      {({ width, height }) => (
        <ComposedChart width={width} height={height} data={rows} margin={{ top: LABELS_TOP + DOT_RADIUS, right: 16, bottom: 4, left: 4 }}>
          <CartesianGrid vertical={false} stroke={colors.grid} strokeDasharray="4 4" />
          <XAxis dataKey="label" tick={{ fontSize: 12, fontWeight: 700, fill: colors.ink }} axisLine={false} tickLine={false} />
          <YAxis yAxisId="rom" hide domain={[0, (d: number) => Math.max(d, 1) * 1.9]} />
          <YAxis yAxisId="pat" orientation="right" hide domain={[-2 * maxPatrimonies, maxPatrimonies]} />
          <Tooltip cursor={{ fill: colors.cursor }} content={<ChartTooltip />} />
          <Legend verticalAlign="bottom" height={22} iconType="circle" wrapperStyle={{ fontSize: 11.5, fontWeight: 600 }} />
          <Bar yAxisId="rom" dataKey="packings" name="Romaneios" fill={colors.gold} maxBarSize={90} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          <Line yAxisId="pat" dataKey="patrimonies" name="Patrimônios" stroke={colors.orange} strokeWidth={2.5} dot={{ r: DOT_RADIUS, fill: colors.orange }} isAnimationActive={false} />
          <Customized component={<ColumnLabels yAxisId="rom" points={rows.map((r) => ({ x: r.label, value: r.packings }))} />} />
          <Customized component={<ColumnLabels yAxisId="pat" points={rows.map((r) => ({ x: r.label, value: r.patrimonies }))} valueFill={colors.orange} valueText="#252423" dotRadius={DOT_RADIUS} />} />
        </ComposedChart>
      )}
    </AutoSizer>
  );
}

/**
 * "PRODUTIVIDADE ALMOX" (Power BI "LOG - Gerencial"): romaneios e patrimônios
 * enviados por pessoa nos dois últimos meses fechados. Em cima, o total; embaixo,
 * um cartão por colaborador — o clique num deles leva a pessoa para os gráficos
 * de cima.
 */
export default function WarehouseProductivityPage() {
  const { colors } = useTheme();
  const { data, error, isPending } = useReport('warehouse-productivity', NO_FILTERS);
  const [selected, setSelected] = useState<string | null>(null);

  const person = data?.people.find((p) => p.name === selected) ?? null;
  const months = person?.months ?? data?.total.months ?? [];
  const averageNote = person ? 'por mês, nos dois meses' : 'por pessoa e mês (quem enviou no mês)';

  return (
    <main className="page">
      <ScreenBar />
      {error && <ErrorBanner error={error} />}
      {isPending && !data && <Loading text="Carregando a produtividade do almoxarifado…" />}
      {data && (
        <>
          <p className="ger-intro">
            Romaneios (descrições <b>distintas</b> da ocorrência "Enviado em Romaneio") e patrimônios enviados por quem
            lançou, nos dois últimos meses <b>fechados</b>. Entram só as pessoas da lista,
            que muda em <Icon name="equipe" size={12} /> <b>Ajustar colaboradores</b>, à direita das abas.
          </p>
          <div className="ger-produtividade">
            <ComparisonCard
              title={person ? `Romaneios · ${person.name}` : 'Romaneios'}
              {...comparisonOf(data.months, months, 'packings')}
              change={person ? person.packingsChange : data.total.packingsChange}
              series={PACKINGS}
              note={`média de ${dec1(person ? person.averagePackings : data.total.averagePackingsPerPerson)} ${averageNote}`}
            />
            <ComparisonCard
              title={person ? `Patrimônios · ${person.name}` : 'Patrimônios'}
              {...comparisonOf(data.months, months, 'patrimonies')}
              change={person ? person.patrimoniesChange : data.total.patrimoniesChange}
              series={PATRIMONIES}
              seriesColors={{ patrimonies: colors.orange }}
              note={`média de ${dec1(person ? person.averagePatrimonies : data.total.averagePatrimoniesPerPerson)} ${averageNote}`}
            />
            <Visual
              title={person ? `Produtividade · ${person.name}` : 'Produtividade · total'}
              subtitle={person ? 'clique de novo no cartão para voltar ao total' : `${data.people.length} pessoas da lista · romaneios distintos entre as pessoas`}
            >
              <ProductivityChart months={data.months} values={months} />
            </Visual>
          </div>
          <Visual title="Por colaborador" subtitle="ordem: patrimônios no último mês · clique num cartão para ver a pessoa nos gráficos de cima" className="v-auto">
            <div className="ger-pessoas">
              {data.people.map((p) => (
                <PersonCard key={p.name} name={p.name} selected={p.name === selected} onSelect={() => setSelected((s) => (s === p.name ? null : p.name))}>
                  <div>
                    <ComparisonBody
                      title="Romaneios"
                      {...comparisonOf(data.months, p.months, 'packings')}
                      change={p.packingsChange}
                      series={PACKINGS}
                      note={`média de ${dec1(p.averagePackings)} por mês`}
                    />
                  </div>
                  <div>
                    <ComparisonBody
                      title="Patrimônios"
                      {...comparisonOf(data.months, p.months, 'patrimonies')}
                      change={p.patrimoniesChange}
                      series={PATRIMONIES}
                      seriesColors={{ patrimonies: colors.orange }}
                      note={`média de ${dec1(p.averagePatrimonies)} por mês`}
                    />
                  </div>
                </PersonCard>
              ))}
            </div>
          </Visual>
        </>
      )}
    </main>
  );
}
