import { useState } from 'react';
import { api } from '../api/client.js';

export default function TenantSetupPage({
  token,
  user,
  hasExistingTenants,
  onTenantReady,
  onCancel,
  onLogout,
}) {
  const [tenantName, setTenantName] = useState('');
  const [tenantType, setTenantType] = useState('Club');
  const [inviteCode, setInviteCode] = useState('');
  const [createLoading, setCreateLoading] = useState(false);
  const [joinLoading, setJoinLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleCreateTenant(e) {
    e.preventDefault();
    setError('');
    setCreateLoading(true);
    try {
      const res = await api.createTenant(token, {
        name: tenantName,
        type: tenantType,
      });
      onTenantReady(res.tenant);
    } catch (err) {
      setError(err.message);
    } finally {
      setCreateLoading(false);
    }
  }

  async function handleJoinTenant(e) {
    e.preventDefault();
    setError('');
    setJoinLoading(true);
    try {
      const res = await api.joinTenant(token, inviteCode);
      onTenantReady(res.tenant);
    } catch (err) {
      setError(err.message);
    } finally {
      setJoinLoading(false);
    }
  }

  return (
    <div className="center-page" style={{ flexDirection: 'column', gap: '16px' }}>
      <div style={{ width: '100%', maxWidth: '820px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '16px',
            flexWrap: 'wrap',
            gap: '10px',
          }}
        >
          <div className="brand-header" style={{ marginBottom: 0 }}>
            <span className="brand-badge">CD</span>
            <div>
              <h1 className="brand-title">CampusDrive</h1>
              <p className="muted-text" style={{ margin: 0 }}>
                Signed in as {user?.name} ({user?.email})
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            {hasExistingTenants && (
              <button type="button" className="btn btn-outline" onClick={onCancel}>
                Back to Dashboard
              </button>
            )}
            <button type="button" className="btn btn-outline" onClick={onLogout}>
              Log Out
            </button>
          </div>
        </div>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: '16px' }}>
            {error}
          </div>
        )}

        <div className="setup-grid">
          <div className="card">
            <h2 className="card-title" style={{ marginBottom: '6px' }}>
              Create a Club or Department
            </h2>
            <p className="muted-text" style={{ marginBottom: '16px' }}>
              You will become the <strong>Owner</strong> with 15 MB isolated cloud
              storage and an invitation code for members.
            </p>
            <form onSubmit={handleCreateTenant}>
              <div className="form-group">
                <label className="form-label" htmlFor="tenant-name">
                  Club / Department Name
                </label>
                <input
                  id="tenant-name"
                  className="form-input"
                  type="text"
                  placeholder="e.g. Robotics Club or CSE Department"
                  value={tenantName}
                  onChange={(e) => setTenantName(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="tenant-type">
                  Type
                </label>
                <select
                  id="tenant-type"
                  className="form-select"
                  value={tenantType}
                  onChange={(e) => setTenantType(e.target.value)}
                >
                  <option value="Club">Club</option>
                  <option value="Department">Department</option>
                </select>
              </div>

              <button
                className="btn btn-primary"
                type="submit"
                disabled={createLoading}
                style={{ width: '100%' }}
              >
                {createLoading ? 'Creating...' : 'Create Tenant'}
              </button>
            </form>
          </div>

          <div className="card">
            <h2 className="card-title" style={{ marginBottom: '6px' }}>
              Join with Invitation Code
            </h2>
            <p className="muted-text" style={{ marginBottom: '16px' }}>
              Enter an 8-character code shared by a club or department Owner to join
              as a <strong>Member</strong>.
            </p>
            <form onSubmit={handleJoinTenant}>
              <div className="form-group">
                <label className="form-label" htmlFor="invite-code">
                  Invitation Code
                </label>
                <input
                  id="invite-code"
                  className="form-input"
                  type="text"
                  placeholder="e.g. ABCD2345"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  required
                />
              </div>

              <button
                className="btn btn-secondary"
                type="submit"
                disabled={joinLoading}
                style={{ width: '100%' }}
              >
                {joinLoading ? 'Joining...' : 'Join Tenant'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
