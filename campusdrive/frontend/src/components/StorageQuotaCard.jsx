export default function StorageQuotaCard({ tenant, usage }) {
  const usedPercent = Math.min(100, Number(usage?.usedPercentage || 0));
  const fillClass =
    usedPercent >= 90 ? 'danger' : usedPercent >= 75 ? 'warning' : '';

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            {tenant?.name}{' '}
            <span
              className={`badge ${
                tenant?.role === 'owner' ? 'badge-owner' : 'badge-member'
              }`}
            >
              {tenant?.role === 'owner' ? 'Owner' : 'Member'}
            </span>
          </h2>
          <p className="muted-text" style={{ margin: '4px 0 0' }}>
            {tenant?.type} Workspace • Private tenant storage (15 MB limit)
          </p>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>
            {usage?.usedFormatted || '0 B'} / {usage?.quotaFormatted || '15.00 MB'}
          </div>
          <div className="muted-text" style={{ fontSize: '0.8125rem' }}>
            {usage?.remainingFormatted || '15.00 MB'} remaining
          </div>
        </div>
      </div>

      <div className="progress-track" aria-label="Tenant storage usage">
        <div
          className={`progress-fill ${fillClass}`}
          style={{ width: `${usedPercent}%` }}
        />
      </div>

      <div className="summary-grid" style={{ marginTop: '14px' }}>
        <div className="stat-card">
          <div className="stat-label">Storage Used</div>
          <div className="stat-value">{usage?.usedFormatted || '0 B'}</div>
          <div className="stat-subtext">{usedPercent}% of 15 MB quota</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Remaining Storage</div>
          <div className="stat-value">{usage?.remainingFormatted || '15.00 MB'}</div>
          <div className="stat-subtext">All retained versions count</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Stored Files</div>
          <div className="stat-value">{usage?.fileCount ?? 0}</div>
          <div className="stat-subtext">
            {usage?.versionCount ?? 0} total version(s) retained
          </div>
        </div>
      </div>
    </div>
  );
}
