import React, { useState, useCallback } from 'react'

const isRenderable = (p) => /\.(png|jpe?g)$/i.test(p)
const toFileUrl = (p) => 'file:///' + p.replace(/\\/g, '/')

const STATUS_COLORS = {
  pending: '#888',
  converting: '#4fc3f7',
  done: '#66bb6a',
  error: '#ef5350',
}

const STATUS_LABELS = {
  pending: 'Pending',
  converting: 'Converting...',
  done: '✓ Done',
  error: '✗ Error',
}

export default function App() {
  const [files, setFiles] = useState([])
  const [format, setFormat] = useState('png')
  const [isDragging, setIsDragging] = useState(false)
  const [outputDir, setOutputDir] = useState(null)

  const addFilePaths = useCallback((paths) => {
    const pdfs = paths.filter((p) => p.toLowerCase().endsWith('.pdf'))
    if (!pdfs.length) return
    setFiles((prev) => {
      const existing = new Set(prev.map((f) => f.path))
      const fresh = pdfs
        .filter((p) => !existing.has(p))
        .map((p) => ({ path: p, name: p.replace(/\\/g, '/').split('/').pop(), status: 'pending' }))
      return [...prev, ...fresh]
    })
  }, [])

  const handleFindPdf = async () => {
    const paths = await window.electronAPI.openFileDialog()
    addFilePaths(paths)
  }

  const handleChooseOutputDir = async () => {
    const dir = await window.electronAPI.openFolderDialog()
    if (dir) setOutputDir(dir)
  }

  const handleDragOver = (e) => {
    e.preventDefault()
    setIsDragging(true)
  }

  const handleDragLeave = (e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setIsDragging(false)
    }
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setIsDragging(false)
    const paths = Array.from(e.dataTransfer.files)
      .map((f) => f.path)
      .filter(Boolean)
    addFilePaths(paths)
  }

  const handleConvert = async () => {
    const pending = files.filter((f) => f.status === 'pending')

    for (const file of pending) {
      setFiles((prev) =>
        prev.map((f) => (f.path === file.path ? { ...f, status: 'converting' } : f))
      )
      try {
        const result = await window.electronAPI.convertPdf({ filePath: file.path, format, outputDir })
        setFiles((prev) =>
          prev.map((f) => (f.path === file.path ? { ...f, status: 'done', images: result.images || [] } : f))
        )
      } catch (err) {
        setFiles((prev) =>
          prev.map((f) =>
            f.path === file.path ? { ...f, status: 'error', error: err.message } : f
          )
        )
      }
    }
  }

  const handleClear = () => setFiles([])

  const hasPending = files.some((f) => f.status === 'pending')
  const isConverting = files.some((f) => f.status === 'converting')
  const convertedImages = files.filter((f) => f.status === 'done' && f.images?.length).flatMap((f) => f.images)

  return (
    <div style={s.page}>
      <h1 style={s.heading}>PDF Converter</h1>

      <div style={s.controls}>
        <button style={s.btnPrimary} onClick={handleFindPdf} disabled={isConverting}>
          Find PDF
        </button>

        <select
          style={s.select}
          value={format}
          onChange={(e) => setFormat(e.target.value)}
          disabled={isConverting}
        >
          <option value="png">PNG</option>
          <option value="jpg">JPEG</option>
          <option value="jpegcmyk">JPEG (CMYK)</option>
          <option value="tiff">TIFF</option>
          <option value="ppm">PPM</option>
          <option value="mono">PBM (Monochrome)</option>
          <option value="gray">PGM (Grayscale)</option>
        </select>

        <button
          style={{ ...s.btnConvert, opacity: hasPending && !isConverting ? 1 : 0.45 }}
          onClick={handleConvert}
          disabled={!hasPending || isConverting}
        >
          Convert
        </button>

        {files.length > 0 && !isConverting && (
          <button style={s.btnClear} onClick={handleClear}>
            Clear
          </button>
        )}
      </div>

      <div style={s.outputRow}>
        <button style={s.btnSecondary} onClick={handleChooseOutputDir} disabled={isConverting}>
          Output Folder
        </button>
        <span style={s.outputPath}>
          {outputDir || 'Same folder as PDF (default)'}
        </span>
        {outputDir && (
          <button style={s.btnClearSmall} onClick={() => setOutputDir(null)} disabled={isConverting}>
            ✕
          </button>
        )}
      </div>

      <div
        style={{ ...s.dropZone, ...(isDragging ? s.dropZoneOver : {}) }}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <span style={s.dropLabel}>Feed Me a PDF</span>
        <span style={s.dropHint}>Drag &amp; drop PDF files here</span>
      </div>

      {files.length > 0 && (
        <div style={s.twoCol}>
          <div style={s.queuePanel}>
            <div style={s.colHeader}>PDF Queue</div>
            <div style={s.list}>
              {files.map((f) => (
                <div key={f.path} style={s.listItem}>
                  <span style={s.fileName} title={f.path}>{f.name}</span>
                  <span style={{ ...s.statusBadge, color: STATUS_COLORS[f.status] }}>
                    {STATUS_LABELS[f.status]}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {convertedImages.length > 0 && (
            <div style={s.imagesPanel}>
              <div style={s.colHeader}>Converted Images</div>
              <div style={s.imageGrid}>
                {convertedImages.map((imgPath) => (
                  <div
                    key={imgPath}
                    style={s.imageTile}
                    onClick={() => window.electronAPI.showItemInFolder(imgPath)}
                    title={imgPath}
                  >
                    {isRenderable(imgPath) ? (
                      <img src={toFileUrl(imgPath)} style={s.imgThumb} alt="" />
                    ) : (
                      <div style={s.fileIconBox}>&#128196;</div>
                    )}
                    <span style={s.imgName}>{imgPath.split(/[\\/]/).pop()}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

const s = {
  page: {
    minHeight: '100vh',
    padding: '28px 32px',
    background: '#1a1a2e',
    color: '#e0e0e0',
    fontFamily: "'Segoe UI', system-ui, sans-serif",
  },
  heading: {
    fontSize: 22,
    fontWeight: 700,
    letterSpacing: 0.5,
    marginBottom: 20,
    color: '#ffffff',
  },
  controls: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    marginBottom: 20,
    flexWrap: 'wrap',
  },
  btnPrimary: {
    padding: '10px 22px',
    background: '#e94560',
    border: 'none',
    borderRadius: 7,
    color: '#fff',
    fontWeight: 600,
    fontSize: 14,
    cursor: 'pointer',
    transition: 'opacity 0.15s',
  },
  btnConvert: {
    padding: '10px 22px',
    background: '#0f3460',
    border: 'none',
    borderRadius: 7,
    color: '#fff',
    fontWeight: 600,
    fontSize: 14,
    cursor: 'pointer',
    transition: 'opacity 0.15s',
  },
  btnClear: {
    padding: '10px 18px',
    background: 'transparent',
    border: '1px solid #444',
    borderRadius: 7,
    color: '#aaa',
    fontWeight: 500,
    fontSize: 14,
    cursor: 'pointer',
    marginLeft: 'auto',
  },
  select: {
    padding: '10px 14px',
    background: '#16213e',
    border: '1px solid #3a3a5c',
    borderRadius: 7,
    color: '#e0e0e0',
    fontSize: 14,
    cursor: 'pointer',
    outline: 'none',
  },
  outputRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  btnSecondary: {
    padding: '8px 16px',
    background: '#16213e',
    border: '1px solid #3a3a5c',
    borderRadius: 7,
    color: '#e0e0e0',
    fontWeight: 600,
    fontSize: 13,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  outputPath: {
    fontSize: 12,
    color: '#888',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    flex: 1,
  },
  btnClearSmall: {
    padding: '4px 8px',
    background: 'transparent',
    border: '1px solid #444',
    borderRadius: 5,
    color: '#888',
    fontSize: 11,
    cursor: 'pointer',
  },
  dropZone: {
    border: '2px dashed #3a3a5c',
    borderRadius: 14,
    minHeight: 220,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    background: '#16213e',
    transition: 'border-color 0.2s, background 0.2s',
    marginBottom: 20,
    userSelect: 'none',
  },
  dropZoneOver: {
    borderColor: '#e94560',
    background: '#1f2b4a',
  },
  dropLabel: {
    fontSize: 38,
    fontWeight: 800,
    color: '#e94560',
    letterSpacing: 3,
    textTransform: 'uppercase',
  },
  dropHint: {
    fontSize: 14,
    color: '#555',
  },
  list: {
    background: '#16213e',
    borderRadius: 10,
    overflow: 'hidden',
    border: '1px solid #2a2a4e',
  },
  listItem: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '10px 16px',
    borderBottom: '1px solid #22224a',
    gap: 12,
  },
  fileName: {
    fontSize: 13,
    color: '#ccc',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    flex: 1,
  },
  statusBadge: {
    fontSize: 12,
    fontWeight: 600,
    whiteSpace: 'nowrap',
  },
  twoCol: {
    display: 'flex',
    gap: 16,
    alignItems: 'flex-start',
  },
  queuePanel: {
    flex: '0 0 42%',
    minWidth: 0,
  },
  imagesPanel: {
    flex: 1,
    minWidth: 0,
  },
  colHeader: {
    fontSize: 11,
    fontWeight: 700,
    color: '#667',
    textTransform: 'uppercase',
    letterSpacing: 1.5,
    marginBottom: 8,
  },
  imageGrid: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 10,
    maxHeight: 400,
    overflowY: 'auto',
  },
  imageTile: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 5,
    cursor: 'pointer',
    padding: 8,
    borderRadius: 6,
    background: '#16213e',
    border: '1px solid #2a2a4e',
    width: 116,
    boxSizing: 'border-box',
  },
  imgThumb: {
    width: 100,
    height: 78,
    objectFit: 'contain',
    background: '#0d1526',
    borderRadius: 3,
    display: 'block',
  },
  fileIconBox: {
    width: 100,
    height: 78,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: '#0d1526',
    borderRadius: 3,
    fontSize: 30,
  },
  imgName: {
    fontSize: 10,
    color: '#888',
    textAlign: 'center',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    maxWidth: 100,
    width: '100%',
  },
}
