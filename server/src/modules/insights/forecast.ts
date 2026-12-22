/**
 * A matemática das previsões, sem nada do modelo de dados — para poder ser
 * testada com séries montadas à mão.
 *
 * Três ferramentas, escolhidas pelo tipo de série que o almoxarifado tem:
 *
 *   1. CLASSIFICAÇÃO DA DEMANDA (Syntetos-Boylan): a maior parte dos itens de
 *      almoxarifado não sai toda semana. Média móvel em item intermitente erra
 *      sempre para o mesmo lado; por isso cada item é classificado antes de
 *      prever, pelo intervalo médio entre saídas (ADI) e pela variação do
 *      tamanho da saída (CV²).
 *   2. TAXA SEMANAL: suavização exponencial simples nos itens regulares e
 *      Croston com a correção SBA nos intermitentes.
 *   3. SÉRIE MENSAL AGREGADA: Holt amortecido sobre a série dessazonalizada,
 *      com índice sazonal encolhido pela metade (com dois anos de história cada
 *      mês do ano tem só duas observações — confiar 100% nelas é decorar ruído).
 *
 * Toda previsão vem com o erro medido no próprio histórico (backtest com
 * origem rolante). A tela mostra o erro ao lado do número: previsão sem a
 * medida do quanto ela erra vira certeza em apresentação.
 */

export type DemandPattern = 'REGULAR' | 'IRREGULAR' | 'INTERMITENTE' | 'ESPORADICO' | 'SEM_GIRO';

/** Limites clássicos de Syntetos-Boylan. */
const ADI_CUTOFF = 1.32;
const CV2_CUTOFF = 0.49;

const mean = (values: readonly number[]): number => (values.length ? values.reduce((s, v) => s + v, 0) / values.length : 0);

export function stdDev(values: readonly number[]): number {
  if (values.length < 2) return 0;
  const m = mean(values);
  return Math.sqrt(values.reduce((s, v) => s + (v - m) ** 2, 0) / (values.length - 1));
}

export interface DemandClass {
  pattern: DemandPattern;
  /** intervalo médio, em semanas, entre semanas com saída */
  adi: number | null;
  /** quadrado do coeficiente de variação do tamanho das saídas */
  cv2: number | null;
}

export function classifyDemand(weekly: readonly number[]): DemandClass {
  const nonZero = weekly.filter((v) => v > 0);
  if (!nonZero.length) return { pattern: 'SEM_GIRO', adi: null, cv2: null };
  const adi = weekly.length / nonZero.length;
  const m = mean(nonZero);
  const cv2 = nonZero.length > 1 && m > 0 ? (stdDev(nonZero) / m) ** 2 : 0;
  let pattern: DemandPattern;
  if (adi < ADI_CUTOFF) pattern = cv2 < CV2_CUTOFF ? 'REGULAR' : 'IRREGULAR';
  else pattern = cv2 < CV2_CUTOFF ? 'INTERMITENTE' : 'ESPORADICO';
  return { pattern, adi, cv2 };
}

/** Suavização exponencial simples: o nível ao fim da série. */
export function simpleExponential(series: readonly number[], alpha = 0.2): number {
  if (!series.length) return 0;
  const warm = Math.min(4, series.length);
  let level = mean(series.slice(0, warm));
  for (let i = warm; i < series.length; i += 1) level += alpha * ((series[i] ?? 0) - level);
  return level;
}

/**
 * Croston com a correção de Syntetos-Boylan (SBA): suaviza separadamente o
 * TAMANHO da saída e o INTERVALO entre saídas; a taxa por período é a razão,
 * multiplicada por (1 − α/2) para tirar o viés para cima do Croston original.
 */
