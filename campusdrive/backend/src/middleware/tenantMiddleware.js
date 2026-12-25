import { AppError } from './errorHandler.js';
import { isValidUuid } from '../utils/validators.js';

/**
 * Validates tenant membership on every protected tenant-scoped API request.
 * Reads tenant ID from route param (:id) or x-tenant-id header or query/body.
 */
export function createTenantMiddleware(database, { fromParam = false } = {}) {
  return async function requireTenantMembership(req, _res, next) {
    try {
      const tenantId = fromParam
        ? req.params.id
        : req.headers['x-tenant-id'] || req.query.tenantId || req.body?.tenantId;

      if (!tenantId) {
        throw new AppError(
          400,
          'Tenant ID is required. Please select or join a club/department.'
        );
      }

      if (!isValidUuid(tenantId)) {
        throw new AppError(400, 'Invalid tenant ID format.');
      }

      const tenant = await database.findTenantById(tenantId);
      if (!tenant) {
        throw new AppError(404, 'Tenant not found.');
      }

      const membership = await database.getMembership(tenantId, req.user.id);
      if (!membership) {
        throw new AppError(
          403,
          'Access denied. You are not a member of this tenant.'
        );
      }

      req.tenant = tenant;
      req.membership = membership;
      next();
    } catch (err) {
      next(err);
    }
  };
}
