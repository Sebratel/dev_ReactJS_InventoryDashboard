import { addDays, todayIso } from '../../common/helpers/date.helper.js';
import { cleanText, toProductNumber } from '../../common/helpers/text.helper.js';
import {
  BASE_ACRONYMS, CABLE_PRODUCTS, INTERNAL_ACCOUNT_PATTERN, ITEM_TYPE, PACKING_NOTES_EXCLUDED_RECEIVERS,
  PRODUCT_PACKING_EXCLUDED_RECEIVERS, REPLENISHMENT, WAREHOUSE_SUPPLIERS,
} from '../../model/business-rules.js';
import type { DataModel, PurchasingModel } from '../../model/model.types.js';
import { applyFilters, type FilterSelection, type FilterSpec } from '../reports/report-filter.js';
import {
  addMonths, classifyDemand, forecastMonthly, forecastWeekly, replenishment, stdDev, weekdayProfile, weeklyRate,
  type DemandPattern, type ForecastPoint, type MonthPoint, type SeriesAccuracy,
} from './forecast.js';

/**
 * INSIGHTS E PREVISÕES — a leitura de especialista sobre o que as outras
 * telas mostram em pedaços: o que vai faltar, quando, quanto comprar, o que
 * está parado, o que transferir entre bases e quanto o almoxarifado vai
 * movimentar nos próximos dias, meses e no ano.
 *
 * DE ONDE VEM A DEMANDA: do romaneio (remessa do almoxarifado para uma
 * pessoa), e não da baixa em OS. É a saída que o almoxarifado sente na
 * prateleira; a baixa em OS acontece depois, no estoque do técnico. Romaneio
 * para conta interna (outro almoxarifado, laboratório, sucata, pendentes) é
 * transferência e fica fora.
 *
 * O GRÃO é produto × base, o mesmo do saldo do Voalle: ruptura é sempre de um
 * item num lugar.
 */

// ------------------------------------------------------------------ tipos da resposta

export type ItemKind = 'Produto' | 'Cabo' | 'Patrimônio';
export type RiskLevel = 'RUPTURA' | 'ROMPE ANTES DA REPOSIÇÃO' | 'ABAIXO DO PONTO DE PEDIDO' | 'OK';
export type AbcClass = 'A' | 'B' | 'C';
export type XyzClass = 'X' | 'Y' | 'Z';

export interface SkuInsight {
  key: string;
  productCode: string;
  description: string;
  base: string;
  baseAcronym: string | null;
  kind: ItemKind;
  category: string | null;
  unitMeasure: string | null;
  pattern: DemandPattern;
  units: number;
  onOrder: number;
  expectedDate: string | null;
  /** saída média por dia nas últimas `REPLENISHMENT.weeks` semanas */
  historyDailyRate: number;
  /** saída prevista por dia */
  dailyRate: number;
  coverageDays: number | null;
  stockoutDate: string | null;
  leadTimeDays: number;
  leadTimeAssumed: boolean;
  safetyStock: number;
  reorderPoint: number;
  suggestedOrder: number;
  /** o pedido em aberto chega antes do saldo acabar? null = sem pedido ou sem ruptura prevista */
  arrivesInTime: boolean | null;
  unitCost: number | null;
  stockValue: number | null;
  risk: RiskLevel;
  abc: AbcClass | null;
  xyz: XyzClass | null;
  lastOutflow: string | null;
  daysWithoutOutflow: number | null;
  /** demanda prevista para os próximos 30/90 dias */
  next30: number;
  next90: number;
  /** saída nos últimos 3 meses x 3 meses anteriores (+0,2 = subiu 20%) */
  trend: number | null;
}

export interface TransferSuggestion {
  productCode: string;
  description: string;
  from: string;
  to: string;
  units: number;
  fromCoverageDays: number | null;
  toCoverageDays: number | null;
  value: number | null;
}

export interface InsightCard {
  tone: 'critico' | 'alerta' | 'info' | 'bom';
  title: string;
  detail: string;
  /** tela de detalhe com o recorte, quando existe */
  link?: string;
}

export interface MonthlySeries {
  key: 'value' | 'patrimonies' | 'cables';
  label: string;
  unit: string;
  history: MonthPoint[];
  forecast: ForecastPoint[];
  accuracy: SeriesAccuracy;
  seasonal: boolean;
  /** soma prevista para o próximo ano civil */
  nextYear: { year: number; value: number; low: number; high: number } | null;
  /** soma realizada do ano corrente até o último mês fechado */
  currentYearToDate: { year: number; value: number } | null;
  /** o mês aberto: realizado até ontem, para comparar com a previsão dele (o primeiro ponto da previsão) */
  currentMonth: { month: string; toDate: number; elapsedShare: number };
}

export interface InsightsReport {
  today: string;
  options: Record<string, string[]>;
  parameters: {
    serviceLevel: string;
    defaultLeadTimeDays: number;
    reviewDays: number;
    stagnantDays: number;
    weeks: number;
    demandSince: string | null;
  };
  kpis: {
    skus: number;
    skusWithDemand: number;
    stockValue: number;
    ruptureNow: number;
    ruptureBeforeReplenish: number;
    belowReorderPoint: number;
    suggestedOrderValue: number;
    medianCoverageDays: number | null;
    stagnantSkus: number;
    stagnantValue: number;
    excessValue: number;
    next30Value: number;
    /** 1 − WAPE do backtest da série mensal em R$ */
    forecastAccuracy: number | null;
    costCoverage: number;
  };
  insights: InsightCard[];
  risks: SkuInsight[];
  risksTotal: number;
  transfers: TransferSuggestion[];
  stagnant: SkuInsight[];
  stagnantTotal: number;
  topDemand: SkuInsight[];
  abcXyz: { abc: AbcClass; xyz: XyzClass; skus: number; stockValue: number; demandValue: number }[];
  patterns: { pattern: DemandPattern; skus: number; stockValue: number }[];
  monthly: MonthlySeries[];
  field: {
    weekly: { week: string; value: number; forecast: boolean; low?: number; high?: number }[];
    daily: { day: string; value: number; low: number; high: number }[];
    wape: number | null;
    usedShare: number | null;
    usedShareTrend: number | null;
  };
  lab: {
    backlog: number;
    over90: number;
    entriesPerWeek: number;
    exitsPerWeek: number;
    projection: { week: string; value: number }[];
    weeksToClear: number | null;
  };
}

