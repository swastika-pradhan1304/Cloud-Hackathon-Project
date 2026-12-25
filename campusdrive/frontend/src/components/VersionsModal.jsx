import { formatDateTime } from '../utils/format.js';

export default function VersionsModal({
  data,
  loading,
  restoringId,
  onDownloadVersion,
  onRestoreVersion,
  onClose,
}) {
  if (!data && !loading) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card">
        <div className="card-header">
          <div>
            <h3 className="card-title">
              File Versions {data?.file ? `— ${data.file.name}` : ''}
            </h3>
            <p className="muted-text" style={{ margin: '4px 0 0' }}>
              CampusDrive retains up to {data?.maxVersions || 3} latest versions per
              file. Older versions are deleted automatically.
            </p>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
            Close
          </button>
        </div>

        {loading ? (
          <div className="empty-state">Loading version history...</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Version</th>
                  <th>Size</th>
                  <th>Uploaded By</th>
                  <th>Date</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {(data?.versions || []).map((version) => (
                  <tr key={version.id}>
                    <td>
                      <strong>v{version.versionNumber}</strong>{' '}
                      {version.isCurrent && (
                        <span className="badge badge-download">Active</span>
                      )}
                    </td>
                    <td>{version.sizeFormatted}</td>
                    <td>{version.uploaderName}</td>
                    <td>{formatDateTime(version.createdAt)}</td>
                    <td>
                      <div className="action-group">
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() =>
                            onDownloadVersion(data.file, version.id, version.versionNumber)
                          }
                        >
                          Download
                        </button>
                        {!version.isCurrent && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={restoringId === version.id}
                            onClick={() => onRestoreVersion(data.file.id, version.id)}
                          >
                            {restoringId === version.id ? 'Restoring...' : 'Restore'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
