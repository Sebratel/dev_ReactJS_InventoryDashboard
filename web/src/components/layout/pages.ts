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
}

export const COVER_PATH = '/capa';
export const SETTINGS_PATH = '/configuracoes/controle-estoque';
/** Tela só de administradores. */
export const ADMIN_PATH = '/administracao';

export const FIELD_EQUIPMENT_PATHS = {
  summary: '/controle/equipamentos-campo',
  daily: '/controle/equipamentos-campo/dia-a-dia',
  packings: '/controle/equipamentos-campo/romaneios',
} as const;

const FIELD_EQUIPMENT_SOURCES = ['newFieldEquipment', 'usedFieldEquipment'];
const PATRIMONY_STATUS_SOURCES = ['patrimonyStatuses', 'senior'];

export const PAGES: PageDefinition[] = [
  { path: COVER_PATH, label: 'Capa', title: 'Capa' },
  {
    path: '/patrimonios/alerta-estoque',
    label: 'Patrimônios',
    title: 'Alerta de estoque · Patrimônios',
    sources: ['stockBalances', 'purchaseRequests', 'stockControl', 'pendingPatrimonies', 'patrimonyPackingNotes'],
  },
  {
    path: '/produtos/alerta-estoque',
    label: 'Produtos & Cabos',
    title: 'Alerta de estoque · Produtos & Cabos',
    sources: ['stockBalances', 'purchaseRequests', 'stockControl'],
  },
  { path: '/patrimonios/status', label: 'Status dos patrimônios', title: 'Status dos patrimônios', sources: PATRIMONY_STATUS_SOURCES },
  { path: '/patrimonios/romaneio', label: 'Patrimônios', title: 'Romaneio · Patrimônios', sources: ['patrimonyPackings', 'users'] },
  { path: '/produtos/romaneio', label: 'Produtos & Cabos', title: 'Romaneio · Produtos & Cabos', sources: ['productPackings', 'users'] },
  { path: '/patrimonios/alocacao', label: 'Patrimônios', title: 'Alocação · Patrimônios', sources: ['patrimonyAllocations'] },
  { path: '/produtos/alocacao', label: 'Produtos & Cabos', title: 'Alocação · Produtos & Cabos', sources: ['productAllocations', 'users', 'stockControl'] },
  { path: '/patrimonios/em-carga', label: 'Patrimônios', title: 'Em carga · Patrimônios', sources: ['chargedPatrimonies', 'users'] },
  { path: '/produtos/em-carga', label: 'Produtos & Cabos', title: 'Em carga · Produtos & Cabos', sources: ['chargedProducts', 'users'] },
  {
    path: '/compras/lancamento-e-saldos',
    label: 'Compras',
    title: 'Compras · lançamento e saldos',
    sources: ['itemBalances', 'purchaseOrders'],
    live: true,
  },
  { path: FIELD_EQUIPMENT_PATHS.summary, label: 'Resumo', title: 'Equipamentos para campo · resumo', sources: FIELD_EQUIPMENT_SOURCES },
  { path: FIELD_EQUIPMENT_PATHS.daily, label: 'Dia a dia', title: 'Equipamentos para campo · dia a dia', sources: FIELD_EQUIPMENT_SOURCES },
  { path: FIELD_EQUIPMENT_PATHS.packings, label: 'Romaneios', title: 'Equipamentos para campo · romaneios', sources: FIELD_EQUIPMENT_SOURCES },
  { path: '/laboratorio/entrada-saida', label: 'Laboratório', title: 'Laboratório · entrada e saída', sources: ['labEvents', 'labBacklog'] },
  { path: '/gerencial/objetos-criados', label: 'Objetos criados', title: 'Gerencial · objetos criados', sources: ['createdObjects'], management: true },
  { path: '/gerencial/consumo-flat', label: 'Consumo de flat', title: 'Gerencial · consumo de flat (metros)', sources: ['flatConsumption'], management: true },
  { path: '/gerencial/movimentacoes-zte', label: 'Movimentações ZTE', title: 'Gerencial · movimentações ZTE', sources: ['zteDispatches', 'zteReturns'], management: true },
  { path: '/gerencial/zte-usados', label: 'ZTE usados', title: 'Gerencial · ZTE usados por origem', sources: ['zteReturns'], management: true },
  { path: '/gerencial/equipamentos-obsoletos', label: 'Equip. obsoletos', title: 'Gerencial · equipamentos obsoletos', sources: ['obsoleteEquipment'], management: true },
  { path: '/gerencial/produtividade-almox', label: 'Produtividade almox', title: 'Gerencial · produtividade do almoxarifado', sources: ['packingProductivity'], management: true },
  { path: SETTINGS_PATH, label: 'Controle de estoque', title: 'Configuração · controle de estoque', sources: ['stockControl', 'stockBalances'] },
  { path: ADMIN_PATH, label: 'Administração', title: 'Administração · usuários, permissões e log' },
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
    ],
  },
];

export const tabOf = (pathname: string): NavTab | undefined => NAV_TABS.find((t) => t.paths.includes(pathname));

/**
 * Para onde a aba leva: a tela "irmã" da que está aberta, quando existe
 * (em Romaneio · Produtos, a aba Alocação abre Alocação · Produtos); senão, a
 * primeira tela da aba.
 */
export function tabTarget(tab: NavTab, pathname: string): string {
  const current = tabOf(pathname);
  const label = PAGE_BY_PATH.get(pathname)?.label;
  if (current && current !== tab && label) {
    const sibling = tab.paths.find((p) => PAGE_BY_PATH.get(p)?.label === label);
    if (sibling) return sibling;
  }
  return tab.paths[0] ?? COVER_PATH;
}
