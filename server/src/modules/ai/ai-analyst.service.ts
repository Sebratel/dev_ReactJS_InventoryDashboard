import { AppException } from '../../common/errors/app.exception.js';
import type { InsightsReport, SkuInsight } from '../insights/insights.service.js';
import { getUsableAiConfig } from './ai-config.service.js';
import { createProvider } from './provider.js';

/**
 * "Leitura da IA" da tela de Insights e previsões.
 *
 * O QUE VAI PARA O PROVEDOR: um resumo que o SERVIDOR monta a partir do
 * relatório que ele mesmo calculou (não o que o navegador mandar). Assim a IA
 * só vê o que a tela mostra, e ninguém usa a rota para mandar outro conteúdo
 * ao provedor em nome da empresa. São itens, bases, saldos, valores e
 * previsões — nenhum nome de pessoa (técnico ou cliente) entra.
 */
const SYSTEM = `Você é um especialista sênior em gestão de materiais, almoxarifado e WMS de um provedor de internet brasileiro (fibra óptica, FTTH).
Você lê os números calculados pelo painel de estoque e escreve uma análise para o gestor de logística.

Responda em português do Brasil, em markdown simples (títulos curtos com ###, marcadores), no máximo ~250 palavras.

REGRAS:
- Use SOMENTE os números do resumo. Não invente item, causa, fornecedor ou valor.
- Comece pelo que exige ação esta semana (rupturas, compras e transferências), depois o médio prazo (previsão mensal, ano seguinte), depois o que está parado.
- Cite produto e base quando recomendar ação. Diga a quantidade.
- A previsão tem erro medido (acerto do backtest): mencione a faixa quando falar de valor futuro, e não trate a previsão como certeza.
- Se o dado não sustenta uma conclusão, diga isso.
- Nada de introdução nem de despedida.`;

