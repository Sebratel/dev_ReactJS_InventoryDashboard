import { Icon } from '../ui/Icon';

/** Ícone de documento de uma linha: abre o documento no Voalle em outra aba, sem acionar o clique da linha. */
export function DocumentLink({ href, label }: { href: string; label: string }) {
  const title = `${label} no Voalle (nova aba)`;
  return (
    <a className="link-doc" href={href} target="_blank" rel="noopener noreferrer" title={title} aria-label={title} onClick={(e) => e.stopPropagation()}>
      <Icon name="documento" size={17} />
    </a>
  );
}
