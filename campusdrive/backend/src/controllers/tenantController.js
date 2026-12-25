import { AppError } from '../middleware/errorHandler.js';
import { generateInviteCode } from '../utils/validators.js';
import { formatBytes } from '../utils/formatters.js';

export function createTenantController(database) {
  return {
    async listTenants(req, res, next) {
      try {
        const tenants = await database.listUserTenants(req.user.id);
        res.json({ success: true, tenants });
      } catch (err) {
        next(err);
      }
    },

    async createTenant(req, res, next) {
      try {
        const name = String(req.body?.name || '').trim();
        const rawType = String(req.body?.type || 'Club').trim();
        const type = rawType === 'Department' ? 'Department' : 'Club';

        if (name.length < 2 || name.length > 80) {
          throw new AppError(
            400,
            'Tenant name must be between 2 and 80 characters.'
          );
        }

        // Generate a unique invitation code
        let inviteCode = generateInviteCode();
        for (let attempt = 0; attempt < 5; attempt += 1) {
          const existing = await database.findTenantByInviteCode(inviteCode);
          if (!existing) break;
          inviteCode = generateInviteCode();
        }

        const tenant = await database.createTenantWithOwner({
          name,
          type,
          inviteCode,
          userId: req.user.id,
        });

        res.status(201).json({
          success: true,
          tenant: {
            id: tenant.id,
            name: tenant.name,
            type: tenant.type,
            role: 'owner',
            inviteCode: tenant.invite_code,
            createdAt: tenant.created_at,
          },
        });
      } catch (err) {
        next(err);
      }
    },

    async joinTenant(req, res, next) {
      try {
        const inviteCode = String(req.body?.inviteCode || '')
          .trim()
          .toUpperCase();

        if (!inviteCode) {
          throw new AppError(400, 'Invitation code is required.');
        }

        const tenant = await database.findTenantByInviteCode(inviteCode);
        if (!tenant) {
          throw new AppError(404, 'Invalid invitation code. No club or department found.');
        }

        const existingMembership = await database.getMembership(tenant.id, req.user.id);
        if (existingMembership) {
          throw new AppError(
            409,
            `You are already a ${existingMembership.role} of ${tenant.name}.`
          );
        }

        const membership = await database.addTenantMember({
          tenantId: tenant.id,
          userId: req.user.id,
          role: 'member',
        });

        res.status(200).json({
          success: true,
          tenant: {
            id: tenant.id,
            name: tenant.name,
            type: tenant.type,
            role: membership.role,
            inviteCode: null,
            createdAt: tenant.created_at,
          },
        });
      } catch (err) {
        next(err);
      }
    },

    async getUsage(req, res, next) {
      try {
        const usage = await database.getTenantStorageUsage(req.tenant.id);
        res.json({
          success: true,
          usage: {
            tenantId: req.tenant.id,
            tenantName: req.tenant.name,
            tenantType: req.tenant.type,
            role: req.membership.role,
            ...usage,
            usedFormatted: formatBytes(usage.usedBytes),
            quotaFormatted: formatBytes(usage.quotaBytes),
            remainingFormatted: formatBytes(usage.remainingBytes),
          },
        });
      } catch (err) {
        next(err);
      }
    },

    async getMembers(req, res, next) {
      try {
        const members = await database.listTenantMembers(req.tenant.id);
        res.json({
          success: true,
          tenant: {
            id: req.tenant.id,
            name: req.tenant.name,
            type: req.tenant.type,
            role: req.membership.role,
            inviteCode:
              req.membership.role === 'owner' ? req.tenant.invite_code : null,
          },
          members,
        });
      } catch (err) {
        next(err);
      }
    },
  };
}