// ------------------------------------------------------------------ índice por produto x base (montado uma vez por carga)

interface SkuBase {
  key: string;
  productCode: string;
  productNumber: number | null;
  description: string;
  base: string;
  kind: ItemKind;
  category: string | null;
  units: number;
  onOrder: number;
  expectedDate: string | null;
  leadTimeDays: number | null;
  /** saída por semana, da mais antiga para a mais recente (a última termina ontem) */
  weekly: number[];
  /** saída por mês fechado (chave AAAA-MM) */
  monthly: Map<string, number>;
  lastOutflow: string | null;
  last90: number;
  prior90: number;
  last365: number;
}

interface InsightIndex {
  modelVersion: number;
  purchasingVersion: number;
  today: string;
  skus: SkuBase[];
  unitCost: Map<string, number>;
  unitMeasure: Map<string, string>;
  demandSince: string | null;
  /** meses fechados cobertos pela história, em ordem */
  months: string[];
  /** saída mensal por tipo (unidades e R$), para as séries agregadas */
  monthlyValue: Map<string, number>;
  monthlyPatrimonies: Map<string, number>;
  monthlyCables: Map<string, number>;
  /** primeiro mês com romaneio de patrimônio (a fonte começa depois da de produtos) */
  patrimonySince: string | null;
  /** realizado no mês aberto, até ontem */
  currentMonthToDate: { value: number; patrimonies: number; cables: number };
}

const CABLES = new Set<string>(CABLE_PRODUCTS);
const EXCLUDED = new Set<string>([
  ...PRODUCT_PACKING_EXCLUDED_RECEIVERS,
  ...PACKING_NOTES_EXCLUDED_RECEIVERS.map((n) => n.replace(/\.$/, '')),
  ...WAREHOUSE_SUPPLIERS,
]);

/** Romaneio para esta pessoa é consumo (técnico, equipe) e não transferência entre estoques? */
export function isConsumer(receiver: string | null): boolean {
  if (!receiver) return false;
  const name = receiver.trim().replace(/\.$/, '');
  return !EXCLUDED.has(name) && !INTERNAL_ACCOUNT_PATTERN.test(name);
}

const codeKey = (code: string | null): string | null => {
  if (code === null) return null;
  const n = toProductNumber(code);
  return n === null ? cleanText(code) : String(n);
};
const skuKey = (code: string, base: string) => `${code}|${base}`;
const DAY_MS = 86_400_000;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / DAY_MS);
const median = (values: number[]): number | null => {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? (s[mid] ?? null) : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2;
};

/** Custo unitário por código: mediana dos preços conhecidos (pedidos de compra, objetos em carga). */
function buildUnitCosts(model: DataModel, purchasing: PurchasingModel): { cost: Map<string, number>; measure: Map<string, string> } {
  const prices = new Map<string, number[]>();
  const push = (code: string | null, value: number | null) => {
    const key = codeKey(code);
    if (!key || value === null || !Number.isFinite(value) || value <= 0) return;
    const list = prices.get(key) ?? [];
    list.push(value);
    prices.set(key, list);
  };
  for (const o of purchasing.purchaseOrders) if (o.deleted !== 'Deletado') push(o.productCode, o.unitAmount);
  for (const p of model.chargedProducts) push(p.productCode, p.unitValue);
  for (const p of model.chargedPatrimonies) push(p.productCode, p.value);
  const cost = new Map<string, number>();
  for (const [key, list] of prices) {
    const m = median(list);
    if (m !== null) cost.set(key, m);
  }
  const measure = new Map<string, string>();
  for (const b of purchasing.itemBalances) {
    const key = codeKey(b.productCode);
    if (key && b.unitMeasure) measure.set(key, b.unitMeasure);
  }
  for (const p of model.chargedProducts) {
    const key = codeKey(p.productCode);
    if (key && p.unitMeasure && !measure.has(key)) measure.set(key, p.unitMeasure);
  }
  return { cost, measure };
}

