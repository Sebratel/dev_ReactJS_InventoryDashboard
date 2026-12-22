import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AppException } from '../../common/errors/app.exception.js';
import { logger } from '../../common/helpers/logger.helper.js';
import { createJsonFileStore } from '../../common/storage/json-file.store.js';
import { recordAudit } from '../audit/audit.service.js';
import type { UserRole } from '../users/user.entity.js';
import { listUsers } from '../users/user.service.js';
import { REPORT_SCREENS, SCREEN_IDS, SCREENS, isScreenId, type ScreenId } from './screens.js';

/**
 * ACESSO POR TELA — quem vê cada tela. Mesmo modelo da Manutenção FTTX:
 *
 *   - cada tela é `all` (todo mundo que entra no painel) ou `list` (só os
 *     e-mails marcados);
 *   - tela sem registro = `all`: ligar o controle não escurece o painel de
 *     ninguém sem um administrador ter decidido isso;
 *   - administrador vê tudo, sempre (quem edita a matriz precisa ver o
 *     resultado da própria edição).
 *
 * Fica em `screen-access.json` no volume de dados, ao lado de `users.json`.
 * Arquivo ilegível NÃO tranca ninguém: vale "todos veem tudo" e o erro vai
 * para o log, alto — trancar o painel por um JSON quebrado seria transformar
 * um defeito de configuração em queda.
 */

export type ScreenMode = 'all' | 'list';

export interface ScreenRule {
  mode: ScreenMode;
  emails: string[];
  updatedAt?: string;
  updatedBy?: string;
}

const RuleSchema = z.object({
  mode: z.enum(['all', 'list']),
  emails: z.array(z.string()),
  updatedAt: z.string().optional(),
  updatedBy: z.string().optional(),
});

const store = createJsonFileStore<{ screens: Record<string, ScreenRule> }>({
  fileName: 'screen-access.json',
  schema: z.object({ screens: z.record(z.string(), RuleSchema) }),
  initial: () => ({ screens: {} }),
  label: 'screen-access',
  unreadableCode: 'SCREEN_ACCESS_UNREADABLE',
  unreadableMessage: 'O cadastro de acesso por tela não pôde ser lido.',
});

function readRules(): Record<string, ScreenRule> {
  try {
    return store.read().screens;
  } catch (err) {
    logger.error('screen-access', `cadastro ilegível — todas as telas liberadas até corrigir (${err instanceof Error ? err.message : String(err)})`);
    return {};
  }
}

/** As telas que a pessoa vê (sem contar a trava do Gerencial, que é à parte). */
export function allowedScreens(user: { email: string; role: UserRole }): ScreenId[] {
  if (user.role === 'ADMIN') return [...SCREEN_IDS];
  const rules = readRules();
  const email = user.email.toLowerCase();
  return SCREEN_IDS.filter((id) => {
    const rule = rules[id];
    return !rule || rule.mode === 'all' || rule.emails.includes(email);
  });
}

const SCREEN_FORBIDDEN = 'Você não tem acesso a esta tela. Peça a um administrador (Configurações · Acesso por tela).';

/**
 * Autorização por tela de uma rota de dados (vem DEPOIS do `requireAuth`).
 * `screens` são as telas que usam a rota: basta a pessoa ver uma delas.
 */
export function requireScreen(screens: readonly ScreenId[] | ((req: Request) => readonly ScreenId[] | undefined)) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const user = req.user;
    if (!user) {
      next(new AppException(401, 'AUTH_TOKEN_MISSING', 'Faça login para acessar o dashboard.'));
      return;
    }
    const needed = typeof screens === 'function' ? screens(req) : screens;
    // rota sem tela no catálogo: nada a decidir aqui
    if (!needed?.length) {
      next();
      return;
    }
    const allowed = new Set(user.screens);
    if (!needed.some((s) => allowed.has(s))) {
      next(new AppException(403, 'AUTH_SCREEN_FORBIDDEN', SCREEN_FORBIDDEN));
      return;
    }
    next();
  };
}

