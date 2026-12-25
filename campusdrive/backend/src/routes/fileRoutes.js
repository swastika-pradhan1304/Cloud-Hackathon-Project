import { Router } from 'express';
import { createFileController } from '../controllers/fileController.js';
import { createShareController } from '../controllers/shareController.js';
import { createTenantMiddleware } from '../middleware/tenantMiddleware.js';
import { uploadSingleFile } from '../middleware/uploadMiddleware.js';

export function createFileRoutes(database, requireAuth) {
  const router = Router();
  const fileController = createFileController(database);
  const shareController = createShareController(database);
  const requireTenantMember = createTenantMiddleware(database);

  router.use(requireAuth);
  router.use(requireTenantMember);

  router.get('/', fileController.listFiles);
  router.post('/', uploadSingleFile, fileController.uploadFile);
  router.get('/:id/download', fileController.downloadFile);
  router.delete('/:id', fileController.deleteFile);
  router.get('/:id/versions', fileController.listVersions);
  router.post('/:id/versions/:versionId/restore', fileController.restoreVersion);
  router.post('/:id/share', shareController.createShareLink);

  return router;
}
