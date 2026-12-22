import type { NextFunction, Request, Response } from 'express';
import { appConfig } from '../../config/env.config.js';
import type { UserRole } from '../../modules/users/user.entity.js';
import { touchUser } from '../../modules/users/user.service.js';
import { allowedScreens } from '../../modules/access/screen-access.service.js';
import { SCREEN_IDS, type ScreenId } from '../../modules/access/screens.js';
import { AppException } from '../errors/app.exception.js';
import { verifyFirebaseIdToken } from './firebase-token.verifier.js';
import { hubbiIdentity } from './hubbi-panel.js';

export type { UserRole } from '../../modules/users/user.entity.js';

/** Ordem dos papéis (ver `modules/users/user.entity.ts`): Padrão < Edição < Admin. */
const RANK: Record<UserRole, number> = { VIEWER: 0, EDITOR: 1, ADMIN: 2 };

export interface AuthenticatedUser {
  email: string;
  name: string;
  picture: string | null;
  role: UserRole;
  /** vê a seção Gerencial (admin sempre vê) */
  managementAccess: boolean;
  /** telas que a pessoa vê (Configurações · Acesso por tela); admin vê todas */
  screens: ScreenId[];
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthenticatedUser;
  }
}

const FORBIDDEN_MESSAGE: Record<UserRole, string> = {
  ADMIN: 'Ação restrita a administradores.',
  EDITOR: 'Você não tem permissão para alterar o cadastro. Peça a permissão de Edição a um administrador.',
  VIEWER: 'Acesso negado.',
};

const MANAGEMENT_FORBIDDEN_MESSAGE = 'A seção Gerencial é restrita. Peça o acesso a um administrador.';

type SignedIn = { email: string; name: string; picture: string | null };

/** Painel do HUBBI: a pessoa vem no cabeçalho, e só vale com a chave combinada (`hubbi-panel.ts`). */
function signedInByHubbi(req: Request): SignedIn {
  const identity = hubbiIdentity(req.headers);
  if (!identity) throw new AppException(401, 'AUTH_HUBBI_REQUIRED', 'Abra o painel pelo HUBBI (Meus dashboards).');
  return identity;
}

/** Endereço próprio: ID token do Firebase em `Authorization: Bearer`. */
async function signedInByFirebase(req: Request): Promise<SignedIn> {
  const match = /^Bearer ([A-Za-z0-9._~+/=-]{20,4096})$/.exec(req.headers.authorization ?? '');
  if (!match?.[1]) throw new AppException(401, 'AUTH_TOKEN_MISSING', 'Faça login para acessar o dashboard.');
  const signedIn = await verifyFirebaseIdToken(match[1], appConfig.auth.firebase.projectId);
  if (!signedIn) throw new AppException(401, 'AUTH_TOKEN_EXPIRED', 'Sessão expirada. Entre novamente.');
  return signedIn;
}

/**
 * Autenticação de toda rota de dados; com `role`, também a autorização; com
 * `management`, só quem tem acesso à seção Gerencial.
 *
 * O papel vem do cadastro de usuários (tela de Administração), e cada
 * requisição atualiza o "visto por último" de quem a fez.
 *
 * Quem é a pessoa: no painel do HUBBI (PANEL_KEY), o e-mail que o HUBBI manda
 * com a chave; no endereço próprio, o ID token do Firebase.
 *
 * Com o login desligado (AUTH_ENABLED=false, só para rodar local) entra um
 * usuário fictício, que não vai para o cadastro. Em produção o servidor se
 * recusa a subir assim — ver `main.ts`.
 */
export function requireAuth(options: { role?: UserRole; management?: boolean } = {}) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (appConfig.auth.mode === 'off') {
        req.user = { email: 'dev@local', name: 'Modo sem autenticação', picture: null, role: 'ADMIN', managementAccess: true, screens: [...SCREEN_IDS] };
        next();
        return;
      }

      const signedIn = appConfig.auth.mode === 'hubbi' ? signedInByHubbi(req) : await signedInByFirebase(req);

      // nunca vazio (ver env.config.ts): a trava de domínio vale também para quem vem pelo HUBBI
      const domain = appConfig.auth.allowedDomain;
      if (!signedIn.email.endsWith(`@${domain}`)) {
        throw new AppException(403, 'AUTH_DOMAIN_NOT_ALLOWED', `Acesso restrito a contas @${domain}.`);
      }

      const access = touchUser(signedIn);
      req.user = { ...signedIn, ...access, screens: allowedScreens({ email: signedIn.email, role: access.role }) };
      if (options.role && RANK[req.user.role] < RANK[options.role]) {
        throw new AppException(403, 'AUTH_FORBIDDEN', FORBIDDEN_MESSAGE[options.role]);
      }
      if (options.management && !req.user.managementAccess) {
        throw new AppException(403, 'AUTH_MANAGEMENT_FORBIDDEN', MANAGEMENT_FORBIDDEN_MESSAGE);
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
