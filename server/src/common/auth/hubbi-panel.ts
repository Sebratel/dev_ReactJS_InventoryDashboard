import { createHash, timingSafeEqual } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';
import type { RequestHandler } from 'express';
import { appConfig } from '../../config/env.config.js';
import { sendError } from '../http/api-response.js';

/**
 * Entrada pelo HUBBI (painel remoto em bi.sebratel.net.br/painel/<slug>/).
 *
 * Com `PANEL_KEY` preenchida, o Estoque não tem porta para fora (a stack publica
 * só em 172.17.0.1) e só atende quem chega pelo HUBBI. O HUBBI confere quem
 * tem acesso ao cartão e encaminha cada pedido com:
 *   X-Hubbi-Panel-Key    a chave combinada (PANEL_KEY aqui; <SLUG>_PANEL_KEY na stack do HUBBI)
 *   X-Hubbi-User-Email   quem está vendo
 *   X-Forwarded-Prefix   onde o painel está (/painel/<slug>), já tirado do caminho
 *
 * O HUBBI tira `Authorization`, `Cookie` e `Set-Cookie` no caminho, então o
 * login do Firebase não atravessa: a identidade vem destes cabeçalhos a cada
 * pedido, e o papel (Padrão, Edição, Admin) continua vindo do cadastro de
 * usuários deste painel. O e-mail só vale com a chave certa: sem ela qualquer
 * um que alcançasse a porta poderia se dizer quem quisesse.
 *
 * Mesmo desenho da Agenda do Dia e do VDS (`acessoHubbi.mjs`, `chaveHubbi.mjs`).
 */

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}$/;
const PREFIX = /^\/painel\/[a-z0-9][a-z0-9-]{0,39}$/;
/** Health fica aberto: o healthcheck do contêiner chama 127.0.0.1 sem a chave. */
const OPEN_PATHS = /^\/api\/v1\/health(?:\/|$)/;

const digest = (value: string): Buffer => createHash('sha256').update(value).digest();

/** O pedido trouxe a chave do painel? (compara sem vazar pelo tempo quantos caracteres batem) */
export function panelKeyMatches(headers: IncomingHttpHeaders, expected: string = appConfig.auth.panelKey): boolean {
  if (!expected) return false;
  const received = headers['x-hubbi-panel-key'];
  if (typeof received !== 'string' || !received) return false;
  return timingSafeEqual(digest(received), digest(expected));
}

export interface HubbiIdentity {
  email: string;
  name: string;
  picture: null;
}

/** Quem o HUBBI diz que está vendo, ou `null` (sem chave configurada, chave errada ou e-mail inválido). */
export function hubbiIdentity(headers: IncomingHttpHeaders, expected: string = appConfig.auth.panelKey): HubbiIdentity | null {
  if (!panelKeyMatches(headers, expected)) return null;
  const raw = headers['x-hubbi-user-email'];
  const email = (typeof raw === 'string' ? raw : '').trim().toLowerCase();
  if (!EMAIL.test(email)) return null;
  return { email, name: email.split('@')[0] ?? email, picture: null };
}

/**
 * Caminho onde o HUBBI publica o painel ("/painel/materiais"), ou "" fora dele.
 * Só vale com a chave certa e no formato do HUBBI: o valor vai para o `<base>`
 * do index.html, então nada que venha de fora sem a chave entra ali.
 */
export function panelPrefix(headers: IncomingHttpHeaders, expected: string = appConfig.auth.panelKey): string {
  if (!panelKeyMatches(headers, expected)) return '';
  const raw = headers['x-forwarded-prefix'];
  const prefix = (typeof raw === 'string' ? raw : '').trim().replace(/\/+$/, '');
  return PREFIX.test(prefix) ? prefix : '';
}

/**
 * Trava do painel: com `PANEL_KEY` configurada, pedido sem a chave idêntica é
 * recusado (403), inclusive a tela e os arquivos dela. Sem chave configurada
 * não faz nada (desenvolvimento e o modo com login próprio do Firebase).
 */
export function hubbiPanelGate(expected: string = appConfig.auth.panelKey): RequestHandler {
  return (req, res, next) => {
    if (!expected || OPEN_PATHS.test(req.path) || panelKeyMatches(req.headers, expected)) {
      next();
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    sendError(res, 403, 'AUTH_HUBBI_ONLY', 'Este painel abre só pelo HUBBI (bi.sebratel.net.br › Meus dashboards).');
  };
}

/** index.html com o `<base>` do lugar onde a tela está: os arquivos do build são relativos (`base: './'` no Vite). */
export function withBaseHref(html: string, prefix: string): string {
  return html.replace(/<head(\s[^>]*)?>/i, (head) => `${head}<base href="${prefix}/">`);
}
