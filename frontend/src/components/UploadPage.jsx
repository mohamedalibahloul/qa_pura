import { useState, useRef } from 'react'
import axios from 'axios'

export default function UploadPage({ onResults }) {
  const [file, setFile] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef()

  function handleDrop(e) {
    e.preventDefault()
    setDragging(false)
    const f = e.dataTransfer.files[0]
    if (f) validateAndSet(f)
  }

  function handleFile(e) {
    const f = e.target.files[0]
    if (f) validateAndSet(f)
  }

  function validateAndSet(f) {
    setError('')
    if (!f.name.endsWith('.json')) {
      setError('Please upload a valid JSON file.')
      return
    }
    setFile(f)
  }

  async function handleSubmit() {
    if (!file) return
    setLoading(true)
    setError('')
    try {
      const form = new FormData()
      form.append('report', file)
      const { data } = await axios.post('/api/parse', form)
      onResults(data)
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to parse the report. Please check the file format.')
    } finally {
      setLoading(false)
    }
  }

  function formatSize(bytes) {
    if (bytes < 1024) return bytes + ' B'
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
  }

  return (
    <div className="upload-page">
      <div className="upload-left">
        <div className="upload-brand">
          <div className="brand-logo">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <div className="brand-name">QA <span>Pura</span></div>
        </div>

        <h1 className="upload-headline">
          Testing<br />
          <span className="highlight">Dashboard</span>
        </h1>

        <p className="upload-subtitle">
          Upload your Jest test reports and instantly visualize your QA results with beautiful, interactive charts.
        </p>

        <div className="upload-features">
          {['Instant test result analysis', 'Beautiful interactive charts', 'Failed test deep-dive', 'Suite-by-suite breakdown'].map(f => (
            <div className="feature-item" key={f}>
              <div className="feature-dot" />
              {f}
            </div>
          ))}
        </div>
      </div>

      <div className="upload-right">
        <div className="upload-card">
          <div className="upload-card-title">Load Test Report</div>
          <div className="upload-card-subtitle">Upload a Jest JSON report to get started</div>

          {!file ? (
            <div
              className={`drop-zone ${dragging ? 'active' : ''}`}
              onDragOver={e => { e.preventDefault(); setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              onClick={() => inputRef.current.click()}
            >
              <div className="drop-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                </svg>
              </div>
              <div className="drop-title">{dragging ? 'Drop it here!' : 'Drag & drop your file'}</div>
              <div className="drop-subtitle">Supports Jest JSON report format</div>
              <div className="drop-or">or</div>
              <button className="btn-browse" onClick={e => { e.stopPropagation(); inputRef.current.click() }}>
                Browse File
              </button>
              <input ref={inputRef} type="file" accept=".json" style={{ display: 'none' }} onChange={handleFile} />
            </div>
          ) : (
            <div className="file-selected" style={{ marginBottom: 24 }}>
              <div className="file-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              </div>
              <div className="file-info">
                <div className="file-name">{file.name}</div>
                <div className="file-size">{formatSize(file.size)}</div>
              </div>
              <button className="btn-remove" onClick={() => setFile(null)}>&times;</button>
            </div>
          )}

          {error && <div className="error-msg">{error}</div>}

          <button
            className={`btn-check ${loading ? 'loading' : ''}`}
            onClick={handleSubmit}
            disabled={!file || loading}
          >
            {loading ? (
              <><span className="spinner" /> Analyzing...</>
            ) : (
              <>
                <svg style={{ width: 18, height: 18, marginRight: 8, verticalAlign: 'middle' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
                </svg>
                Check Results
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
