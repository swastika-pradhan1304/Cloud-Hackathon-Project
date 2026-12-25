import { Router } from 'express';
import { createAuthController } from '../controllers/authController.js';

export function createAuthRoutes(database, requireAuth) {
  const router = Router();
  const controller = createAuthController(database);

  router.post('/signup', controller.signup);
  router.post('/login', controller.login);
  router.get('/me', requireAuth, controller.me);

  return router;
}
