/**
 * O catálogo de telas do painel, para o controle de acesso por tela. O front
 * tem a mesma lista (`web/src/components/layout/pages.ts`, campo `screen`): o
 * id é o contrato entre os dois.
 *
 * `reports` são as rotas de dados que a tela usa. A autorização é aplicada
 * NAS ROTAS, não só no menu: esconder a aba sem fechar o endpoint não esconde
 * nada de quem souber o endereço.
 */
export interface ScreenDefinition {
  id: string;
  label: string;
  group: string;
  /** seção Gerencial: além da tela, exige o acesso ao Gerencial */
  management?: boolean;
}

export const SCREENS = [
  { id: 'insights', label: 'Insights e previsões', group: 'Insights' },
  { id: 'alerta-patrimonios', label: 'Alerta de estoque · Patrimônios', group: 'Alerta de estoque' },
  { id: 'alerta-produtos', label: 'Alerta de estoque · Produtos & Cabos', group: 'Alerta de estoque' },
  { id: 'status-patrimonios', label: 'Status dos patrimônios', group: 'Status dos patrimônios' },
  { id: 'romaneio-patrimonios', label: 'Romaneio · Patrimônios', group: 'Romaneio' },
  { id: 'romaneio-produtos', label: 'Romaneio · Produtos & Cabos', group: 'Romaneio' },
  { id: 'alocacao-patrimonios', label: 'Alocação · Patrimônios', group: 'Alocação' },
  { id: 'alocacao-produtos', label: 'Alocação · Produtos & Cabos', group: 'Alocação' },
  { id: 'carga-patrimonios', label: 'Em carga · Patrimônios', group: 'Em carga' },
  { id: 'carga-produtos', label: 'Em carga · Produtos & Cabos', group: 'Em carga' },
  { id: 'compras', label: 'Compras · lançamento e saldos', group: 'Compras' },
  { id: 'equipamentos-campo', label: 'Equipamentos para campo', group: 'Equipamentos para campo' },
  { id: 'laboratorio', label: 'Laboratório · entrada e saída', group: 'Laboratório' },
  { id: 'gerencial-objetos', label: 'Gerencial · objetos criados', group: 'Gerencial', management: true },
  { id: 'gerencial-flat', label: 'Gerencial · consumo de flat', group: 'Gerencial', management: true },
  { id: 'gerencial-zte', label: 'Gerencial · movimentações ZTE', group: 'Gerencial', management: true },
  { id: 'gerencial-zte-usados', label: 'Gerencial · ZTE usados', group: 'Gerencial', management: true },
  { id: 'gerencial-obsoletos', label: 'Gerencial · equipamentos obsoletos', group: 'Gerencial', management: true },
  { id: 'gerencial-produtividade', label: 'Gerencial · produtividade almox', group: 'Gerencial', management: true },
  { id: 'gerencial-pre-nota', label: 'Gerencial · pré-nota', group: 'Gerencial', management: true },
  { id: 'controle-estoque', label: 'Configuração · controle de estoque', group: 'Configuração' },
] as const satisfies readonly ScreenDefinition[];

export type ScreenId = (typeof SCREENS)[number]['id'];

export const SCREEN_IDS: readonly ScreenId[] = SCREENS.map((s) => s.id);
export const isScreenId = (value: string): value is ScreenId => (SCREEN_IDS as readonly string[]).includes(value);

/**
 * Rota de dados -> telas que a usam (basta ter UMA delas). O status dos
 * patrimônios lê a mesma rota do alerta de patrimônios.
 */
export const REPORT_SCREENS: Record<string, readonly ScreenId[]> = {
  'product-stock-alerts': ['alerta-produtos'],
  'patrimony-stock-alerts': ['alerta-patrimonios', 'status-patrimonios'],
  'patrimony-packing-lists': ['romaneio-patrimonios'],
  'product-packing-lists': ['romaneio-produtos'],
  'patrimony-allocations': ['alocacao-patrimonios'],
  'product-allocations': ['alocacao-produtos'],
  'charged-patrimonies': ['carga-patrimonios'],
  'charged-products': ['carga-produtos'],
  'purchase-orders': ['compras'],
  'field-equipment': ['equipamentos-campo'],
  'lab-movements': ['laboratorio'],
  'created-objects': ['gerencial-objetos'],
  'flat-consumption': ['gerencial-flat'],
  'zte-movements': ['gerencial-zte'],
  'zte-used': ['gerencial-zte-usados'],
  'obsolete-equipment': ['gerencial-obsoletos'],
  'warehouse-productivity': ['gerencial-produtividade'],
  'pre-notes': ['gerencial-pre-nota'],
  insights: ['insights'],
};
