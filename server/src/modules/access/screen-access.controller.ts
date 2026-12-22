import { Router } from 'express';
import { requireAuth } from '../../common/auth/auth.middleware.js';
import { sendOk } from '../../common/http/api-response.js';
import { writeRateLimit } from '../../common/middlewares/security.middleware.js';
import { getScreenAccess, saveScreenAccess, ScreenAccessUpdateSchema } from './screen-access.service.js';

/** Acesso por tela — só administradores (Configurações · Acesso por tela). */
export const screenAccessRouter = Router();

screenAccessRouter.get('/', requireAuth({ role: 'ADMIN' }), (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  sendOk(res, getScreenAccess());
});

screenAccessRouter.put('/', writeRateLimit, requireAuth({ role: 'ADMIN' }), (req, res) => {
  const body = ScreenAccessUpdateSchema.parse(req.body);
  sendOk(res, saveScreenAccess(body, req.user!));
});