/** Atalho para as rotas de relatório: a tela sai do nome da rota (`REPORT_SCREENS`). */
export const requireReportScreen = (report: string) => requireScreen(REPORT_SCREENS[report] ?? []);

// ------------------------------------------------------------------ tela de Configurações

export interface ScreenAccessView {
  catalog: typeof SCREENS;
  screens: { id: ScreenId; mode: ScreenMode; emails: string[]; updatedAt: string | null; updatedBy: string | null }[];
  /** quem já entrou no painel e não é admin — as linhas da matriz */
  people: { email: string; name: string; role: UserRole; managementAccess: boolean }[];
}

export function getScreenAccess(): ScreenAccessView {
  const rules = readRules();
  return {
    catalog: SCREENS,
    screens: SCREEN_IDS.map((id) => ({
      id,
      mode: rules[id]?.mode ?? 'all',
      emails: [...(rules[id]?.emails ?? [])].sort(),
      updatedAt: rules[id]?.updatedAt ?? null,
      updatedBy: rules[id]?.updatedBy ?? null,
    })),
    people: listUsers()
      .filter((u) => u.role !== 'ADMIN')
      .map((u) => ({ email: u.email, name: u.name, role: u.role, managementAccess: u.managementAccess }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
  };
}

export const ScreenAccessUpdateSchema = z.object({
  screens: z.array(z.object({
    id: z.string().refine(isScreenId, 'tela desconhecida'),
    mode: z.enum(['all', 'list']),
    emails: z.array(z.string().trim().toLowerCase().email().max(200)).max(500),
  })).max(SCREEN_IDS.length),
});

const modeLabel = (rule: Pick<ScreenRule, 'mode' | 'emails'> | undefined) => (
  !rule || rule.mode === 'all' ? 'Todos' : `Lista (${rule.emails.length})`
);

/**
 * Grava a matriz inteira de uma vez (a tela manda o rascunho completo): ou
 * a mudança toda vale, ou nada vale — sem o meio-termo de alguém sem acesso
 * por alguns segundos enquanto as caixas são marcadas.
 */
export function saveScreenAccess(input: z.infer<typeof ScreenAccessUpdateSchema>, actor: { email: string; name: string }): ScreenAccessView {
  const current = (() => {
    try {
      return store.read().screens;
    } catch {
      // gravar por cima de um arquivo ilegível apagaria o que alguém pode querer recuperar
      throw new AppException(500, 'SCREEN_ACCESS_UNREADABLE', 'O cadastro de acesso por tela está ilegível; corrija o arquivo antes de salvar.');
    }
  })();
  const next: Record<string, ScreenRule> = { ...current };
  const now = new Date().toISOString();
  for (const s of input.screens) {
    const emails = [...new Set(s.emails)].sort();
    const before = current[s.id];
    const same = (before?.mode ?? 'all') === s.mode && (before?.emails ?? []).join('|') === (s.mode === 'list' ? emails : []).join('|');
    if (same) continue;
    next[s.id] = { mode: s.mode, emails: s.mode === 'list' ? emails : [], updatedAt: now, updatedBy: actor.email };
    const label = SCREENS.find((x) => x.id === s.id)?.label ?? s.id;
    const added = emails.filter((e) => !(before?.emails ?? []).includes(e));
    const removed = (before?.emails ?? []).filter((e) => !emails.includes(e));
    const changes = [{ field: 'Quem vê', from: modeLabel(before), to: modeLabel(next[s.id]) }];
    if (s.mode === 'list' && added.length) changes.push({ field: 'Incluídos', from: '', to: added.join(', ') });
    if (s.mode === 'list' && removed.length) changes.push({ field: 'Retirados', from: removed.join(', '), to: '' });
    recordAudit(actor, 'screen-access.update', label, changes);
    logger.info('screen-access', `${label}: ${modeLabel(before)} -> ${modeLabel(next[s.id])} por ${actor.email}`);
  }
  store.write({ screens: next });
  return getScreenAccess();
}
