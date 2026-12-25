import { SYSTEM_CONFIG } from '../config/systemConfig.js';
import { AppError } from '../middleware/errorHandler.js';
import { generateShareToken, isValidUuid } from '../utils/validators.js';

export function createShareController(database) {
  return {
    async createShareLink(req, res, next) {
      try {
        const { id } = req.params;
        if (!isValidUuid(id)) {
          throw new AppError(400, 'Invalid file ID.');
        }

        const file = await database.findFileByIdAndTenant(id, req.tenant.id);
        if (!file) {
          throw new AppError(404, 'File not found in this tenant.');
        }

        const token = generateShareToken();
        const expiresAt = new Date(
          Date.now() + SYSTEM_CONFIG.SHARE_LINK_EXPIRY_MINUTES * 60 * 1000
        ).toISOString();

        const shareRecord = await database.createShareLink({
          fileId: file.id,
          tenantId: req.tenant.id,
          token,
          createdBy: req.user.id,
          expiresAt,
        });

        await database.logActivity({
          tenantId: req.tenant.id,
          userId: req.user.id,
          userName: req.user.name,
          userEmail: req.user.email,
          action: 'SHARE',
          fileId: file.id,
          fileName: file.name,
          details: `Generated ${SYSTEM_CONFIG.SHARE_LINK_EXPIRY_MINUTES}-minute shareable link`,
        });

        const baseUrl = `${req.protocol}://${req.get('host')}`;
        const shareUrl = `${baseUrl}/s/${shareRecord.token}`;

        res.status(201).json({
          success: true,
          share: {
            token: shareRecord.token,
            shareUrl,
            expiresAt: shareRecord.expires_at,
            expiresInMinutes: SYSTEM_CONFIG.SHARE_LINK_EXPIRY_MINUTES,
          },
        });
      } catch (err) {
        next(err);
      }
    },

    async accessSharedFile(req, res, next) {
      try {
        const { token } = req.params;
        if (!token || token.length < 16) {
          throw new AppError(404, 'Share link is invalid or no longer exists.');
        }

        const link = await database.findShareLinkByToken(token);
        if (!link) {
          throw new AppError(404, 'Share link is invalid or no longer exists.');
        }

        if (Date.now() > new Date(link.expires_at).getTime()) {
          throw new AppError(
            410,
            `This share link has expired. Share links expire automatically after ${SYSTEM_CONFIG.SHARE_LINK_EXPIRY_MINUTES} minutes.`
          );
        }

        const file = await database.findFileByIdAndTenant(
          link.file_id,
          link.tenant_id
        );
        if (!file || !file.current_version_id) {
          throw new AppError(404, 'The shared file is no longer available.');
        }

        const version = await database.findFileVersionById(file.current_version_id);
        if (!version) {
          throw new AppError(404, 'The shared file version is no longer available.');
        }

        const fileBuffer = await database.downloadFromStorage(version.storage_path);

        res.setHeader('Content-Type', version.mime_type || file.mime_type);
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${encodeURIComponent(file.name)}"`
        );
        res.setHeader('Content-Length', fileBuffer.length);
        res.send(fileBuffer);
      } catch (err) {
        next(err);
      }
    },
  };
}
