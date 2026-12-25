import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createApp } from '../src/app.js';
import { SYSTEM_CONFIG } from '../src/config/systemConfig.js';
import { formatBytes } from '../src/utils/formatters.js';

// Set test JWT secret before exercising auth routes
process.env.JWT_SECRET = 'campusdrive-test-secret-key';

/**
 * Minimal in-memory test database implementing the exact same contract as src/db/database.js
 * so route logic, auth, tenant isolation, quota, versioning, share expiry, and activity logs
 * can be verified end-to-end over real HTTP requests without external network dependencies.
 */
function createTestDatabase() {
  const users = [];
  const tenants = [];
  const memberships = [];
  const files = [];
  const fileVersions = [];
  const shareLinks = [];
  const activityLogs = [];
  const storage = new Map();

  return {
    storage,
    shareLinks,

    async findUserByEmail(email) {
      return users.find((u) => u.email === email.toLowerCase()) || null;
    },

    async findUserById(userId) {
      const user = users.find((u) => u.id === userId);
      if (!user) return null;
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        created_at: user.created_at,
      };
    },

    async createUser({ name, email, passwordHash }) {
      const user = {
        id: crypto.randomUUID(),
        name,
        email: email.toLowerCase(),
        password_hash: passwordHash,
        created_at: new Date().toISOString(),
      };
      users.push(user);
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        created_at: user.created_at,
      };
    },

    async createTenantWithOwner({ name, type, inviteCode, userId }) {
      const tenant = {
        id: crypto.randomUUID(),
        name,
        type,
        invite_code: inviteCode,
        created_by: userId,
        created_at: new Date().toISOString(),
      };
      tenants.push(tenant);
      memberships.push({
        id: crypto.randomUUID(),
        tenant_id: tenant.id,
        user_id: userId,
        role: 'owner',
        joined_at: new Date().toISOString(),
      });
      return { ...tenant, role: 'owner' };
    },

    async findTenantByInviteCode(inviteCode) {
      return (
        tenants.find((t) => t.invite_code === inviteCode.trim().toUpperCase()) || null
      );
    },

    async findTenantById(tenantId) {
      return tenants.find((t) => t.id === tenantId) || null;
    },

    async getMembership(tenantId, userId) {
      return (
        memberships.find((m) => m.tenant_id === tenantId && m.user_id === userId) ||
        null
      );
    },

    async addTenantMember({ tenantId, userId, role = 'member' }) {
      const membership = {
        id: crypto.randomUUID(),
        tenant_id: tenantId,
        user_id: userId,
        role,
        joined_at: new Date().toISOString(),
      };
      memberships.push(membership);
      return membership;
    },

    async listUserTenants(userId) {
      return memberships
        .filter((m) => m.user_id === userId)
        .map((m) => {
          const t = tenants.find((item) => item.id === m.tenant_id);
          return {
            id: t.id,
            name: t.name,
            type: t.type,
            role: m.role,
            joinedAt: m.joined_at,
            createdAt: t.created_at,
            inviteCode: m.role === 'owner' ? t.invite_code : null,
          };
        });
    },

    async listTenantMembers(tenantId) {
      return memberships
        .filter((m) => m.tenant_id === tenantId)
        .map((m) => {
          const u = users.find((user) => user.id === m.user_id);
          return {
            id: u.id,
            name: u.name,
            email: u.email,
            role: m.role,
            joinedAt: m.joined_at,
          };
        });
    },

    async getTenantStorageUsage(tenantId) {
      const tenantVersions = fileVersions.filter((v) => v.tenant_id === tenantId);
      const tenantFiles = files.filter((f) => f.tenant_id === tenantId);
      const usedBytes = tenantVersions.reduce((s, v) => s + Number(v.size_bytes), 0);
      const quotaBytes = SYSTEM_CONFIG.STORAGE_QUOTA_BYTES;
      const remainingBytes = Math.max(0, quotaBytes - usedBytes);
      return {
        usedBytes,
        quotaBytes,
        remainingBytes,
        usedPercentage: Number(((usedBytes / quotaBytes) * 100).toFixed(2)),
        fileCount: tenantFiles.length,
        versionCount: tenantVersions.length,
      };
    },

    async listTenantFiles(tenantId) {
      return files
        .filter((f) => f.tenant_id === tenantId)
        .map((f) => {
          const uploader = users.find((u) => u.id === f.uploaded_by);
          const fVersions = fileVersions.filter((v) => v.file_id === f.id);
          const activeV = fVersions.find((v) => v.id === f.current_version_id);
          return {
            id: f.id,
            tenantId: f.tenant_id,
            name: f.name,
            mimeType: f.mime_type,
            sizeBytes: Number(f.size_bytes),
            uploadedBy: f.uploaded_by,
            uploaderName: uploader?.name || 'Unknown',
            uploaderEmail: uploader?.email || '',
            currentVersionId: f.current_version_id,
            currentVersionNumber: activeV?.version_number || 1,
            versionCount: fVersions.length,
            createdAt: f.created_at,
            updatedAt: f.updated_at,
          };
        });
    },

    async findFileByTenantAndName(tenantId, fileName) {
      return (
        files.find((f) => f.tenant_id === tenantId && f.name === fileName) || null
      );
    },

    async findFileByIdAndTenant(fileId, tenantId) {
      return (
        files.find((f) => f.id === fileId && f.tenant_id === tenantId) || null
      );
    },

    async listFileVersions(fileId, tenantId) {
      return fileVersions
        .filter((v) => v.file_id === fileId && v.tenant_id === tenantId)
        .sort((a, b) => b.version_number - a.version_number)
        .map((v) => ({
          ...v,
          uploader: users.find((u) => u.id === v.uploaded_by) || null,
        }));
    },

    async createFileRecord({ tenantId, name, mimeType, sizeBytes, uploadedBy }) {
      const now = new Date().toISOString();
      const record = {
        id: crypto.randomUUID(),
        tenant_id: tenantId,
        name,
        mime_type: mimeType,
        size_bytes: sizeBytes,
        uploaded_by: uploadedBy,
        current_version_id: null,
        created_at: now,
        updated_at: now,
      };
      files.push(record);
      return record;
    },

    async createFileVersion({
      fileId,
      tenantId,
      versionNumber,
      storagePath,
      sizeBytes,
      mimeType,
      uploadedBy,
    }) {
      const version = {
        id: crypto.randomUUID(),
        file_id: fileId,
        tenant_id: tenantId,
        version_number: versionNumber,
        storage_path: storagePath,
        size_bytes: sizeBytes,
        mime_type: mimeType,
        uploaded_by: uploadedBy,
        created_at: new Date().toISOString(),
      };
      fileVersions.push(version);
      return version;
    },

    async updateFileCurrentVersion({
      fileId,
      versionId,
      sizeBytes,
      mimeType,
      uploadedBy,
    }) {
      const file = files.find((f) => f.id === fileId);
      file.current_version_id = versionId;
      file.size_bytes = sizeBytes;
      file.mime_type = mimeType;
      file.updated_at = new Date().toISOString();
      if (uploadedBy) file.uploaded_by = uploadedBy;
      return file;
    },

    async deleteFileVersionById(versionId) {
      const idx = fileVersions.findIndex((v) => v.id === versionId);
      if (idx !== -1) fileVersions.splice(idx, 1);
    },

    async deleteFileById(fileId, tenantId) {
      for (let i = fileVersions.length - 1; i >= 0; i -= 1) {
        if (fileVersions[i].file_id === fileId) fileVersions.splice(i, 1);
      }
      for (let i = shareLinks.length - 1; i >= 0; i -= 1) {
        if (shareLinks[i].file_id === fileId) shareLinks.splice(i, 1);
      }
      const idx = files.findIndex((f) => f.id === fileId && f.tenant_id === tenantId);
      if (idx !== -1) files.splice(idx, 1);
    },

    async uploadToStorage(storagePath, buffer) {
      storage.set(storagePath, Buffer.from(buffer));
      return { path: storagePath };
    },

    async downloadFromStorage(storagePath) {
      const buf = storage.get(storagePath);
      if (!buf) throw new Error('Storage object missing');
      return buf;
    },

    async removeFromStorage(storagePaths) {
      for (const p of storagePaths) {
        storage.delete(p);
      }
    },

    async createShareLink({ fileId, tenantId, token, createdBy, expiresAt }) {
      const link = {
        id: crypto.randomUUID(),
        file_id: fileId,
        tenant_id: tenantId,
        token,
        created_by: createdBy,
        expires_at: expiresAt,
        created_at: new Date().toISOString(),
      };
      shareLinks.push(link);
      return link;
    },

    async findShareLinkByToken(token) {
      return shareLinks.find((s) => s.token === token) || null;
    },

    async findFileVersionById(versionId) {
      return fileVersions.find((v) => v.id === versionId) || null;
    },

    async logActivity({
      tenantId,
      userId,
      userName,
      userEmail,
      action,
      fileId = null,
      fileName,
      details = null,
    }) {
      const log = {
        id: crypto.randomUUID(),
        tenant_id: tenantId,
        user_id: userId,
        user_name: userName,
        user_email: userEmail,
        action,
        file_id: fileId,
        file_name: fileName,
        details,
        created_at: new Date().toISOString(),
      };
      activityLogs.unshift(log);
      return log;
    },

    async listTenantActivities(tenantId, limit = 25) {
      return activityLogs.filter((a) => a.tenant_id === tenantId).slice(0, limit);
    },
  };
}

