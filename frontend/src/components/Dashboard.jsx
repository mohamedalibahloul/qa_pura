import { useState, useEffect, useRef, useMemo } from 'react'
import axios from 'axios'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import {
  PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  AreaChart, Area, RadialBarChart, RadialBar
} from 'recharts'

function useCountUp(target, duration = 900) {
  const [value, setValue] = useState(0)
  useEffect(() => {
    if (!target) { setValue(0); return }
    let start = null
    const step = ts => {
      if (!start) start = ts
      const p = Math.min((ts - start) / duration, 1)
      const eased = 1 - Math.pow(1 - p, 3)
      setValue(Math.round(eased * target))
      if (p < 1) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }, [target, duration])
  return value
}

function HealthGauge({ passRate, dark }) {
  const [pct, setPct] = useState(0)
  useEffect(() => {
    let start = null
    const step = ts => {
      if (!start) start = ts
      const p = Math.min((ts - start) / 1300, 1)
      setPct(Math.round((1 - Math.pow(1 - p, 3)) * passRate))
      if (p < 1) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }, [passRate])

  const r = 78, cx = 110, cy = 105
  const arc = Math.PI * r
  const offset = arc * (1 - pct / 100)
  const grade = passRate === 100 ? 'A+' : passRate >= 90 ? 'A' : passRate >= 80 ? 'B' : passRate >= 65 ? 'C' : passRate >= 50 ? 'D' : 'F'
  const color = passRate >= 80 ? '#10b981' : passRate >= 60 ? '#f59e0b' : '#ef4444'
  const trackColor = dark ? '#1e3a5f' : '#e2e8f0'
  const textColor  = dark ? '#f1f5f9' : '#0f172a'
  const label = passRate >= 90 ? 'Excellent' : passRate >= 80 ? 'Healthy' : passRate >= 65 ? 'Fair' : passRate >= 50 ? 'Poor' : 'Critical'

  return (
    <div style={{ textAlign: 'center' }}>
      <svg viewBox="0 0 220 125" style={{ width: '100%', maxWidth: 280, display: 'block', margin: '0 auto' }}>
        <path d={`M ${cx-r},${cy} A ${r},${r} 0 0,1 ${cx+r},${cy}`}
          fill="none" stroke={trackColor} strokeWidth="15" strokeLinecap="round" />
        <path d={`M ${cx-r},${cy} A ${r},${r} 0 0,1 ${cx+r},${cy}`}
          fill="none" stroke={color} strokeWidth="15" strokeLinecap="round"
          strokeDasharray={arc} strokeDashoffset={offset}
          style={{ filter: `drop-shadow(0 0 6px ${color}55)` }} />
        <text x={cx} y={cy - 12} textAnchor="middle" fontSize="44" fontWeight="900"
          fill={color} fontFamily="Inter,sans-serif">{grade}</text>
        <text x={cx} y={cy + 14} textAnchor="middle" fontSize="18" fontWeight="700"
          fill={textColor} fontFamily="Inter,sans-serif">{pct}%</text>
        <text x={cx} y={cy + 30} textAnchor="middle" fontSize="9" fill="#94a3b8"
          fontFamily="Inter,sans-serif" letterSpacing="1.5">HEALTH SCORE</text>
        <text x={cx - r + 2} y={cy + 18} textAnchor="middle" fontSize="9" fill="#94a3b8" fontFamily="Inter,sans-serif">0</text>
        <text x={cx + r - 2} y={cy + 18} textAnchor="middle" fontSize="9" fill="#94a3b8" fontFamily="Inter,sans-serif">100</text>
      </svg>
      <div style={{ fontSize: 12, fontWeight: 600, color, marginTop: 2 }}>{label}</div>
    </div>
  )
}

const PASS_COLOR = '#10b981'
const FAIL_COLOR = '#ef4444'
const BLUE = '#3b82f6'
const INDIGO = '#6366f1'
const AMBER = '#f59e0b'
const COLORS = ['#3b82f6', '#6366f1', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981', '#ef4444', '#14b8a6']

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div className="custom-tooltip">
      <div className="tooltip-label">{label}</div>
      {payload.map((p, i) => (
        <div className="tooltip-row" key={i}>
          <div className="tooltip-dot" style={{ background: p.color }} />
          {p.name}: <strong style={{ color: p.color, marginLeft: 4 }}>{p.value}</strong>
        </div>
      ))}
    </div>
  )
}

function formatDuration(ms) {
  if (ms < 1000) return ms + 'ms'
  return (ms / 1000).toFixed(1) + 's'
}

export default function Dashboard({ data, onBack }) {
  const [activeTab, setActiveTab] = useState('overview')
  const [openFailed, setOpenFailed] = useState({})
  const [aiAnalyses, setAiAnalyses] = useState({})
  const [analyzing, setAnalyzing] = useState(false)
  const [analyzeError, setAnalyzeError] = useState('')
  const [darkMode, setDarkMode] = useState(false)
  const [suiteSearch, setSuiteSearch] = useState('')
  const [suiteFilter, setSuiteFilter] = useState('all')
  const [termLines, setTermLines] = useState([])
  const [termRunning, setTermRunning] = useState(false)
  const [termDone, setTermDone] = useState(false)
  const [termSpeed, setTermSpeed] = useState(60)
  const termIdxRef = useRef(0)
  const termScrollRef = useRef(null)

  async function analyzeFailures() {
    if (!failedTests.length) return
    setAnalyzing(true)
    setAnalyzeError('')
    try {
      const { data } = await axios.post('/api/analyze', { failedTests })
      const map = {}
      data.analyses.forEach(a => { if (a.analysis) map[a.id] = a.analysis })
      setAiAnalyses(map)
    } catch {
      setAnalyzeError('AI analysis failed. Check that the backend is running.')
    } finally {
      setAnalyzing(false)
    }
  }

  const { summary, suites, failedTests, categories, format } = data
  const isPlaywright = format === 'playwright'

  const cntTotal   = useCountUp(summary.totalTests)
  const cntPassed  = useCountUp(summary.passedTests)
  const cntFailed  = useCountUp(summary.failedTests)
  const cntRate    = useCountUp(summary.passRate)

  const filteredSuites = suites.filter(s => {
    const matchesSearch = s.name.toLowerCase().includes(suiteSearch.toLowerCase())
    const matchesFilter = suiteFilter === 'all' || s.status === suiteFilter
    return matchesSearch && matchesFilter
  })

  const slowestTests = useMemo(() =>
    suites.flatMap(s => s.tests.map(t => ({ ...t, suiteName: s.name })))
      .sort((a, b) => b.duration - a.duration)
      .slice(0, 8)
  , [suites])

  const termScript = useMemo(() => {
    const lines = []
    lines.push({ type: 'header', text: '$ qa-pura --run all --reporter verbose' })
    lines.push({ type: 'sep' })
    suites.forEach(suite => {
      lines.push({ type: 'suite', text: suite.name })
      suite.tests.forEach(t => {
        lines.push({
          type: 'test', status: t.status,
          text: t.title.length > 58 ? t.title.slice(0, 55) + '…' : t.title,
          duration: formatDuration(t.duration)
        })
      })
    })
    lines.push({ type: 'sep' })
    lines.push({ type: 'summary', passed: summary.passedTests, failed: summary.failedTests, duration: formatDuration(summary.totalDuration) })
    return lines
  }, [suites, summary])

  const donutData = [
    { name: 'Passed', value: summary.passedTests },
    { name: 'Failed', value: summary.failedTests }
  ]

  const suiteBarData = suites.map(s => ({
    name: s.name.length > 16 ? s.name.slice(0, 14) + '…' : s.name,
    fullName: s.name,
    Passed: s.passed,
    Failed: s.failed,
    duration: s.duration
  }))

  const durationData = suites.map(s => ({
    name: s.name.length > 14 ? s.name.slice(0, 12) + '…' : s.name,
    Duration: parseFloat((s.duration / 1000).toFixed(2))
  }))

  const categoryData = categories.map((c, i) => ({
    name: c.name,
    value: c.total,
    fill: COLORS[i % COLORS.length]
  }))

  const passRateData = [{ name: 'Rate', value: summary.passRate, fill: summary.passRate >= 80 ? PASS_COLOR : summary.passRate >= 50 ? AMBER : FAIL_COLOR }]

  const runDate = new Date(summary.startTime).toLocaleString()

  function toggleFail(i) {
    setOpenFailed(prev => ({ ...prev, [i]: !prev[i] }))
  }

  function cleanMessage(msg) {
    return msg.replace(/\[[0-9;]*m/g, '').trim()
  }

  useEffect(() => {
    if (!termRunning) return
    let stopped = false
    const script = termScript
    const addNext = () => {
      if (stopped) return
      const idx = termIdxRef.current
      if (idx >= script.length) { setTermRunning(false); setTermDone(true); return }
      const line = script[idx]
      setTermLines(prev => [...prev, line])
      termIdxRef.current++
      const delay = line.type === 'suite' ? 130 : line.type === 'sep' || line.type === 'header' ? 90 : line.type === 'summary' ? 200 : termSpeed
      setTimeout(addNext, delay)
    }
    addNext()
    return () => { stopped = true }
  }, [termRunning]) // eslint-disable-line

  useEffect(() => {
    if (termScrollRef.current) termScrollRef.current.scrollTop = termScrollRef.current.scrollHeight
  }, [termLines])

  function startTerminal() {
    setTermLines([]); setTermDone(false); termIdxRef.current = 0; setTermRunning(true)
  }

  function renderTermLine(line, i) {
    if (line.type === 'header') return <div key={i} style={{ color: '#64748b' }}>{line.text}</div>
    if (line.type === 'sep')    return <div key={i} style={{ color: '#1e3a5f' }}>{'─'.repeat(52)}</div>
    if (line.type === 'suite')  return <div key={i} style={{ color: '#60a5fa', marginTop: 8, fontWeight: 'bold' }}>  📁 {line.text}</div>
    if (line.type === 'test')   return (
      <div key={i} style={{ paddingLeft: 8, color: line.status === 'passed' ? '#4ade80' : '#f87171' }}>
        {'    '}{line.status === 'passed' ? '✓' : '✗'}{'  '}{line.text}
        <span style={{ color: '#475569', marginLeft: 12 }}>{line.duration}</span>
      </div>
    )
    if (line.type === 'summary') return (
      <div key={i} style={{ color: '#fbbf24', fontWeight: 'bold', marginTop: 8 }}>
        {'  '}✓ {line.passed} passed{'  '}
        {line.failed > 0 && <span style={{ color: '#f87171' }}>✗ {line.failed} failed{'  '}</span>}
        ⏱ {line.duration}
      </div>
    )
    return null
  }

  function exportPDF() {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
    const W = doc.internal.pageSize.getWidth()
    const margin = 15
    let y = 0

    // ── Header banner ──────────────────────────────────────────────
    doc.setFillColor(15, 23, 42)
    doc.rect(0, 0, W, 28, 'F')
    doc.setTextColor(255, 255, 255)
    doc.setFontSize(18)
    doc.setFont('helvetica', 'bold')
    doc.text('QA Pura', margin, 12)
    doc.setFontSize(9)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(148, 163, 184)
    doc.text('Test Results Report', margin, 19)
    // Format badge (right side)
    const badge = isPlaywright ? 'Playwright' : 'Jest'
    doc.setFillColor(isPlaywright ? 22 : 133, isPlaywright ? 101 : 77, isPlaywright ? 52 : 14)
    doc.roundedRect(W - margin - 26, 8, 26, 9, 2, 2, 'F')
    doc.setTextColor(255, 255, 255)
    doc.setFontSize(8)
    doc.setFont('helvetica', 'bold')
    doc.text(badge, W - margin - 13, 14, { align: 'center' })
    y = 36

    // ── Meta line ──────────────────────────────────────────────────
    doc.setFontSize(9)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(100, 116, 139)
    doc.text(`Run: ${runDate}   |   Duration: ${formatDuration(summary.totalDuration)}   |   Suites: ${summary.totalSuites}`, margin, y)
    y += 8

    // ── Stat boxes ─────────────────────────────────────────────────
    const boxW = (W - margin * 2 - 9) / 4
    const boxes = [
      { label: 'Total Tests', value: String(summary.totalTests), color: [59, 130, 246] },
      { label: 'Passed', value: String(summary.passedTests), color: [16, 185, 129] },
      { label: 'Failed', value: String(summary.failedTests), color: summary.failedTests > 0 ? [239, 68, 68] : [16, 185, 129] },
      { label: 'Pass Rate', value: summary.passRate + '%', color: summary.passRate >= 80 ? [16, 185, 129] : summary.passRate >= 50 ? [245, 158, 11] : [239, 68, 68] }
    ]
    boxes.forEach((b, i) => {
      const x = margin + i * (boxW + 3)
      doc.setFillColor(248, 250, 252)
      doc.roundedRect(x, y, boxW, 22, 3, 3, 'F')
      doc.setDrawColor(226, 232, 240)
      doc.roundedRect(x, y, boxW, 22, 3, 3, 'S')
      doc.setFillColor(...b.color)
      doc.roundedRect(x, y, 3, 22, 1.5, 1.5, 'F')
      doc.setFontSize(16)
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(...b.color)
      doc.text(b.value, x + boxW / 2 + 1, y + 11, { align: 'center' })
      doc.setFontSize(8)
      doc.setFont('helvetica', 'normal')
      doc.setTextColor(100, 116, 139)
      doc.text(b.label, x + boxW / 2 + 1, y + 18, { align: 'center' })
    })
    y += 30

    // ── Suites table ───────────────────────────────────────────────
    doc.setFontSize(11)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(15, 23, 42)
    doc.text('Test Suites', margin, y)
    y += 5

    const suiteCols = isPlaywright
      ? ['Suite', 'Status', 'Category', 'Browser', 'Passed', 'Failed', 'Total', 'Pass Rate', 'Duration']
      : ['Suite', 'Status', 'Category', 'Passed', 'Failed', 'Total', 'Pass Rate', 'Duration']

    const suiteRows = suites.map(s => {
      const rate = s.total > 0 ? Math.round((s.passed / s.total) * 100) + '%' : '0%'
      const base = [s.name, s.status, s.category]
      if (isPlaywright) base.push(s.browser || '—')
      base.push(String(s.passed), String(s.failed), String(s.total), rate, formatDuration(s.duration))
      return base
    })

    autoTable(doc, {
      startY: y,
      head: [suiteCols],
      body: suiteRows,
      margin: { left: margin, right: margin },
      styles: { fontSize: 8, cellPadding: 3, lineColor: [226, 232, 240], lineWidth: 0.3 },
      headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold', fontSize: 8 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      didParseCell(data) {
        if (data.column.index === 1 && data.section === 'body') {
          data.cell.styles.textColor = data.cell.raw === 'passed' ? [16, 185, 129] : [239, 68, 68]
          data.cell.styles.fontStyle = 'bold'
        }
      }
    })
    y = doc.lastAutoTable.finalY + 10

    // ── Failed tests section ───────────────────────────────────────
    if (failedTests.length > 0) {
      if (y > 240) { doc.addPage(); y = 20 }
      doc.setFontSize(11)
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(15, 23, 42)
      doc.text(`Failed Tests  (${failedTests.length})`, margin, y)
      y += 6

      failedTests.forEach((t, i) => {
        if (y > 255) { doc.addPage(); y = 20 }

        // Test title bar
        doc.setFillColor(254, 242, 242)
        doc.roundedRect(margin, y, W - margin * 2, 9, 2, 2, 'F')
        doc.setFillColor(239, 68, 68)
        doc.roundedRect(margin, y, 2.5, 9, 1, 1, 'F')
        doc.setFontSize(8)
        doc.setFont('helvetica', 'bold')
        doc.setTextColor(153, 27, 27)
        const titleLine = `${i + 1}. ${t.title}`
        doc.text(titleLine.length > 90 ? titleLine.slice(0, 87) + '…' : titleLine, margin + 6, y + 6)
        doc.setTextColor(100, 116, 139)
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(7)
        doc.text(`Suite: ${t.suite}   Duration: ${formatDuration(t.duration)}`, W - margin, y + 6, { align: 'right' })
        y += 11

        // AI analysis
        const aiText = aiAnalyses[t.fullName]
        if (aiText) {
          if (y > 255) { doc.addPage(); y = 20 }
          doc.setFillColor(245, 243, 255)
          const aiLines = doc.splitTextToSize('✨ AI Analysis: ' + aiText, W - margin * 2 - 8)
          const aiH = aiLines.length * 4.5 + 6
          doc.roundedRect(margin, y, W - margin * 2, aiH, 2, 2, 'F')
          doc.setTextColor(109, 40, 217)
          doc.setFontSize(7.5)
          doc.text(aiLines, margin + 4, y + 5)
          y += aiH + 3
        }

        // Error message
        const errMsg = cleanMessage(t.crash || t.failureMessages?.[0] || '')
        if (errMsg) {
          if (y > 255) { doc.addPage(); y = 20 }
          doc.setFillColor(30, 41, 59)
          const errLines = doc.splitTextToSize(errMsg, W - margin * 2 - 8)
          const maxLines = Math.min(errLines.length, 8)
          const errH = maxLines * 4 + 7
          doc.roundedRect(margin, y, W - margin * 2, errH, 2, 2, 'F')
          doc.setTextColor(125, 211, 252)
          doc.setFontSize(6.5)
          doc.text(errLines.slice(0, maxLines), margin + 4, y + 5)
          y += errH + 4
        }
        y += 2
      })
    }

    // ── Footer ─────────────────────────────────────────────────────
    const totalPages = doc.internal.getNumberOfPages()
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p)
      doc.setFontSize(7.5)
      doc.setFont('helvetica', 'normal')
      doc.setTextColor(148, 163, 184)
      doc.text('QA Pura — generated report', margin, 292)
      doc.text(`Page ${p} / ${totalPages}`, W - margin, 292, { align: 'right' })
    }

    const fileName = `qa-report-${new Date().toISOString().slice(0, 10)}.pdf`
    doc.save(fileName)
  }

  const navItems = [
    { id: 'overview', label: 'Overview', icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg> },
    { id: 'suites', label: 'Test Suites', icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/></svg> },
    { id: 'failures', label: 'Failures', icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>, badge: summary.failedTests > 0 ? summary.failedTests : null },
  ]

  return (
    <div className={`dashboard${darkMode ? ' dark' : ''}`}>
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="sidebar-logo">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
            </svg>
          </div>
          <div className="sidebar-brand-name">QA <span>Pura</span></div>
        </div>

        <div className="sidebar-nav">
          <div className="sidebar-label">Navigation</div>
          {navItems.map(item => (
            <button
              key={item.id}
              className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => setActiveTab(item.id)}
            >
              {item.icon}
              {item.label}
              {item.badge && <span className="nav-badge">{item.badge}</span>}
            </button>
          ))}
        </div>

        <div className="sidebar-footer">
          <button className="btn-back" onClick={onBack}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M10 19l-7-7m0 0l7-7m-7 7h18"/>
            </svg>
            New Report
          </button>
        </div>
      </aside>

      <main className="dash-main">
        <div className="dash-topbar">
          <div>
            <div className="dash-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              Test Results Dashboard
              <span style={{
                fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 8,
                background: isPlaywright ? '#f0fdf4' : '#fef9c3',
                color: isPlaywright ? '#166534' : '#854d0e',
                border: `1px solid ${isPlaywright ? '#bbf7d0' : '#fde68a'}`,
                letterSpacing: 0.5, textTransform: 'uppercase'
              }}>
                {isPlaywright ? '🎭 Playwright' : '⚡ Jest'}
              </span>
            </div>
            <div className="dash-subtitle">Run on {runDate} &middot; {formatDuration(summary.totalDuration)} total</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              onClick={() => setDarkMode(d => !d)}
              title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                width: 38, height: 38,
                background: darkMode ? '#334155' : '#f1f5f9',
                border: `1px solid ${darkMode ? '#475569' : '#e2e8f0'}`,
                borderRadius: 10, cursor: 'pointer', transition: 'all 0.2s',
                color: darkMode ? '#fbbf24' : '#64748b', flexShrink: 0
              }}
            >
              {darkMode ? (
                <svg style={{ width: 17, height: 17 }} viewBox="0 0 24 24" fill="currentColor"><path d="M12 3a1 1 0 011 1v1a1 1 0 11-2 0V4a1 1 0 011-1zm6.364 2.636a1 1 0 010 1.414l-.707.707a1 1 0 11-1.414-1.414l.707-.707a1 1 0 011.414 0zM21 11a1 1 0 110 2h-1a1 1 0 110-2h1zM17.657 17.657a1 1 0 01-1.414 0l-.707-.707a1 1 0 011.414-1.414l.707.707a1 1 0 010 1.414zM12 18a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM6.343 17.657a1 1 0 010-1.414l.707-.707a1 1 0 011.414 1.414l-.707.707a1 1 0 01-1.414 0zM4 11a1 1 0 110 2H3a1 1 0 110-2h1zM6.343 6.343a1 1 0 011.414 0l.707.707A1 1 0 117.05 8.464l-.707-.707a1 1 0 010-1.414zM12 7a5 5 0 100 10A5 5 0 0012 7z"/></svg>
              ) : (
                <svg style={{ width: 17, height: 17 }} viewBox="0 0 24 24" fill="currentColor"><path d="M21 12.79A9 9 0 1111.21 3a7 7 0 109.79 9.79z"/></svg>
              )}
            </button>
            <button
              onClick={exportPDF}
              style={{
                display: 'flex', alignItems: 'center', gap: 7,
                background: 'linear-gradient(135deg,#0f172a,#1e293b)',
                color: 'white', border: 'none', borderRadius: 10,
                padding: '8px 16px', fontSize: 13, fontWeight: 600,
                cursor: 'pointer', boxShadow: '0 4px 12px rgba(15,23,42,0.3)',
                fontFamily: 'Inter, sans-serif', transition: 'opacity 0.2s'
              }}
              onMouseEnter={e => e.currentTarget.style.opacity = '0.85'}
              onMouseLeave={e => e.currentTarget.style.opacity = '1'}
            >
              <svg style={{ width: 15, height: 15 }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M12 10v6m0 0l-3-3m3 3l3-3M3 17v3a1 1 0 001 1h16a1 1 0 001-1v-3"/>
              </svg>
              Export PDF
            </button>
            <div className={`dash-status ${summary.success ? 'pass' : 'fail'}`}>
              {summary.success ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
              )}
              {summary.success ? 'All Tests Passed' : `${summary.failedTests} Test${summary.failedTests !== 1 ? 's' : ''} Failed`}
            </div>
          </div>
        </div>

        <div className="dash-content">
          {/* Stat Cards — always visible */}
          <div className="stat-grid">
            {[
              { cls: 'total', icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/></svg>, value: cntTotal, label: 'Total Tests', sub: `${summary.totalSuites} suites`, subCls: '' },
              { cls: 'passed', icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>, value: cntPassed, label: 'Passed', sub: `${summary.passedSuites} suites passed`, subCls: 'good' },
              { cls: 'failed', icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>, value: cntFailed, label: 'Failed', sub: `${summary.failedSuites} suites failed`, subCls: summary.failedTests > 0 ? 'bad' : 'good' },
              { cls: 'rate', icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>, value: cntRate + '%', label: 'Pass Rate', sub: summary.passRate >= 90 ? 'Excellent' : summary.passRate >= 70 ? 'Good' : 'Needs attention', subCls: summary.passRate >= 90 ? 'good' : summary.passRate >= 70 ? '' : 'bad' }
            ].map((s, i) => (
              <div key={s.cls} className={`stat-card ${s.cls}`}>
                <div className="stat-icon">{s.icon}</div>
                <div className="stat-value">{s.value}</div>
                <div className="stat-label">{s.label}</div>
                {s.sub && <div className={`stat-sub ${s.subCls}`}>{s.sub}</div>}
              </div>
            ))}
          </div>

          {/* ── OVERVIEW TAB ── charts + quick failures preview */}
          {activeTab === 'overview' && (
            <>
              <div className="charts-grid">
                <div className="chart-card">
                  <div className="chart-header">
                    <div>
                      <div className="chart-title">Pass / Fail Ratio</div>
                      <div className="chart-subtitle">Overall test outcomes</div>
                    </div>
                    <div className="legend">
                      <div className="legend-item"><div className="legend-dot" style={{ background: PASS_COLOR }}/> Passed</div>
                      <div className="legend-item"><div className="legend-dot" style={{ background: FAIL_COLOR }}/> Failed</div>
                    </div>
                  </div>
                  <ResponsiveContainer width="100%" height={220}>
                    <PieChart>
                      <Pie data={donutData} cx="50%" cy="50%" innerRadius={60} outerRadius={90} paddingAngle={3} dataKey="value" startAngle={90} endAngle={-270}>
                        <Cell fill={PASS_COLOR} />
                        <Cell fill={FAIL_COLOR} />
                      </Pie>
                      <Tooltip formatter={(v, n) => [v, n]} contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0' }} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div style={{ textAlign: 'center', marginTop: -8 }}>
                    <div style={{ fontSize: 32, fontWeight: 800, color: summary.passRate >= 80 ? PASS_COLOR : FAIL_COLOR, letterSpacing: -1 }}>{summary.passRate}%</div>
                    <div style={{ fontSize: 12, color: '#64748b' }}>pass rate</div>
                  </div>
                </div>

                <div className="chart-card">
                  <div className="chart-header">
                    <div>
                      <div className="chart-title">Tests per Suite</div>
                      <div className="chart-subtitle">Passed vs failed breakdown</div>
                    </div>
                    <div className="legend">
                      <div className="legend-item"><div className="legend-dot" style={{ background: PASS_COLOR }}/> Passed</div>
                      <div className="legend-item"><div className="legend-dot" style={{ background: FAIL_COLOR }}/> Failed</div>
                    </div>
                  </div>
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={suiteBarData} margin={{ top: 0, right: 0, left: -20, bottom: 40 }} barSize={14}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94a3b8' }} angle={-35} textAnchor="end" interval={0} />
                      <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} />
                      <Tooltip content={<CustomTooltip />} />
                      <Bar dataKey="Passed" fill={PASS_COLOR} radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Failed" fill={FAIL_COLOR} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="charts-grid-3">
                <div className="chart-card">
                  <div className="chart-header">
                    <div>
                      <div className="chart-title">Suite Duration</div>
                      <div className="chart-subtitle">Execution time per test suite (seconds)</div>
                    </div>
                  </div>
                  <ResponsiveContainer width="100%" height={220}>
                    <AreaChart data={durationData} margin={{ top: 0, right: 0, left: -20, bottom: 40 }}>
                      <defs>
                        <linearGradient id="durGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={BLUE} stopOpacity={0.3}/>
                          <stop offset="95%" stopColor={BLUE} stopOpacity={0.02}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false}/>
                      <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#94a3b8' }} angle={-35} textAnchor="end" interval={0}/>
                      <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} unit="s"/>
                      <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0' }} formatter={v => [v + 's', 'Duration']}/>
                      <Area type="monotone" dataKey="Duration" stroke={BLUE} strokeWidth={2.5} fill="url(#durGrad)" dot={{ r: 4, fill: BLUE, strokeWidth: 0 }}/>
                    </AreaChart>
                  </ResponsiveContainer>
                </div>

                <div className="chart-card">
                  <div className="chart-header">
                    <div>
                      <div className="chart-title">By Category</div>
                      <div className="chart-subtitle">Tests per folder</div>
                    </div>
                  </div>
                  <ResponsiveContainer width="100%" height={220}>
                    <PieChart>
                      <Pie data={categoryData} cx="50%" cy="50%" outerRadius={80} innerRadius={40} paddingAngle={2} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false} fontSize={10}>
                        {categoryData.map((entry, i) => (
                          <Cell key={i} fill={entry.fill} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0' }}/>
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* ── Health Gauge + Slowest Leaderboard ── */}
              <div className="charts-grid">
                {/* Health Gauge */}
                <div className="chart-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                  <div className="chart-header" style={{ width: '100%', marginBottom: 12 }}>
                    <div>
                      <div className="chart-title">Health Score</div>
                      <div className="chart-subtitle">Overall quality grade</div>
                    </div>
                  </div>
                  <HealthGauge passRate={summary.passRate} dark={darkMode} />
                </div>

                {/* Slowest Tests Leaderboard */}
                <div className="chart-card">
                  <div className="chart-header" style={{ marginBottom: 14 }}>
                    <div>
                      <div className="chart-title">Slowest Tests</div>
                      <div className="chart-subtitle">Top {slowestTests.length} by duration</div>
                    </div>
                  </div>
                  {slowestTests.map((t, i) => {
                    const maxDur = slowestTests[0]?.duration || 1
                    const pct = Math.round((t.duration / maxDur) * 100)
                    const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : null
                    return (
                      <div key={i} className="leaderboard-item">
                        <div className="leaderboard-rank">
                          {medal || <span style={{ color: '#94a3b8' }}>#{i + 1}</span>}
                        </div>
                        <div className="leaderboard-bar-wrap">
                          <div className="leaderboard-name" title={t.title}>{t.title}</div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <div className="leaderboard-bar" style={{ flex: 1 }}>
                              <div className="leaderboard-bar-fill" style={{ width: pct + '%' }} />
                            </div>
                            <span style={{ fontSize: 10, color: '#94a3b8' }}>{t.suiteName}</span>
                          </div>
                        </div>
                        <div className="leaderboard-dur">{formatDuration(t.duration)}</div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* ── Live Terminal Panel ── */}
              <div className="terminal-panel">
                <div className="terminal-titlebar">
                  <div className="terminal-dots">
                    <div className="terminal-dot" style={{ background: '#ef4444' }} />
                    <div className="terminal-dot" style={{ background: '#f59e0b' }} />
                    <div className="terminal-dot" style={{ background: '#10b981' }} />
                  </div>
                  <div className="terminal-title">qa-pura — test runner</div>
                  <div className="terminal-controls">
                    <select
                      value={termSpeed}
                      onChange={e => setTermSpeed(Number(e.target.value))}
                      style={{ background: '#334155', color: '#94a3b8', border: 'none', borderRadius: 6, padding: '3px 8px', fontSize: 11, cursor: 'pointer', fontFamily: 'monospace' }}
                    >
                      <option value={20}>Fast</option>
                      <option value={60}>Normal</option>
                      <option value={150}>Slow</option>
                    </select>
                    {!termRunning && (
                      <button onClick={startTerminal} style={{ background: termDone ? '#334155' : '#3b82f6', color: 'white', border: 'none', borderRadius: 6, padding: '4px 12px', fontSize: 11, fontWeight: 700, cursor: 'pointer', fontFamily: 'monospace' }}>
                        {termDone ? '↺ Replay' : '▶ Play'}
                      </button>
                    )}
                    {termRunning && (
                      <button onClick={() => setTermRunning(false)} style={{ background: '#ef4444', color: 'white', border: 'none', borderRadius: 6, padding: '4px 12px', fontSize: 11, fontWeight: 700, cursor: 'pointer', fontFamily: 'monospace' }}>
                        ■ Stop
                      </button>
                    )}
                  </div>
                </div>
                <div className="terminal-body" ref={termScrollRef}>
                  {termLines.length === 0 ? (
                    <div style={{ color: '#334155', display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', fontSize: 13 }}>
                      Press <span style={{ color: '#3b82f6', margin: '0 6px', fontWeight: 700 }}>▶ Play</span> to simulate the test run
                    </div>
                  ) : termLines.map(renderTermLine)}
                  {termRunning && <span className="term-cursor">▋</span>}
                </div>
              </div>
            </>
          )}

          {/* ── SUITES TAB ── full suites table only */}
          {activeTab === 'suites' && (
            <div className="suites-panel">
              <div className="chart-header" style={{ marginBottom: 16 }}>
                <div>
                  <div className="chart-title">Test Suites</div>
                  <div className="chart-subtitle">
                    {filteredSuites.length} of {suites.length} suites &middot; {summary.totalTests} tests total
                  </div>
                </div>
              </div>

              {/* Search + filter toolbar */}
              <div className="suite-toolbar">
                <div className="suite-search-wrap">
                  <svg className="suite-search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
                  </svg>
                  <input
                    className="suite-search"
                    type="text"
                    placeholder="Search suites…"
                    value={suiteSearch}
                    onChange={e => setSuiteSearch(e.target.value)}
                  />
                  {suiteSearch && (
                    <button className="suite-search-clear" onClick={() => setSuiteSearch('')}>✕</button>
                  )}
                </div>
                <div className="suite-filter-btns">
                  {['all', 'passed', 'failed'].map(f => (
                    <button
                      key={f}
                      className={`suite-filter-btn${suiteFilter === f ? ' active' : ''} ${f}`}
                      onClick={() => setSuiteFilter(f)}
                    >
                      {f === 'all' ? 'All' : f === 'passed' ? '✓ Passed' : '✗ Failed'}
                      {f !== 'all' && (
                        <span className="suite-filter-count">
                          {suites.filter(s => s.status === f).length}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {filteredSuites.length === 0 ? (
                <div className="empty-fail" style={{ padding: 32 }}>
                  <div className="empty-icon" style={{ fontSize: 32 }}>🔍</div>
                  <div style={{ fontWeight: 700, marginBottom: 4 }}>No suites match</div>
                  <div style={{ fontSize: 13 }}>Try a different search or filter</div>
                </div>
              ) : (
              <table className="suites-table">
                <thead>
                  <tr>
                    <th>Suite</th>
                    <th>Status</th>
                    <th>Category</th>
                    {isPlaywright && <th>Browser</th>}
                    <th>Tests</th>
                    <th>Pass Rate</th>
                    <th>Duration</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSuites.map((s, i) => {
                    const rate = s.total > 0 ? Math.round((s.passed / s.total) * 100) : 0
                    return (
                      <tr key={i}>
                        <td>
                          <div className="suite-name">
                            <svg style={{ width: 14, height: 14, color: '#94a3b8', flexShrink: 0 }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/>
                            </svg>
                            {s.name}
                          </div>
                        </td>
                        <td>
                          <span className={`suite-status-badge ${s.status === 'passed' ? 'pass' : 'fail'}`}>
                            {s.status}
                          </span>
                        </td>
                        <td><span style={{ fontSize: 12, color: '#64748b', background: '#f8fafc', padding: '3px 8px', borderRadius: 6 }}>{s.category}</span></td>
                        {isPlaywright && (
                          <td>
                            {s.browser ? (
                              <span style={{ fontSize: 11, fontWeight: 600, background: '#eff6ff', color: '#1d4ed8', padding: '3px 8px', borderRadius: 6, textTransform: 'capitalize' }}>
                                {s.browser}
                              </span>
                            ) : <span style={{ color: '#94a3b8', fontSize: 12 }}>—</span>}
                          </td>
                        )}
                        <td><span style={{ fontWeight: 600 }}>{s.passed}</span><span style={{ color: '#94a3b8' }}>/{s.total}</span>{s.failed > 0 && <span style={{ color: FAIL_COLOR, fontWeight: 600, marginLeft: 4 }}>&middot;{s.failed}&times;</span>}</td>
                        <td>
                          <div className="test-bar-wrap">
                            <div className="test-bar">
                              <div className="test-bar-fill" style={{ width: rate + '%', background: rate === 100 ? PASS_COLOR : rate >= 70 ? AMBER : FAIL_COLOR }} />
                            </div>
                            <div className="test-bar-text">{rate}%</div>
                          </div>
                        </td>
                        <td><span className="duration-text">{formatDuration(s.duration)}</span></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              )}
            </div>
          )}

          {/* ── FAILURES TAB ── */}
          {activeTab === 'failures' && (
            <div className="failed-panel">
              <div className="failed-header">
                <div>
                  <div className="chart-title">Failed Tests</div>
                  <div className="chart-subtitle">Click a test to see the error details</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div className="failed-count">{failedTests.length} failure{failedTests.length !== 1 ? 's' : ''}</div>
                  {failedTests.length > 0 && (
                    <button
                      onClick={analyzeFailures}
                      disabled={analyzing}
                      style={{
                        background: analyzing
                          ? 'linear-gradient(135deg,#a5b4fc,#c4b5fd)'
                          : 'linear-gradient(135deg,#6366f1,#8b5cf6)',
                        color: 'white', border: 'none', borderRadius: 10,
                        padding: '8px 18px', fontSize: 13, fontWeight: 600,
                        cursor: analyzing ? 'not-allowed' : 'pointer',
                        display: 'flex', alignItems: 'center', gap: 7,
                        boxShadow: analyzing ? 'none' : '0 4px 12px rgba(99,102,241,0.35)',
                        transition: 'all 0.2s', fontFamily: 'Inter, sans-serif'
                      }}
                    >
                      {analyzing ? (
                        <><span className="spinner" />Analyzing…</>
                      ) : (
                        <>✨ Generate with AI</>
                      )}
                    </button>
                  )}
                </div>
              </div>
              {analyzeError && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, padding: '10px 16px', marginBottom: 16, fontSize: 13, color: '#b91c1c' }}>
                  {analyzeError}
                </div>
              )}

              {failedTests.length === 0 ? (
                <div className="empty-fail">
                  <div className="empty-icon">&#10003;</div>
                  <div style={{ fontWeight: 700, color: '#0f172a', marginBottom: 4 }}>All tests passed!</div>
                  <div style={{ fontSize: 14 }}>No failures to display</div>
                </div>
              ) : (
                <div className="failed-list">
                  {failedTests.map((t, i) => (
                    <div className="failed-item" key={i}>
                      {aiAnalyses[t.fullName] && (
                        <div style={{
                          background: 'linear-gradient(135deg,#f5f3ff,#ede9fe)',
                          borderBottom: '1px solid #c4b5fd',
                          padding: '14px 20px',
                          display: 'flex', gap: 12, alignItems: 'flex-start'
                        }}>
                          <span style={{ fontSize: 20, flexShrink: 0, marginTop: 1 }}>✨</span>
                          <div>
                            <div style={{ fontSize: 11, fontWeight: 700, color: '#7c3aed', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 5 }}>AI Analysis</div>
                            <p style={{ fontSize: 13, color: '#4c1d95', lineHeight: 1.7, margin: 0 }}>{aiAnalyses[t.fullName]}</p>
                          </div>
                        </div>
                      )}
                      <div className="failed-item-header" onClick={() => toggleFail(i)}>
                        <div className="failed-dot" />
                        <div className="failed-title">{t.title}</div>
                        {t.browser && (
                          <span style={{ fontSize: 11, fontWeight: 600, background: '#eff6ff', color: '#1d4ed8', padding: '2px 7px', borderRadius: 5, textTransform: 'capitalize', flexShrink: 0 }}>
                            {t.browser}
                          </span>
                        )}
                        <span className="failed-suite">{t.suite}</span>
                        <span className={`failed-chevron ${openFailed[i] ? 'open' : ''}`}>&#9660;</span>
                      </div>
                      {openFailed[i] && (
                        <div className="failed-error">
                          {/* Playwright: show concise crash message first */}
                          {t.crash && (
                            <div style={{ background: '#fff1f2', border: '1px solid #fecdd3', borderRadius: 8, padding: '10px 14px', marginBottom: 10, fontSize: 13, color: '#be123c', fontWeight: 500 }}>
                              {t.crash}
                            </div>
                          )}
                          {/* Playwright: stdout output */}
                          {t.stdout && (
                            <div style={{ marginBottom: 10 }}>
                              <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }}>stdout</div>
                              <pre className="error-code" style={{ background: '#0f172a', color: '#7dd3fc' }}>{t.stdout.trim()}</pre>
                            </div>
                          )}
                          {/* Playwright: timing breakdown */}
                          {isPlaywright && (t.setupMs !== undefined) && (
                            <div style={{ display: 'flex', gap: 12, marginBottom: 10 }}>
                              {[['Setup', t.setupMs], ['Call', t.callMs], ['Teardown', t.tearMs]].map(([label, ms]) => (
                                <div key={label} style={{ fontSize: 12, color: '#64748b', background: '#f8fafc', borderRadius: 6, padding: '4px 10px' }}>
                                  <span style={{ fontWeight: 600 }}>{label}:</span> {formatDuration(ms)}
                                </div>
                              ))}
                            </div>
                          )}
                          {/* Full traceback */}
                          {t.failureMessages?.length > 0 && (
                            <div>
                              <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }}>traceback</div>
                              <pre className="error-code">{cleanMessage(t.failureMessages[0])}</pre>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
