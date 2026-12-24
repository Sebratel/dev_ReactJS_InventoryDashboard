/**
 * As telas do painel e a navegação.
 *
 * Navegação no padrão dos dashboards Sebratel: UMA linha de abas no topo, a
 * Capa primeiro, um assunto por aba. Quando o assunto tem mais de uma tela
 * (patrimônios e produtos & cabos, as visões de Equipamentos para campo, as
 * telas do Gerencial), quem troca entre elas é o seletor no começo da barra de
 * filtros (`ScreenSwitch`) — nada de segunda linha de abas nem de menu
 * escondido.
 *
 * `sources` são as fontes de dados da tela (chaves de /data-sources), para o
 * topo dizer quando o dado DAQUELA tela foi lido.
 */
export interface PageDefinition {
  path: string;
  label: string;
  /** título no topo */
  title: string;
  sources?: string[];
  /** dado lido a cada minuto (não de hora em hora) */
  live?: boolean;
  /** seção Gerencial: só existe para quem tem acesso */
  management?: boolean;
  /**
   * id da tela no controle de acesso (Configurações · Acesso por tela) — o
   * mesmo de `server/src/modules/access/screens.ts`. Sem id = tela de todos
   * (capa) ou decidida pelo papel (Configurações).
   */
  screen?: string;
}

export const COVER_PATH = '/capa';
export const SETTINGS_PATH = '/configuracoes/controle-estoque';
/** Configurações: administradores; quem vê a Produtividade almox entra só na aba da lista dela. */
export const ADMIN_PATH = '/administracao';
export const PRODUCTIVITY_PATH = '/gerencial/produtividade-almox';
export const INSIGHTS_PATHS = {
  overview: '/insights',
  replenishment: '/insights/reposicao',
  stagnant: '/insights/parado-e-curva-abc',
  field: '/insights/campo-e-laboratorio',
} as const;
const INSIGHTS_SOURCES = ['stockBalances', 'purchaseRequests', 'stockControl', 'productPackings', 'patrimonyPackings', 'purchaseOrders'];

export const FIELD_EQUIPMENT_PATHS = {
  summary: '/controle/equipamentos-campo',
  daily: '/controle/equipamentos-campo/dia-a-dia',
  packings: '/controle/equipamentos-campo/romaneios',
} as const;

const FIELD_EQUIPMENT_SOURCES = ['newFieldEquipment', 'usedFieldEquipment'];
const PATRIMONY_STATUS_SOURCES = ['patrimonyStatuses', 'senior'];

