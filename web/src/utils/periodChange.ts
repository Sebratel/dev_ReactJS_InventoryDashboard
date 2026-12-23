/** Variação de cada período sobre o anterior: atual ÷ anterior − 1 (null no primeiro e quando o anterior é zero). */
export function periodChanges(values: readonly number[]): (number | null)[] {
  return values.map((value, i) => {
    const previous = values[i - 1];
    return previous === undefined || previous === 0 ? null : value / previous - 1;
  });
}

export const VALUE_HEIGHT = 17;
export const CHANGE_HEIGHT = 15;
/** do topo da coluna ao centro do rótulo do valor */
export const VALUE_OFFSET = 12;
const SPACE = 2;

/**
 * Altura (centro, em px) da variação entre duas colunas: no meio da mais baixa,
 * por cima das bordas das duas. Coluna baixa demais para isso (ou zerada): logo
 * acima do valor dela, na lateral da vizinha; e se a vizinha também for baixa,
 * acima do valor das duas. Assim a variação cobre coluna, mas nunca um valor.
 */
export function changeCenter(topA: number, topB: number, base: number): number {
  const low = Math.max(topA, topB);
  const high = Math.min(topA, topB);
  const height = base - low;
  if (height >= CHANGE_HEIGHT + SPACE) return base - height / 2;
  const aboveValue = (top: number) => top - VALUE_OFFSET - VALUE_HEIGHT / 2 - CHANGE_HEIGHT / 2 - SPACE;
  const besideHigh = aboveValue(low) - CHANGE_HEIGHT / 2 >= high - VALUE_OFFSET + VALUE_HEIGHT / 2 + SPACE;
  return aboveValue(besideHigh ? low : high);
}

/** Largura aproximada, em px, de um número em negrito na fonte do painel (o SVG não mede antes de desenhar). */
export function numberWidth(text: string, fontSize: number): number {
  let em = 0;
  for (const char of text) {
    if (char === '.' || char === ',' || char === ' ') em += 0.28;
    else if (char === '%') em += 0.9;
    else if (char === '+' || char === '−') em += 0.7;
    else em += 0.59;
  }
  return em * fontSize;
}
