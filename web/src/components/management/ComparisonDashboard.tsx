import type { ReactNode } from 'react';
import { ComparisonColumns, seriesColor } from '../charts/ComparisonColumns';
import { Empty } from '../ui/States';
import { Visual } from '../ui/Visual';
import { ComparisonCard } from './ComparisonCard';
import { useTheme } from '../../context/ThemeContext';
import type { Comparison, ComparisonKind, ComparisonReport, SeriesDefinition } from '../../services/types';
import { int, labelMonth, pct, signedPoints, todayIso } from '../../utils/format';

/** As cinco comparações, na ordem do Power BI (mês, mês x ano anterior, trimestre, trimestre x ano anterior, ano). */
const KINDS: { kind: ComparisonKind; title: string }[] = [
  { kind: 'months', title: 'Mês contra o anterior' },
  { kind: 'monthsYearAgo', title: 'Mês contra o mesmo do ano passado' },
  { kind: 'quarters', title: 'Trimestre contra o anterior' },
  { kind: 'quartersYearAgo', title: 'Trimestre contra o mesmo do ano passado' },
  { kind: 'years', title: 'Ano contra o anterior' },
];

interface ComparisonDashboardProps {
  report: ComparisonReport;
  format?: (value: number) => string;
  /** o que o histórico mostra, por mês (subtítulo) */
  historyNote: string;
  /** nota de rodapé de um gráfico (ex.: o que o do ano tira) */
  notes?: Partial<Record<ComparisonKind, string>>;
  /** texto acima dos gráficos */
  intro?: ReactNode;
}

function Legend({ series, comparison }: { series: SeriesDefinition[]; comparison: Comparison }) {
  const { colors } = useTheme();
  if (series.length < 2) return null;
  const { shares } = comparison;
  return (
    <ul className="ger-legenda">
      {series.map((s, i) => Boolean(shares || comparison.previous.values[s.key] || comparison.current.values[s.key]) && (
        <li key={s.key}>
          <i style={{ background: seriesColor(i, colors) }} />
          <span className="nome">{s.label}</span>
          {shares ? (
            <span className="parte" title={`${comparison.previous.label} → ${comparison.current.label}`}>
              {pct(shares.previous[s.key])} → {pct(shares.current[s.key])}
              <b className={`pp${(shares.change[s.key] ?? 0) > 0 ? ' sobe' : (shares.change[s.key] ?? 0) < 0 ? ' desce' : ''}`}>
                {signedPoints(shares.change[s.key])}
              </b>
            </span>
          ) : (
            <span className="parte">{int(comparison.previous.values[s.key] ?? 0)} → {int(comparison.current.values[s.key] ?? 0)}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

/**
 * As telas Gerencial de comparação (Power BI "LOG - Gerencial"): cinco cartões,
 * cada um com o período anterior, o atual, a variação e as duas colunas, e
 * embaixo o histórico mês a mês.
 */
export function ComparisonDashboard({ report, format = int, historyNote, notes = {}, intro }: ComparisonDashboardProps) {
  const { series } = report;
  // o histórico vai até hoje: o mês corrente ainda não fechou, e a variação dele engana sem aviso
  const currentMonth = todayIso().slice(0, 7);
  const hasPartial = report.history.some((p) => p.key === currentMonth);
  const subtitle = `${historyNote} · entre as colunas, a variação sobre o mês anterior${hasPartial ? ` · * ${labelMonth(currentMonth)} vai só até hoje` : ''}`;
  return (
    <>
      {intro && <p className="ger-intro">{intro}</p>}
      <div className="ger-cartoes">
        {KINDS.map(({ kind, title }) => {
          const c = report.comparisons[kind];
          return (
            <ComparisonCard
              key={kind}
              title={title}
              previous={c.previous}
              current={c.current}
              change={c.change}
              series={series}
              format={format}
              note={notes[kind]}
            >
              <Legend series={series} comparison={c} />
            </ComparisonCard>
          );
        })}
      </div>
      <Visual title="Histórico" subtitle={subtitle} className="v-ger-historico">
        {report.history.length
          ? (
            <ComparisonColumns
              data={report.history}
              series={series}
              format={format}
              labelOf={(p) => labelMonth(p.key)}
              showChange
              isPartial={(key) => key === currentMonth}
            />
          )
          : <Empty />}
      </Visual>
    </>
  );
}