function buildIndex(model: DataModel, purchasing: PurchasingModel, today: string): InsightIndex {
  const { cost, measure } = buildUnitCosts(model, purchasing);
  const weeks = REPLENISHMENT.weeks;
  const windowStart = addDays(today, -7 * weeks);
  const currentMonth = today.slice(0, 7);
  const d90 = addDays(today, -90);
  const d180 = addDays(today, -180);
  const d365 = addDays(today, -365);

  // saldo: uma linha por produto x base (o saldo repete em cada pedido em aberto)
  const skus = new Map<string, SkuBase>();
  for (const b of model.stockBalances) {
    if (!b.baseName || b.deleted === 'Sim' || b.active === 'Não') continue;
    const code = codeKey(b.productCode);
    if (!code) continue;
    const key = skuKey(code, b.baseName);
    let sku = skus.get(key);
    if (!sku) {
      const kind: ItemKind = b.itemType === ITEM_TYPE.PATRIMONY ? 'Patrimônio' : CABLES.has(b.description) ? 'Cabo' : 'Produto';
      sku = {
        key, productCode: b.productCode, productNumber: b.productNumber, description: b.description, base: b.baseName, kind,
        category: (b.productNumber !== null ? model.categoryByProduct.get(b.productNumber) : null) ?? b.category ?? null,
        units: b.units, onOrder: 0, expectedDate: null, leadTimeDays: b.leadTimeDays,
        weekly: Array.from({ length: weeks }, () => 0), monthly: new Map(), lastOutflow: null, last90: 0, prior90: 0, last365: 0,
      };
      skus.set(key, sku);
    }
    if (b.purchaseUnits) sku.onOrder += b.purchaseUnits;
    if (b.expectedDate && (!sku.expectedDate || b.expectedDate < sku.expectedDate)) sku.expectedDate = b.expectedDate;
  }

  const monthlyValue = new Map<string, number>();
  const monthlyPatrimonies = new Map<string, number>();
  const monthlyCables = new Map<string, number>();
  let demandSince: string | null = null;
  let patrimonySince: string | null = null;
  const currentMonthToDate = { value: 0, patrimonies: 0, cables: 0 };

  const addOutflow = (code: string | null, base: string | null, day: string | null, units: number, kind: 'product' | 'patrimony', description: string | null) => {
    if (!day || !base || day >= today || units <= 0) return;
    const c = codeKey(code);
    if (!c) return;
    if (!demandSince || day < demandSince) demandSince = day;
    const month = day.slice(0, 7);
    if (month === currentMonth) {
      const unitCost = cost.get(c);
      if (unitCost !== undefined) currentMonthToDate.value += units * unitCost;
      if (kind === 'patrimony') currentMonthToDate.patrimonies += units;
      else if (description && CABLES.has(description)) currentMonthToDate.cables += units;
    }
    if (month < currentMonth) {
      const unitCost = cost.get(c);
      if (unitCost !== undefined) monthlyValue.set(month, (monthlyValue.get(month) ?? 0) + units * unitCost);
      if (kind === 'patrimony') {
        monthlyPatrimonies.set(month, (monthlyPatrimonies.get(month) ?? 0) + units);
        if (!patrimonySince || day < patrimonySince) patrimonySince = day;
      } else if (description && CABLES.has(description)) {
        monthlyCables.set(month, (monthlyCables.get(month) ?? 0) + units);
      }
    }
    const sku = skus.get(skuKey(c, base));
    if (!sku) return;
    if (!sku.lastOutflow || day > sku.lastOutflow) sku.lastOutflow = day;
    if (day >= windowStart) {
      // semana 0 = a mais antiga; a última termina ontem
      const slot = weeks - 1 - Math.floor((daysBetween(day, today) - 1) / 7);
      if (slot >= 0 && slot < weeks) sku.weekly[slot] = (sku.weekly[slot] ?? 0) + units;
    }
    if (month < currentMonth) sku.monthly.set(month, (sku.monthly.get(month) ?? 0) + units);
    if (day >= d90) sku.last90 += units;
    else if (day >= d180) sku.prior90 += units;
    if (day >= d365) sku.last365 += units;
  };

  for (const p of model.productPackings) {
    if (!isConsumer(p.receiver)) continue;
    addOutflow(p.productCode, p.baseName, p.date, p.units, 'product', p.product);
  }
  for (const p of model.patrimonyPackings) {
    if (!isConsumer(p.receiver)) continue;
    addOutflow(p.productCode, p.baseName, p.movedAt ? p.movedAt.slice(0, 10) : null, 1, 'patrimony', p.product);
  }

  // meses fechados com história: do primeiro mês de dado ao mês passado
  const months: string[] = [];
  if (demandSince) {
    for (let m = (demandSince as string).slice(0, 7); m < currentMonth; m = addMonths(m, 1)) months.push(m);
  }

  return {
    modelVersion: model.version, purchasingVersion: purchasing.version, today, skus: [...skus.values()],
    unitCost: cost, unitMeasure: measure, demandSince, months, monthlyValue, monthlyPatrimonies, monthlyCables, patrimonySince,
    currentMonthToDate,
  };
}

let cachedIndex: InsightIndex | null = null;

function indexFor(model: DataModel, purchasing: PurchasingModel, today: string): InsightIndex {
  if (cachedIndex && cachedIndex.modelVersion === model.version && cachedIndex.purchasingVersion === purchasing.version && cachedIndex.today === today) {
    return cachedIndex;
  }
  cachedIndex = buildIndex(model, purchasing, today);
  return cachedIndex;
}

// ------------------------------------------------------------------ por item

