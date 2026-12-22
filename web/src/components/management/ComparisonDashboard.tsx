import type { ReactNode } from 'react';
import { ComparisonColumns, seriesColor } from '../charts/ComparisonColumns';
import { Empty } from '../ui/States';
import { Visual } from '../ui/Visual';
import { useTheme } from '../../context/ThemeContext';
import type { Comparison, ComparisonKind, ComparisonReport, SeriesDefinition } from '../../services/types';
import { int, labelMonth, pct, signedPct, signedPoints } from '../../utils/format';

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

/** Variação do cartão: verde subindo, vinho caindo (como os cartões do Power BI). */
function ChangeBadge({ value }: { value: number | null }) {
  const tone = value === null ? '' : value > 0 ? ' sobe' : value < 0 ? ' desce' : '';
  return <span className={`variacao${tone}`} title="Variação: atual ÷ anterior − 1">{signedPct(value)}</span>;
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
 * As telas Gerencial de comparação (Power BI "LOG - Gerencial"). Cada
 * comparação é DOIS números — no Power BI, um gráfico de duas barras —, então
 * aqui vira um cartão: o período anterior, o atual e a variação. Os cinco
 * cartões ficam numa faixa e o histórico mês a mês, o único gráfico de
 * verdade, ocupa o resto da tela.
 */
export function ComparisonDashboard({ report, format = int, historyNote, notes = {}, intro }: ComparisonDashboardProps) {
  const { series } = report;
  return (
    <>
      {intro && <p className="ger-intro">{intro}</p>}
      <div className="ger-cartoes">
        {KINDS.map(({ kind, title }) => {
          const c = report.comparisons[kind];
          return (
            <section key={kind} className="ger-cartao" aria-label={title}>
              <header>
                <h3>{title}</h3>
                <ChangeBadge value={c.change} />
              </header>
              <div className="ger-valores">
                <span className="anterior" title={c.previous.label}>
                  <small>{c.previous.label}</small>
                  {format(c.previous.total)}
                </span>
                <span className="seta" aria-hidden="true">→</span>
                <span className="atual" title={c.current.label}>
                  <small>{c.current.label}</small>
                  <b>{format(c.current.total)}</b>
                </span>
              </div>
              {notes[kind] && <p className="ger-nota">{notes[kind]}</p>}
              <Legend series={series} comparison={c} />
            </section>
          );
        })}
      </div>
      <Visual title="Histórico" subtitle={historyNote} className="v-ger-historico">
        {report.history.length
          ? <ComparisonColumns data={report.history} series={series} format={format} labelOf={(p) => labelMonth(p.key)} />
          : <Empty />}
      </Visual>
    </>
  );
}
