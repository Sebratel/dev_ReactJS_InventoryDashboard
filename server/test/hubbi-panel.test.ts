import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';

/**
 * Painel do HUBBI (PANEL_KEY): o app montado como no HUBBI, sem banco. O HUBBI
 * manda a chave e o e-mail; quem não traz a chave não vê nem a tela.
 * Os cabeçalhos do Firebase ficam definidos de propósito: com a chave, eles são
 * ignorados (a chave vence).
 */
const KEY = 'chaveDeTesteDoHubbi0123456789abcdef0123456789AB';
const dataDir = mkdtempSync(join(tmpdir(), 'inventory-hubbi-data-'));
const publicDir = mkdtempSync(join(tmpdir(), 'inventory-hubbi-public-'));
writeFileSync(
  join(publicDir, 'index.html'),
  '<!doctype html><html lang="pt-BR"><head><meta charset="UTF-8"><script type="module" src="./assets/index.js"></script></head><body><div id="root"></div></body></html>',
);

process.env.PANEL_KEY = KEY;
process.env.AUTH_ENABLED = 'true';
process.env.FIREBASE_API_KEY = 'chave-web-ficticia';
process.env.FIREBASE_PROJECT_ID = 'projeto-teste';
process.env.ALLOWED_DOMAIN = '';
process.env.PUBLIC_DIR = publicDir;
process.env.DATA_PATH = dataDir;
process.env.ADMIN_EMAILS = 'admin.teste@sebratel.com.br';

let server: Server;
let origin = '';

const hubbi = (email: string, extra: Record<string, string> = {}): Record<string, string> => ({
  'x-hubbi-panel-key': KEY,
  'x-hubbi-user-email': email,
  ...extra,
});