function evaluate(sku: SkuBase, index: InsightIndex): SkuInsight {
  const code = codeKey(sku.productCode) ?? sku.productCode;
  const { pattern } = classifyDemand(sku.weekly);
  const weekly = weeklyRate(sku.weekly, pattern);
  const dailyRate = weekly / 7;
  const historyDailyRate = sku.weekly.reduce((s, v) => s + v, 0) / (sku.weekly.length * 7);
  const leadTimeAssumed = sku.leadTimeDays === null || sku.leadTimeDays <= 0;
  const leadTimeDays = leadTimeAssumed ? REPLENISHMENT.defaultLeadTimeDays : (sku.leadTimeDays as number);
  const plan = replenishment({
    units: sku.units, onOrder: sku.onOrder, dailyRate, weeklySigma: stdDev(sku.weekly), leadTimeDays,
    serviceZ: REPLENISHMENT.serviceZ, reviewDays: REPLENISHMENT.reviewDays,
  });
  const today = index.today;
  const stockoutDate = plan.coverageDays !== null && plan.coverageDays < 3650 ? addDays(today, Math.floor(plan.coverageDays)) : null;
  const arrivesInTime = sku.onOrder > 0 && sku.expectedDate && stockoutDate ? sku.expectedDate <= stockoutDate : null;

  let risk: RiskLevel = 'OK';
  if (dailyRate > 0 && sku.units <= 0) risk = 'RUPTURA';
  else if (plan.coverageDays !== null && plan.coverageDays < leadTimeDays && arrivesInTime !== true) risk = 'ROMPE ANTES DA REPOSIÇÃO';
  else if (dailyRate > 0 && sku.units + sku.onOrder < plan.reorderPoint) risk = 'ABAIXO DO PONTO DE PEDIDO';

  const unitCost = index.unitCost.get(code) ?? null;
  const trend = sku.prior90 > 0 ? sku.last90 / sku.prior90 - 1 : null;
  return {
    key: sku.key,
    productCode: sku.productCode,
    description: sku.description,
    base: sku.base,
    baseAcronym: BASE_ACRONYMS[sku.base] ?? null,
    kind: sku.kind,
    category: sku.category,
    unitMeasure: index.unitMeasure.get(code) ?? null,
    pattern,
    units: sku.units,
    onOrder: sku.onOrder,
    expectedDate: sku.expectedDate,
    historyDailyRate,
    dailyRate,
    coverageDays: plan.coverageDays,
    stockoutDate,
    leadTimeDays,
    leadTimeAssumed,
    safetyStock: plan.safetyStock,
    reorderPoint: plan.reorderPoint,
    suggestedOrder: plan.suggestedOrder,
    arrivesInTime,
    unitCost,
    stockValue: unitCost !== null ? Math.max(0, sku.units) * unitCost : null,
    risk,
    abc: null,
    xyz: null,
    lastOutflow: sku.lastOutflow,
    daysWithoutOutflow: sku.lastOutflow ? daysBetween(sku.lastOutflow, today) : null,
    next30: dailyRate * 30,
    next90: dailyRate * 90,
    trend,
  };
}

/** Curva ABC pelo valor consumido em 12 meses e XYZ pela variação mensal, por PRODUTO (todas as bases juntas). */
function classifyAbcXyz(items: SkuInsight[], skus: Map<string, SkuBase>, index: InsightIndex): void {
  const byCode = new Map<string, { value: number; months: Map<string, number> }>();
  for (const item of items) {
    const sku = skus.get(item.key);
    if (!sku) continue;
    const entry = byCode.get(item.productCode) ?? { value: 0, months: new Map<string, number>() };
    entry.value += sku.last365 * (item.unitCost ?? 0);
    for (const [m, v] of sku.monthly) entry.months.set(m, (entry.months.get(m) ?? 0) + v);
    byCode.set(item.productCode, entry);
  }
  const total = [...byCode.values()].reduce((s, e) => s + e.value, 0);
  const ranked = [...byCode.entries()].sort((a, b) => b[1].value - a[1].value);
  const abc = new Map<string, AbcClass>();
  let acc = 0;
  for (const [code, e] of ranked) {
    if (e.value <= 0) break;
    const share = acc / total;
    abc.set(code, share < 0.8 ? 'A' : share < 0.95 ? 'B' : 'C');
    acc += e.value;
  }
  const last12 = index.months.slice(-12);
  const xyz = new Map<string, XyzClass>();
  for (const [code, e] of byCode) {
    const series = last12.map((m) => e.months.get(m) ?? 0);
    const m = series.reduce((s, v) => s + v, 0) / (series.length || 1);
    if (m <= 0) continue;
    const cv = stdDev(series) / m;
    xyz.set(code, cv < 0.5 ? 'X' : cv < 1 ? 'Y' : 'Z');
  }
  for (const item of items) {
    item.abc = abc.get(item.productCode) ?? null;
    item.xyz = xyz.get(item.productCode) ?? null;
  }
}

/** Sobra numa base que cobre a falta prevista em outra: transferir antes de comprar. */
function transfersFor(items: SkuInsight[]): TransferSuggestion[] {
  const byCode = new Map<string, SkuInsight[]>();
  for (const i of items) {
    const list = byCode.get(i.productCode) ?? [];
    list.push(i);
    byCode.set(i.productCode, list);
  }
  const out: TransferSuggestion[] = [];
  for (const list of byCode.values()) {
    if (list.length < 2) continue;
    for (const need of list) {
      if (need.risk === 'OK' || need.risk === 'ABAIXO DO PONTO DE PEDIDO' || need.dailyRate <= 0) continue;
      // o que a base precisa para chegar ao ponto de pedido
      const missing = Math.ceil(need.reorderPoint - Math.max(0, need.units) - need.onOrder);
      if (missing <= 0) continue;
      const donors = list
        .filter((d) => d !== need && d.units > 0)
        .map((d) => ({ d, surplus: Math.floor(d.units - (d.reorderPoint + d.dailyRate * REPLENISHMENT.reviewDays)) }))
        .filter((x) => x.surplus > 0)
        .sort((a, b) => b.surplus - a.surplus);
      const best = donors[0];
      if (!best) continue;
      const units = Math.min(best.surplus, missing);
      out.push({
        productCode: need.productCode,
        description: need.description,
        from: best.d.base,
        to: need.base,
        units,
        fromCoverageDays: best.d.coverageDays,
        toCoverageDays: need.coverageDays,
        value: need.unitCost !== null ? units * need.unitCost : null,
      });
    }
  }
  return out.sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
}

