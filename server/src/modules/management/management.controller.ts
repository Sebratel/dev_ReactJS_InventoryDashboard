import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../common/auth/auth.middleware.js';
import { todayIso } from '../../common/helpers/date.helper.js';
import { sendOk } from '../../common/http/api-response.js';
import { cacheKey, getCached, setCached } from '../../common/http/response-cache.js';
import { exportRateLimit, writeRateLimit } from '../../common/middlewares/security.middleware.js';
import { getModel, getPurchasingModel } from '../../model/model.store.js';
import { requireReportScreen } from '../access/screen-access.service.js';
import type { DataModel } from '../../model/model.types.js';
import { parseSelection, type FilterSelection, type FilterSpec } from '../reports/report-filter.js';
import {
  buildCreatedObjectsReport, buildFlatConsumptionReport, buildObsoleteEquipmentReport, buildProductivityReport,
  buildZteMovementsReport, buildZteUsedReport, ZTE_SPEC, type ComparisonReport,
} from './management.service.js';
import { buildPreNotesReport, donePreNotesCsv, PRE_NOTE_SPEC, preNotesCsv } from './pre-notes.service.js';
import { getProductivityStaff, getProductivityStaffNames, setProductivityStaff } from './productivity-staff.service.js';

/**
 * Seção GERENCIAL (Power BI "LOG - Gerencial"): só quem um administrador
 * liberou (e os próprios administradores). Filtro, só o de modelo nas telas de
 * ONU ZTE; os períodos são sempre os do relatório, contados a partir de hoje, então o dia entra na chave
 * do cache junto com a versão do modelo.
 */
export const managementReportsRouter = Router();

managementReportsRouter.use(requireAuth({ management: true }));

function respond<T>(res: Response, route: string, build: (model: DataModel, today: string) => T): void {
  const model = getModel();
  const today = todayIso();
  const key = cacheKey(model.version, `management/${route}@${today}`, {});
  let data = getCached<T>(key);
  if (data === undefined) {
    data = build(model, today);
    setCached(key, data);
  }
  sendOk(res, data, { modelVersion: model.version, builtAt: model.builtAt });
}

/** Telas de ONU ZTE: o modelo escolhido entra na chave do cache. */
function respondZte(req: Request, res: Response, route: string, build: (model: DataModel, today: string, selection: FilterSelection) => ComparisonReport): void {
  const selection = parseSelection(req.query, ZTE_SPEC as FilterSpec<unknown>);
  const models = JSON.stringify([...(selection.lists.model ?? [])].sort());
  respond(res, `${route}:${models}`, (model, today) => build(model, today, selection));
}

managementReportsRouter.get('/created-objects', requireReportScreen('created-objects'), (_req, res) => respond(res, 'created-objects', buildCreatedObjectsReport));
managementReportsRouter.get('/flat-consumption', requireReportScreen('flat-consumption'), (_req, res) => respond(res, 'flat-consumption', buildFlatConsumptionReport));
managementReportsRouter.get('/zte-movements', requireReportScreen('zte-movements'), (req, res) => respondZte(req, res, 'zte-movements', buildZteMovementsReport));
managementReportsRouter.get('/zte-used', requireReportScreen('zte-used'), (req, res) => respondZte(req, res, 'zte-used', buildZteUsedReport));
managementReportsRouter.get('/obsolete-equipment', requireReportScreen('obsolete-equipment'), (_req, res) => respond(res, 'obsolete-equipment', buildObsoleteEquipmentReport));
managementReportsRouter.get('/warehouse-productivity', requireReportScreen('warehouse-productivity'), (_req: Request, res) => {
  // a lista é editável: ela entra na chave, e uma alteração vale na hora
  const staff = getProductivityStaffNames();
  respond(res, `warehouse-productivity:${staff.join('|')}`, (model, today) => buildProductivityReport(model, staff, today));
});

/** PRÉ-NOTA: relida a cada minuto com as tabelas de Compras, então o cache segue a versão delas. */
managementReportsRouter.get('/pre-notes', requireReportScreen('pre-notes'), (req, res) => {
  const selection = parseSelection(req.query, PRE_NOTE_SPEC as FilterSpec<unknown>);
  const live = getPurchasingModel();
  const key = cacheKey(live.version, 'management/pre-notes', req.query as Record<string, unknown>);
  let data = getCached<ReturnType<typeof buildPreNotesReport>>(key);
  if (data === undefined) {
    data = buildPreNotesReport(live, selection);
    setCached(key, data);
  }
  sendOk(res, data, { modelVersion: live.version, builtAt: live.builtAt });
});

/** Os CSVs das pendentes (`detail`) e das que já passaram (`done`). */
const PRE_NOTE_EXPORTS = { detail: { file: 'pre-notas', build: preNotesCsv }, done: { file: 'pre-notas-passadas', build: donePreNotesCsv } };

/** Ficam aqui, e não em /reports/:report/exports, para passar pela trava do Gerencial. */
for (const [table, { file, build }] of Object.entries(PRE_NOTE_EXPORTS)) {
  managementReportsRouter.get(`/pre-notes/exports/${table}`, requireReportScreen('pre-notes'), exportRateLimit, (req, res) => {
    const csv = build(getPurchasingModel(), parseSelection(req.query, PRE_NOTE_SPEC as FilterSpec<unknown>));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${file}_${todayIso()}.csv"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(csv);
  });
}

/**
 * Quem aparece na "PRODUTIVIDADE ALMOX" — lista editável em Configurações por
 * administradores e por quem vê essa tela (acesso ao Gerencial e à tela), com as
 * sugestões de quem enviou romaneio nos dois meses da tela.
 */
export const productivityStaffRouter = Router();

const staffAccess = [requireAuth({ management: true }), requireReportScreen('warehouse-productivity')];

productivityStaffRouter.get('/', ...staffAccess, (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  sendOk(res, getProductivityStaff(getModel()));
});

const StaffBodySchema = z.strictObject({
  names: z.array(
    z.string().trim().min(1, 'Nome vazio.').max(120, 'Nome longo demais.'),
    { error: 'Envie a lista de nomes.' },
  ).max(100, 'No máximo 100 pessoas.'),
});

productivityStaffRouter.put('/', writeRateLimit, ...staffAccess, (req, res) => {
  const { names } = StaffBodySchema.parse(req.body);
  sendOk(res, setProductivityStaff(names, req.user!, getModel()));
});
