import { Router } from 'express';
import { createActivityController } from '../controllers/activityController.js';
import { createTenantMiddleware } from '../middleware/tenantMiddleware.js';

export function createActivityRoutes(database, requireAuth) {
  const router = Router();
  const controller = createActivityController(database);
  const requireTenantMember = createTenantMiddleware(database);

  router.use(requireAuth);
  router.use(requireTenantMember);

  router.get('/', controller.listActivities);

  return router;
}