// ------------------------------------------------------------------ séries agregadas

function monthlySeries(
  key: MonthlySeries['key'], label: string, unit: string, months: string[], values: Map<string, number>, since: string | null, today: string,
  toDate: number,
): MonthlySeries {
  const start = since ? since.slice(0, 7) : null;
  const history = months.filter((m) => !start || m >= start).map((month) => ({ month, value: values.get(month) ?? 0 }));
  // o primeiro mês da fonte costuma ser parcial (a consulta corta pelo dia): fora da série
  const trimmed = since && since.slice(8, 10) !== '01' ? history.slice(1) : history;
  // fonte sem nenhuma saída (ex.: cabos sem romaneio no período): nada a prever — a tela mostra "sem história"
  const empty = !trimmed.some((p) => p.value > 0);
  const result = forecastMonthly(empty ? [] : trimmed, 15);
  const year = Number(today.slice(0, 4));
  const nextYearPoints = result.forecast.filter((p) => p.month.startsWith(String(year + 1)));
  const nextYear = nextYearPoints.length === 12
    ? {
      year: year + 1,
      value: nextYearPoints.reduce((s, p) => s + p.value, 0),
      // faixa do ano: erros mensais não se somam linearmente (parte se compensa); raiz da soma dos quadrados
      low: Math.max(0, nextYearPoints.reduce((s, p) => s + p.value, 0) - Math.sqrt(nextYearPoints.reduce((s, p) => s + (p.value - p.low) ** 2, 0))),
      high: nextYearPoints.reduce((s, p) => s + p.value, 0) + Math.sqrt(nextYearPoints.reduce((s, p) => s + (p.high - p.value) ** 2, 0)),
    }
    : null;
  const ytd = trimmed.filter((p) => p.month.startsWith(String(year)));
  return {
    key, label, unit, history: trimmed,
    forecast: result.forecast.slice(0, 12),
    accuracy: result.accuracy,
    seasonal: result.seasonal,
    nextYear,
    currentYearToDate: ytd.length ? { year, value: ytd.reduce((s, p) => s + p.value, 0) } : null,
    currentMonth: { month: today.slice(0, 7), toDate, elapsedShare: (Number(today.slice(8, 10)) - 1) / daysInMonth(today) },
  };
}

const daysInMonth = (day: string) => new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0)).getUTCDate();

const weekStart = (day: string): string => {
  const d = new Date(`${day}T12:00:00Z`);
  const shift = (d.getUTCDay() + 6) % 7; // segunda-feira
  return addDays(day, -shift);
};

function fieldForecast(model: DataModel, today: string): InsightsReport['field'] {
  const daily = new Map<string, number>();
  const used = new Map<string, number>();
  for (const d of model.newFieldEquipment) daily.set(d.date, (daily.get(d.date) ?? 0) + 1);
  for (const d of model.usedFieldEquipment) {
    daily.set(d.date, (daily.get(d.date) ?? 0) + 1);
    used.set(d.date, (used.get(d.date) ?? 0) + 1);
  }
  const thisWeek = weekStart(today);
  const weeksMap = new Map<string, number>();
  for (const [day, v] of daily) {
    if (day >= thisWeek) continue;
    const w = weekStart(day);
    weeksMap.set(w, (weeksMap.get(w) ?? 0) + v);
  }
  const allWeeks = [...weeksMap.keys()].sort();
  const first = allWeeks[0];
  const weekly: { week: string; value: number }[] = [];
  if (first) for (let w = first; w < thisWeek; w = addDays(w, 7)) weekly.push({ week: w, value: weeksMap.get(w) ?? 0 });
  const recent = weekly.slice(-52);
  const fc = forecastWeekly(recent.map((w) => w.value), 8);
  const out: InsightsReport['field']['weekly'] = recent.slice(-26).map((w) => ({ ...w, forecast: false }));
  fc.values.forEach((v, i) => out.push({ week: addDays(thisWeek, 7 * i), value: v.value, low: v.low, high: v.high, forecast: true }));

  // próximos 14 dias: a previsão da semana aberta pelo perfil do dia da semana (últimas 12 semanas)
  const profileStart = addDays(thisWeek, -84);
  const profile = weekdayProfile([...daily.entries()].filter(([d]) => d >= profileStart && d < thisWeek).map(([day, value]) => ({ day, value })));
  const days: InsightsReport['field']['daily'] = [];
  for (let i = 0; i < 14; i += 1) {
    const day = addDays(today, i);
    const weekIdx = Math.floor(daysBetween(thisWeek, day) / 7);
    const wk = fc.values[weekIdx];
    if (!wk) break;
    const share = profile[new Date(`${day}T12:00:00Z`).getUTCDay()] ?? 1 / 7;
    days.push({ day, value: wk.value * share, low: wk.low * share, high: wk.high * share });
  }

  // fatia de equipamento usado (reaproveitado do laboratório) nas saídas: últimas 8 semanas x 8 anteriores
  const share = (from: string, to: string): number | null => {
    let total = 0;
    let u = 0;
    for (const [d, v] of daily) if (d >= from && d < to) total += v;
    for (const [d, v] of used) if (d >= from && d < to) u += v;
    return total > 0 ? u / total : null;
  };
  const s8 = share(addDays(thisWeek, -56), thisWeek);
  const s16 = share(addDays(thisWeek, -112), addDays(thisWeek, -56));
  return { weekly: out, daily: days, wape: fc.wape, usedShare: s8, usedShareTrend: s8 !== null && s16 !== null ? s8 - s16 : null };
}

