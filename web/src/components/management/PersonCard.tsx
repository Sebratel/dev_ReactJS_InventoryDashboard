import type { ReactNode } from 'react';

interface PersonCardProps {
  name: string;
  selected: boolean;
  onSelect: () => void;
  /** uma `ComparisonBody` por medida */
  children: ReactNode;
}

/** O cartão de um colaborador: o nome e, lado a lado, as medidas dele. O clique vale no cartão inteiro. */
export function PersonCard({ name, selected, onSelect, children }: PersonCardProps) {
  return (
    <article className={`ger-cartao ger-pessoa${selected ? ' on' : ''}`} aria-label={name}>
      <button type="button" className="nome" aria-pressed={selected} onClick={onSelect}>{name}</button>
      <div className="ger-pessoa-medidas">{children}</div>
    </article>
  );
}