export function crostonSba(series: readonly number[], alpha = 0.1): number {
  // tamanhos das saídas e intervalos ENTRE saídas (o primeiro intervalo depende de onde a janela começa: fica fora)
  const sizes: number[] = [];
  const intervals: number[] = [];
  let last = -1;
  series.forEach((value, i) => {
    if (value <= 0) return;
    sizes.push(value);
    if (last >= 0) intervals.push(i - last);
    last = i;
  });
  if (!sizes.length) return 0;
  // começa nas médias (e não na primeira observação, que puxaria a previsão por meses)
  let size = mean(sizes);
  let interval = intervals.length ? mean(intervals) : series.length / sizes.length;
  for (let k = 1; k < sizes.length; k += 1) {
    size += alpha * ((sizes[k] ?? 0) - size);
    interval += alpha * ((intervals[k - 1] ?? interval) - interval);
  }
  // saída rara: se já passou mais tempo sem saída que o intervalo médio, ele cresce até hoje
  const sinceLast = series.length - last;
  if (sinceLast > interval) interval += alpha * (sinceLast - interval);
  if (interval <= 0) return 0;
  return (1 - alpha / 2) * (size / interval);
}

/** Taxa semanal prevista, pelo método que o padrão da demanda pede. */
export function weeklyRate(weekly: readonly number[], pattern: DemandPattern): number {
  if (pattern === 'SEM_GIRO') return 0;
  if (pattern === 'REGULAR' || pattern === 'IRREGULAR') return Math.max(0, simpleExponential(weekly));
  return Math.max(0, crostonSba(weekly));
}

export interface ReplenishmentInput {
  /** saldo disponível hoje */
  units: number;
  /** já comprado, aguardando entrega */
  onOrder: number;
  /** demanda prevista por dia */
  dailyRate: number;
  /** desvio-padrão da demanda semanal */
  weeklySigma: number;
  leadTimeDays: number;
  /** z do nível de serviço (1,65 = 95% dos ciclos sem ruptura) */
  serviceZ: number;
  /** dias entre duas compras do mesmo item */
  reviewDays: number;
}

export interface ReplenishmentPlan {
  /** dias que o saldo de hoje dura no ritmo previsto; null = sem saída prevista */
  coverageDays: number | null;
  safetyStock: number;
  reorderPoint: number;
  /** quanto comprar agora para chegar ao fim do próximo ciclo com o estoque de segurança */
  suggestedOrder: number;
}

/**
 * Ponto de pedido com estoque de segurança pela variação da demanda no prazo
 * de entrega (z · σ_semana · √(LT/7)). A variação do próprio prazo de entrega
 * não entra: o Voalle não registra a data em que o pedido chegou de fato.
 */
export function replenishment(input: ReplenishmentInput): ReplenishmentPlan {
  const { units, onOrder, dailyRate, weeklySigma, leadTimeDays, serviceZ, reviewDays } = input;
  const safetyStock = serviceZ * weeklySigma * Math.sqrt(Math.max(leadTimeDays, 1) / 7);
  const reorderPoint = dailyRate * leadTimeDays + safetyStock;
  const target = reorderPoint + dailyRate * reviewDays;
  const position = units + onOrder;
  const suggestedOrder = position < reorderPoint ? Math.max(0, Math.ceil(target - position)) : 0;
  const coverageDays = dailyRate > 0 ? Math.max(0, units) / dailyRate : null;
  return { coverageDays, safetyStock, reorderPoint, suggestedOrder };
}

// ------------------------------------------------------------------ série mensal

export interface MonthPoint {
  /** AAAA-MM */
  month: string;
  value: number;
}

export interface ForecastPoint extends MonthPoint {
  low: number;
  high: number;
}

export interface SeriesAccuracy {
  /** erro absoluto ponderado (Σ|erro| / Σ realizado) do backtest; null = história curta */
  wape: number | null;
  /** o mesmo erro para "o próximo mês repete o último" — a régua para saber se o modelo vale a pena */
  naiveWape: number | null;
  /** viés: + = o modelo previu a mais */
  bias: number | null;
  /** meses usados no backtest */
  months: number;
}

