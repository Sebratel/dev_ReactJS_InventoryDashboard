/**
 * Configuração do front. Nada aqui é segredo: tudo que vai para o bundle é
 * público. O ID do cliente Google vem do servidor (/auth/config), e não de
 * variável VITE_, para existir um lugar só onde ele é configurado.
 */
import { PANEL_PREFIX } from './utils/panelPath';

/** Com o prefixo do painel dentro do HUBBI ("/painel/materiais/api/v1"); "/api/v1" no endereço próprio. */
export const API_BASE_URL = `${PANEL_PREFIX}/api/v1`;

/** Releitura automática das telas: o servidor recarrega as fontes de hora em hora. */
export const AUTO_REFRESH_MS = 5 * 60_000;

/**
 * Tela de Compras: o servidor relê as fontes a cada minuto. A tela confere a
 * cada 15 s a versão do dado (`/data-sources`, resposta pequena) e só baixa as
 * tabelas quando ela muda — o dado novo aparece até 15 s depois da leitura.
 */
export const LIVE_STATUS_POLL_MS = 15_000;

/** Impressão da nota de entrada no Voalle (ERP); o final é o id da nota. Pede o login do ERP. */
export const invoicePrintUrl = (invoiceId: number): string => (
  `https://erp.sebratel.net.br/invoice_entry_documents/entry_document_print/${invoiceId}`
);

/** Impressão do pedido de compra no Voalle (ERP); o final é o nº do pedido. Pede o login do ERP. */
export const purchaseOrderPrintUrl = (orderNumber: number): string => (
  `https://erp.sebratel.net.br/materials/product_acquisition_requests/product_acquisition_print/${orderNumber}`
);

export const SUPPORT_EMAIL = 'intel@sebratel.com.br';
