import { getSupabaseClient } from '../config/supabase.js';
import { getEnvConfig } from '../config/env.js';
import { SYSTEM_CONFIG } from '../config/systemConfig.js';

/**
 * Database & Storage helper functions backed by Supabase PostgreSQL and Supabase Storage.
 * Accepts an optional client for dependency injection in tests; defaults to getSupabaseClient().
 */
export function createDatabase(customClient = null) {
  const client = () => customClient || getSupabaseClient();
  const bucketName = () => getEnvConfig().supabaseStorageBucket;

  return {
    async checkHealth() {
      const { error: dbError } = await client()
        .from('tenants')
        .select('id', { count: 'exact', head: true });
      if (dbError) throw dbError;

      const { data: bucket, error: bucketError } = await client().storage.getBucket(
        bucketName()
      );
      if (bucketError) throw bucketError;

      return {
        database: 'connected',
        storageBucket: bucket?.name || bucketName(),
      };
    },

    // --- Users ---
    async findUserByEmail(email) {
      const { data, error } = await client()
        .from('users')
        .select('id, name, email, password_hash, created_at')
        .eq('email', email.toLowerCase())
        .maybeSingle();

      if (error) throw error;
      return data;
    },

    async findUserById(userId) {
      const { data, error } = await client()
        .from('users')
        .select('id, name, email, created_at')
        .eq('id', userId)
        .maybeSingle();

      if (error) throw error;
      return data;
    },

    async createUser({ name, email, passwordHash }) {
      const { data, error } = await client()
        .from('users')
        .insert({
          name,
          email: email.toLowerCase(),
          password_hash: passwordHash,
        })
        .select('id, name, email, created_at')
        .single();

      if (error) throw error;
      return data;
    },

    // --- Tenants & Memberships ---
    async createTenantWithOwner({ name, type, inviteCode, userId }) {
      const { data: tenant, error: tenantError } = await client()
        .from('tenants')
        .insert({
          name,
          type,
          invite_code: inviteCode,
          created_by: userId,
        })
        .select('id, name, type, invite_code, created_by, created_at')
        .single();

      if (tenantError) throw tenantError;

      const { error: memberError } = await client()
        .from('tenant_members')
        .insert({
          tenant_id: tenant.id,
          user_id: userId,
          role: 'owner',
        });

      if (memberError) {
        // Roll back tenant row if membership insert fails
        await client().from('tenants').delete().eq('id', tenant.id);
        throw memberError;
      }

      return { ...tenant, role: 'owner' };
    },

    async findTenantByInviteCode(inviteCode) {
      const { data, error } = await client()
        .from('tenants')
        .select('id, name, type, invite_code, created_at')
        .eq('invite_code', inviteCode.trim().toUpperCase())
        .maybeSingle();

      if (error) throw error;
      return data;
    },

    async findTenantById(tenantId) {
      const { data, error } = await client()
        .from('tenants')
        .select('id, name, type, invite_code, created_by, created_at')
        .eq('id', tenantId)
        .maybeSingle();

      if (error) throw error;
      return data;
    },

    async getMembership(tenantId, userId) {
      const { data, error } = await client()
        .from('tenant_members')
        .select('id, tenant_id, user_id, role, joined_at')
        .eq('tenant_id', tenantId)
        .eq('user_id', userId)
        .maybeSingle();

      if (error) throw error;
      return data;
    },

    async addTenantMember({ tenantId, userId, role = 'member' }) {
      const { data, error } = await client()
        .from('tenant_members')
        .insert({
          tenant_id: tenantId,
          user_id: userId,
          role,
        })
        .select('id, tenant_id, user_id, role, joined_at')
        .single();

      if (error) throw error;
      return data;
    },

    async listUserTenants(userId) {
      const { data, error } = await client()
        .from('tenant_members')
        .select(
          `
          role,
          joined_at,
          tenants (
            id,
            name,
            type,
            invite_code,
            created_at
          )
        `
        )
        .eq('user_id', userId)
        .order('joined_at', { ascending: true });

      if (error) throw error;

      return (data || [])
        .filter((row) => row.tenants)
        .map((row) => ({
          id: row.tenants.id,
          name: row.tenants.name,
          type: row.tenants.type,
          role: row.role,
          joinedAt: row.joined_at,
          createdAt: row.tenants.created_at,
          // Only owners see the invitation code by default
          inviteCode: row.role === 'owner' ? row.tenants.invite_code : null,
        }));
    },

    async listTenantMembers(tenantId) {
      const { data, error } = await client()
        .from('tenant_members')
        .select(
          `
          id,
          role,
          joined_at,
          users (
            id,
            name,
            email
          )
        `
        )
        .eq('tenant_id', tenantId)
        .order('joined_at', { ascending: true });

      if (error) throw error;

      return (data || []).map((row) => ({
        id: row.users?.id || row.id,
        name: row.users?.name || 'Unknown User',
        email: row.users?.email || '',
        role: row.role,
        joinedAt: row.joined_at,
      }));
    },

    // --- Storage Quota Calculation ---
    async getTenantStorageUsage(tenantId) {
      const { data: versions, error: versionError } = await client()
        .from('file_versions')
        .select('id, file_id, size_bytes')
        .eq('tenant_id', tenantId);

      if (versionError) throw versionError;

      const { count: fileCount, error: fileCountError } = await client()
        .from('files')
        .select('id', { count: 'exact', head: true })
        .eq('tenant_id', tenantId);

      if (fileCountError) throw fileCountError;

      const usedBytes = (versions || []).reduce(
        (sum, v) => sum + Number(v.size_bytes || 0),
        0
      );
      const quotaBytes = SYSTEM_CONFIG.STORAGE_QUOTA_BYTES;
      const remainingBytes = Math.max(0, quotaBytes - usedBytes);
      const usedPercentage = Number(((usedBytes / quotaBytes) * 100).toFixed(2));

      return {
        usedBytes,
        quotaBytes,
        remainingBytes,
        usedPercentage,
        fileCount: fileCount || 0,
        versionCount: (versions || []).length,
      };
    },

    // --- Files & Versions ---
    async listTenantFiles(tenantId) {
      const { data: files, error } = await client()
        .from('files')
        .select(
          `
          id,
          tenant_id,
          name,
          mime_type,
          size_bytes,
          uploaded_by,
          current_version_id,
          created_at,
          updated_at,
          uploader:users!files_uploaded_by_fkey (
            id,
            name,
            email
          )
        `
        )
        .eq('tenant_id', tenantId)
        .order('updated_at', { ascending: false });

      if (error) throw error;

      const { data: versions, error: versionsError } = await client()
        .from('file_versions')
        .select('id, file_id, version_number')
        .eq('tenant_id', tenantId);

      if (versionsError) throw versionsError;

      const versionMap = new Map();
      const versionCountMap = new Map();

      for (const v of versions || []) {
        versionMap.set(v.id, v.version_number);
        versionCountMap.set(v.file_id, (versionCountMap.get(v.file_id) || 0) + 1);
      }

      return (files || []).map((file) => ({
        id: file.id,
        tenantId: file.tenant_id,
        name: file.name,
        mimeType: file.mime_type,
        sizeBytes: Number(file.size_bytes),
        uploadedBy: file.uploaded_by,
        uploaderName: file.uploader?.name || 'Unknown',
        uploaderEmail: file.uploader?.email || '',
        currentVersionId: file.current_version_id,
        currentVersionNumber: versionMap.get(file.current_version_id) || 1,
        versionCount: versionCountMap.get(file.id) || 1,
        createdAt: file.created_at,
        updatedAt: file.updated_at,
      }));
    },

    async findFileByTenantAndName(tenantId, fileName) {
      const { data, error } = await client()
        .from('files')
        .select('*')
        .eq('tenant_id', tenantId)
        .eq('name', fileName)
        .maybeSingle();

      if (error) throw error;
      return data;
    },

    async findFileByIdAndTenant(fileId, tenantId) {
      const { data, error } = await client()
        .from('files')
        .select('*')
        .eq('id', fileId)
        .eq('tenant_id', tenantId)
        .maybeSingle();

      if (error) throw error;
      return data;
    },

    async listFileVersions(fileId, tenantId) {
      const { data, error } = await client()
        .from('file_versions')
        .select(
          `
          id,
          file_id,
          tenant_id,
          version_number,
          storage_path,
          size_bytes,
          mime_type,
          uploaded_by,
          created_at,
          uploader:users!file_versions_uploaded_by_fkey (
            id,
            name,
            email
          )
        `
        )
        .eq('file_id', fileId)
        .eq('tenant_id', tenantId)
        .order('version_number', { ascending: false });

      if (error) throw error;
      return data || [];
    },

    async createFileRecord({ tenantId, name, mimeType, sizeBytes, uploadedBy }) {
      const { data, error } = await client()
        .from('files')
        .insert({
          tenant_id: tenantId,
          name,
          mime_type: mimeType,
          size_bytes: sizeBytes,
          uploaded_by: uploadedBy,
        })
        .select('*')
        .single();

      if (error) throw error;
      return data;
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
      const { data, error } = await client()
        .from('file_versions')
        .insert({
          file_id: fileId,
          tenant_id: tenantId,
          version_number: versionNumber,
          storage_path: storagePath,
          size_bytes: sizeBytes,
          mime_type: mimeType,
          uploaded_by: uploadedBy,
        })
        .select('*')
        .single();

      if (error) throw error;
      return data;
    },

    async updateFileCurrentVersion({ fileId, versionId, sizeBytes, mimeType, uploadedBy }) {
      const updates = {
        current_version_id: versionId,
        size_bytes: sizeBytes,
        mime_type: mimeType,
        updated_at: new Date().toISOString(),
      };
      if (uploadedBy) {
        updates.uploaded_by = uploadedBy;
      }

      const { data, error } = await client()
        .from('files')
        .update(updates)
        .eq('id', fileId)
        .select('*')
        .single();

      if (error) throw error;
      return data;
    },

    async deleteFileVersionById(versionId) {
      const { error } = await client()
        .from('file_versions')
        .delete()
        .eq('id', versionId);

      if (error) throw error;
    },

    async deleteFileById(fileId, tenantId) {
      const { error } = await client()
        .from('files')
        .delete()
        .eq('id', fileId)
        .eq('tenant_id', tenantId);

      if (error) throw error;
    },

    // --- Supabase Storage Operations ---
    async uploadToStorage(storagePath, buffer, contentType) {
      const { data, error } = await client()
        .storage.from(bucketName())
        .upload(storagePath, buffer, {
          contentType,
          upsert: false,
        });

      if (error) throw error;
      return data;
    },

    async downloadFromStorage(storagePath) {
      const { data, error } = await client()
        .storage.from(bucketName())
        .download(storagePath);

      if (error) throw error;
      const arrayBuffer = await data.arrayBuffer();
      return Buffer.from(arrayBuffer);
    },

    async removeFromStorage(storagePaths) {
      const paths = (Array.isArray(storagePaths) ? storagePaths : [storagePaths]).filter(
        Boolean
      );
      if (paths.length === 0) return;

      const { error } = await client().storage.from(bucketName()).remove(paths);
      if (error) throw error;
    },

    // --- Shareable Links ---
    async createShareLink({ fileId, tenantId, token, createdBy, expiresAt }) {
      const { data, error } = await client()
        .from('share_links')
        .insert({
          file_id: fileId,
          tenant_id: tenantId,
          token,
          created_by: createdBy,
          expires_at: expiresAt,
        })
        .select('*')
        .single();

      if (error) throw error;
      return data;
    },

    async findShareLinkByToken(token) {
      const { data, error } = await client()
        .from('share_links')
        .select('*')
        .eq('token', token)
        .maybeSingle();

      if (error) throw error;
      return data;
    },

    async findFileVersionById(versionId) {
      const { data, error } = await client()
        .from('file_versions')
        .select('*')
        .eq('id', versionId)
        .maybeSingle();

      if (error) throw error;
      return data;
    },

    // --- Activity Logs ---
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
      const { data, error } = await client()
        .from('activity_logs')
        .insert({
          tenant_id: tenantId,
          user_id: userId,
          user_name: userName,
          user_email: userEmail,
          action,
          file_id: fileId,
          file_name: fileName,
          details,
        })
        .select('*')
        .single();

      if (error) throw error;
      return data;
    },

    async listTenantActivities(tenantId, limit = 25) {
      const { data, error } = await client()
        .from('activity_logs')
        .select('*')
        .eq('tenant_id', tenantId)
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error) throw error;
      return data || [];
    },
  };
}

export const db = createDatabase();
