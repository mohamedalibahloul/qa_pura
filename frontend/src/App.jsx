import { useState } from 'react'
import UploadPage from './components/UploadPage'
import Dashboard from './components/Dashboard'

export default function App() {
  const [reportData, setReportData] = useState(null)
  const [view, setView] = useState('upload') // 'upload' | 'dashboard'

  function handleResults(data) {
    setReportData(data)
    setView('dashboard')
  }

  function handleBack() {
    setView('upload')
    setReportData(null)
  }

  return (
    <div className="app-root">
      {view === 'upload' && <UploadPage onResults={handleResults} />}
      {view === 'dashboard' && <Dashboard data={reportData} onBack={handleBack} />}
    </div>
  )
}