export const PAGES: PageDefinition[] = [
  { path: COVER_PATH, label: 'Capa', title: 'Capa' },
  { screen: 'insights', path: INSIGHTS_PATHS.overview, label: 'Visão geral', title: 'Insights e previsões · visão geral', sources: INSIGHTS_SOURCES },
  { screen: 'insights', path: INSIGHTS_PATHS.replenishment, label: 'Reposição', title: 'Insights e previsões · o que vai faltar e quanto comprar', sources: INSIGHTS_SOURCES },
  { screen: 'insights', path: INSIGHTS_PATHS.stagnant, label: 'Parado e curva ABC', title: 'Insights e previsões · estoque parado e curva ABC', sources: INSIGHTS_SOURCES },
  {
    screen: 'insights',
    path: INSIGHTS_PATHS.field,
    label: 'Campo e laboratório',
    title: 'Insights e previsões · equipamentos para campo e laboratório',
    sources: ['newFieldEquipment', 'usedFieldEquipment', 'labEvents', 'labBacklog'],
  },
  {
    screen: 'alerta-patrimonios', path: '/patrimonios/alerta-estoque',
    label: 'Patrimônios',
    title: 'Alerta de estoque · Patrimônios',
    sources: ['stockBalances', 'purchaseRequests', 'stockControl', 'pendingPatrimonies', 'patrimonyPackingNotes'],
  },
  {
    screen: 'alerta-produtos', path: '/produtos/alerta-estoque',
    label: 'Produtos & Cabos',
    title: 'Alerta de estoque · Produtos & Cabos',
    sources: ['stockBalances', 'purchaseRequests', 'stockControl'],
  },
  { screen: 'status-patrimonios', path: '/patrimonios/status', label: 'Status dos patrimônios', title: 'Status dos patrimônios', sources: PATRIMONY_STATUS_SOURCES },
  { screen: 'romaneio-patrimonios', path: '/patrimonios/romaneio', label: 'Patrimônios', title: 'Romaneio · Patrimônios', sources: ['patrimonyPackings', 'users'] },
  { screen: 'romaneio-produtos', path: '/produtos/romaneio', label: 'Produtos & Cabos', title: 'Romaneio · Produtos & Cabos', sources: ['productPackings', 'users'] },
  { screen: 'alocacao-patrimonios', path: '/patrimonios/alocacao', label: 'Patrimônios', title: 'Alocação · Patrimônios', sources: ['patrimonyAllocations'] },
  { screen: 'alocacao-produtos', path: '/produtos/alocacao', label: 'Produtos & Cabos', title: 'Alocação · Produtos & Cabos', sources: ['productAllocations', 'users', 'stockControl'] },
  { screen: 'carga-patrimonios', path: '/patrimonios/em-carga', label: 'Patrimônios', title: 'Em carga · Patrimônios', sources: ['chargedPatrimonies', 'users'] },
  { screen: 'carga-produtos', path: '/produtos/em-carga', label: 'Produtos & Cabos', title: 'Em carga · Produtos & Cabos', sources: ['chargedProducts', 'users'] },
  {
    screen: 'compras', path: '/compras/lancamento-e-saldos',
    label: 'Compras',
    title: 'Compras · lançamento e saldos',
    sources: ['itemBalances', 'purchaseOrders'],
    live: true,
  },
  { screen: 'equipamentos-campo', path: FIELD_EQUIPMENT_PATHS.summary, label: 'Resumo', title: 'Equipamentos para campo · resumo', sources: FIELD_EQUIPMENT_SOURCES },
  { screen: 'equipamentos-campo', path: FIELD_EQUIPMENT_PATHS.daily, label: 'Dia a dia', title: 'Equipamentos para campo · dia a dia', sources: FIELD_EQUIPMENT_SOURCES },
  { screen: 'equipamentos-campo', path: FIELD_EQUIPMENT_PATHS.packings, label: 'Romaneios', title: 'Equipamentos para campo · romaneios', sources: FIELD_EQUIPMENT_SOURCES },
  { screen: 'laboratorio', path: '/laboratorio/entrada-saida', label: 'Laboratório', title: 'Laboratório · entrada e saída', sources: ['labEvents', 'labBacklog'] },
  { screen: 'gerencial-objetos', path: '/gerencial/objetos-criados', label: 'Objetos criados', title: 'Gerencial · objetos criados', sources: ['createdObjects'], management: true },
  { screen: 'gerencial-flat', path: '/gerencial/consumo-flat', label: 'Consumo de flat', title: 'Gerencial · consumo de flat (metros)', sources: ['flatConsumption'], management: true },
  { screen: 'gerencial-zte', path: '/gerencial/movimentacoes-zte', label: 'Movimentações ZTE', title: 'Gerencial · movimentações ZTE', sources: ['zteDispatches', 'zteReturns'], management: true },
  { screen: 'gerencial-zte-usados', path: '/gerencial/zte-usados', label: 'ZTE usados', title: 'Gerencial · ZTE usados por origem', sources: ['zteReturns'], management: true },
  { screen: 'gerencial-obsoletos', path: '/gerencial/equipamentos-obsoletos', label: 'Equip. obsoletos', title: 'Gerencial · equipamentos obsoletos', sources: ['obsoleteEquipment'], management: true },
  { screen: 'gerencial-produtividade', path: '/gerencial/produtividade-almox', label: 'Produtividade almox', title: 'Gerencial · produtividade do almoxarifado', sources: ['packingProductivity'], management: true },
  { screen: 'gerencial-pre-nota', path: '/gerencial/pre-nota', label: 'Pré-nota', title: 'Gerencial · pré-nota', sources: ['preNotes', 'preNoteHistory'], management: true, live: true },
  { screen: 'controle-estoque', path: SETTINGS_PATH, label: 'Controle de estoque', title: 'Configuração · controle de estoque', sources: ['stockControl', 'stockBalances'] },
  { path: ADMIN_PATH, label: 'Configurações', title: 'Configurações' },
];

export const PAGE_BY_PATH = new Map(PAGES.map((p) => [p.path, p]));

