import type { ReactNode } from 'react';
import { ComparisonColumns } from '../charts/ComparisonColumns';
import type { PeriodValues, SeriesDefinition } from '../../services/types';
import { int, signedPct } from '../../utils/format';

interface ComparisonCardProps {
  title: string;
  previous: PeriodValues;
  current: PeriodValues;
  change: number | null;
  series: SeriesDefinition[];
  seriesColors?: Record<string, string>;
  format?: (value: number) => string;
  note?: string;
  /** embaixo do gráfico (ex.: a legenda das séries) */
  children?: ReactNode;
}

/** Variação do cartão: verde subindo, vinho caindo (como os cartões do Power BI). */
function ChangeBadge({ value }: { value: number | null }) {
  const tone = value === null ? '' : value > 0 ? ' sobe' : value < 0 ? ' desce' : '';
  return <span className={`variacao${tone}`} title="Variação: atual ÷ anterior − 1">{signedPct(value)}</span>;
}

/** O cartão de uma comparação. */
export function ComparisonCard(props: ComparisonCardProps) {
  return (
    <section className="ger-cartao" aria-label={props.title}>
      <ComparisonBody {...props} />
    </section>
  );
}

/** Uma comparação: anterior → atual, a variação e as duas colunas lado a lado, na mesma escala (a partir do zero). */
export function ComparisonBody({
  title, previous, current, change, series, seriesColors, format = int, note, children,
}: ComparisonCardProps) {
  return (
    <>
      <header>
        <h3>{title}</h3>
        <ChangeBadge value={change} />
      </header>
      <div className="ger-valores">
        <span className="anterior" title={previous.label}>
          <small>{previous.label}</small>
          {format(previous.total)}
        </span>
        <span className="seta" aria-hidden="true">→</span>
        <span className="atual" title={current.label}>
          <small>{current.label}</small>
          <b>{format(current.total)}</b>
        </span>
      </div>
      {note && <p className="ger-nota">{note}</p>}
      <div className="ger-colunas">
        <ComparisonColumns data={[previous, current]} series={series} seriesColors={seriesColors} format={format} minHeight={120} />
      </div>
      {children}
    </>
  );
}
