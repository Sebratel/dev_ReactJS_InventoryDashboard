/**
 * Contratos da API (espelham os retornos dos serviços do servidor).
 */

export interface KeyValue {
  key: string;
  value: number;
}

export interface LimitedRows<T> {
  rows: T[];
  total: number;
  truncated: boolean;
}

export type FilterOptions = Record<string, string[]>;

/** Permissões (tela de Administração): Padrão < Edição < Admin. */
export type UserRole = 'VIEWER' | 'EDITOR' | 'ADMIN';
export const ROLE_LABELS: Record<UserRole, string> = { VIEWER: 'Padrão', EDITOR: 'Edição', ADMIN: 'Admin' };
export const ROLE_ORDER: UserRole[] = ['VIEWER', 'EDITOR', 'ADMIN'];

export interface SessionUser {
  email: string;
  name: string;
  picture: string | null;
  role: UserRole;
  /** vê a seção Gerencial (admin sempre vê) */
  managementAccess: boolean;
  /** telas que a pessoa vê (Configurações · Acesso por tela); ausente em servidor antigo = todas */
  screens?: string[];
}

/** Configuração web do Firebase (pública), entregue pelo servidor em /auth/config. */
export interface FirebasePublicConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
}

/** hubbi = painel do HUBBI (sem login próprio); firebase = login com Google; off = sem login (local) */
export type AuthMode = 'hubbi' | 'firebase' | 'off';

export interface AuthConfig {
  enabled: boolean;
  mode: AuthMode;
  allowedDomain: string;
  /** null com o login desligado */
  firebase: FirebasePublicConfig | null;
}

export interface SourceInfo {
  key: string;
  label: string;
  origin: 'VOALLE' | 'MARIADB' | 'APP';
  rows: number | null;
  durationMs: number | null;
  updatedAt: string | null;
  failed: boolean;
  /** de quanto em quanto tempo a fonte é relida (null: cadastro do app, muda na hora) */
  intervalMs: number | null;
}

export interface DataSourcesState {
  builtAt: string | null;
  /** leitura bem-sucedida mais antiga entre as fontes — a idade real do dado */
  dataAsOf: string | null;
  modelVersion: number;
  /** o cadastro de controle de estoque foi lido e tem itens */
  stockControlAvailable: boolean;
  refresh: { running: boolean; lastStartedAt: string | null; nextRunAt: string | null; intervalMs: number };
  /** carga ao vivo da tela de Compras (a cada minuto); `version` muda só quando o dado mudou */
  live: { running: boolean; lastStartedAt: string | null; nextRunAt: string | null; intervalMs: number; version: number };
  sources: SourceInfo[];
}

// ------------------------------------------------------------ alerta de estoque

export interface StockAlertRow {
  productCode: string;
  description: string;
  category: string | null;
  base: string | null;
  units: number;
  alertLevel: number | null;
  minimumLevel: number | null;
  transferQty: number;
  purchaseStatus: string | null;
  expectedDate: string | null;
  purchaseUnits: number | null;
  leadTimeDays: number | null;
  buyer: string | null;
  externalProcess: string | null;
  status: 'MÍNIMO' | 'ALERTA' | 'ACIMA';
}

export interface StockAlertReport {
  options: FilterOptions;
  stockControlAvailable: boolean;
  kpis: { alertItems: number; minimumItems: number; availableUnits: number };
  table: LimitedRows<StockAlertRow>;
}

export interface PatrimonyStatusDetail {
  generalStatus: string;
  currentStatus: string;
  patrimonyTag: string | null;
  serialNumber: string | null;
  base: string | null;
  responsible: string | null;
  team: string | null;
}

export interface PendingRow {
  invoiceNumber: string | null;
  entryDate: string | null;
  productCode: string | null;
  description: string | null;
  base: string | null;
  totalUnits: number;
  pendingUnits: number;
}

export interface PackingNote {
  createdAt: string | null;
  responsible: string | null;
  receivedBy: string | null;
  description: string | null;
  patrimonyTag: string | null;
  serialNumber: string | null;
}