before(async () => {
  const { createApp } = await import('../src/app.js');
  server = createApp().listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(() => {
  server.close();
  rmSync(dataDir, { recursive: true, force: true });
  rmSync(publicDir, { recursive: true, force: true });
});

describe('painel do HUBBI', () => {
  it('health continua aberto (healthcheck do contêiner, sem chave)', async () => {
    const res = await fetch(`${origin}/api/v1/health`);
    assert.equal(res.status, 200);
  });

  it('sem a chave nada passa: nem a tela, nem a API, nem a configuração', async () => {
    for (const path of ['/', '/produtos/alerta-estoque', '/assets/index.js', '/api/v1/auth/config', '/api/v1/auth/me']) {
      const res = await fetch(`${origin}${path}`, { headers: { 'x-hubbi-user-email': 'alguem@sebratel.com.br' } });
      assert.equal(res.status, 403, path);
      const body = await res.json() as { error: { code: string } };
      assert.equal(body.error.code, 'AUTH_HUBBI_ONLY', path);
    }
  });

  it('chave errada (mesmo do mesmo tamanho) é recusada', async () => {
    const wrong = `${KEY.slice(0, -1)}X`;
    const res = await fetch(`${origin}/api/v1/auth/me`, {
      headers: { 'x-hubbi-panel-key': wrong, 'x-hubbi-user-email': 'alguem@sebratel.com.br' },
    });
    assert.equal(res.status, 403);
  });

  it('Bearer do Firebase não substitui a chave', async () => {
    const res = await fetch(`${origin}/api/v1/auth/me`, { headers: { authorization: `Bearer ${'a'.repeat(40)}` } });
    assert.equal(res.status, 403);
  });

  it('com a chave, a pessoa é a que o HUBBI informa; o papel vem do cadastro do painel', async () => {
    const res = await fetch(`${origin}/api/v1/auth/me`, { headers: hubbi('  Fulano.Tal@Sebratel.com.br ') });
    assert.equal(res.status, 200);
    const body = await res.json() as { data: { email: string; role: string; managementAccess: boolean } };
    assert.equal(body.data.email, 'fulano.tal@sebratel.com.br');
    assert.equal(body.data.role, 'VIEWER');
    assert.equal(body.data.managementAccess, false);
  });

  it('admin de fábrica entra como Admin; um Padrão leva 403 na rota de Admin', async () => {
    const admin = await fetch(`${origin}/api/v1/users`, { headers: hubbi('admin.teste@sebratel.com.br') });
    assert.equal(admin.status, 200);
    const viewer = await fetch(`${origin}/api/v1/users`, { headers: hubbi('fulano.tal@sebratel.com.br') });
    assert.equal(viewer.status, 403);
    const management = await fetch(`${origin}/api/v1/management-reports/created-objects`, { headers: hubbi('fulano.tal@sebratel.com.br') });
    assert.equal(management.status, 403);
  });

  it('lista da produtividade: Gerencial com a tela lê e altera; sem o Gerencial ou sem a tela, 403; o resto das Configurações segue só do Admin', async () => {
    const admin = hubbi('admin.teste@sebratel.com.br');
    const manager = hubbi('gerente.teste@sebratel.com.br');
    const call = (path: string, headers: Record<string, string>, method = 'GET', body?: unknown) => fetch(`${origin}/api/v1${path}`, {
      method, headers: { ...headers, 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const codeOf = async (res: Response) => [res.status, (await res.json() as { error?: { code: string } }).error?.code];
    const forbidden = [403, 'AUTH_MANAGEMENT_FORBIDDEN'];

    assert.equal((await call('/auth/me', manager)).status, 200, 'primeiro acesso: entra no cadastro como Padrão');
    assert.deepEqual(await codeOf(await call('/productivity-staff', manager)), forbidden);
    assert.deepEqual(await codeOf(await call('/productivity-staff', manager, 'PUT', { names: ['X'] })), forbidden);

    assert.equal((await call('/users/gerente.teste@sebratel.com.br', admin, 'PATCH', { managementAccess: true })).status, 200);
    assert.equal((await call('/productivity-staff', manager)).status, 200);
    const saved = await call('/productivity-staff', manager, 'PUT', { names: ['ANA', 'BIA'] });
    assert.equal(saved.status, 200);
    const { data } = await saved.json() as { data: { names: string[]; updatedBy: string } };
    assert.deepEqual([data.names, data.updatedBy], [['ANA', 'BIA'], 'gerente.teste@sebratel.com.br']);
    for (const path of ['/users', '/audit-events', '/screen-access']) assert.equal((await call(path, manager)).status, 403, path);

    const only = (emails: string[]) => ({ screens: [{ id: 'gerencial-produtividade', mode: 'list', emails }] });
    assert.equal((await call('/screen-access', admin, 'PUT', only([]))).status, 200);
    const noScreen = [403, 'AUTH_SCREEN_FORBIDDEN'];
    assert.deepEqual(await codeOf(await call('/productivity-staff', manager)), noScreen);
    assert.deepEqual(await codeOf(await call('/productivity-staff', manager, 'PUT', { names: ['X'] })), noScreen);
    assert.equal((await call('/productivity-staff', admin)).status, 200, 'admin vê todas as telas');
  });

  it('pré-nota (tela e CSV): só com o Gerencial e a tela; a rota comum de exportação não a entrega', async () => {
    const admin = hubbi('admin.teste@sebratel.com.br');
    const reader = hubbi('leitor.teste@sebratel.com.br');
    const get = (path: string, headers: Record<string, string>) => fetch(`${origin}/api/v1${path}`, { headers });
    const patch = (path: string, method: string, body: unknown) => fetch(`${origin}/api/v1${path}`, {
      method, headers: { ...admin, 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
    const paths = ['/management-reports/pre-notes', '/management-reports/pre-notes/exports/detail', '/management-reports/pre-notes/exports/done'];

    for (const path of paths) assert.equal((await get(path, reader)).status, 403, path);
    assert.notEqual((await get('/reports/pre-notes/exports/detail', reader)).status, 200);

    assert.equal((await patch('/users/leitor.teste@sebratel.com.br', 'PATCH', { managementAccess: true })).status, 200);
    for (const path of paths) assert.equal((await get(path, reader)).status, 200, path);

    assert.equal((await patch('/screen-access', 'PUT', { screens: [{ id: 'gerencial-pre-nota', mode: 'list', emails: [] }] })).status, 200);
    for (const path of paths) assert.equal((await get(path, reader)).status, 403, path);
    for (const path of paths) assert.equal((await get(path, admin)).status, 200, path);
  });

  it('chave certa sem e-mail (ou e-mail inválido) = 401', async () => {
    for (const email of ['', 'sem-arroba', 'a b@sebratel.com.br']) {
      const res = await fetch(`${origin}/api/v1/auth/me`, { headers: hubbi(email) });
      assert.equal(res.status, 401, JSON.stringify(email));
    }
  });

  it('ALLOWED_DOMAIN vazio não abre o domínio: cai no padrão sebratel.com.br', async () => {
    const res = await fetch(`${origin}/api/v1/auth/me`, { headers: hubbi('alguem@gmail.com') });
    assert.equal(res.status, 403);
    const body = await res.json() as { error: { code: string } };
    assert.equal(body.error.code, 'AUTH_DOMAIN_NOT_ALLOWED');
  });

  it('configuração diz modo hubbi e não entrega o Firebase', async () => {
    const res = await fetch(`${origin}/api/v1/auth/config`, { headers: hubbi('fulano.tal@sebratel.com.br') });
    const body = await res.json() as { data: { mode: string; firebase: unknown; allowedDomain: string } };
    assert.equal(body.data.mode, 'hubbi');
    assert.equal(body.data.firebase, null);
    assert.equal(body.data.allowedDomain, 'sebratel.com.br');
  });

  it('a tela sai com o <base> do lugar onde o HUBBI a publica', async () => {
    const inside = await (await fetch(`${origin}/produtos/alerta-estoque`, {
      headers: hubbi('fulano.tal@sebratel.com.br', { 'x-forwarded-prefix': '/painel/materiais' }),
    })).text();
    assert.match(inside, /<head><base href="\/painel\/materiais\/">/);
    const noPrefix = await (await fetch(`${origin}/`, { headers: hubbi('fulano.tal@sebratel.com.br') })).text();
    assert.match(noPrefix, /<base href="\/">/);
  });

  it('prefixo fora do formato do HUBBI não entra no <base>', async () => {
    for (const prefix of ['//evil.com', '/painel/x"><script>', '/outra/coisa', '/painel/../x']) {
      const html = await (await fetch(`${origin}/`, { headers: hubbi('fulano.tal@sebratel.com.br', { 'x-forwarded-prefix': prefix }) })).text();
      assert.match(html, /<base href="\/">/, prefix);
    }
  });

  it('CSP deixa o HUBBI (mesma origem) embutir e não libera o Google', async () => {
    const res = await fetch(`${origin}/api/v1/health`);
    const csp = res.headers.get('content-security-policy') ?? '';
    const directive = (name: string): string => csp.split(';').map((d) => d.trim()).find((d) => d.startsWith(`${name} `)) ?? '';
    assert.equal(directive('frame-ancestors'), "frame-ancestors 'self'");
    assert.doesNotMatch(csp, /google|firebase/);
  });
});