/** Uma aba do topo: um assunto. Com mais de uma tela, o seletor da barra de filtros troca entre elas. */
export interface NavTab {
  key: string;
  label: string;
  paths: readonly string[];
  /** só para quem tem a seção Gerencial */
  management?: boolean;
  /** visões da MESMA consulta: trocar de tela leva os filtros junto */
  shareFilters?: boolean;
}

export const NAV_TABS: readonly NavTab[] = [
  { key: 'capa', label: 'Capa', paths: [COVER_PATH] },
  {
    key: 'insights',
    label: 'Insights e previsões',
    paths: [INSIGHTS_PATHS.overview, INSIGHTS_PATHS.replenishment, INSIGHTS_PATHS.stagnant, INSIGHTS_PATHS.field],
    shareFilters: true,
  },
  { key: 'alerta', label: 'Alerta de estoque', paths: ['/patrimonios/alerta-estoque', '/produtos/alerta-estoque'] },
  { key: 'status', label: 'Status dos patrimônios', paths: ['/patrimonios/status'] },
  { key: 'romaneio', label: 'Romaneio', paths: ['/patrimonios/romaneio', '/produtos/romaneio'] },
  { key: 'alocacao', label: 'Alocação', paths: ['/patrimonios/alocacao', '/produtos/alocacao'] },
  { key: 'carga', label: 'Em carga', paths: ['/patrimonios/em-carga', '/produtos/em-carga'] },
  { key: 'compras', label: 'Compras', paths: ['/compras/lancamento-e-saldos'] },
  {
    key: 'campo',
    label: 'Equipamentos para campo',
    paths: [FIELD_EQUIPMENT_PATHS.summary, FIELD_EQUIPMENT_PATHS.daily, FIELD_EQUIPMENT_PATHS.packings],
    shareFilters: true,
  },
  { key: 'laboratorio', label: 'Laboratório', paths: ['/laboratorio/entrada-saida'] },
  {
    key: 'gerencial',
    label: 'Gerencial',
    management: true,
    paths: [
      '/gerencial/objetos-criados', '/gerencial/consumo-flat', '/gerencial/movimentacoes-zte',
      '/gerencial/zte-usados', '/gerencial/equipamentos-obsoletos', '/gerencial/produtividade-almox',
      '/gerencial/pre-nota',
    ],
  },
];

/**
 * O botão "Controle de estoque" (à direita das abas) só aparece onde ele é usado:
 * em Alerta de estoque e na própria tela. Quem tem o cadastro mas não vê nenhum
 * alerta fica com o botão em todas — senão não teria por onde chegar.
 */
export function showsStockSettings(pathname: string, canSee: (path: string) => boolean): boolean {
  if (!canSee(SETTINGS_PATH)) return false;
  const alerts = NAV_TABS.find((t) => t.key === 'alerta')?.paths ?? [];
  return pathname === SETTINGS_PATH || alerts.includes(pathname) || !alerts.some(canSee);
}

export const tabOf = (pathname: string): NavTab | undefined => NAV_TABS.find((t) => t.paths.includes(pathname));

/**
 * Para onde a aba leva: a tela "irmã" da que está aberta, quando existe
 * (em Romaneio · Produtos, a aba Alocação abre Alocação · Produtos); senão, a
 * primeira tela da aba.
 */
export function tabTarget(tab: NavTab, pathname: string, canSee: (path: string) => boolean = () => true): string {
  const paths = tab.paths.filter(canSee);
  const current = tabOf(pathname);
  const label = PAGE_BY_PATH.get(pathname)?.label;
  if (current && current !== tab && label) {
    const sibling = paths.find((p) => PAGE_BY_PATH.get(p)?.label === label);
    if (sibling) return sibling;
  }
  return paths[0] ?? COVER_PATH;
}

/**
 * A pessoa vê esta tela? Tela sem id de acesso é de todos (capa) ou decidida
 * pelo papel (Configurações); as do Gerencial exigem também o acesso ao
 * Gerencial. Quem decide de verdade é o servidor — isto só esconde o que ele
 * recusaria.
 */
export function canSeePage(path: string, access: { screens: readonly string[] | undefined; hasManagement: boolean }): boolean {
  const page = PAGE_BY_PATH.get(path);
  if (!page) return true;
  if (page.management && !access.hasManagement) return false;
  if (!page.screen) return true;
  // servidor antigo (sem a lista): tudo liberado, como era
  return !access.screens || access.screens.includes(page.screen);
}
