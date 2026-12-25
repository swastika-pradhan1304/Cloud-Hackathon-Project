import { useState } from 'react';
import { formatDateTime } from '../utils/format.js';

export default function TenantMembersView({ tenant, members }) {
  const [copied, setCopied] = useState(false);

  async function copyInviteCode() {
    if (!tenant?.inviteCode) return;
    try {
      await navigator.clipboard.writeText(tenant.inviteCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {tenant?.role === 'owner' && tenant?.inviteCode && (
        <div className="card">
          <div className="card-header" style={{ marginBottom: '8px' }}>
            <h3 className="card-title">Tenant Invitation Code</h3>
          </div>
          <p className="muted-text" style={{ marginBottom: '12px' }}>
            Share this code with students or faculty so they can join{' '}
            <strong>{tenant.name}</strong> as a Member.
          </p>
          <div className="upload-row">
            <div className="code-box" style={{ fontWeight: 700, letterSpacing: '0.08em' }}>
              {tenant.inviteCode}
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={copyInviteCode}>
              {copied ? 'Copied!' : 'Copy Code'}
            </button>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Workspace Members ({members.length})</h3>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Joined</th>
              </tr>
            </thead>
            <tbody>
              {members.map((member) => (
                <tr key={member.id}>
                  <td style={{ fontWeight: 600 }}>{member.name}</td>
                  <td>{member.email}</td>
                  <td>
                    <span
                      className={`badge ${
                        member.role === 'owner' ? 'badge-owner' : 'badge-member'
                      }`}
                    >
                      {member.role === 'owner' ? 'Owner' : 'Member'}
                    </span>
                  </td>
                  <td>{formatDateTime(member.joinedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
