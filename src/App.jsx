import { useEffect, useMemo, useState } from 'react'
import Barcode from 'react-barcode'

const STORAGE_KEY = 'barcode_lookup_records_v2'

function sanitizeForCode128(value) {
  return value
    .normalize('NFKD')
    .replace(/[\u2010-\u2015]/g, '-')
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function loadRecords() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function createShortCode() {
  const randomPart = Math.random().toString(36).slice(2, 8).toUpperCase()
  return `PKG-${randomPart}`
}

function getCodeFromPath(pathname) {
  const match = pathname.match(/^\/b\/([^/]+)\/?$/)
  return match ? decodeURIComponent(match[1]) : ''
}

function buildPublicUrl(code) {
  return `${window.location.origin}/b/${encodeURIComponent(code)}`
}

function LookupPage({ code, records }) {
  const record = records.find((item) => item.code === code)

  return (
    <main style={styles.page}>
      <section style={styles.card}>
        <div style={styles.header}>
          <p style={styles.kicker}>Barcode Lookup</p>
          <h1 style={styles.title}>{record ? 'Original data found' : 'Code not found'}</h1>
          <p style={styles.subtitle}>
            This page opens from the scanned barcode URL and shows the saved original data.
          </p>
        </div>

        <div style={styles.resultBox}>
          <div style={styles.lookupMetaRow}>
            <span style={styles.lookupLabel}>Scanned code</span>
            <strong style={styles.lookupCode}>{code || 'Unknown'}</strong>
          </div>

          {record ? (
            <pre style={styles.resultText}>{record.data}</pre>
          ) : (
            <p style={styles.emptyState}>
              No saved record was found for this code. Make sure the code exists in the same app storage or backend.
            </p>
          )}
        </div>
      </section>
    </main>
  )
}

function GeneratorPage({ records, setRecords }) {
  const [text, setText] = useState(`REEL NO - 82601000000016900\nSIZE IN INCHES - 57.5"\nREEL WEIGHT IN LBS - 1246.00 KGS\nGSM - 350\nRUNNING METER - 2,438.36`)
  const [generatedCode, setGeneratedCode] = useState('')

  useEffect(() => {
    if (records.length) return
    const initial = loadRecords()
    if (initial.length) setRecords(initial)
  }, [records.length, setRecords])

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records))
    } catch {
      // Ignore storage failures and keep the app usable.
    }
  }, [records])

  const barcodeValue = useMemo(() => generatedCode.trim(), [generatedCode])
  const publicUrl = useMemo(() => (generatedCode ? buildPublicUrl(generatedCode) : ''), [generatedCode])
  const hasRemovedChars = text.trim() !== '' && sanitizeForCode128(text) !== text.replace(/\s+/g, ' ').trim()

  const handleGenerate = () => {
    const cleaned = sanitizeForCode128(text)
    if (!cleaned) return

    const code = createShortCode()
    const nextRecord = {
      code,
      data: text,
      cleanedData: cleaned,
      url: buildPublicUrl(code),
      createdAt: new Date().toISOString(),
    }

    setRecords((current) => [nextRecord, ...current.filter((record) => record.code !== code)])
    setGeneratedCode(code)
  }

  const copyUrl = async () => {
    if (!publicUrl) return
    try {
      await navigator.clipboard.writeText(publicUrl)
    } catch {
      // Ignore clipboard failures.
    }
  }

  return (
    <main style={styles.page}>
      <section style={styles.card}>
        <div style={styles.header}>
          <p style={styles.kicker}>Short URL Barcode</p>
          <h1 style={styles.title}>Generate a short barcode URL and recover full data later</h1>
          <p style={styles.subtitle}>
            The barcode contains a short URL like <code>/b/PKG-ABC123</code>. Any scanner can read the URL, and the
            lookup page shows the original saved data.
          </p>
        </div>

        <label htmlFor="barcode-text" style={styles.label}>
          Product data
        </label>
        <textarea
          id="barcode-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={8}
          placeholder="Enter product data here..."
          style={styles.textarea}
        />

        <button type="button" onClick={handleGenerate} style={styles.button}>
          Generate barcode URL
        </button>

        <div style={styles.previewWrap}>
          <div style={styles.previewHeader}>
            <h2 style={styles.previewTitle}>Barcode</h2>
            <span style={styles.previewMeta}>{barcodeValue ? 'Ready' : 'Empty'}</span>
          </div>

          <div style={styles.previewBox}>
            {barcodeValue ? (
              <>
                <Barcode
                  key={barcodeValue}
                  value={publicUrl}
                  format="CODE128"
                  background="#ffffff"
                  lineColor="#111827"
                  width={1}
                  height={90}
                  margin={8}
                  displayValue
                  fontSize={13}
                />
                <p style={styles.codeText}>Barcode URL: {publicUrl}</p>
                <button type="button" onClick={copyUrl} style={styles.secondaryButton}>
                  Copy URL
                </button>
                {hasRemovedChars ? (
                  <p style={styles.warning}>
                    Some characters were normalized or removed because the printable barcode URL must stay ASCII-safe.
                  </p>
                ) : null}
              </>
            ) : (
              <p style={styles.emptyState}>Generate a short URL to create the barcode.</p>
            )}
          </div>
        </div>

        <div style={styles.recordsWrap}>
          <h2 style={styles.previewTitle}>Saved records</h2>
          {records.length ? (
            <ul style={styles.list}>
              {records.slice(0, 5).map((record) => (
                <li key={record.code} style={styles.listItem}>
                  <strong>{record.code}</strong>
                  <span>{record.url}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p style={styles.emptyState}>No saved codes yet.</p>
          )}
        </div>
      </section>
    </main>
  )
}

function App() {
  const [records, setRecords] = useState(() => loadRecords())
  const code = getCodeFromPath(window.location.pathname)

  useEffect(() => {
    const onPopState = () => {
      // Re-render when the browser navigation changes the path.
      setRecords(loadRecords())
    }

    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  if (code) {
    return <LookupPage code={code} records={records} />
  }

  return <GeneratorPage records={records} setRecords={setRecords} />
}

const styles = {
  page: {
    minHeight: '100vh',
    display: 'grid',
    placeItems: 'center',
    padding: '24px',
    background: 'linear-gradient(135deg, #0f172a 0%, #111827 45%, #1f2937 100%)',
    color: '#e5e7eb',
    fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif',
  },
  card: {
    width: 'min(920px, 100%)',
    background: 'rgba(17, 24, 39, 0.85)',
    border: '1px solid rgba(255, 255, 255, 0.08)',
    borderRadius: '24px',
    padding: '28px',
    boxShadow: '0 24px 80px rgba(0, 0, 0, 0.35)',
    backdropFilter: 'blur(16px)',
  },
  header: {
    marginBottom: '20px',
  },
  kicker: {
    margin: 0,
    fontSize: '0.85rem',
    fontWeight: 700,
    letterSpacing: '0.18em',
    textTransform: 'uppercase',
    color: '#60a5fa',
  },
  title: {
    margin: '10px 0 8px',
    fontSize: 'clamp(2rem, 4vw, 3rem)',
    lineHeight: 1.05,
    color: '#f9fafb',
  },
  subtitle: {
    margin: 0,
    maxWidth: '68ch',
    color: '#cbd5e1',
    lineHeight: 1.6,
  },
  label: {
    display: 'block',
    marginBottom: '10px',
    fontWeight: 600,
    color: '#e2e8f0',
  },
  textarea: {
    width: '100%',
    minHeight: '180px',
    resize: 'vertical',
    borderRadius: '18px',
    border: '1px solid rgba(148, 163, 184, 0.25)',
    background: 'rgba(15, 23, 42, 0.85)',
    color: '#f8fafc',
    padding: '16px',
    fontSize: '1rem',
    lineHeight: 1.6,
    outline: 'none',
    boxSizing: 'border-box',
  },
  input: {
    width: '100%',
    borderRadius: '14px',
    border: '1px solid rgba(148, 163, 184, 0.25)',
    background: 'rgba(15, 23, 42, 0.85)',
    color: '#f8fafc',
    padding: '14px 16px',
    fontSize: '1rem',
    outline: 'none',
    boxSizing: 'border-box',
    marginBottom: '12px',
  },
  button: {
    marginTop: '14px',
    border: 'none',
    borderRadius: '14px',
    padding: '12px 18px',
    background: '#2563eb',
    color: '#fff',
    fontWeight: 700,
    cursor: 'pointer',
  },
  secondaryButton: {
    border: 'none',
    borderRadius: '14px',
    padding: '12px 18px',
    background: '#334155',
    color: '#fff',
    fontWeight: 700,
    cursor: 'pointer',
    marginTop: '12px',
  },
  previewWrap: {
    marginTop: '22px',
  },
  lookupWrap: {
    marginTop: '28px',
  },
  recordsWrap: {
    marginTop: '28px',
  },
  previewHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '12px',
    marginBottom: '12px',
  },
  previewTitle: {
    margin: 0,
    fontSize: '1.1rem',
    color: '#f9fafb',
  },
  previewMeta: {
    fontSize: '0.9rem',
    color: '#93c5fd',
  },
  previewBox: {
    display: 'grid',
    placeItems: 'center',
    minHeight: '220px',
    borderRadius: '20px',
    background: 'linear-gradient(180deg, rgba(255,255,255,0.06), rgba(255,255,255,0.03))',
    border: '1px dashed rgba(148, 163, 184, 0.3)',
    padding: '20px',
    overflowX: 'auto',
  },
  resultBox: {
    marginTop: '12px',
    padding: '16px',
    borderRadius: '16px',
    background: 'rgba(15, 23, 42, 0.8)',
    border: '1px solid rgba(148, 163, 184, 0.2)',
  },
  resultText: {
    margin: 0,
    whiteSpace: 'pre-wrap',
    color: '#e5e7eb',
    fontFamily: 'inherit',
    lineHeight: 1.6,
  },
  lookupMetaRow: {
    display: 'grid',
    gap: '6px',
    marginBottom: '16px',
  },
  lookupLabel: {
    color: '#93c5fd',
    fontSize: '0.9rem',
    textTransform: 'uppercase',
    letterSpacing: '0.08em',
  },
  lookupCode: {
    color: '#f9fafb',
    fontSize: '1.15rem',
  },
  codeText: {
    margin: '12px 0 0',
    color: '#cbd5e1',
    textAlign: 'center',
    wordBreak: 'break-word',
    maxWidth: '60ch',
  },
  emptyState: {
    margin: 0,
    color: '#cbd5e1',
    textAlign: 'center',
  },
  warning: {
    margin: '10px 0 0',
    color: '#fbbf24',
    textAlign: 'center',
    maxWidth: '54ch',
  },
  list: {
    listStyle: 'none',
    padding: 0,
    margin: '12px 0 0',
    display: 'grid',
    gap: '10px',
  },
  listItem: {
    display: 'grid',
    gap: '4px',
    padding: '12px 14px',
    borderRadius: '14px',
    background: 'rgba(15, 23, 42, 0.78)',
    border: '1px solid rgba(148, 163, 184, 0.18)',
  },
}

export default App