const MAX_PROMPT_CHARS = 24_000;
const brl = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `R$ ${Math.round(v).toLocaleString('pt-BR')}`);
const n0 = (v: number | null | undefined) => (v === null || v === undefined ? '—' : Math.round(v).toLocaleString('pt-BR'));
const n1 = (v: number | null | undefined) => (v === null || v === undefined ? '—' : v.toLocaleString('pt-BR', { maximumFractionDigits: 1 }));
const pct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${Math.round(v * 100)}%`);

function skuLine(i: SkuInsight): string {
  return [
    i.productCode, i.description.slice(0, 70), i.baseAcronym ?? i.base, i.risk, `saldo ${n1(i.units)}${i.unitMeasure ? ` ${i.unitMeasure}` : ''}`,
    `saída/dia ${n1(i.dailyRate)}`, `cobertura ${i.coverageDays === null ? '—' : `${n0(i.coverageDays)} d`}`,
    `prazo ${n0(i.leadTimeDays)} d${i.leadTimeAssumed ? ' (padrão)' : ''}`, `em pedido ${n1(i.onOrder)}${i.expectedDate ? ` p/ ${i.expectedDate}` : ''}`,
    `comprar ${n0(i.suggestedOrder)}`, `curva ${i.abc ?? '-'}${i.xyz ?? ''}`,
  ].join(' | ');
}

export function summarizeForAi(r: InsightsReport, recorte: string): string {
  const k = r.kpis;
  const value = r.monthly.find((s) => s.key === 'value');
  const lines: string[] = [
    `Data de hoje: ${r.today}. Recorte da tela: ${recorte || 'tudo'}.`,
    `Parâmetros: nível de serviço ${r.parameters.serviceLevel}; prazo padrão ${r.parameters.defaultLeadTimeDays} d quando o item não tem lead time; ciclo de compra ${r.parameters.reviewDays} d; demanda = romaneio do almoxarifado para técnicos desde ${r.parameters.demandSince ?? '—'}.`,
    '',
    '## Indicadores',
    `Itens (produto x base): ${n0(k.skus)}, com saída: ${n0(k.skusWithDemand)}. Valor em estoque: ${brl(k.stockValue)} (custo conhecido em ${pct(k.costCoverage)} dos itens com saída).`,
    `Ruptura agora: ${n0(k.ruptureNow)}. Rompem antes da reposição: ${n0(k.ruptureBeforeReplenish)}. Abaixo do ponto de pedido: ${n0(k.belowReorderPoint)}. Compra sugerida: ${brl(k.suggestedOrderValue)}.`,
    `Cobertura mediana: ${n0(k.medianCoverageDays)} dias. Parado > ${r.parameters.stagnantDays} d: ${n0(k.stagnantSkus)} itens, ${brl(k.stagnantValue)}. Excesso (> 180 d de cobertura): ${brl(k.excessValue)}. Saída prevista 30 d: ${brl(k.next30Value)}.`,
    '',
    `## Itens em risco (${n0(r.risksTotal)}; os 25 primeiros)`,
    ...r.risks.slice(0, 25).map(skuLine),
    '',
    `## Transferências sugeridas entre bases (${r.transfers.length})`,
    ...r.transfers.slice(0, 10).map((t) => `${t.productCode} ${t.description.slice(0, 60)} | de ${t.from} para ${t.to} | ${n0(t.units)} un | ${brl(t.value)}`),
    '',
    `## Estoque parado (${n0(r.stagnantTotal)}; os 10 de maior valor)`,
    ...r.stagnant.slice(0, 10).map((i) => `${i.productCode} ${i.description.slice(0, 60)} | ${i.baseAcronym ?? i.base} | saldo ${n1(i.units)} | ${brl(i.stockValue)} | última saída ${i.lastOutflow ?? 'nenhuma no histórico'}`),
    '',
    '## Previsão mensal (material entregue a técnicos, R$)',
    value
      ? `Acerto no backtest: WAPE ${pct(value.accuracy.wape)} (repetir o mês anterior erraria ${pct(value.accuracy.naiveWape)}); sazonalidade: ${value.seasonal ? 'sim' : 'não'}.`
      : 'sem série',
    ...(value?.history.slice(-12).map((p) => `${p.month} realizado ${brl(p.value)}`) ?? []),
    ...(value?.forecast.map((p) => `${p.month} previsto ${brl(p.value)} (faixa ${brl(p.low)} a ${brl(p.high)})`) ?? []),
    value?.nextYear ? `Ano ${value.nextYear.year}: ${brl(value.nextYear.value)} (faixa ${brl(value.nextYear.low)} a ${brl(value.nextYear.high)}).` : '',
    '',
    '## Equipamentos para campo (unidades por semana)',
    ...r.field.weekly.slice(-12).map((w) => `${w.week} ${w.forecast ? `previsto ${n0(w.value)} (${n0(w.low)}–${n0(w.high)})` : `realizado ${n0(w.value)}`}`),
    `Fatia reaproveitada (usados): ${pct(r.field.usedShare)}.`,
    '',
    '## Laboratório',
    `Fila hoje ${n0(r.lab.backlog)} (${n0(r.lab.over90)} > 90 d); entram ${n1(r.lab.entriesPerWeek)}/sem e saem ${n1(r.lab.exitsPerWeek)}/sem.`,
    '',
    '## Conclusões já calculadas pelo painel',
    ...r.insights.map((c) => `- ${c.title}: ${c.detail}`),
  ];
  const text = lines.join('\n');
  return text.length > MAX_PROMPT_CHARS ? `${text.slice(0, MAX_PROMPT_CHARS)}\n(resumo cortado)` : text;
}

export interface AiAnalysis {
  text: string;
  provider: string;
  model: string;
  ms: number;
}

export async function analyzeInsights(report: InsightsReport, recorte: string, question?: string): Promise<AiAnalysis> {
  const cfg = getUsableAiConfig();
  if (!cfg) throw new AppException(409, 'AI_NOT_CONFIGURED', 'Nenhum provedor de IA configurado. Um administrador cadastra em Configurações · Provedor de IA.');
  const prompt = `${summarizeForAi(report, recorte)}\n\n${question?.trim() ? `Pergunta do gestor: ${question.trim()}` : 'Escreva a análise.'}`;
  const started = performance.now();
  let text: string;
  try {
    text = (await createProvider({ ...cfg, maxTokens: 1500 }).chat(SYSTEM, prompt)).trim();
  } catch (err) {
    throw new AppException(502, 'AI_PROVIDER_ERROR', err instanceof Error ? err.message : String(err));
  }
  if (!text) throw new AppException(502, 'AI_EMPTY_ANSWER', 'O provedor de IA respondeu vazio.');
  return { text, provider: cfg.type, model: cfg.model, ms: Math.round(performance.now() - started) };
}