async function startTestServer() {
  const db = createTestDatabase();
  const app = createApp(db);
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    db,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

async function uploadTestFile(baseUrl, token, tenantId, filename, contentBuffer, mimeType) {
  const form = new FormData();
  const blob = new Blob([contentBuffer], { type: mimeType });
  form.append('file', blob, filename);

  const res = await fetch(`${baseUrl}/api/files`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'x-tenant-id': tenantId,
    },
    body: form,
  });
  const body = await res.json();
  return { status: res.status, body };
}

test('System config & formatters match CampusDrive specifications', () => {
  assert.equal(SYSTEM_CONFIG.STORAGE_QUOTA_MB, 15);
  assert.equal(SYSTEM_CONFIG.STORAGE_QUOTA_BYTES, 15 * 1024 * 1024);
  assert.equal(SYSTEM_CONFIG.SHARE_LINK_EXPIRY_MINUTES, 10);
  assert.equal(SYSTEM_CONFIG.MAX_FILE_VERSIONS, 3);
  assert.deepEqual(SYSTEM_CONFIG.ALLOWED_TYPE_LABELS, ['PDF', 'PNG', 'JPG', 'DOCX']);
  assert.equal(formatBytes(1024), '1.00 KB');
});

test('End-to-end API flow: auth, tenants, isolation, quota, versioning, share expiry, and activities', async () => {
  const srv = await startTestServer();

  try {
    // 1. Health check
    const healthRes = await fetch(`${srv.baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.status, 'ok');
    assert.equal(healthJson.limits.storageQuotaMB, 15);

    // 2. Signup Owner & Member
    const ownerSignup = await fetch(`${srv.baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Alice Owner',
        email: 'alice@college.edu',
        password: 'password123',
      }),
    }).then((r) => r.json());
    assert.equal(ownerSignup.success, true);

    const memberSignup = await fetch(`${srv.baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Bob Member',
        email: 'bob@college.edu',
        password: 'password123',
      }),
    }).then((r) => r.json());
    assert.equal(memberSignup.success, true);

    const outsiderSignup = await fetch(`${srv.baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Eve Outsider',
        email: 'eve@college.edu',
        password: 'password123',
      }),
    }).then((r) => r.json());

    // 3. Owner creates Robotics Club tenant; Bob joins via invite code
    const createTenantRes = await fetch(`${srv.baseUrl}/api/tenants`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerSignup.token}`,
      },
      body: JSON.stringify({ name: 'Robotics Club', type: 'Club' }),
    }).then((r) => r.json());
    assert.equal(createTenantRes.success, true);
    assert.equal(createTenantRes.tenant.role, 'owner');
    const tenantId = createTenantRes.tenant.id;
    const inviteCode = createTenantRes.tenant.inviteCode;
    assert.ok(inviteCode);

    const joinRes = await fetch(`${srv.baseUrl}/api/tenants/join`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${memberSignup.token}`,
      },
      body: JSON.stringify({ inviteCode }),
    }).then((r) => r.json());
    assert.equal(joinRes.success, true);
    assert.equal(joinRes.tenant.role, 'member');
    assert.equal(joinRes.tenant.inviteCode, null);

    // 4. Tenant Isolation: Eve (outsider) cannot access Robotics Club files or usage
    const outsiderFiles = await fetch(`${srv.baseUrl}/api/files`, {
      headers: {
        Authorization: `Bearer ${outsiderSignup.token}`,
        'x-tenant-id': tenantId,
      },
    });
    assert.equal(outsiderFiles.status, 403);

    const outsiderUsage = await fetch(`${srv.baseUrl}/api/tenants/${tenantId}/usage`, {
      headers: { Authorization: `Bearer ${outsiderSignup.token}` },
    });
    assert.equal(outsiderUsage.status, 403);

    // 5. Disallowed file type is rejected
    const badUpload = await uploadTestFile(
      srv.baseUrl,
      ownerSignup.token,
      tenantId,
      'script.txt',
      Buffer.from('hello'),
      'text/plain'
    );
    assert.equal(badUpload.status, 400);

    // 6. File Versioning: upload 4 versions of syllabus.pdf, verify only latest 3 are kept
    for (let v = 1; v <= 4; v += 1) {
      const up = await uploadTestFile(
        srv.baseUrl,
        ownerSignup.token,
        tenantId,
        'syllabus.pdf',
        Buffer.from(`PDF-CONTENT-V${v}`),
        'application/pdf'
      );
      assert.equal(up.status, 201);
      assert.equal(up.body.file.currentVersionNumber, v);
    }

    const filesList = await fetch(`${srv.baseUrl}/api/files`, {
      headers: {
        Authorization: `Bearer ${memberSignup.token}`,
        'x-tenant-id': tenantId,
      },
    }).then((r) => r.json());
    assert.equal(filesList.files.length, 1);
    assert.equal(filesList.files[0].versionCount, 3);
    const fileId = filesList.files[0].id;

    const versionsRes = await fetch(`${srv.baseUrl}/api/files/${fileId}/versions`, {
      headers: {
        Authorization: `Bearer ${memberSignup.token}`,
        'x-tenant-id': tenantId,
      },
    }).then((r) => r.json());
    assert.deepEqual(
      versionsRes.versions.map((v) => v.versionNumber),
      [4, 3, 2]
    );
    assert.equal(srv.db.storage.size, 3);

    // Restore version v2 and verify download serves v2 bytes
    const v2 = versionsRes.versions.find((v) => v.versionNumber === 2);
    const restoreRes = await fetch(
      `${srv.baseUrl}/api/files/${fileId}/versions/${v2.id}/restore`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${memberSignup.token}`,
          'x-tenant-id': tenantId,
        },
      }
    ).then((r) => r.json());
    assert.equal(restoreRes.success, true);
    assert.equal(restoreRes.file.currentVersionNumber, 2);

    const downloadRes = await fetch(`${srv.baseUrl}/api/files/${fileId}/download`, {
      headers: {
        Authorization: `Bearer ${memberSignup.token}`,
        'x-tenant-id': tenantId,
      },
    });
    assert.equal(downloadRes.status, 200);
    assert.equal(await downloadRes.text(), 'PDF-CONTENT-V2');

    // 7. Share link generation & expiry
    const shareRes = await fetch(`${srv.baseUrl}/api/files/${fileId}/share`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${memberSignup.token}`,
        'x-tenant-id': tenantId,
      },
    }).then((r) => r.json());
    assert.equal(shareRes.success, true);
    assert.equal(shareRes.share.expiresInMinutes, 10);

    const sharedDownload = await fetch(
      `${srv.baseUrl}/s/${shareRes.share.token}`
    );
    assert.equal(sharedDownload.status, 200);
    assert.equal(await sharedDownload.text(), 'PDF-CONTENT-V2');

    // Simulate expired link (11 minutes in the past)
    const linkRecord = srv.db.shareLinks.find(
      (l) => l.token === shareRes.share.token
    );
    linkRecord.expires_at = new Date(Date.now() - 11 * 60 * 1000).toISOString();

    const expiredDownload = await fetch(
      `${srv.baseUrl}/s/${shareRes.share.token}`
    );
    assert.equal(expiredDownload.status, 410);
    const expiredBody = await expiredDownload.json();
    assert.match(expiredBody.error, /expired/i);

    // 8. Quota enforcement (15 MB limit)
    const tenMbBuffer = Buffer.alloc(10 * 1024 * 1024, 1);
    const upload10Mb = await uploadTestFile(
      srv.baseUrl,
      ownerSignup.token,
      tenantId,
      'diagram.png',
      tenMbBuffer,
      'image/png'
    );
    assert.equal(upload10Mb.status, 201);

    const sixMbBuffer = Buffer.alloc(6 * 1024 * 1024, 2);
    const uploadOverQuota = await uploadTestFile(
      srv.baseUrl,
      ownerSignup.token,
      tenantId,
      'photo.jpg',
      sixMbBuffer,
      'image/jpeg'
    );
    assert.equal(uploadOverQuota.status, 413);
    assert.match(uploadOverQuota.body.error, /quota exceeded/i);

    // 9. Deleting diagram.png frees storage immediately
    const diagramId = upload10Mb.body.file.id;
    const deleteRes = await fetch(`${srv.baseUrl}/api/files/${diagramId}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${ownerSignup.token}`,
        'x-tenant-id': tenantId,
      },
    }).then((r) => r.json());
    assert.equal(deleteRes.success, true);

    const usageAfterDelete = await fetch(
      `${srv.baseUrl}/api/tenants/${tenantId}/usage`,
      {
        headers: { Authorization: `Bearer ${ownerSignup.token}` },
      }
    ).then((r) => r.json());
    assert.ok(usageAfterDelete.usage.usedBytes < 1024);

    // Now the 6 MB upload succeeds
    const uploadAfterFree = await uploadTestFile(
      srv.baseUrl,
      ownerSignup.token,
      tenantId,
      'photo.jpg',
      sixMbBuffer,
      'image/jpeg'
    );
    assert.equal(uploadAfterFree.status, 201);

    // 10. Activity logs captured all 5 action types
    const activitiesRes = await fetch(`${srv.baseUrl}/api/activities`, {
      headers: {
        Authorization: `Bearer ${ownerSignup.token}`,
        'x-tenant-id': tenantId,
      },
    }).then((r) => r.json());
    const actions = new Set(activitiesRes.activities.map((a) => a.action));
    assert.deepEqual(
      actions,
      new Set(['UPLOAD', 'DOWNLOAD', 'SHARE', 'RESTORE', 'DELETE'])
    );
  } finally {
    await srv.close();
  }
});
