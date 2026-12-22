/**
 * Onde a tela está publicada.
 *
 * No endereço próprio o Estoque mora na raiz ("/"). Dentro do HUBBI ele é um
 * painel em /painel/<slug>/ de bi.sebratel.net.br, e o HUBBI tira esse prefixo
 * antes de encaminhar o pedido. Rotas, chamadas da API e imagens precisam
 * carregar o prefixo, senão saem do painel e caem nas telas do próprio HUBBI.
 *
 * Os arquivos do build (JS e CSS) não dependem disto: o Vite os gera com
 * endereço relativo (`base: './'`) e o servidor põe no index.html o `<base>`
 * do lugar certo (ver `server/src/common/auth/hubbi-panel.ts`).
 */

const PANEL = /^\/painel\/[a-z0-9][a-z0-9-]{0,39}(?=\/|$)/;

/** "" no endereço próprio; "/painel/materiais" dentro do HUBBI. */
export function panelPrefixOf(pathname: string): string {
  return PANEL.exec(pathname)?.[0] ?? '';
}

export const PANEL_PREFIX = typeof window === 'undefined' ? '' : panelPrefixOf(window.location.pathname);

/** Arquivo da pasta public/ no endereço certo ("logo.png" -> "/painel/materiais/logo.png"). */
export function publicAsset(name: string): string {
  return `${PANEL_PREFIX}/${name.replace(/^\/+/, '')}`;
}