export interface MonthlyForecast {
  forecast: ForecastPoint[];
  accuracy: SeriesAccuracy;
  seasonal: boolean;
  /** índice sazonal por mês do ano (1 = mês médio), quando há dois anos de história */
  seasonalIndex: number[] | null;
}

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

const monthOfYear = (month: string): number => Number(month.slice(5, 7)) - 1;

/**
 * Índice sazonal por mês do ano: valor do mês sobre a média do ano dele,
 * médio entre os anos completos, encolhido 50% na direção de 1. Só com 24
 * meses ou mais; antes disso, sem sazonalidade.
 */
export function seasonalIndex(history: readonly MonthPoint[]): number[] | null {
  if (history.length < 24) return null;
  const sums = Array.from({ length: 12 }, () => 0);
  const counts = Array.from({ length: 12 }, () => 0);
  // janelas de 12 meses a partir do fim (os anos mais recentes pesam)
  for (let end = history.length; end - 12 >= 0; end -= 12) {
    const window = history.slice(end - 12, end);
    const avg = mean(window.map((p) => p.value));
    if (avg <= 0) continue;
    for (const p of window) {
      const i = monthOfYear(p.month);
      sums[i] = (sums[i] ?? 0) + p.value / avg;
      counts[i] = (counts[i] ?? 0) + 1;
    }
  }
  if (counts.some((c) => c === 0)) return null;
  const raw = sums.map((s, i) => s / (counts[i] ?? 1));
  const shrunk = raw.map((r) => 1 + 0.5 * (r - 1));
  const norm = mean(shrunk);
  return shrunk.map((s) => (norm > 0 ? s / norm : 1));
}

/** Holt com tendência amortecida; devolve a previsão h passos à frente (h = 1..n). */
export function dampedHolt(series: readonly number[], horizon: number, alpha = 0.3, beta = 0.1, phi = 0.9): number[] {
  if (!series.length) return Array.from({ length: horizon }, () => 0);
  if (series.length === 1) return Array.from({ length: horizon }, () => series[0] ?? 0);
  let level = series[0] ?? 0;
  let trend = (series[1] ?? 0) - (series[0] ?? 0);
  for (let i = 1; i < series.length; i += 1) {
    const prevLevel = level;
    level = alpha * (series[i] ?? 0) + (1 - alpha) * (level + phi * trend);
    trend = beta * (level - prevLevel) + (1 - beta) * phi * trend;
  }
  const out: number[] = [];
  let damp = 0;
  for (let h = 1; h <= horizon; h += 1) {
    damp += phi ** h;
    out.push(Math.max(0, level + damp * trend));
  }
  return out;
}

function pointForecast(history: readonly MonthPoint[], horizon: number): { values: number[]; index: number[] | null } {
  const index = seasonalIndex(history);
  const deseason = history.map((p) => (index ? p.value / (index[monthOfYear(p.month)] ?? 1) : p.value));
  const base = dampedHolt(deseason, horizon);
  const last = history[history.length - 1]?.month;
  const values = base.map((v, i) => {
    if (!index || !last) return v;
    return v * (index[monthOfYear(addMonths(last, i + 1))] ?? 1);
  });
  return { values, index };
}

/**
 * Backtest com origem rolante: para cada um dos últimos `months` meses, prevê
 * o mês com a história até o mês anterior e compara com o que aconteceu.
 */
export function backtest(history: readonly MonthPoint[], months = 6, minTrain = 6): SeriesAccuracy & { pctErrors: number[] } {
  const errors: number[] = [];
  const naiveErrors: number[] = [];
  const pctErrors: number[] = [];
  let actualSum = 0;
  let bias = 0;
  const start = Math.max(minTrain, history.length - months);
  for (let t = start; t < history.length; t += 1) {
    const actual = history[t]?.value ?? 0;
    const predicted = pointForecast(history.slice(0, t), 1).values[0] ?? 0;
    const naive = history[t - 1]?.value ?? 0;
    errors.push(Math.abs(predicted - actual));
    naiveErrors.push(Math.abs(naive - actual));
    bias += predicted - actual;
    actualSum += actual;
    if (actual > 0) pctErrors.push((predicted - actual) / actual);
  }
  const n = errors.length;
  if (!n || actualSum <= 0) return { wape: null, naiveWape: null, bias: null, months: n, pctErrors };
  return {
    wape: errors.reduce((s, v) => s + v, 0) / actualSum,
    naiveWape: naiveErrors.reduce((s, v) => s + v, 0) / actualSum,
    bias: bias / actualSum,
    months: n,
    pctErrors,
  };
}

