import { Router } from 'express';
import { requireAuth } from '../../common/auth/auth.middleware.js';
import { todayIso } from '../../common/helpers/date.helper.js';
import { sendOk } from '../../common/http/api-response.js';
import { cacheKey, getCached, setCached } from '../../common/http/response-cache.js';
import { getModel, getPurchasingModel } from '../../model/model.store.js';
import { requireReportScreen } from '../access/screen-access.service.js';
import { parseSelection, type FilterSpec } from '../reports/report-filter.js';
import { buildInsightsReport, INSIGHTS_SPEC, type InsightsReport } from './insights.service.js';

/**
 * INSIGHTS E PREVISÕES. Depende do modelo grande, das compras (relidas a
 * cada minuto) e do dia de hoje: os três entram na chave do cache.
 */
export const insightsRouter = Router();
insightsRouter.use(requireAuth(), requireReportScreen('insights'));

export function insightsFor(query: Record<string, unknown>): { data: InsightsReport; modelVersion: number; builtAt: string } {
  const selection = parseSelection(query, INSIGHTS_SPEC as FilterSpec<unknown>);
  const model = getModel();
  const purchasing = getPurchasingModel();
  const today = todayIso();
  const key = cacheKey(model.version, `insights@${today}#${purchasing.version}`, query);
  let data = getCached<InsightsReport>(key);
  if (data === undefined) {
    data = buildInsightsReport(model, purchasing, selection, today);
    setCached(key, data);
  }
  return { data, modelVersion: model.version, builtAt: model.builtAt };
}

insightsRouter.get('/', (req, res) => {
  const { data, modelVersion, builtAt } = insightsFor(req.query as Record<string, unknown>);
  sendOk(res, data, { modelVersion, builtAt });
});
