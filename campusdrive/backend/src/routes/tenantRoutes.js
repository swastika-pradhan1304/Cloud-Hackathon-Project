import { Router } from 'express';
import { createTenantController } from '../controllers/tenantController.js';
import { createTenantMiddleware } from '../middleware/tenantMiddleware.js';

export function createTenantRoutes(database, requireAuth) {
  const router = Router();
  const controller = createTenantController(database);
  const requireTenantMemberFromParam = createTenantMiddleware(database, {
    fromParam: true,
  });

  router.use(requireAuth);

  router.get('/', controller.listTenants);
  router.post('/', controller.createTenant);
  router.post('/join', controller.joinTenant);
  router.get('/:id/usage', requireTenantMemberFromParam, controller.getUsage);
  router.get('/:id/members', requireTenantMemberFromParam, controller.getMembers);

  return router;
}
