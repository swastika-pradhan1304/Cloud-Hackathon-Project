const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000'
).replace(/\/$/, '');

async function request(path, { method = 'GET', token, tenantId, body, isFormData = false } = {}) {
  const headers = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (tenantId) {
    headers['x-tenant-id'] = tenantId;
  }
  if (body && !isFormData) {
    headers['Content-Type'] = 'application/json';
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body ? (isFormData ? body : JSON.stringify(body)) : undefined,
    });
  } catch {
    throw new Error(
      `Unable to reach the backend server at ${API_BASE_URL}. Make sure the backend is running.`
    );
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed with status ${response.status}`);
  }
  return data;
}

export const api = {
  baseUrl: API_BASE_URL,

  signup(payload) {
    return request('/api/auth/signup', { method: 'POST', body: payload });
  },

  login(payload) {
    return request('/api/auth/login', { method: 'POST', body: payload });
  },

  getMe(token) {
    return request('/api/auth/me', { token });
  },

  listTenants(token) {
    return request('/api/tenants', { token });
  },

  createTenant(token, payload) {
    return request('/api/tenants', { method: 'POST', token, body: payload });
  },

  joinTenant(token, inviteCode) {
    return request('/api/tenants/join', {
      method: 'POST',
      token,
      body: { inviteCode },
    });
  },

  getTenantUsage(token, tenantId) {
    return request(`/api/tenants/${tenantId}/usage`, { token });
  },

  getTenantMembers(token, tenantId) {
    return request(`/api/tenants/${tenantId}/members`, { token });
  },

  listFiles(token, tenantId) {
    return request('/api/files', { token, tenantId });
  },

  uploadFile(token, tenantId, file) {
    const formData = new FormData();
    formData.append('file', file);
    return request('/api/files', {
      method: 'POST',
      token,
      tenantId,
      body: formData,
      isFormData: true,
    });
  },

  async downloadFile(token, tenantId, fileId, fileName, versionId = null) {
    const query = versionId ? `?versionId=${encodeURIComponent(versionId)}` : '';
    const response = await fetch(`${API_BASE_URL}/api/files/${fileId}/download${query}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        'x-tenant-id': tenantId,
      },
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error || 'Failed to download file.');
    }

    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName || 'download';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  deleteFile(token, tenantId, fileId) {
    return request(`/api/files/${fileId}`, {
      method: 'DELETE',
      token,
      tenantId,
    });
  },

  listVersions(token, tenantId, fileId) {
    return request(`/api/files/${fileId}/versions`, { token, tenantId });
  },

  restoreVersion(token, tenantId, fileId, versionId) {
    return request(`/api/files/${fileId}/versions/${versionId}/restore`, {
      method: 'POST',
      token,
      tenantId,
    });
  },

  createShareLink(token, tenantId, fileId) {
    return request(`/api/files/${fileId}/share`, {
      method: 'POST',
      token,
      tenantId,
    });
  },

  listActivities(token, tenantId, limit = 25) {
    return request(`/api/activities?limit=${limit}`, { token, tenantId });
  },
};
