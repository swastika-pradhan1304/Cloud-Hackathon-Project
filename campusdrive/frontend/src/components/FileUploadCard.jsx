import { useRef, useState } from 'react';
import { formatBytes } from '../utils/format.js';

export default function FileUploadCard({ onUpload, uploading }) {
  const inputRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!selectedFile) return;

    const ok = await onUpload(selectedFile);
    if (ok) {
      setSelectedFile(null);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  }

  return (
    <div className="card">
      <div className="card-header" style={{ marginBottom: '10px' }}>
        <div>
          <h3 className="card-title">Upload File</h3>
          <p className="muted-text" style={{ margin: '4px 0 0' }}>
            Allowed types: <strong>PDF, PNG, JPG, DOCX</strong>. Uploading a file
            with an existing name creates a new version (latest 3 versions kept).
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="upload-row">
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,.docx"
          onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
          disabled={uploading}
        />

        <button
          type="submit"
          className="btn btn-primary"
          disabled={!selectedFile || uploading}
        >
          {uploading ? 'Uploading...' : 'Upload to Cloud'}
        </button>

        {selectedFile && (
          <span className="muted-text">
            Selected: {selectedFile.name} ({formatBytes(selectedFile.size)})
          </span>
        )}
      </form>
    </div>
  );
}
