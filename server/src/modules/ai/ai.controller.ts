import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { sendError } from '../../common/http/api-response.js';
import { z } from 'zod';
import { requireAuth } from '../../common/auth/auth.middleware.js';
import { sendOk } from '../../common/http/api-response.js';
import { logger } from '../../common/helpers/logger.helper.js';
import { writeRateLimit } from '../../common/middlewares/security.middleware.js';
import { recordAudit } from '../audit/audit.service.js';
import { requireReportScreen } from '../access/screen-access.service.js';
import { insightsFor } from '../insights/insights.controller.js';
import { analyzeInsights } from './ai-analyst.service.js';
import {
  AiConfigSaveSchema, AiModelsSchema, deleteAiConfig, getAiConfigView, listAiModels, saveAiConfig,
} from './ai-config.service.js';

/**
 * IA do painel.
 *
 *   /ai/config  — só administradores (Configurações · Provedor de IA). Nenhuma
 *                 resposta devolve a chave: só os 4 últimos caracteres.
 *   /ai/status  — qualquer pessoa logada: se há provedor (o botão aparece ou não).
 *   /ai/insights — a "Leitura da IA" da tela de Insights; exige a tela.
 */
export const aiRouter = Router();

/** Cada chamada custa dinheiro no provedor: poucas por minuto por pessoa. */
const aiCallRateLimit = rateLimit({
  windowMs: 60_000,
  limit: 6,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  // depois do requireAuth: a pessoa é conhecida (o IP, atrás do HUBBI, é o mesmo para todos)
  keyGenerator: (req) => req.user?.email ?? 'anon',
  handler: (_req, res) => sendError(res, 429, 'AI_RATE_LIMITED', 'Muitas análises seguidas. Espere um minuto.'),
});

aiRouter.get('/config', requireAuth({ role: 'ADMIN' }), (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  sendOk(res, getAiConfigView());
});

aiRouter.put('/config', writeRateLimit, requireAuth({ role: 'ADMIN' }), (req, res) => {
  const body = AiConfigSaveSchema.parse(req.body);
  const before = getAiConfigView();
  const { keyChanged } = saveAiConfig(body, req.user!.email);
  // a chave NUNCA vai para o log — só o fato de ter sido trocada
  recordAudit(req.user!, 'ai-config.update', 'Provedor de IA', [
    { field: 'Provedor', from: before.provider, to: body.provider },
    { field: 'Modelo', from: before.model, to: body.model },
    ...(keyChanged ? [{ field: 'Chave', from: before.maskedKey, to: 'nova' }] : []),
  ]);
  logger.info('ai', `provedor ${body.provider} · ${body.model} salvo por ${req.user!.email}`);
  sendOk(res, getAiConfigView());
});

aiRouter.delete('/config', writeRateLimit, requireAuth({ role: 'ADMIN' }), (req, res) => {
  const before = getAiConfigView();
  deleteAiConfig();
  recordAudit(req.user!, 'ai-config.delete', 'Provedor de IA', [{ field: 'Provedor', from: before.provider, to: null }]);
  logger.info('ai', `provedor removido por ${req.user!.email}`);
  sendOk(res, getAiConfigView());
});

/** POST, e não GET: a chave vai no corpo — na query string pararia no log de acesso. */
aiRouter.post('/config/models', writeRateLimit, requireAuth({ role: 'ADMIN' }), async (req, res, next) => {
  try {
    const body = AiModelsSchema.parse(req.body);
    sendOk(res, { models: await listAiModels(body) });
  } catch (err) {
    next(err);
  }
});

aiRouter.get('/status', requireAuth(), (_req, res) => {
  const view = getAiConfigView();
  sendOk(res, { configured: view.configured, provider: view.provider, model: view.model });
});

const AnalyzeSchema = z.object({
  question: z.string().trim().max(500).optional(),
  filters: z.record(z.string(), z.union([z.string().max(300), z.array(z.string().max(300)).max(300)])).optional(),
  recorte: z.string().max(500).optional(),
});

aiRouter.post('/insights', requireAuth(), requireReportScreen('insights'), aiCallRateLimit, async (req, res, next) => {
  try {
    const body = AnalyzeSchema.parse(req.body);
    const { data } = insightsFor(body.filters ?? {});
    const analysis = await analyzeInsights(data, body.recorte ?? '', body.question);
    logger.info('ai', `leitura dos insights por ${req.user!.email} (${analysis.provider} · ${analysis.model}, ${analysis.ms} ms)`);
    sendOk(res, analysis);
  } catch (err) {
    next(err);
  }
});
