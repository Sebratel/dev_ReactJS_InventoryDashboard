import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useTheme } from '../../context/ThemeContext';
import { int, signedPctShort } from '../../utils/format';
import { CHANGE_HEIGHT, VALUE_HEIGHT, VALUE_OFFSET, changeCenter, numberWidth, periodChanges } from '../../utils/periodChange';

const VALUE_FONT = 10.5;
const CHANGE_FONT = 10;
const PADDING = 7;
/** folga que o gráfico precisa ter em cima da coluna mais alta */
export const LABELS_TOP = Math.ceil(VALUE_OFFSET + VALUE_HEIGHT / 2 + 4);

export interface ColumnPoint {
  /** valor da coluna no eixo X */
  x: string;
  value: number;
  /** período em andamento: a variação ainda vai mudar, então sai neutra e com asterisco */
  partial?: boolean;
}

interface AxisState {
  scale: ((value: string | number) => number | undefined) & { bandwidth?: () => number };
}

interface ColumnLabelsProps {
  points: ColumnPoint[];
  format?: (value: number) => string;
  yAxisId?: string | number;
  /** cor do valor, quando o gráfico tem mais de uma série rotulada (padrão: o chip escuro) */
  valueFill?: string;
  valueText?: string;
  /** série em linha, com bolinhas deste raio: o valor se afasta delas e a variação fica sobre a própria linha */
  dotRadius?: number;
  /** o Recharts injeta os eixos no filho de `Customized` */
  xAxisMap?: Record<string, AxisState>;
  yAxisMap?: Record<string, AxisState>;
}

const changeText = (change: number, partial?: boolean) => `${signedPctShort(change)}${partial ? '*' : ''}`;

/** Espaço que cada coluna precisa para os rótulos vizinhos não se encostarem. */
export function columnStep(points: readonly ColumnPoint[], format: (value: number) => string = int): number {
  const changes = periodChanges(points.map((p) => p.value));
  return Math.ceil(points.reduce((step, p, i) => {
    const change = changes[i] ?? null;
    return Math.max(
      step,
      numberWidth(format(p.value), VALUE_FONT) + PADDING + 2,
      change === null ? 0 : numberWidth(changeText(change, p.partial), CHANGE_FONT) + PADDING + 2,
    );
  }, 0));
}

/**
 * O valor em cima de cada coluna e, entre uma coluna e a seguinte, a variação %
 * no meio da altura, por cima das bordas das duas (ver `changeCenter`).
 * Uso: `<Customized component={<ColumnLabels points={…} />} />`.
 */
export function ColumnLabels({ points, format = int, yAxisId = 0, valueFill, valueText, dotRadius, xAxisMap, yAxisMap }: ColumnLabelsProps) {
  const { colors } = useTheme();
  const xScale = Object.values(xAxisMap ?? {})[0]?.scale;
  const yScale = yAxisMap?.[yAxisId]?.scale;
  if (!xScale || !yScale) return null;

  const half = (xScale.bandwidth?.() ?? 0) / 2;
  const changes = periodChanges(points.map((p) => p.value));
  const base = yScale(0) ?? 0;
  const placed = points.map((p) => ({ cx: (xScale(p.x) ?? 0) + half, top: yScale(p.value) ?? 0 }));

  return (
    <g pointerEvents="none" style={{ fontVariantNumeric: 'tabular-nums' }}>
      {points.map((p, i) => {
        const at = placed[i];
        const before = placed[i - 1];
        const change = changes[i] ?? null;
        if (!at) return null;
        const value = format(p.value);
        const valueWidth = numberWidth(value, VALUE_FONT) + PADDING;
        const valueY = at.top - (dotRadius ?? 0) - VALUE_OFFSET;
        return (
          <g key={p.x}>
            <rect className="rotulo-valor" x={at.cx - valueWidth / 2} y={valueY - VALUE_HEIGHT / 2} width={valueWidth} height={VALUE_HEIGHT} rx={3} fill={valueFill ?? colors.chipFill} opacity={0.92} />
            <text x={at.cx} y={valueY} textAnchor="middle" dominantBaseline="central" fill={valueText ?? colors.chipText} fontSize={VALUE_FONT} fontWeight={600}>
              {value}
            </text>
            {before && change !== null && (
              <ChangePill
                cx={(before.cx + at.cx) / 2}
                cy={dotRadius === undefined ? changeCenter(before.top, at.top, base) : (before.top + at.top) / 2}
                change={change}
                partial={p.partial}
              />
            )}
          </g>
        );
      })}
    </g>
  );
}

/** A variação, nas cores dos cartões: verde subindo, vinho caindo; tracejada e neutra no período em andamento. */
function ChangePill({ cx, cy, change, partial }: { cx: number; cy: number; change: number; partial?: boolean }) {
  const { colors } = useTheme();
  const text = changeText(change, partial);
  const width = numberWidth(text, CHANGE_FONT) + PADDING;
  const neutral = partial || change === 0;
  const fill = neutral ? colors.flatFill : change > 0 ? colors.upFill : colors.downFill;
  const ink = neutral ? colors.flatText : change > 0 ? colors.upText : colors.downText;
  return (
    <g>
      <rect
        className="rotulo-variacao"
        x={cx - width / 2}
        y={cy - CHANGE_HEIGHT / 2}
        width={width}
        height={CHANGE_HEIGHT}
        rx={CHANGE_HEIGHT / 2}
        fill={fill}
        // contorno na cor do cartão: destaca o rótulo da coluna que ele cobre
        style={partial ? undefined : { stroke: 'var(--pbi-superficie)' }}
        stroke={partial ? ink : undefined}
        strokeDasharray={partial ? '2 2' : undefined}
      />
      <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" fill={ink} fontSize={CHANGE_FONT} fontWeight={700}>
        {text}
      </text>
    </g>
  );
}

const SCROLLBAR = 14;

/**
 * Quando as colunas não cabem com os rótulos, o gráfico mantém a largura e rola
 * na horizontal, começando pelo fim (o período mais recente).
 */
export function ScrollableChart({ width, height, minWidth, children }: {
  width: number;
  height: number;
  minWidth: number;
  children: (size: { width: number; height: number }) => ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const scrolls = minWidth > width;
  useLayoutEffect(() => {
    if (scrolls && ref.current) ref.current.scrollLeft = ref.current.scrollWidth;
  }, [scrolls, minWidth]);

  if (!scrolls) return <>{children({ width, height })}</>;
  return (
    <div ref={ref} className="grafico-rolagem" style={{ width, height }} role="region" aria-label="Gráfico com rolagem horizontal" tabIndex={0}>
      {children({ width: minWidth, height: height - SCROLLBAR })}
    </div>
  );
}
