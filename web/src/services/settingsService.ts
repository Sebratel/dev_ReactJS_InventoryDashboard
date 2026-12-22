import { getData, httpClient, toApiError } from './httpClient';
import type { AiAnalysis, AiConfigView, InsightsReport, ScreenAccessState } from './types';

/** Configurações (acesso por tela e provedor de IA) e a tela de Insights e previsões. */
export const settingsKeys = {
  screenAccess: ['settings', 'screen-access'] as const,
  aiConfig: ['settings', 'ai-config'] as const,
  aiStatus: ['ai', 'status'] as const,
  insights: (query: Record<string, string | string[]>) => ['insights', query] as const,
};

async function send<T>(method: 'put' | 'post' | 'delete', url: string, body?: unknown): Promise<T> {
  try {
    const { data } = method === 'delete'
      ? await httpClient.delete<{ data: T }>(url)
      : await httpClient[method]<{ data: T }>(url, body ?? {});
    return data.data;
  } catch (err) {
    throw toApiError(err);
  }
}

export const fetchInsights = (query: Record<string, string | string[]>, signal?: AbortSignal) => getData<InsightsReport>('/insights', query, signal);

export const fetchScreenAccess = (signal?: AbortSignal) => getData<ScreenAccessState>('/screen-access', {}, signal);
export const saveScreenAccess = (screens: { id: string; mode: 'all' | 'list'; emails: string[] }[]) => (
  send<ScreenAccessState>('put', '/screen-access', { screens })
);

export const fetchAiConfig = (signal?: AbortSignal) => getData<AiConfigView>('/ai/config', {}, signal);
export const saveAiConfig = (body: { provider: string; model: string; key?: string; baseUrl?: string | null }) => send<AiConfigView>('put', '/ai/config', body);
export const deleteAiConfig = () => send<AiConfigView>('delete', '/ai/config');
export const listAiModels = (body: { provider: string; key?: string; baseUrl?: string | null }) => (
  send<{ models: { id: string; label: string }[] }>('post', '/ai/config/models', body)
);
export const fetchAiStatus = (signal?: AbortSignal) => getData<{ configured: boolean; provider: string | null; model: string | null }>('/ai/status', {}, signal);
export const analyzeInsights = (body: { question?: string; filters: Record<string, string | string[]>; recorte: string }) => (
  send<AiAnalysis>('post', '/ai/insights', body)
);
