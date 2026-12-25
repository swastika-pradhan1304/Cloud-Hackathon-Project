import { useState } from 'react';
import { formatDateTime } from '../utils/format.js';

export default function ShareModal({ shareInfo, fileName, onClose }) {
  const [copied, setCopied] = useState(false);

  if (!shareInfo) return null;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(shareInfo.shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card">
        <div className="card-header">
          <h3 className="card-title">Shareable Download Link</h3>
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
            Close
          </button>
        </div>

        <p style={{ marginBottom: '12px' }}>
          File: <strong>{fileName}</strong>
        </p>

        <div className="code-box" style={{ marginBottom: '12px' }}>
          {shareInfo.shareUrl}
        </div>

        <div className="alert alert-info" style={{ marginBottom: '16px' }}>
          This link expires automatically in{' '}
          <strong>{shareInfo.expiresInMinutes} minutes</strong> (at{' '}
          {formatDateTime(shareInfo.expiresAt)}). After expiry, opening the link
          returns an expiration error.
        </div>

        <div className="action-group">
          <button type="button" className="btn btn-primary" onClick={handleCopy}>
            {copied ? 'Copied!' : 'Copy Link'}
          </button>
          <a
            href={shareInfo.shareUrl}
            target="_blank"
            rel="noreferrer"
            className="btn btn-secondary"
            style={{ textDecoration: 'none' }}
          >
            Open Link
          </a>
        </div>
      </div>
    </div>
  );
}
