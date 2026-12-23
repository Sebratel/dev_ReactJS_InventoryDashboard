import type { MouseEvent } from 'react';
import { Bar, CartesianGrid, Cell, ComposedChart, Customized, LabelList, Tooltip, XAxis, YAxis } from 'recharts';
import { useTheme } from '../../context/ThemeContext';
import type { PeriodValues, SeriesDefinition } from '../../services/types';
import type { ChartColors } from '../../utils/chartColors';
import { int } from '../../utils/format';
import { AutoSizer } from './AutoSizer';
import { ChartTooltip } from './ChartTooltip';
import { ColumnLabels, LABELS_TOP, ScrollableChart, columnStep } from './ColumnLabels';

interface ComparisonColumnsProps {
  data: PeriodValues[];
  series: SeriesDefinition[];
  /** rótulo do eixo (o padrão é o `label` do período, já pronto no servidor) */
  labelOf?: (period: PeriodValues) => string;
  format?: (value: number) => string;
  /** false: uma coluna por série, lado a lado (o "clusteredColumnChart"); cada uma com o próprio rótulo */
  stacked?: boolean;
  /** cor fixa por série (chave da série), quando o relatório tem a sua — senão a paleta da marca */
  seriesColors?: Record<string, string>;
  /** clique num período filtra a tela: `additive` com Ctrl/⌘ apertado (soma ao que já está) */
  onSelect?: (key: string, additive: boolean) => void;
  /** períodos em destaque (os outros ficam apagados) */
  isSelected?: (key: string) => boolean;
  /**
   * valor em cima de TODA coluna (o total, se empilhada) e, entre uma e outra, a
   * variação %; se não couber, o gráfico rola na horizontal em vez de esconder
   */
  showChange?: boolean;
  /** período ainda em andamento (a variação dele sai marcada com asterisco) */
  isPartial?: (key: string) => boolean;
  /** altura mínima do gráfico (padrão do `AutoSizer`) */
  minHeight?: number;
}

interface LabelProps {
  x?: number | string;
  y?: number | string;
  width?: number | string;
  value?: number | string;
}

const MARGIN_X = 8;

/** Cor de cada série, na ordem: dourado, vinho, laranja, cinza (a primeira é a da marca). */
export const seriesColor = (index: number, colors: ChartColors): string => (
  [colors.gold, colors.primary, colors.orange, colors.neutral][index % 4] as string
);

/**
 * Colunas por período, empilhadas quando há mais de uma série (o
 * "lineStackedColumnComboChart" das telas Gerencial). O total vai num chip
 * escuro em cima da pilha; acima de ~24 colunas o chip sai e a leitura fica
 * no tooltip — menos com `showChange`, que mostra o valor de todas e a
 * variação % entre elas.
 */
export function ComparisonColumns({
  data, series, labelOf = (p) => p.label, format = int, stacked = true, seriesColors, onSelect, isSelected,
  showChange = false, isPartial, minHeight,
}: ComparisonColumnsProps) {
  const { colors } = useTheme();
  const dense = !showChange && data.length > 24;
  const rows = data.map((p) => ({ key: p.key, label: labelOf(p), total: p.total, ...p.values }));
  const points = showChange ? rows.map((r) => ({ x: r.label, value: r.total, partial: isPartial?.(r.key) })) : [];
  const minWidth = points.length * columnStep(points, format) + MARGIN_X * 2;
  const highlight = isSelected && rows.some((r) => isSelected(r.key)) ? isSelected : null;

  // o clique vale na faixa inteira do período (não só na barra, que no dia a dia é fina)
  const click = (state: { activeTooltipIndex?: number } | null, event?: MouseEvent) => {
    const index = state?.activeTooltipIndex;
    const row = index === undefined || index < 0 ? undefined : rows[index];
    if (!onSelect || !row) return;
    onSelect(row.key, Boolean(event?.ctrlKey || event?.metaKey));
  };

  const chip = ({ x = 0, y = 0, width = 0, value }: LabelProps) => {
    if (value === undefined || Number(value) === 0) return null;
    const text = format(Number(value));
    const w = Math.max(text.length * 6.7 + 10, 22);
    const cx = Number(x) + Number(width) / 2;
    const cy = Number(y) - 12;
    return (
      <g pointerEvents="none">
        <rect x={cx - w / 2} y={cy - 9} width={w} height={18} rx={3} fill={colors.chipFill} opacity={0.92} />
        <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" fill={colors.chipText} fontSize={11} fontWeight={600}>
          {text}
        </text>
      </g>
    );
  };

  const chart = ({ width, height }: { width: number; height: number }) => {
    // pouco espaço por coluna (celular, muitas séries lado a lado): sem os chips, e os rótulos do eixo espaçam
    const perPeriod = width / Math.max(rows.length, 1);
    const crowded = stacked ? perPeriod < 34 : perPeriod / series.length < 26;
    const showChips = !showChange && !dense && !crowded;
    const tickInterval = dense ? Math.ceil(rows.length / 20) : !showChange && perPeriod < 46 ? Math.ceil(46 / perPeriod) - 1 : 0;
    const margin = showChange
      ? { top: LABELS_TOP, right: MARGIN_X, bottom: 4, left: MARGIN_X }
      : { top: showChips ? 28 : 12, right: 12, bottom: 4, left: 4 };
    return (
      <ComposedChart
        width={width}
        height={height}
        data={rows}
        margin={margin}
        barCategoryGap={showChange ? '22%' : undefined}
        onClick={onSelect ? click : undefined}
        style={onSelect ? { cursor: 'pointer' } : undefined}
      >
        <CartesianGrid vertical={false} stroke={colors.grid} strokeDasharray="4 4" />
        <XAxis
          dataKey="label"
          tick={{ fontSize: dense ? 9.5 : 11.5, fontWeight: 700, fill: colors.ink }}
          axisLine={false}
          tickLine={false}
          interval={tickInterval}
          angle={dense ? -35 : 0}
          textAnchor={dense ? 'end' : 'middle'}
          height={dense ? 42 : 22}
        />
        {/* com showChange a folga dos rótulos já está na margem de cima */}
        <YAxis hide domain={[0, (d: number) => (showChange ? Math.max(d, 1) : d * 1.18)]} />
        <Tooltip cursor={{ fill: colors.cursor }} content={<ChartTooltip format={format} />} />
        {series.map((s, i) => (
          <Bar
            key={s.key}
            dataKey={s.key}
            name={s.label}
            stackId={stacked ? 'periodo' : undefined}
            fill={seriesColors?.[s.key] ?? seriesColor(i, colors)}
            maxBarSize={dense ? 22 : 72}
            radius={!stacked || i === series.length - 1 ? [4, 4, 0, 0] : undefined}
            isAnimationActive={false}
          >
            {highlight && rows.map((r) => <Cell key={r.key} fillOpacity={highlight(r.key) ? 1 : 0.28} />)}
            {showChips && stacked && i === series.length - 1 && <LabelList dataKey="total" content={chip} />}
            {showChips && !stacked && <LabelList dataKey={s.key} content={chip} />}
          </Bar>
        ))}
        {showChange && <Customized component={<ColumnLabels points={points} format={format} />} />}
      </ComposedChart>
    );
  };

  return (
    <AutoSizer minHeight={minHeight}>
      {(size) => (showChange ? <ScrollableChart {...size} minWidth={minWidth}>{chart}</ScrollableChart> : chart(size))}
    </AutoSizer>
  );
}