export interface PatrimonyStockAlertReport extends Omit<StockAlertReport, 'kpis'> {
  kpis: StockAlertReport['kpis'] & { pendingUnits: number; availablePlusPending: number };
  statuses: {
    options: FilterOptions;
    total: number;
    byGeneralStatus: KeyValue[];
    byCurrentStatus: KeyValue[];
    byBase: KeyValue[];
    byProduct: KeyValue[];
    byTeam: KeyValue[];
    byResponsible: { responsible: string; team: string | null; total: number }[];
    detail: LimitedRows<PatrimonyStatusDetail>;
  };
  pending: PendingRow[];
  packingHistory: LimitedRows<PackingNote>;
}

// ------------------------------------------------------------ romaneios

export interface PackingKpis {
  total: number;
  monthlyAverage: number;
  threeMonthAverage: number;
  packings: number;
  monthlyPackings: number;
}

export interface PackingProductRow extends PackingKpis {
  productCode: string | null;
  description: string | null;
}

export interface StackedSeries {
  points: { key: string; total: number; series: Record<string, number> }[];
  series: string[];
  others: number;
}

interface PackingPanel {
  options: FilterOptions;
  kpis: PackingKpis;
  byProduct: PackingProductRow[];
  monthly: KeyValue[];
  daily: { points: KeyValue[]; from: string | null; to: string | null };
}

export interface ProductPackingDetail {
  documentNumber: string | null;
  date: string | null;
  productCode: string | null;
  description: string | null;
  supplier: string | null;
  receiver: string | null;
  units: number;
  base: string | null;
}

export interface ProductPackingReport extends PackingPanel {
  cables: { stacked: StackedSeries; byReceiver: KeyValue[] };
  products: { stacked: StackedSeries; byReceiver: KeyValue[] };
  detail: LimitedRows<ProductPackingDetail>;
}

export interface PatrimonyPackingDetail {
  packingNumber: string | null;
  movedAt: string | null;
  productCode: string | null;
  description: string | null;
  patrimonyTag: string | null;
  serialNumber: string | null;
  supplier: string | null;
  receiver: string | null;
  base: string | null;
}

export interface PatrimonyPackingReport extends PackingPanel {
  stacked: StackedSeries;
  byReceiver: KeyValue[];
  detail: LimitedRows<PatrimonyPackingDetail>;
}

// ------------------------------------------------------------ alocações

export interface ProductAllocationDetail {
  createdAt: string | null;
  protocolNumber: string | null;
  invoiceNumber: string | null;
  technician: string | null;
  baseGroup: string;
  category: string | null;
  productCode: string | null;
  product: string | null;
  units: number;
  unitMeasure: string | null;
}

export interface ProductAllocationReport {
  options: FilterOptions;
  totals: { units: number; cableUnits: number; rows: number };
  products: { stacked: StackedSeries; byTechnician: KeyValue[] };
  cables: { stacked: StackedSeries; byTechnician: KeyValue[] };
  detail: LimitedRows<ProductAllocationDetail>;
}

export interface PatrimonyAllocationDetail {
  equipment: string | null;
  patrimonyTag: string | null;
  serialNumber: string | null;
  protocolNumber: string | null;
  outAt: string | null;
  allocatedBy: string | null;
  currentHolder: string | null;
  returned: string;
  returnedDate: string | null;
  city: string | null;
  site: string | null;
}

export interface PatrimonyAllocationReport {
  options: FilterOptions;
  total: number;
  byEquipment: KeyValue[];
  byPatrimony: { patrimonyTag: string; equipment: string; total: number }[];
  detail: LimitedRows<PatrimonyAllocationDetail>;
}

// ------------------------------------------------------------ compras · lançamento e saldos

export interface ItemBalanceRow {
  productCode: string | null;
  item: string;
  base: string | null;
  units: number;
  unitMeasure: string | null;
  updatesStock: string | null;
  generatesPatrimony: string | null;
}

export interface PurchaseOrderSummaryRow {
  orderNumber: number;
  date: string | null;
  expectedDate: string | null;
  supplier: string | null;
  status: string | null;
  base: string | null;
}

export interface PurchaseOrderItemRow {
  key: string;
  orderNumber: number;
  date: string | null;
  expectedDate: string | null;
  supplier: string | null;
  status: string | null;
  base: string | null;
  productCode: string | null;
  description: string | null;
  unitMeasure: string | null;
  units: number | null;
  updatesStock: string | null;
  generatesPatrimony: string | null;
  unitAmount: number | null;
  orderTotal: number | null;
  totalAmount: number | null;
  requestedBy: string | null;
}

