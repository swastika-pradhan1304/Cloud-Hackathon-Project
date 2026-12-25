import { formatDateTime } from '../utils/format.js';

export default function FileTable({
  files,
  currentUser,
  userRole,
  busyFileId,
  onDownload,
  onShare,
  onViewVersions,
  onDelete,
}) {
  return (
    <div className="card">
      <div className="card-header">
        <h3 className="card-title">Tenant Files ({files.length})</h3>
      </div>

      {files.length === 0 ? (
        <div className="empty-state">
          No files uploaded yet. Use the upload form above to share PDF, PNG, JPG,
          or DOCX files with your workspace.
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>File Name</th>
                <th>Type</th>
                <th>Size</th>
                <th>Upload Date</th>
                <th>Uploaded By</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {files.map((file) => {
                const canDelete =
                  userRole === 'owner' || file.uploadedBy === currentUser?.id;
                const isBusy = busyFileId === file.id;

                return (
                  <tr key={file.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{file.name}</div>
                      <div className="muted-text" style={{ fontSize: '0.78rem' }}>
                        Active: v{file.currentVersionNumber} • {file.versionCount}{' '}
                        version(s)
                      </div>
                    </td>
                    <td>
                      <span className="badge">{file.typeLabel}</span>
                    </td>
                    <td>{file.sizeFormatted}</td>
                    <td>{formatDateTime(file.updatedAt || file.createdAt)}</td>
                    <td>{file.uploaderName}</td>
                    <td>
                      <div className="action-group">
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={isBusy}
                          onClick={() => onDownload(file)}
                        >
                          Download
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={isBusy}
                          onClick={() => onShare(file)}
                        >
                          Share
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={isBusy}
                          onClick={() => onViewVersions(file)}
                        >
                          Versions
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            disabled={isBusy}
                            onClick={() => onDelete(file)}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
