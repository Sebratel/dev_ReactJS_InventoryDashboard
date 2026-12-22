import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { Request } from 'express';

/**
 * Acesso por tela e configuração de IA contra um diretório de dados
 * temporário. Nenhuma chamada sai para provedor de IA.
 */
const dataPath = mkdtempSync(join(tmpdir(), 'access-ai-'));
process.env.DATA_PATH = dataPath;
process.env.ADMIN_EMAILS = 'dono@exemplo.com.br';
delete process.env.APP_SECRET;

type Access = typeof import('../src/modules/access/screen-access.service.js');
type AiConfig = typeof import('../src/modules/ai/ai-config.service.js');
type Crypto = typeof import('../src/modules/ai/crypto.js');
let access: Access;
let ai: AiConfig;
let crypto: Crypto;

const admin = { email: 'dono@exemplo.com.br', name: 'Dono' };

before(async () => {
  access = await import('../src/modules/access/screen-access.service.js');
  ai = await import('../src/modules/ai/ai-config.service.js');
  crypto = await import('../src/modules/ai/crypto.js');
});

after(() => {
  rmSync(dataPath, { recursive: true, force: true });
});

/** Roda o middleware e devolve o erro que ele passou ao next (ou undefined). */
function guard(screens: string[], needed: Parameters<Access['requireScreen']>[0]): { status?: number; code?: string } | undefined {
  let result: unknown;
  access.requireScreen(needed)({ user: { screens } } as unknown as Request, {} as never, (err?: unknown) => {
    result = err;
  });
  return result as { status?: number; code?: string } | undefined;
}

describe('acesso por tela', () => {
  it('sem cadastro, todo mundo vê todas as telas', () => {
    const screens = access.allowedScreens({ email: 'ana@exemplo.com.br', role: 'VIEWER' });
    assert.ok(screens.includes('insights'));
    assert.ok(screens.includes('compras'));
  });

  it('tela em lista: só quem está nela (e admin) vê; o resto da casa continua igual', () => {
    access.saveScreenAccess({ screens: [{ id: 'compras', mode: 'list', emails: ['bia@exemplo.com.br'] }] }, admin);
    assert.ok(!access.allowedScreens({ email: 'ana@exemplo.com.br', role: 'VIEWER' }).includes('compras'));
    assert.ok(access.allowedScreens({ email: 'BIA@exemplo.com.br', role: 'EDITOR' }).includes('compras'));
    assert.ok(access.allowedScreens({ email: 'ana@exemplo.com.br', role: 'ADMIN' }).includes('compras'));
    assert.ok(access.allowedScreens({ email: 'ana@exemplo.com.br', role: 'VIEWER' }).includes('insights'));
  });

  it('a alteração fica no log de edições', () => {
    const log = JSON.parse(readFileSync(join(dataPath, 'audit-log.json'), 'utf8')) as { events: { action: string; target: string }[] };
    assert.ok(log.events.some((e) => e.action === 'screen-access.update' && e.target === 'Compras · lançamento e saldos'));
  });

  it('a rota recusa com 403 quem não vê a tela; basta ver UMA das telas da rota', () => {
    assert.equal(guard(['insights'], ['compras'])?.status, 403);
    assert.equal(guard(['insights'], ['compras'])?.code, 'AUTH_SCREEN_FORBIDDEN');
    assert.equal(guard(['status-patrimonios'], ['alerta-patrimonios', 'status-patrimonios']), undefined);
  });

  it('tela desconhecida é recusada na gravação', () => {
    assert.throws(() => access.ScreenAccessUpdateSchema.parse({ screens: [{ id: 'nao-existe', mode: 'all', emails: [] }] }));
  });
});

describe('provedor de IA', () => {
  it('cifra e decifra; blob adulterado não abre', () => {
    const blob = crypto.encrypt('sk-segredo-1234');
    assert.notEqual(blob.includes('sk-segredo'), true);
    assert.equal(crypto.decrypt(blob), 'sk-segredo-1234');
    const [iv, tag, data] = blob.split('.');
    assert.equal(crypto.decrypt([iv, tag, `${data}AA`].join('.')), null);
    assert.equal(crypto.maskKey('sk-segredo-1234'), '…1234');
  });

  it('a chave fica cifrada no arquivo e a tela só vê o fim dela', () => {
    ai.saveAiConfig({ provider: 'anthropic', model: 'claude-sonnet-5-5', key: 'sk-ant-abcdef9876' }, admin.email);
    const raw = readFileSync(join(dataPath, 'ai-config.json'), 'utf8');
    assert.ok(!raw.includes('abcdef9876'));
    const view = ai.getAiConfigView();
    assert.equal(view.configured, true);
    assert.equal(view.maskedKey, '…9876');
    assert.ok(!JSON.stringify(view).includes('abcdef'));
    assert.equal(ai.getUsableAiConfig()?.key, 'sk-ant-abcdef9876');
  });

  it('trocar só o modelo mantém a chave; trocar o provedor sem chave nova é recusado', () => {
    ai.saveAiConfig({ provider: 'anthropic', model: 'claude-opus-5-5' }, admin.email);
    assert.equal(ai.getUsableAiConfig()?.key, 'sk-ant-abcdef9876');
    assert.throws(() => ai.saveAiConfig({ provider: 'openai', model: 'gpt-4o-mini' }, admin.email), { code: 'AI_KEY_REQUIRED' });
  });

  it('remover apaga a configuração', () => {
    ai.deleteAiConfig();
    assert.equal(ai.getAiConfigView().configured, false);
    assert.equal(ai.getUsableAiConfig(), null);
  });
});