export interface PurchaseOrdersReport {
  options: FilterOptions;
  /** leitura mais antiga das duas fontes da tela (o "Atualizado:" do Power BI) */
  readAt: string | null;
  /** a linha de total do Power BI só tinha a coluna ".": códigos no saldo, pedidos distintos nas tabelas de pedido */
  balances: LimitedRows<ItemBalanceRow> & { totals: { items: number } };
  orders: LimitedRows<PurchaseOrderSummaryRow> & { totals: { orders: number } };
  items: LimitedRows<PurchaseOrderItemRow> & { totals: { orders: number } };
}

// ------------------------------------------------------------ controle · equipamentos para campo

export interface MatrixColumn {
  key: string;
  label: string;
}

/** Linha de matriz (pivot do Power BI): valor por coluna, total da linha e o nível de baixo. */
export interface MatrixNode {
  key: string;
  label: string;
  values: Record<string, number>;
  total: number;
  children?: MatrixNode[];
}

export interface Matrix {
  columns: MatrixColumn[];
  rows: MatrixNode[];
  totals: Record<string, number>;
  total: number;
}

export interface FieldEquipmentDetailRow {
  count: number;
  date: string;
  equipment: string | null;
  description: string | null;
}

export interface FieldEquipmentReport {
  options: FilterOptions;
  byDate: Matrix;
  pie: KeyValue[];
  byType: Matrix;
  newByMonth: Matrix;
  usedByMonth: Matrix;
  newDaily: Matrix;
  usedDaily: Matrix;
  newDetail: LimitedRows<FieldEquipmentDetailRow> & { totals: { count: number } };
  usedDetail: LimitedRows<FieldEquipmentDetailRow> & { totals: { count: number } };
}

// ------------------------------------------------------------ em carga (saldo por responsável)

export interface HolderRow {
  holder: string;
  /** patrimônios distintos, ou produtos distintos (pela descrição) */
  quantity: number;
  value: number;
}

export interface ChargedPatrimonyRow {
  holder: string;
  base: string;
  productCode: string | null;
  description: string | null;
  serialNumber: string | null;
  patrimonyTag: string | null;
  movedAt: string | null;
  days: number | null;
  value: number | null;
}

export interface ChargedPatrimoniesReport {
  options: FilterOptions;
  kpis: { holders: number; value: number; quantity: number };
  byHolder: { rows: HolderRow[]; totals: { quantity: number; value: number } };
  byBase: KeyValue[];
  detail: LimitedRows<ChargedPatrimonyRow>;
}

export interface ChargedProductRow {
  holder: string;
  base: string;
  productCode: string | null;
  description: string | null;
  quantity: number;
  unitMeasure: string | null;
}

export interface ChargedProductsReport {
  options: FilterOptions;
  kpis: { holders: number; value: number };
  byHolder: { rows: HolderRow[]; totals: { quantity: number; value: number } };
  byBase: KeyValue[];
  detail: LimitedRows<ChargedProductRow>;
}

// ------------------------------------------------------------ cadastro de controle de estoque

/** As bases que o cadastro aceita (mesma lista do servidor). */
export const OPERATIONAL_BASES = [
  'BASE OPERACIONAL - CANOAS',
  'BASE OPERACIONAL - SÃO LEOPOLDO',
  'SEDE - PORTO ALEGRE',
] as const;
export type OperationalBase = (typeof OPERATIONAL_BASES)[number];

/** O que o formulário manda ao servidor (criar e editar mandam o item inteiro). */
export interface StockControlInput {
  code: number;
  category: string;
  item: string | null;
  baseName: OperationalBase;
  alertLevel: number;
  minimumLevel: number;
  /** COMPRADOR RESPONSÁVEL */
  buyer: string | null;
  leadTimeDays: number | null;
  externalProcess: string | null;
}

export interface StockControl extends Omit<StockControlInput, 'baseName'> {
  id: string;
  baseName: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
  /** o produto nessa base no saldo do Voalle (última carga); null = não aparece no saldo */
  voalle: { description: string; units: number; status: StockAlertRow['status'] } | null;
}

export interface StockControlList {
  items: StockControl[];
  total: number;
  limit: number;
  updatedAt: string | null;
}

export interface ProductLookup {
  code: number;
  productCode: string;
  description: string;
  itemType: 'PRODUCT' | 'PATRIMONY';
  bases: { baseName: string; units: number }[];
}

// ------------------------------------------------------------ administração

