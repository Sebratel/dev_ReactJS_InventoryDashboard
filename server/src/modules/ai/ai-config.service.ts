import { accessSync, constants, mkdirSync } from 'node:fs';
import { z } from 'zod';
import { AppException } from '../../common/errors/app.exception.js';
import { createJsonFileStore } from '../../common/storage/json-file.store.js';
import { appConfig } from '../../config/env.config.js';
import { cryptoReady, decrypt, encrypt, maskKey } from './crypto.js';
import {
  createProvider, isProviderType, PROVIDER_LABELS, PROVIDER_TYPES, SUGGESTED_MODEL, type ProviderConfig, type ProviderType,
} from './provider.js';

/**
 * A configuração do provedor de IA: `ai-config.json` no volume de dados,
 * com a chave CIFRADA. Um arquivo, uma configuração.
 */
const store = createJsonFileStore<{ provider?: string; model?: string; baseUrl?: string | null; encryptedKey?: string; updatedAt?: string; updatedBy?: string }>({
  fileName: 'ai-config.json',
  schema: z.object({
    provider: z.string().optional(),
    model: z.string().optional(),
    baseUrl: z.string().nullable().optional(),
    encryptedKey: z.string().optional(),
    updatedAt: z.string().optional(),
    updatedBy: z.string().optional(),
  }),
  initial: () => ({}),
  label: 'ai-config',
  unreadableCode: 'AI_CONFIG_UNREADABLE',
  unreadableMessage: 'A configuração de IA não pôde ser lida.',
});

/** O que a TELA vê. A chave não está aqui — só os 4 últimos caracteres. */
export interface AiConfigView {
  configured: boolean;
  provider: ProviderType | null;
  model: string | null;
  baseUrl: string | null;
  maskedKey: string | null;
  /** há chave gravada que não abre com o segredo atual */
  unreadableKey: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
  storageMissing: boolean;
  secretMissing: boolean;
  /** o segredo é o APP_SECRET do ambiente (e não o arquivo ao lado da chave) */
  secretFromEnv: boolean;
  providers: { id: ProviderType; label: string; suggestedModel: string }[];
}

function storageWritable(): boolean {
  try {
    mkdirSync(appConfig.dataPath, { recursive: true });
    accessSync(appConfig.dataPath, constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

const CATALOG = PROVIDER_TYPES.map((id) => ({ id, label: PROVIDER_LABELS[id], suggestedModel: SUGGESTED_MODEL[id] }));

export function getAiConfigView(): AiConfigView {
  const empty: AiConfigView = {
    configured: false, provider: null, model: null, baseUrl: null, maskedKey: null, unreadableKey: false, updatedAt: null, updatedBy: null,
    storageMissing: !storageWritable(), secretMissing: !cryptoReady(), secretFromEnv: appConfig.ai.appSecret !== null, providers: CATALOG,
  };
  let saved;
  try {
    saved = store.read();
  } catch {
    return empty;
  }
  if (!saved.encryptedKey || !saved.provider) return empty;
  const key = decrypt(saved.encryptedKey);
  return {
    ...empty,
    // configurada só quando a chave ABRE: ilegível, o provedor daria 401 e pareceria "a IA quebrou"
    configured: key !== null && Boolean(saved.model),
    provider: isProviderType(saved.provider) ? saved.provider : null,
    model: saved.model ?? null,
    baseUrl: saved.baseUrl ?? null,
    maskedKey: key ? maskKey(key) : null,
    unreadableKey: key === null,
    updatedAt: saved.updatedAt ?? null,
    updatedBy: saved.updatedBy ?? null,
  };
}

/** A configuração COM a chave. Só para uso interno do servidor. */
export function getUsableAiConfig(): ProviderConfig | null {
  let saved;
  try {
    saved = store.read();
  } catch {
    return null;
  }
  if (!saved.encryptedKey || !saved.provider || !saved.model || !isProviderType(saved.provider)) return null;
  const key = decrypt(saved.encryptedKey);
  return key ? { type: saved.provider, model: saved.model, key, baseUrl: saved.baseUrl ?? null } : null;
}

const optionalUrl = z.union([z.literal(''), z.null(), z.url('Base URL inválida.').max(300)]).optional();

export const AiConfigSaveSchema = z.object({
  provider: z.string().refine(isProviderType, 'Provedor desconhecido.'),
  model: z.string().trim().min(1, 'Informe o modelo.').max(120),
  /** ausente = manter a chave gravada (trocar só o modelo sem redigitar a chave) */
  key: z.string().trim().max(500).optional(),
  baseUrl: optionalUrl,
});

export const AiModelsSchema = z.object({
  provider: z.string().refine(isProviderType, 'Provedor desconhecido.'),
  key: z.string().trim().max(500).optional(),
  baseUrl: optionalUrl,
});

export function saveAiConfig(input: z.infer<typeof AiConfigSaveSchema>, actor: string): { keyChanged: boolean } {
  if (!cryptoReady()) {
    throw new AppException(503, 'AI_SECRET_MISSING', 'Sem segredo de cifra no servidor: defina APP_SECRET ou deixe o diretório de dados gravável.');
  }
  const current = store.read();
  let encryptedKey = current.encryptedKey;
  const keyChanged = Boolean(input.key);
  if (input.key) encryptedKey = encrypt(input.key);
  // trocar de provedor sem chave nova levaria a chave da Anthropic para a OpenAI
  else if (current.provider && current.provider !== input.provider) encryptedKey = undefined;
  if (!encryptedKey) throw new AppException(422, 'AI_KEY_REQUIRED', 'Informe a chave do provedor.');
  store.write({
    provider: input.provider,
    model: input.model,
    baseUrl: input.baseUrl || null,
    encryptedKey,
    updatedAt: new Date().toISOString(),
    updatedBy: actor,
  });
  return { keyChanged };
}

export function deleteAiConfig(): void {
  store.write({});
}

/**
 * Lista os modelos que a chave enxerga — e é também o teste de que ela
 * funciona, antes de gravar. Sem chave no pedido, usa a gravada.
 */
export async function listAiModels(input: z.infer<typeof AiModelsSchema>): Promise<{ id: string; label: string }[]> {
  const provider = input.provider as ProviderType;
  let key = input.key;
  if (!key) {
    const current = getUsableAiConfig();
    if (!current || current.type !== provider) throw new AppException(422, 'AI_KEY_REQUIRED', 'Informe a chave do provedor para listar os modelos.');
    key = current.key;
  }
  try {
    return await createProvider({ type: provider, model: '', key, baseUrl: input.baseUrl || null }).models();
  } catch (err) {
    // erro do PROVEDOR (chave errada, rede, 429) é informação para o administrador, não falha nossa
    throw new AppException(400, 'AI_PROVIDER_ERROR', err instanceof Error ? err.message : String(err));
  }
}
