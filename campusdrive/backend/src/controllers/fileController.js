import crypto from 'node:crypto';
import { SYSTEM_CONFIG } from '../config/systemConfig.js';
import { AppError } from '../middleware/errorHandler.js';
import { formatBytes, getFileTypeLabel } from '../utils/formatters.js';
import {
  isValidUuid,
  sanitizeFileName,
  validateUploadedFileType,
} from '../utils/validators.js';

export function createFileController(database) {
  return {
    async listFiles(req, res, next) {
      try {
        const [files, usage] = await Promise.all([
          database.listTenantFiles(req.tenant.id),
          database.getTenantStorageUsage(req.tenant.id),
        ]);

        const formattedFiles = files.map((file) => ({
          ...file,
          typeLabel: getFileTypeLabel(file.mimeType, file.name),
          sizeFormatted: formatBytes(file.sizeBytes),
        }));

        res.json({
          success: true,
          files: formattedFiles,
          usage: {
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

    async uploadFile(req, res, next) {
      let uploadedStoragePath = null;

      try {
        if (!req.file) {
          throw new AppError(400, 'Please choose a file to upload.');
        }

        const typeCheck = validateUploadedFileType(req.file);
        if (!typeCheck.valid) {
          throw new AppError(400, typeCheck.message);
        }

        if (!req.file.size || req.file.size <= 0) {
          throw new AppError(400, 'Uploaded file cannot be empty.');
        }

        const cleanName = sanitizeFileName(req.file.originalname);
        if (!cleanName) {
          throw new AppError(400, 'Invalid file name.');
        }

        const existingFile = await database.findFileByTenantAndName(
          req.tenant.id,
          cleanName
        );
        const existingVersions = existingFile
          ? await database.listFileVersions(existingFile.id, req.tenant.id)
          : [];

        // If this filename already has MAX_FILE_VERSIONS (3), oldest versions beyond 2 will be pruned
        const versionsToPrune = existingFile
          ? existingVersions.slice(SYSTEM_CONFIG.MAX_FILE_VERSIONS - 1)
          : [];
        const prunedBytes = versionsToPrune.reduce(
          (sum, v) => sum + Number(v.size_bytes || 0),
          0
        );

        const currentUsage = await database.getTenantStorageUsage(req.tenant.id);
        const projectedUsedBytes =
          currentUsage.usedBytes - prunedBytes + req.file.size;

        if (projectedUsedBytes > SYSTEM_CONFIG.STORAGE_QUOTA_BYTES) {
          const remainingAfterPrune = Math.max(
            0,
            SYSTEM_CONFIG.STORAGE_QUOTA_BYTES - (currentUsage.usedBytes - prunedBytes)
          );
          throw new AppError(
            413,
            `Storage quota exceeded. Tenant limit is ${SYSTEM_CONFIG.STORAGE_QUOTA_MB} MB (${formatBytes(remainingAfterPrune)} remaining).`
          );
        }

        // Upload file buffer straight to Supabase Storage (never local disk)
        uploadedStoragePath = `tenants/${req.tenant.id}/${Date.now()}-${crypto.randomUUID()}-${cleanName}`;
        await database.uploadToStorage(
          uploadedStoragePath,
          req.file.buffer,
          req.file.mimetype
        );

        let fileRecord = existingFile;
        if (!fileRecord) {
          fileRecord = await database.createFileRecord({
            tenantId: req.tenant.id,
            name: cleanName,
            mimeType: req.file.mimetype,
            sizeBytes: req.file.size,
            uploadedBy: req.user.id,
          });
        }

        const nextVersionNumber =
          existingVersions.length > 0
            ? Number(existingVersions[0].version_number) + 1
            : 1;

        const newVersion = await database.createFileVersion({
          fileId: fileRecord.id,
          tenantId: req.tenant.id,
          versionNumber: nextVersionNumber,
          storagePath: uploadedStoragePath,
          sizeBytes: req.file.size,
          mimeType: req.file.mimetype,
          uploadedBy: req.user.id,
        });

        // Clear flag so cleanup only runs if DB steps fail before this point
        uploadedStoragePath = null;

        const updatedFile = await database.updateFileCurrentVersion({
          fileId: fileRecord.id,
          versionId: newVersion.id,
          sizeBytes: req.file.size,
          mimeType: req.file.mimetype,
          uploadedBy: req.user.id,
        });

        // Automatically delete versions older than the latest 3
        if (versionsToPrune.length > 0) {
          const pathsToRemove = versionsToPrune.map((v) => v.storage_path);
          await database.removeFromStorage(pathsToRemove);
          for (const oldVersion of versionsToPrune) {
            await database.deleteFileVersionById(oldVersion.id);
          }
        }

        await database.logActivity({
          tenantId: req.tenant.id,
          userId: req.user.id,
          userName: req.user.name,
          userEmail: req.user.email,
          action: 'UPLOAD',
          fileId: updatedFile.id,
          fileName: updatedFile.name,
          details: existingFile
            ? `Uploaded version v${nextVersionNumber} (${formatBytes(req.file.size)})`
            : `Uploaded new file v1 (${formatBytes(req.file.size)})`,
        });

        const updatedUsage = await database.getTenantStorageUsage(req.tenant.id);

        res.status(201).json({
          success: true,
          message: existingFile
            ? `Uploaded version v${nextVersionNumber} of ${updatedFile.name}.`
            : `Uploaded ${updatedFile.name}.`,
          file: {
            id: updatedFile.id,
            tenantId: updatedFile.tenant_id,
            name: updatedFile.name,
            mimeType: updatedFile.mime_type,
            typeLabel: getFileTypeLabel(updatedFile.mime_type, updatedFile.name),
            sizeBytes: Number(updatedFile.size_bytes),
            sizeFormatted: formatBytes(updatedFile.size_bytes),
            currentVersionId: updatedFile.current_version_id,
            currentVersionNumber: nextVersionNumber,
            updatedAt: updatedFile.updated_at,
          },
          usage: {
            ...updatedUsage,
            usedFormatted: formatBytes(updatedUsage.usedBytes),
            quotaFormatted: formatBytes(updatedUsage.quotaBytes),
            remainingFormatted: formatBytes(updatedUsage.remainingBytes),
          },
        });
      } catch (err) {
        // Roll back newly uploaded object if database insert failed
        if (uploadedStoragePath) {
          try {
            await database.removeFromStorage([uploadedStoragePath]);
          } catch (cleanupErr) {
            console.error('Failed to clean up storage object:', cleanupErr);
          }
        }
        next(err);
      }
    },

    async downloadFile(req, res, next) {
      try {
        const { id } = req.params;
        const { versionId } = req.query;

        if (!isValidUuid(id)) {
          throw new AppError(400, 'Invalid file ID.');
        }

        const file = await database.findFileByIdAndTenant(id, req.tenant.id);
        if (!file) {
          throw new AppError(404, 'File not found in this tenant.');
        }

        const targetVersionId = versionId || file.current_version_id;
        if (!targetVersionId || !isValidUuid(targetVersionId)) {
          throw new AppError(404, 'No active version found for this file.');
        }

        const version = await database.findFileVersionById(targetVersionId);
        if (
          !version ||
          version.file_id !== file.id ||
          version.tenant_id !== req.tenant.id
        ) {
          throw new AppError(404, 'Requested file version not found.');
        }

        const fileBuffer = await database.downloadFromStorage(version.storage_path);

        await database.logActivity({
          tenantId: req.tenant.id,
          userId: req.user.id,
          userName: req.user.name,
          userEmail: req.user.email,
          action: 'DOWNLOAD',
          fileId: file.id,
          fileName: file.name,
          details: `Downloaded version v${version.version_number}`,
        });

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

    async deleteFile(req, res, next) {
      try {
        const { id } = req.params;
        if (!isValidUuid(id)) {
          throw new AppError(400, 'Invalid file ID.');
        }

        const file = await database.findFileByIdAndTenant(id, req.tenant.id);
        if (!file) {
          throw new AppError(404, 'File not found in this tenant.');
        }

        // Owners can delete any tenant file; Members can delete files they uploaded
        if (
          req.membership.role !== 'owner' &&
          file.uploaded_by !== req.user.id
        ) {
          throw new AppError(
            403,
            'Only the file uploader or a tenant Owner can delete this file.'
          );
        }

        const versions = await database.listFileVersions(file.id, req.tenant.id);
        const storagePaths = versions.map((v) => v.storage_path);

        await database.removeFromStorage(storagePaths);
        await database.deleteFileById(file.id, req.tenant.id);

        await database.logActivity({
          tenantId: req.tenant.id,
          userId: req.user.id,
          userName: req.user.name,
          userEmail: req.user.email,
          action: 'DELETE',
          fileId: file.id,
          fileName: file.name,
          details: `Deleted file and ${versions.length} version(s)`,
        });

        const usage = await database.getTenantStorageUsage(req.tenant.id);

        res.json({
          success: true,
          message: `${file.name} deleted and storage freed.`,
          usage: {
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

    async listVersions(req, res, next) {
      try {
        const { id } = req.params;
        if (!isValidUuid(id)) {
          throw new AppError(400, 'Invalid file ID.');
        }

        const file = await database.findFileByIdAndTenant(id, req.tenant.id);
        if (!file) {
          throw new AppError(404, 'File not found in this tenant.');
        }

        const versions = await database.listFileVersions(file.id, req.tenant.id);

        res.json({
          success: true,
          file: {
            id: file.id,
            name: file.name,
            currentVersionId: file.current_version_id,
          },
          maxVersions: SYSTEM_CONFIG.MAX_FILE_VERSIONS,
          versions: versions.map((v) => ({
            id: v.id,
            versionNumber: v.version_number,
            sizeBytes: Number(v.size_bytes),
            sizeFormatted: formatBytes(v.size_bytes),
            mimeType: v.mime_type,
            typeLabel: getFileTypeLabel(v.mime_type, file.name),
            uploadedBy: v.uploaded_by,
            uploaderName: v.uploader?.name || 'Unknown',
            createdAt: v.created_at,
            isCurrent: v.id === file.current_version_id,
          })),
        });
      } catch (err) {
        next(err);
      }
    },

    async restoreVersion(req, res, next) {
      try {
        const { id, versionId } = req.params;
        if (!isValidUuid(id) || !isValidUuid(versionId)) {
          throw new AppError(400, 'Invalid file or version ID.');
        }

        const file = await database.findFileByIdAndTenant(id, req.tenant.id);
        if (!file) {
          throw new AppError(404, 'File not found in this tenant.');
        }

        const version = await database.findFileVersionById(versionId);
        if (
          !version ||
          version.file_id !== file.id ||
          version.tenant_id !== req.tenant.id
        ) {
          throw new AppError(404, 'Version not found for this file.');
        }

        const updatedFile = await database.updateFileCurrentVersion({
          fileId: file.id,
          versionId: version.id,
          sizeBytes: version.size_bytes,
          mimeType: version.mime_type,
        });

        await database.logActivity({
          tenantId: req.tenant.id,
          userId: req.user.id,
          userName: req.user.name,
          userEmail: req.user.email,
          action: 'RESTORE',
          fileId: file.id,
          fileName: file.name,
          details: `Restored active file to version v${version.version_number}`,
        });

        res.json({
          success: true,
          message: `Restored ${file.name} to version v${version.version_number}.`,
          file: {
            id: updatedFile.id,
            name: updatedFile.name,
            currentVersionId: updatedFile.current_version_id,
            currentVersionNumber: version.version_number,
            sizeBytes: Number(updatedFile.size_bytes),
            sizeFormatted: formatBytes(updatedFile.size_bytes),
            updatedAt: updatedFile.updated_at,
          },
        });
      } catch (err) {
        next(err);
      }
    },
  };
}