export interface AdminUser {
  email: string;
  name: string;
  picture: string | null;
  role: UserRole;
  firstSeenAt: string;
  lastSeenAt: string;
  lastLoginAt: string | null;
  online: boolean;
  /** vê a seção Gerencial (para admin é sempre true) */
  managementAccess: boolean;
}

export interface AdminUserList {
  users: AdminUser[];
  total: number;
  online: number;
}

export type AuditAction =
  | 'stock-control.create'
  | 'stock-control.update'
  | 'stock-control.delete'
  | 'user.role.update'
  | 'user.management-access.update'
  | 'productivity-staff.update'
  | 'data-sources.refresh'
  | 'screen-access.update'
  | 'ai-config.update'
  | 'ai-config.delete';

export interface AuditChange {
  field: string;
  from: string | number | null;
  to: string | number | null;
}

export interface AuditEvent {
  id: string;
  at: string;
  email: string;
  name: string;
  action: AuditAction;
  target: string | null;
  changes: AuditChange[];
}

// ------------------------------------------------------------------ gerencial (Power BI "LOG - Gerencial")

export type ComparisonKind = 'months' | 'monthsYearAgo' | 'quarters' | 'quartersYearAgo' | 'years';

export interface SeriesDefinition {
  key: string;
  label: string;
}

export interface PeriodValues {
  key: string;
  label: string;
  total: number;
  values: Record<string, number>;
}

export interface Comparison {
  previous: PeriodValues;
  current: PeriodValues;
  change: number | null;
  shares?: {
    previous: Record<string, number | null>;
    current: Record<string, number | null>;
    change: Record<string, number | null>;
  };
}

export interface ComparisonReport {
  series: SeriesDefinition[];
  comparisons: Record<ComparisonKind, Comparison>;
  history: PeriodValues[];
  /** opções dos filtros da tela (só as de ONU ZTE têm filtro) */
  options?: FilterOptions;
}

export interface ProductivityMonth {
  packings: number;
  patrimonies: number;
}

export interface ProductivityPerson {
  name: string;
  months: ProductivityMonth[];
  packingsChange: number | null;
  patrimoniesChange: number | null;
  averagePackings: number;
  averagePatrimonies: number;
}

export interface ProductivityReport {
  months: { key: string; label: string }[];
  people: ProductivityPerson[];
  total: {
    months: ProductivityMonth[];
    packingsChange: number | null;
    patrimoniesChange: number | null;
    averagePackingsPerPerson: number;
    averagePatrimoniesPerPerson: number;
  };
}

/** Pré-nota: nota de compra lançada no Voalle e ainda pendente, com pedido de compra. */
export interface PreNoteRow {
  id: number;
  documentNumber: string | null;
  issueDate: string | null;
  entryDate: string | null;
  supplier: string | null;
  totalAmount: number | null;
  orderNumber: number;
}

/** Nota que já passou pela pré-nota. */
export interface DonePreNoteRow extends PreNoteRow {
  enteredAt: string;
  completedAt: string | null;
  minutes: number | null;
}

export interface PreNotesReport {
  options: FilterOptions;
  kpis: { notes: number; totalAmount: number };
  /** quantas entraram em cada mês, pendentes ou não */
  months: PeriodValues[];
  /** as que já passaram pela pré-nota */
  done: { rows: DonePreNoteRow[]; total: number; truncated: boolean; totalAmount: number };
  notes: { rows: PreNoteRow[]; total: number; truncated: boolean };
}

export interface ProductivityStaff {
  names: string[];
  updatedAt: string | null;
  updatedBy: string | null;
  candidates: { name: string; patrimonies: number }[];
}

// ------------------------------------------------------------------ laboratório (Power BI "LAB - Produtividade Laboratório")

/** Um evento do laboratório — a linha da tabela de eventos, como vem do servidor. */
export interface LabDetailRow {
  occurredAt: string;
  day: string;
  eventType: string;
  entryReason: string | null;
  entryLab: string | null;
  baseLab: string | null;
  warehouse: string | null;
  discardReason: string | null;
  patrimonyId: number;
  patrimonyTag: string | null;
  serialNumber: string | null;
  productTitle: string | null;
  cycle: number;
  cycleEntryAt: string | null;
  labDays: number | null;
  packingNumber: string | null;
}

export interface LabPatrimonyRow {
  patrimonyTag: string | null;
  serialNumber: string | null;
  cycle: number;
  item: string | null;
}

