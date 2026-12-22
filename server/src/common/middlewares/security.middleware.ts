import type { Request, RequestHandler } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import type { AuthMode } from '../../config/env.config.js';
import { hubbiIdentity } from '../auth/hubbi-panel.js';
import { sendError } from '../http/api-response.js';

/**
 * Cabeçalhos de segurança da SPA e da API.
 *
 * A CSP libera só o que o login pelo Firebase Authentication precisa:
 *   - `apis.google.com`: o SDK carrega dali o script que monta o popup do Google;
 *   - o `authDomain` do Firebase (`<projeto>.firebaseapp.com`): o iframe que
 *     recebe o resultado do popup;
 *   - `identitytoolkit` e `securetoken`: troca do login por ID token e renovação dele;
 *   - foto do perfil em `*.googleusercontent.com`.
 * `same-origin-allow-popups` no COOP é obrigatório: o login abre um popup que
 * conversa com a janela de origem — com o `same-origin` padrão do helmet ele
 * simplesmente não volta.
 */
export function securityHeaders(mode: AuthMode, firebaseAuthDomain: string): RequestHandler {
  if (mode === 'hubbi') return hubbiSecurityHeaders();
  const authOrigin = firebaseAuthDomain ? [`https://${firebaseAuthDomain}`] : [];
  return helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        'default-src': ["'self'"],
        'script-src': ["'self'", 'https://apis.google.com'],
        'style-src': ["'self'", "'unsafe-inline'"],
        'img-src': ["'self'", 'data:', 'https://*.googleusercontent.com'],
        'connect-src': ["'self'", 'https://identitytoolkit.googleapis.com', 'https://securetoken.googleapis.com'],
        'frame-src': [...authOrigin, 'https://apis.google.com'],
        'font-src': ["'self'", 'data:'],
        'object-src': ["'none'"],
        'base-uri': ["'self'"],
        'form-action': ["'self'"],
        'frame-ancestors': ["'none'"],
      },
    },
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  });
}

/**
 * Painel do HUBBI: a tela abre num iframe do próprio HUBBI, na MESMA origem
 * (bi.sebratel.net.br/painel/<slug>/), então `frame-ancestors 'self'` basta e
 * nenhum outro site consegue embutir. Sem Firebase, a CSP não libera nada do
 * Google: só o próprio painel.
 */
function hubbiSecurityHeaders(): RequestHandler {
  return helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        'default-src': ["'self'"],
        'script-src': ["'self'"],
        'style-src': ["'self'", "'unsafe-inline'"],
        'img-src': ["'self'", 'data:'],
        'connect-src': ["'self'"],
        'frame-src': ["'none'"],
        'font-src': ["'self'", 'data:'],
        'object-src': ["'none'"],
        'base-uri': ["'self'"],
        'form-action': ["'self'"],
        'frame-ancestors': ["'self'"],
      },
    },
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  });
}

/**
 * Chave dos tetos: a pessoa, quando vem pelo HUBBI (todo mundo chega do mesmo
 * IP, o do HUBBI, e dividiria um teto só); o IP, no endereço próprio.
 */
const clientKey = (req: Request): string => {
  const who = hubbiIdentity(req.headers);
  return who ? `hubbi:${who.email}` : (req.ip ?? 'sem-ip');
};

/**
 * Teto geral por pessoa (ou IP). Um painel aberto faz poucas chamadas por minuto; um
 * recorte novo custa até ~0,5 s de CPU sobre 700 mil linhas, então o teto
 * também impede que um script de filtros aleatórios ocupe o processo.
 */
export const apiRateLimit = rateLimit({
  keyGenerator: clientKey,
  windowMs: 60_000,
  limit: 120,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, res) => sendError(res, 429, 'RATE_LIMIT_EXCEEDED', 'Muitas requisições. Aguarde um instante.'),
});

/** Exportação CSV percorre a tabela inteira: teto bem menor. */
export const exportRateLimit = rateLimit({
  keyGenerator: clientKey,
  windowMs: 60_000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, res) => sendError(res, 429, 'RATE_LIMIT_EXCEEDED', 'Muitas exportações seguidas. Aguarde um minuto.'),
});

/** Gravação no cadastro: uma pessoa editando faz poucas por minuto; script em loop esbarra aqui. */
export const writeRateLimit = rateLimit({
  keyGenerator: clientKey,
  windowMs: 60_000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, res) => sendError(res, 429, 'RATE_LIMIT_EXCEEDED', 'Muitas alterações seguidas. Aguarde um minuto.'),
});