function labProjection(model: DataModel, today: string): InsightsReport['lab'] {
  const from = addDays(today, -56);
  let entries = 0;
  let exits = 0;
  for (const e of model.labEvents) {
    if (e.day < from || e.day >= today) continue;
    if (e.eventType === 'ENTRADA') entries += 1;
    else exits += 1;
  }
  const entriesPerWeek = entries / 8;
  const exitsPerWeek = exits / 8;
  const backlog = model.labBacklog.length;
  const net = entriesPerWeek - exitsPerWeek;
  const projection = Array.from({ length: 13 }, (_, i) => ({ week: addDays(weekStart(today), 7 * i), value: Math.max(0, backlog + net * i) }));
  return {
    backlog,
    over90: model.labBacklog.filter((b) => b.over90 === 'Acima de 90 dias').length,
    entriesPerWeek,
    exitsPerWeek,
    projection,
    weeksToClear: net < 0 && backlog > 0 ? backlog / -net : null,
  };
}

// ------------------------------------------------------------------ insights em texto

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const intText = (v: number) => Math.round(v).toLocaleString('pt-BR');
const pct = (v: number) => `${Math.round(v * 100)}%`;

function writeInsights(report: Omit<InsightsReport, 'insights' | 'options'>, items: SkuInsight[]): InsightCard[] {
  const cards: InsightCard[] = [];
  const { kpis } = report;

  if (kpis.ruptureNow > 0) {
    const value = items.filter((i) => i.risk === 'RUPTURA').reduce((s, i) => s + i.dailyRate * 30 * (i.unitCost ?? 0), 0);
    cards.push({
      tone: 'critico',
      title: `${intText(kpis.ruptureNow)} itens já zerados com saída prevista`,
      detail: `Saldo zero ou negativo em itens que continuam saindo. A demanda que fica sem atender nos próximos 30 dias soma ${brl(value)}.`,
      link: '/produtos/alerta-estoque',
    });
  }
  if (kpis.ruptureBeforeReplenish > 0) {
    const noOrder = items.filter((i) => i.risk === 'ROMPE ANTES DA REPOSIÇÃO' && i.onOrder <= 0).length;
    cards.push({
      tone: 'critico',
      title: `${intText(kpis.ruptureBeforeReplenish)} itens acabam antes de uma compra feita hoje chegar`,
      detail: `A cobertura é menor que o prazo de entrega${noOrder ? `; ${intText(noOrder)} deles nem têm pedido em aberto` : ''}. Comprar já não evita a falta: a saída é transferir de outra base ou antecipar o fornecedor.`,
    });
  }
  const late = items.filter((i) => i.onOrder > 0 && i.expectedDate && i.expectedDate < report.today && i.risk !== 'OK');
  if (late.length) {
    cards.push({
      tone: 'alerta',
      title: `${intText(late.length)} pedidos atrasados em itens com risco`,
      detail: `A data prevista de entrega já passou e o item está em risco de faltar. Cobrar o fornecedor primeiro destes.`,
      link: '/compras/lancamento-e-saldos',
    });
  }
  if (report.transfers.length) {
    const v = report.transfers.reduce((s, t) => s + (t.value ?? 0), 0);
    cards.push({
      tone: 'bom',
      title: `${intText(report.transfers.length)} faltas resolvem com transferência entre bases`,
      detail: `Outra base tem sobra do mesmo item além do próprio ponto de pedido. Transferir evita ${v > 0 ? `${brl(v)} em ` : ''}compra e chega antes.`,
    });
  }
  if (kpis.stagnantValue > 0) {
    cards.push({
      tone: 'alerta',
      title: `${brl(kpis.stagnantValue)} parados há mais de ${REPLENISHMENT.stagnantDays} dias`,
      detail: `${intText(kpis.stagnantSkus)} itens com saldo e sem romaneio para técnico no período. Candidatos a remanejar, devolver ao fornecedor ou baixar.`,
    });
  }
  const byBase = new Map<string, number>();
  for (const i of items) if (i.risk === 'RUPTURA' || i.risk === 'ROMPE ANTES DA REPOSIÇÃO') byBase.set(i.base, (byBase.get(i.base) ?? 0) + 1);
  const totalRisk = [...byBase.values()].reduce((s, v) => s + v, 0);
  const worst = [...byBase.entries()].sort((a, b) => b[1] - a[1])[0];
  if (worst && totalRisk >= 5 && worst[1] / totalRisk >= 0.5 && byBase.size > 1) {
    cards.push({
      tone: 'alerta',
      title: `${BASE_ACRONYMS[worst[0]] ?? worst[0]} concentra ${pct(worst[1] / totalRisk)} das faltas previstas`,
      detail: `${intText(worst[1])} de ${intText(totalRisk)} itens em risco estão em ${worst[0]}. Vale rever o mínimo cadastrado dessa base.`,
    });
  }
  const value = report.monthly.find((s) => s.key === 'value');
  const next = value?.forecast[0];
  const lastActual = value?.history[value.history.length - 1];
  if (value && next && lastActual && lastActual.value > 0) {
    const change = next.value / lastActual.value - 1;
    if (Math.abs(change) >= 0.1) {
      cards.push({
        tone: 'info',
        title: `Saída prevista ${change > 0 ? 'sobe' : 'cai'} ${pct(Math.abs(change))} em ${monthName(next.month)}`,
        detail: `${brl(next.value)} previstos (faixa ${brl(next.low)} a ${brl(next.high)}) contra ${brl(lastActual.value)} em ${monthName(lastActual.month)}${value.seasonal ? ', com o efeito sazonal do mesmo mês nos anos anteriores' : ''}.`,
      });
    }
  }
  if (value?.nextYear) {
    const ytd = value.currentYearToDate;
    cards.push({
      tone: 'info',
      title: `${value.nextYear.year}: ${brl(value.nextYear.value)} de material previsto`,
      detail: `Faixa de 80%: ${brl(value.nextYear.low)} a ${brl(value.nextYear.high)}.${ytd ? ` Em ${ytd.year}, até o último mês fechado, saíram ${brl(ytd.value)}.` : ''} Base para o orçamento de compras.`,
    });
  }
  const rising = items
    .filter((i) => i.trend !== null && i.trend >= 0.5 && i.abc === 'A' && i.dailyRate > 0)
    .sort((a, b) => (b.trend ?? 0) - (a.trend ?? 0));
  if (rising.length) {
    const top = rising.slice(0, 3).map((i) => `${i.description} (${i.baseAcronym ?? i.base}, +${pct(i.trend ?? 0)})`).join('; ');
    cards.push({
      tone: 'alerta',
      title: `${intText(rising.length)} itens da curva A aceleraram mais de 50%`,
      detail: `Saída dos últimos 90 dias contra os 90 anteriores: ${top}. O mínimo cadastrado foi pensado para o ritmo antigo.`,
    });
  }
  const lab = report.lab;
  if (lab.backlog > 0) {
    const net = lab.entriesPerWeek - lab.exitsPerWeek;
    cards.push(net > 0
      ? {
        tone: 'alerta',
        title: `Fila do laboratório cresce ${intText(net)} equipamentos por semana`,
        detail: `Entram ${intText(lab.entriesPerWeek)} e saem ${intText(lab.exitsPerWeek)} por semana (últimas 8). Hoje são ${intText(lab.backlog)} na fila, ${intText(lab.over90)} há mais de 90 dias; em 12 semanas serão ~${intText(lab.projection[12]?.value ?? lab.backlog)}.`,
        link: '/laboratorio/entrada-saida',
      }
      : {
        tone: 'bom',
        title: lab.weeksToClear !== null ? `Fila do laboratório zera em ~${intText(lab.weeksToClear)} semanas` : 'Fila do laboratório estável',
        detail: `Saem ${intText(lab.exitsPerWeek)} e entram ${intText(lab.entriesPerWeek)} por semana (últimas 8). ${intText(lab.backlog)} na fila hoje, ${intText(lab.over90)} há mais de 90 dias.`,
        link: '/laboratorio/entrada-saida',
      });
  }
  if (report.field.usedShare !== null) {
    const t = report.field.usedShareTrend;
    cards.push({
      tone: 'info',
      title: `${pct(report.field.usedShare)} dos equipamentos para campo são reaproveitados`,
      detail: `Fatia de usados (passaram pelo laboratório) nas saídas das últimas 8 semanas${t !== null ? `, ${t >= 0 ? 'subiu' : 'caiu'} ${Math.abs(Math.round(t * 100))} pontos contra as 8 anteriores` : ''}. Cada ponto a mais é compra de equipamento novo evitada.`,
      link: '/controle/equipamentos-campo',
    });
  }
  if (kpis.forecastAccuracy !== null && value?.accuracy.naiveWape !== null && value?.accuracy.wape !== null && value) {
    const beats = (value.accuracy.wape ?? 1) < (value.accuracy.naiveWape ?? 0);
    cards.push({
      tone: beats ? 'bom' : 'info',
      title: `A previsão mensal acertou ${pct(kpis.forecastAccuracy)} nos últimos ${value.accuracy.months} meses`,
      detail: beats
        ? `Erro de ${pct(value.accuracy.wape ?? 0)} contra ${pct(value.accuracy.naiveWape ?? 0)} de "repetir o mês passado". Vale usar no planejamento.`
        : `Erro de ${pct(value.accuracy.wape ?? 0)}, sem ganho sobre "repetir o mês passado" (${pct(value.accuracy.naiveWape ?? 0)}). Use a faixa, não o ponto.`,
    });
  }
  const order: Record<InsightCard['tone'], number> = { critico: 0, alerta: 1, bom: 2, info: 3 };
  return cards.sort((a, b) => order[a.tone] - order[b.tone]);
}

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const monthName = (month: string) => `${MONTHS[Number(month.slice(5, 7)) - 1]}/${month.slice(0, 4)}`;

