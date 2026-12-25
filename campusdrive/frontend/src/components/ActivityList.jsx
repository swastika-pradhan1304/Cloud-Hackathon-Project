import { formatDateTime } from '../utils/format.js';

function getActionBadgeClass(action) {
  switch (action) {
    case 'UPLOAD':
      return 'badge badge-upload';
    case 'DOWNLOAD':
      return 'badge badge-download';
    case 'SHARE':
      return 'badge badge-share';
    case 'RESTORE':
      return 'badge badge-restore';
    case 'DELETE':
      return 'badge badge-delete';
    default:
      return 'badge';
  }
}

export default function ActivityList({ activities, title = 'Recent Activities' }) {
  return (
    <div className="card">
      <div className="card-header">
        <h3 className="card-title">{title}</h3>
      </div>

      {activities.length === 0 ? (
        <div className="empty-state">
          No activities recorded yet for this workspace.
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Action</th>
                <th>File</th>
                <th>Details</th>
                <th>User</th>
                <th>Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {activities.map((item) => (
                <tr key={item.id}>
                  <td>
                    <span className={getActionBadgeClass(item.action)}>
                      {item.action}
                    </span>
                  </td>
                  <td style={{ fontWeight: 500 }}>{item.fileName}</td>
                  <td className="muted-text">{item.details || '-'}</td>
                  <td>
                    <div>{item.userName}</div>
                    <div className="muted-text" style={{ fontSize: '0.78rem' }}>
                      {item.userEmail}
                    </div>
                  </td>
                  <td>{formatDateTime(item.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
