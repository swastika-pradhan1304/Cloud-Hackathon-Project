import { Router } from 'express';
import { createShareController } from '../controllers/shareController.js';

export function createShareRoutes(database) {
  const router = Router();
  const controller = createShareController(database);

  router.get('/:token', controller.accessSharedFile);

  return router;
}
