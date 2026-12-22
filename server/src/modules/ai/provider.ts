import { appConfig } from '../../config/env.config.js';

/**
 * Adaptadores dos provedores de IA, por HTTP cru — mesmo desenho da
 * Manutenção FTTX: três dialetos atrás de uma interface só (`chat` e
 * `models`), sem três SDKs com três formatos de erro.
 *
 *   anthropic — Messages API (Claude)
 *   openai    — /chat/completions; cobre também Azure, Groq, OpenRouter e afins (trocar a base URL)
 *   gemini    — generateContent do Google
 *
 * A chave nunca sai do servidor: é decifrada, usada na requisição e descartada.
 */
export const PROVIDER_TYPES = ['anthropic', 'openai', 'gemini'] as const;
export type ProviderType = (typeof PROVIDER_TYPES)[number];

export const PROVIDER_LABELS: Record<ProviderType, string> = {
  anthropic: 'Anthropic (Claude)',
  openai: 'OpenAI e compatíveis',
  gemini: 'Google Gemini',
};

/**
 * Ponto de partida quando o campo de modelo fica vazio. ENVELHECE: a tela
 * busca a lista real do provedor com a chave ("Testar e listar"), e é ela que vale.
 */
export const SUGGESTED_MODEL: Record<ProviderType, string> = {
  anthropic: 'claude-sonnet-5-5',
  openai: 'gpt-4o-mini',
  gemini: 'gemini-2.0-flash',
};

export const isProviderType = (v: string): v is ProviderType => (PROVIDER_TYPES as readonly string[]).includes(v);

export interface ProviderConfig {
  type: ProviderType;
  model: string;
  key: string;
  baseUrl?: string | null;
  maxTokens?: number;
}

export interface Provider {
  chat(system: string, prompt: string): Promise<string>;
  models(): Promise<{ id: string; label: string }[]>;
}

const noSlash = (u: string) => u.replace(/\/+$/, '');

function explain(status: number, body: string): string {
  let detail = body.slice(0, 300);
  try {
    const j = JSON.parse(body) as { error?: { message?: string } | string; message?: string };
    detail = (typeof j.error === 'string' ? j.error : j.error?.message) ?? j.message ?? detail;
  } catch {
    // corpo não era JSON: fica o texto cortado
  }
  if (status === 401 || status === 403) return `O provedor recusou a chave (HTTP ${status}). ${detail}`;
  if (status === 404) return `Modelo ou endereço não encontrado (HTTP 404). Confira o modelo e a base URL. ${detail}`;
  if (status === 429) return `O provedor está limitando as chamadas (HTTP 429). ${detail}`;
  return `O provedor respondeu ${status}. ${detail}`;
}

async function request<T>(url: string, init: { method: 'GET' | 'POST'; headers: Record<string, string>; body?: unknown }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: init.method,
      headers: init.body === undefined ? init.headers : { 'content-type': 'application/json', ...init.headers },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(appConfig.ai.timeoutMs),
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'TimeoutError') {
      throw new Error(`O provedor de IA não respondeu em ${Math.round(appConfig.ai.timeoutMs / 1000)} s.`);
    }
    throw new Error(`Não consegui falar com o provedor de IA: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (!res.ok) throw new Error(explain(res.status, await res.text().catch(() => '')));
  return (await res.json()) as T;
}

function anthropic(cfg: ProviderConfig): Provider {
  const base = noSlash(cfg.baseUrl || 'https://api.anthropic.com');
  const headers = { 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01' };
  return {
    async chat(system, prompt) {
      const json = await request<{ content?: { type?: string; text?: string }[] }>(`${base}/v1/messages`, {
        method: 'POST',
        headers,
        body: { model: cfg.model, max_tokens: cfg.maxTokens ?? 2000, system, messages: [{ role: 'user', content: prompt }] },
      });
      // a resposta é uma LISTA de blocos; só os de texto vão para a tela
      return (json.content ?? []).filter((b) => b.type === 'text' && typeof b.text === 'string').map((b) => b.text as string).join('\n');
    },
    async models() {
      const json = await request<{ data?: { id?: string; display_name?: string }[] }>(`${base}/v1/models?limit=100`, { method: 'GET', headers });
      return (json.data ?? []).filter((m): m is { id: string; display_name?: string } => Boolean(m.id)).map((m) => ({ id: m.id, label: m.display_name ?? m.id }));
    },
  };
}

function openai(cfg: ProviderConfig): Provider {
  const base = noSlash(cfg.baseUrl || 'https://api.openai.com/v1');
  const headers = { authorization: `Bearer ${cfg.key}` };
  return {
    async chat(system, prompt) {
      const json = await request<{ choices?: { message?: { content?: string } }[] }>(`${base}/chat/completions`, {
        method: 'POST',
        headers,
        // max_completion_tokens: o nome antigo (max_tokens) é recusado pelos modelos de raciocínio
        body: { model: cfg.model, max_completion_tokens: cfg.maxTokens ?? 2000, messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }] },
      });
      return json.choices?.[0]?.message?.content ?? '';
    },
    async models() {
      const json = await request<{ data?: { id?: string }[] }>(`${base}/models`, { method: 'GET', headers });
      const all = (json.data ?? []).filter((m): m is { id: string } => Boolean(m.id));
      const chat = all.filter((m) => /gpt|^o\d|chat|llama|mistral|qwen|claude|gemini|deepseek/i.test(m.id));
      return (chat.length ? chat : all).map((m) => ({ id: m.id, label: m.id })).sort((a, b) => a.id.localeCompare(b.id));
    },
  };
}

function gemini(cfg: ProviderConfig): Provider {
  const base = noSlash(cfg.baseUrl || 'https://generativelanguage.googleapis.com/v1beta');
  const headers = { 'x-goog-api-key': cfg.key };
  return {
    async chat(system, prompt) {
      const json = await request<{ candidates?: { content?: { parts?: { text?: string }[] } }[] }>(
        `${base}/models/${encodeURIComponent(cfg.model)}:generateContent`,
        {
          method: 'POST',
          headers,
          body: {
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { maxOutputTokens: cfg.maxTokens ?? 2000 },
          },
        },
      );
      return (json.candidates?.[0]?.content?.parts ?? []).filter((p): p is { text: string } => typeof p.text === 'string').map((p) => p.text).join('\n');
    },
    async models() {
      const json = await request<{ models?: { name?: string; displayName?: string; supportedGenerationMethods?: string[] }[] }>(
        `${base}/models?pageSize=200`,
        { method: 'GET', headers },
      );
      return (json.models ?? [])
        .filter((m) => m.name && (m.supportedGenerationMethods ?? []).includes('generateContent'))
        .map((m) => {
          const id = String(m.name).replace(/^models\//, '');
          return { id, label: m.displayName ?? id };
        });
    },
  };
}

export function createProvider(cfg: ProviderConfig): Provider {
  if (cfg.type === 'anthropic') return anthropic(cfg);
  if (cfg.type === 'openai') return openai(cfg);
  return gemini(cfg);
}