export interface LabBacklogRow {
  patrimonyTag: string | null;
  serialNumber: string | null;
  item: string | null;
  currentLab: string | null;
  entryAt: string | null;
  openDays: number | null;
  over90: string | null;
}

export interface LabMovementsReport {
  options: Record<string, string[]>;
  kpis: { events: number; patrimonies: number; backlog: number };
  series: SeriesDefinition[];
  byDay: PeriodValues[];
  matrix: Matrix;
  byItem: { rows: KeyValue[]; total: number };
  /** sem limite de linhas nesta tela: tudo do recorte */
  patrimonies: LabPatrimonyRow[];
  backlog: {
    byItem: KeyValue[];
    over90: number;
    rows: LabBacklogRow[];
  };
  detail: LabDetailRow[];
}

// ------------------------------------------------------------------ insights e previsões

export type DemandPattern = 'REGULAR' | 'IRREGULAR' | 'INTERMITENTE' | 'ESPORADICO' | 'SEM_GIRO';
export type RiskLevel = 'RUPTURA' | 'ROMPE ANTES DA REPOSIÇÃO' | 'ABAIXO DO PONTO DE PEDIDO' | 'OK';
export type AbcClass = 'A' | 'B' | 'C';
export type XyzClass = 'X' | 'Y' | 'Z';

export interface SkuInsight {
  key: string;
  productCode: string;
  description: string;
  base: string;
  baseAcronym: string | null;
  kind: 'Produto' | 'Cabo' | 'Patrimônio';
  category: string | null;
  unitMeasure: string | null;
  pattern: DemandPattern;
  units: number;
  onOrder: number;
  expectedDate: string | null;
  historyDailyRate: number;
  dailyRate: number;
  coverageDays: number | null;
  stockoutDate: string | null;
  leadTimeDays: number;
  leadTimeAssumed: boolean;
  safetyStock: number;
  reorderPoint: number;
  suggestedOrder: number;
  arrivesInTime: boolean | null;
  unitCost: number | null;
  stockValue: number | null;
  risk: RiskLevel;
  abc: AbcClass | null;
  xyz: XyzClass | null;
  lastOutflow: string | null;
  daysWithoutOutflow: number | null;
  next30: number;
  next90: number;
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
  link?: string;
}

export interface MonthPoint {
  month: string;
  value: number;
}

export interface ForecastPoint extends MonthPoint {
  low: number;
  high: number;
}

export interface MonthlySeries {
  key: 'value' | 'patrimonies' | 'cables';
  label: string;
  unit: string;
  history: MonthPoint[];
  forecast: ForecastPoint[];
  accuracy: { wape: number | null; naiveWape: number | null; bias: number | null; months: number };
  seasonal: boolean;
  nextYear: { year: number; value: number; low: number; high: number } | null;
  currentYearToDate: { year: number; value: number } | null;
  currentMonth: { month: string; toDate: number; elapsedShare: number };
}

export interface InsightsReport {
  today: string;
  options: Record<string, string[]>;
  parameters: { serviceLevel: string; defaultLeadTimeDays: number; reviewDays: number; stagnantDays: number; weeks: number; demandSince: string | null };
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
  lab: { backlog: number; over90: number; entriesPerWeek: number; exitsPerWeek: number; projection: { week: string; value: number }[]; weeksToClear: number | null };
}

// ------------------------------------------------------------------ configurações: acesso por tela e IA

export interface ScreenCatalogItem {
  id: string;
  label: string;
  group: string;
  management?: boolean;
}

export interface ScreenRuleView {
  id: string;
  mode: 'all' | 'list';
  emails: string[];
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface ScreenAccessState {
  catalog: ScreenCatalogItem[];
  screens: ScreenRuleView[];
  people: { email: string; name: string; role: UserRole; managementAccess: boolean }[];
}

export type AiProviderType = 'anthropic' | 'openai' | 'gemini';

export interface AiConfigView {
  configured: boolean;
  provider: AiProviderType | null;
  model: string | null;
  baseUrl: string | null;
  maskedKey: string | null;
  unreadableKey: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
  storageMissing: boolean;
  secretMissing: boolean;
  secretFromEnv: boolean;
  providers: { id: AiProviderType; label: string; suggestedModel: string }[];
}

export interface AiAnalysis {
  text: string;
  provider: string;
  model: string;
  ms: number;
}
