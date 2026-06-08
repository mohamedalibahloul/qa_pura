# Pura QA Interface

An advanced, AI-powered Quality Assurance interface and automated reporting dashboard designed for the **Physio & Connect** platform. This tool orchestrates complex JSON test data, runs log analysis via Large Language Models, and visualizes system quality metrics through a clean, modern interface.

---

## 🚀 Key Features

*   **Interactive QA Dashboard:** High-level visualization of automated test suite health, tracking pass/fail ratios across multiple software layers.
*   **AI-Powered Log Analysis:** Core backend integration with the **Groq API** to automatically analyze dense test failure logs and translate them into human-readable bug summaries.
*   **Data Orchestration Pipeline:** Built-in compatibility with **n8n workflows** to automatically ingest, process, and map automated test reports (`report.json`).
*   **Multi-Framework Support:** Architecture built to ingest data from Playwright, Selenium, and API test suites.
*   **CI/CD Integration:** Ready for automated execution triggers via GitHub Actions workflows.

---

## 🛠️ Tech Stack

### Frontend
- **Framework:** React 18+ with Vite
- **Styling:** TailwindCSS
- **Data Visualization:** Chart.js / Recharts (for quality reporting metrics)

### Backend & Automation
- **Runtime:** Node.js
- **AI Engine:** Groq SDK (LLM integration for error categorization)
- **Orchestration:** n8n Workflow automation

---

## 📁 Project Structure

```text
qa_pura/
├── backend/
│   ├── server.js          # Express server with Groq API integration
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Dashboard.jsx   # Analytics charts and test suite metrics
│   │   │   └── UploadPage.jsx  # Drag-and-drop interface for JSON logs
│   │   ├── main.jsx
│   │   └── App.jsx
│   ├── vite.config.js
│   └── package.json
├── report.json            # Sample test execution outputs
└── README.md
PORT=5000
   GROQ_API_KEY=gsk_your_groq_api_key_here

cd backend
   npm run dev
cd backend
   npm run dev