/** z de 80% (faixa entre o 10º e o 90º percentil). */
const Z80 = 1.2816;

/**
 * Previsão mensal com faixa de 80%. A largura da faixa sai do erro percentual
 * do backtest (não de uma fórmula teórica) e cresce com a raiz do horizonte.
 */
export function forecastMonthly(history: readonly MonthPoint[], horizon: number): MonthlyForecast {
  const last = history[history.length - 1]?.month;
  if (!last || history.length < 3) {
    return { forecast: [], accuracy: { wape: null, naiveWape: null, bias: null, months: 0 }, seasonal: false, seasonalIndex: null };
  }
  const { values, index } = pointForecast(history, horizon);
  const test = backtest(history);
  // sem backtest (história curta), faixa larga de propósito: ±35%
  const spread = test.pctErrors.length >= 3 ? Math.min(stdDev(test.pctErrors), 1) : 0.35 / Z80;
  const forecast = values.map((value, i) => {
    const half = Z80 * spread * Math.sqrt(i + 1) * value;
    return { month: addMonths(last, i + 1), value, low: Math.max(0, value - half), high: value + half };
  });
  const { pctErrors: _ignored, ...accuracy } = test;
  return { forecast, accuracy, seasonal: index !== null, seasonalIndex: index };
}

// ------------------------------------------------------------------ série semanal e diária

export interface WeeklyForecast {
  /** previsão por semana, da próxima em diante */
  values: { value: number; low: number; high: number }[];
  /** WAPE do backtest de 1 semana à frente nas últimas 8 semanas */
  wape: number | null;
}

/** Previsão semanal (Holt amortecido, sem sazonalidade anual) com faixa de 80% pelo erro do backtest. */
export function forecastWeekly(weekly: readonly number[], horizon: number): WeeklyForecast {
  if (weekly.length < 4) return { values: [], wape: null };
  const values = dampedHolt(weekly, horizon, 0.3, 0.05, 0.85);
  const errors: number[] = [];
  let actualSum = 0;
  for (let t = Math.max(4, weekly.length - 8); t < weekly.length; t += 1) {
    const predicted = dampedHolt(weekly.slice(0, t), 1, 0.3, 0.05, 0.85)[0] ?? 0;
    errors.push(predicted - (weekly[t] ?? 0));
    actualSum += weekly[t] ?? 0;
  }
  const wape = actualSum > 0 ? errors.reduce((s, e) => s + Math.abs(e), 0) / actualSum : null;
  const sigma = stdDev(errors);
  return {
    values: values.map((value, i) => {
      const half = Z80 * sigma * Math.sqrt(i + 1);
      return { value, low: Math.max(0, value - half), high: value + half };
    }),
    wape,
  };
}

/**
 * Perfil do dia da semana: a fração da semana que cada dia (0 = domingo)
 * costuma ter. Usado para abrir a previsão semanal em dias.
 */
export function weekdayProfile(daily: readonly { day: string; value: number }[]): number[] {
  const sums = Array.from({ length: 7 }, () => 0);
  for (const d of daily) {
    const w = new Date(`${d.day}T12:00:00Z`).getUTCDay();
    sums[w] = (sums[w] ?? 0) + d.value;
  }
  const total = sums.reduce((s, v) => s + v, 0);
  return total > 0 ? sums.map((s) => s / total) : Array.from({ length: 7 }, () => 1 / 7);
}
