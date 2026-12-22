import { Area, Bar, CartesianGrid, Cell, ComposedChart, Line, Tooltip, XAxis, YAxis } from 'recharts';
import { useTheme } from '../../context/ThemeContext';
import { AutoSizer } from '../charts/AutoSizer';

export interface ForecastDatum {
  key: string;
  /** realizado (coluna) */
  actual?: number;
  /** realizado parcial do período aberto (coluna clara) */
  partial?: number;
  /** previsão (linha tracejada) */
  forecast?: number;
  /** faixa de 80% [mínimo, máximo] (área) */
  band?: [number, number];
}

interface ForecastChartProps {
  data: ForecastDatum[];
  labelOf: (key: string) => string;
  format: (value: number) => string;
  /** formato curto do eixo Y (R$ 1,2 mi) */
  axisFormat?: (value: number) => string;
}

interface TooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: { payload?: ForecastDatum }[];
}

/**
 * Realizado em colunas, previsão em linha tracejada e a faixa de 80% em área,
 * num eixo só. A identidade não depende só da cor: a legenda fica no
 * subtítulo do visual e o tooltip escreve "realizado", "previsto" e "faixa".
 */
export function ForecastChart({ data, labelOf, format, axisFormat }: ForecastChartProps) {
  const { colors } = useTheme();
  const dense = data.length > 24;

  const tooltip = ({ active, label, payload }: TooltipProps) => {
    const d = payload?.[0]?.payload;
    if (!active || !d) return null;
    return (
      <div className="tooltip-pbi">
        <div className="t">{labelOf(String(label ?? ''))}</div>
        {d.actual !== undefined && <div className="r"><span><i style={{ background: colors.gold }} />Realizado</span><b>{format(d.actual)}</b></div>}
        {d.partial !== undefined && <div className="r"><span><i style={{ background: colors.goldLight }} />Realizado até ontem</span><b>{format(d.partial)}</b></div>}
        {d.forecast !== undefined && <div className="r"><span><i style={{ background: colors.primary }} />Previsto</span><b>{format(d.forecast)}</b></div>}
        {d.band && <div className="r"><span><i style={{ background: colors.neutral }} />Faixa de 80%</span><b>{format(d.band[0])} a {format(d.band[1])}</b></div>}
      </div>
    );
  };

  return (
    <AutoSizer>
      {({ width, height }) => (
        <ComposedChart width={width} height={height} data={data} margin={{ top: 12, right: 14, bottom: 4, left: 4 }}>
          <CartesianGrid vertical={false} stroke={colors.grid} strokeDasharray="4 4" />
          <XAxis
            dataKey="key"
            tickFormatter={labelOf}
            tick={{ fontSize: dense ? 9.5 : 11, fontWeight: 600, fill: colors.ink }}
            axisLine={false}
            tickLine={false}
            interval={dense ? Math.ceil(data.length / 18) - 1 : 0}
            height={22}
          />
          <YAxis
            tick={{ fontSize: 10, fill: colors.muted }}
            axisLine={false}
            tickLine={false}
            width={axisFormat ? 64 : 44}
            tickFormatter={axisFormat ?? format}
          />
          <Tooltip cursor={{ fill: colors.cursor }} content={tooltip} />
          <Area dataKey="band" stroke="none" fill={colors.primary} fillOpacity={0.1} isAnimationActive={false} connectNulls />
          {/* uma série de colunas só: o mês aberto (parcial) vai mais claro na mesma posição */}
          <Bar dataKey={(d: ForecastDatum) => d.actual ?? d.partial} maxBarSize={dense ? 18 : 42} radius={[4, 4, 0, 0]} isAnimationActive={false}>
            {data.map((d) => <Cell key={d.key} fill={d.actual === undefined ? colors.goldLight : colors.gold} />)}
          </Bar>
          <Line
            dataKey="forecast"
            stroke={colors.primary}
            strokeWidth={2}
            strokeDasharray="5 4"
            dot={{ r: 3.5, fill: colors.primary, strokeWidth: 0 }}
            isAnimationActive={false}
            connectNulls
          />
        </ComposedChart>
      )}
    </AutoSizer>
  );
}