// ------------------------------------------------------------------ a tela

export const INSIGHTS_SPEC: FilterSpec<SkuInsight> = {
  lists: [
    { key: 'base', values: (r) => r.base },
    { key: 'kind', values: (r) => r.kind },
    { key: 'category', values: (r) => r.category },
    { key: 'risk', values: (r) => r.risk },
    { key: 'abc', values: (r) => r.abc ?? 'Sem consumo' },
  ],
  searches: [{ key: 'product', value: (r) => `${r.productCode} ${r.description}` }],
};

const MAX_ROWS = 400;
const RISK_ORDER: Record<RiskLevel, number> = { RUPTURA: 0, 'ROMPE ANTES DA REPOSIÇÃO': 1, 'ABAIXO DO PONTO DE PEDIDO': 2, OK: 3 };

export function buildInsightsReport(model: DataModel, purchasing: PurchasingModel, selection: FilterSelection, today = todayIso()): InsightsReport {
  const index = indexFor(model, purchasing, today);
  const skuMap = new Map(index.skus.map((s) => [s.key, s]));
  const all = index.skus.map((s) => evaluate(s, index));
  classifyAbcXyz(all, skuMap, index);
  const { rows: items, options } = applyFilters(all, INSIGHTS_SPEC, selection);

  const withDemand = items.filter((i) => i.dailyRate > 0);
  const risks = items
    .filter((i) => i.risk !== 'OK')
    .sort((a, b) => RISK_ORDER[a.risk] - RISK_ORDER[b.risk] || (a.coverageDays ?? 0) - (b.coverageDays ?? 0) || (b.next30 * (b.unitCost ?? 0)) - (a.next30 * (a.unitCost ?? 0)));
  const stagnantAll = items
    .filter((i) => i.units > 0 && (i.daysWithoutOutflow === null || i.daysWithoutOutflow > REPLENISHMENT.stagnantDays))
    .sort((a, b) => (b.stockValue ?? 0) - (a.stockValue ?? 0));
  const excessValue = items
    .filter((i) => i.dailyRate > 0 && i.coverageDays !== null && i.coverageDays > REPLENISHMENT.excessCoverageDays && i.unitCost !== null)
    .reduce((s, i) => s + (i.units - i.dailyRate * REPLENISHMENT.excessCoverageDays) * (i.unitCost ?? 0), 0);
  const coverages = withDemand.map((i) => i.coverageDays).filter((v): v is number => v !== null);

  const abcXyz: InsightsReport['abcXyz'] = [];
  for (const abc of ['A', 'B', 'C'] as AbcClass[]) {
    for (const xyz of ['X', 'Y', 'Z'] as XyzClass[]) {
      const cell = items.filter((i) => i.abc === abc && i.xyz === xyz);
      abcXyz.push({
        abc, xyz,
        skus: new Set(cell.map((i) => i.productCode)).size,
        stockValue: cell.reduce((s, i) => s + (i.stockValue ?? 0), 0),
        demandValue: cell.reduce((s, i) => s + (skuMap.get(i.key)?.last365 ?? 0) * (i.unitCost ?? 0), 0),
      });
    }
  }
  const patterns = (['REGULAR', 'IRREGULAR', 'INTERMITENTE', 'ESPORADICO', 'SEM_GIRO'] as DemandPattern[]).map((pattern) => {
    const cell = items.filter((i) => i.pattern === pattern);
    return { pattern, skus: cell.length, stockValue: cell.reduce((s, i) => s + (i.stockValue ?? 0), 0) };
  });

  // séries agregadas: a casa inteira (não obedecem ao filtro — a previsão de um recorte pequeno é ruído)
  const monthly = [
    monthlySeries('value', 'Material entregue a técnicos (R$)', 'R$', index.months, index.monthlyValue, index.demandSince, today, index.currentMonthToDate.value),
    monthlySeries('patrimonies', 'Patrimônios entregues (unidades)', 'un', index.months, index.monthlyPatrimonies, index.patrimonySince, today, index.currentMonthToDate.patrimonies),
    monthlySeries('cables', 'Cabos entregues (metros)', 'm', index.months, index.monthlyCables, index.demandSince, today, index.currentMonthToDate.cables),
  ];
  const valueSeries = monthly[0];

  const transfers = transfersFor(items).slice(0, 100);
  const field = fieldForecast(model, today);
  const lab = labProjection(model, today);
  const costed = withDemand.filter((i) => i.unitCost !== null).length;

  const base: Omit<InsightsReport, 'insights' | 'options'> = {
    today,
    parameters: {
      serviceLevel: REPLENISHMENT.serviceLevelLabel,
      defaultLeadTimeDays: REPLENISHMENT.defaultLeadTimeDays,
      reviewDays: REPLENISHMENT.reviewDays,
      stagnantDays: REPLENISHMENT.stagnantDays,
      weeks: REPLENISHMENT.weeks,
      demandSince: index.demandSince,
    },
    kpis: {
      skus: items.length,
      skusWithDemand: withDemand.length,
      stockValue: items.reduce((s, i) => s + (i.stockValue ?? 0), 0),
      ruptureNow: items.filter((i) => i.risk === 'RUPTURA').length,
      ruptureBeforeReplenish: items.filter((i) => i.risk === 'ROMPE ANTES DA REPOSIÇÃO').length,
      belowReorderPoint: items.filter((i) => i.risk === 'ABAIXO DO PONTO DE PEDIDO').length,
      suggestedOrderValue: items.reduce((s, i) => s + i.suggestedOrder * (i.unitCost ?? 0), 0),
      medianCoverageDays: median(coverages),
      stagnantSkus: stagnantAll.length,
      stagnantValue: stagnantAll.reduce((s, i) => s + (i.stockValue ?? 0), 0),
      excessValue: Math.max(0, excessValue),
      next30Value: withDemand.reduce((s, i) => s + i.next30 * (i.unitCost ?? 0), 0),
      forecastAccuracy: valueSeries?.accuracy.wape !== null && valueSeries?.accuracy.wape !== undefined ? Math.max(0, 1 - valueSeries.accuracy.wape) : null,
      costCoverage: withDemand.length ? costed / withDemand.length : 0,
    },
    risks: risks.slice(0, MAX_ROWS),
    risksTotal: risks.length,
    transfers,
    stagnant: stagnantAll.slice(0, MAX_ROWS),
    stagnantTotal: stagnantAll.length,
    topDemand: [...withDemand].sort((a, b) => b.next90 * (b.unitCost ?? 0) - a.next90 * (a.unitCost ?? 0)).slice(0, 25),
    abcXyz,
    patterns,
    monthly,
    field,
    lab,
  };
  return { ...base, options, insights: writeInsights(base, items) };
}

/** Só para os testes: esquece o índice montado (outra carga, outro dia). */
export function resetInsightsIndex(): void {
  cachedIndex = null;
}
