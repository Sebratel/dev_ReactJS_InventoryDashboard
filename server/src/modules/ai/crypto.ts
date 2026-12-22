import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { appConfig } from '../../config/env.config.js';
import { logger } from '../../common/helpers/logger.helper.js';

/**
 * Cifra da chave do provedor de IA, em repouso — mesmo desenho da Manutenção
 * FTTX e do COM · Gestão Comercial.
 *
 * A chave de um provedor de IA é um cartão de crédito: quem a tiver gasta em
 * nome da Sebratel. Ela mora num arquivo do volume, que aparece em backup e
 * em `docker cp` de suporte; cifrada, uma cópia do arquivo não é uma fatura.
 * AES-256-GCM também AUTENTICA: blob adulterado falha em vez de virar lixo.
 *
 * De onde vem o segredo, em ordem: `APP_SECRET` no ambiente (recomendado: o
 * segredo não mora ao lado do que protege) ou `DATA_PATH/.secret`, gerado na
 * primeira vez (funciona sem configurar nada, mas quem levar o volume leva os
 * dois). Trocar a origem torna a chave gravada ilegível — a tela trata isso
 * como "cadastre de novo", não como erro genérico.
 */
const ALGORITHM = 'aes-256-gcm';
let fileSecret: string | null = null;

function secretFromFile(): string | null {
  if (fileSecret) return fileSecret;
  const file = join(appConfig.dataPath, '.secret');
  try {
    if (existsSync(file)) {
      const read = readFileSync(file, 'utf8').trim();
      if (read) {
        fileSecret = read;
        return read;
      }
    }
    const created = randomBytes(48).toString('base64');
    mkdirSync(appConfig.dataPath, { recursive: true });
    // 0600: num volume compartilhado, só o dono do processo lê
    writeFileSync(file, `${created}\n`, { encoding: 'utf8', mode: 0o600 });
    logger.info('ai', `segredo de cifra gerado em ${file} — defina APP_SECRET para controlá-lo`);
    fileSecret = created;
    return created;
  } catch (err) {
    logger.warn('ai', `não consegui preparar ${file}: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

function secret(): Buffer {
  const raw = appConfig.ai.appSecret ?? secretFromFile();
  if (!raw || raw.length < 16) {
    throw new Error('Sem segredo de cifra: defina APP_SECRET ou deixe o diretório de dados gravável.');
  }
  // segredo de máquina, longo e aleatório: SHA-256 basta para chegar aos 32 bytes
  return createHash('sha256').update(raw).digest();
}

/** `iv.tag.dados`, em base64. */
export function encrypt(text: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, secret(), iv);
  const data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return [iv.toString('base64'), cipher.getAuthTag().toString('base64'), data.toString('base64')].join('.');
}

/** null quando não abre (segredo trocado, dado adulterado ou de outra instalação). */
export function decrypt(blob: string): string | null {
  try {
    const [iv, tag, data] = blob.split('.');
    if (!iv || !tag || !data) return null;
    const decipher = createDecipheriv(ALGORITHM, secret(), Buffer.from(iv, 'base64'));
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export function cryptoReady(): boolean {
  try {
    secret();
    return true;
  } catch {
    return false;
  }
}

/** Só o fim da chave, para conferência: nunca a chave inteira de volta ao navegador. */
export function maskKey(key: string): string {
  const k = key.trim();
  return k.length <= 4 ? '…' : `…${k.slice(-4)}`;
}

/** Só para os testes: esquece o segredo lido do arquivo. */
export function resetCryptoCache(): void {
  fileSecret = null;
}
