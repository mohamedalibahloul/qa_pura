const express = require('express');
const multer = require('multer');
const cors = require('cors');

const GROQ_API_KEY = process.env.GROQ_API_KEY || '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';
const GROQ_MODEL   = 'llama-3.3-70b-versatile';

async function askGroq(prompt) {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${GROQ_API_KEY}`
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 300,
      temperature: 0.4
    })
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Groq ${res.status}: ${err}`);
  }
  const json = await res.json();
  return json.choices[0].message.content.trim();
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });

// ── Shared helpers ──────────────────────────────────────────────────────────

function detectFormat(data) {
  if (data.testResults && Array.isArray(data.testResults)) return 'jest';
  if (data.tests && Array.isArray(data.tests) && data.summary && typeof data.summary.total !== 'undefined') return 'playwright';
  return 'unknown';
}

function extractCategoryFromPath(filePath) {
  const parts = filePath.replace(/\\/g, '/').split('/');
  const testsIndex = parts.findIndex(p => p.toLowerCase() === 'tests');
  if (testsIndex !== -1 && parts[testsIndex + 1]) return parts[testsIndex + 1];
  return 'Other';
}

function extractBrowser(nodeid) {
  const m = nodeid.match(/\[(chromium|firefox|webkit|safari|chrome|edge)\]/i);
  return m ? m[1] : null;
}

// ── Jest processor ──────────────────────────────────────────────────────────

function processJestReport(data) {
  const {
    numFailedTestSuites, numPassedTestSuites, numTotalTestSuites,
    numFailedTests, numPassedTests, numTotalTests,
    startTime, success, testResults
  } = data;

  const suites = testResults.map(suite => {
    const nameParts = suite.name.replace(/\\/g, '/').split('/');
    const fileName = nameParts[nameParts.length - 1].replace('.test.js', '').replace('.test.ts', '');
    const passed = suite.assertionResults.filter(t => t.status === 'passed').length;
    const failed = suite.assertionResults.filter(t => t.status === 'failed').length;
    const duration = suite.endTime - suite.startTime;
    const category = extractCategoryFromPath(suite.name);

    return {
      name: fileName,
      fullPath: suite.name,
      status: suite.status,
      passed,
      failed,
      total: suite.assertionResults.length,
      duration,
      category,
      browser: null,
      tests: suite.assertionResults.map(t => ({
        title: t.title,
        fullName: t.fullName,
        status: t.status,
        duration: t.duration || 0,
        ancestorTitles: t.ancestorTitles,
        failureMessages: t.failureMessages,
        numPassingAsserts: t.numPassingAsserts,
        stdout: null,
        crash: null,
        browser: null
      }))
    };
  });

  const failedTests = [];
  suites.forEach(suite => {
    suite.tests.filter(t => t.status === 'failed').forEach(t => {
      failedTests.push({
        title: t.title,
        fullName: t.fullName,
        suite: suite.name,
        category: suite.category,
        failureMessages: t.failureMessages,
        duration: t.duration,
        stdout: null,
        crash: null,
        browser: null
      });
    });
  });

  const categoryMap = {};
  suites.forEach(s => {
    if (!categoryMap[s.category]) categoryMap[s.category] = { passed: 0, failed: 0, total: 0 };
    categoryMap[s.category].passed += s.passed;
    categoryMap[s.category].failed += s.failed;
    categoryMap[s.category].total += s.total;
  });

  const passRate = numTotalTests > 0 ? Math.round((numPassedTests / numTotalTests) * 100) : 0;
  const totalDuration = suites.reduce((acc, s) => acc + s.duration, 0);

  return {
    format: 'jest',
    summary: {
      totalSuites: numTotalTestSuites,
      passedSuites: numPassedTestSuites,
      failedSuites: numFailedTestSuites,
      totalTests: numTotalTests,
      passedTests: numPassedTests,
      failedTests: numFailedTests,
      passRate,
      success,
      startTime,
      totalDuration
    },
    suites,
    failedTests,
    categories: Object.entries(categoryMap).map(([name, stats]) => ({ name, ...stats }))
  };
}

// ── Playwright / pytest processor ───────────────────────────────────────────

function processPlaywrightReport(data) {
  const { summary, tests, duration, created } = data;

  // Group tests by their source file (everything before '::')
  const suiteMap = {};
  tests.forEach(test => {
    const colonIdx = test.nodeid.indexOf('::');
    const filePath = colonIdx !== -1 ? test.nodeid.slice(0, colonIdx) : test.nodeid;
    const testTitle = colonIdx !== -1 ? test.nodeid.slice(colonIdx + 2) : test.nodeid;

    if (!suiteMap[filePath]) suiteMap[filePath] = { filePath, tests: [], passed: 0, failed: 0, total: 0, duration: 0 };

    const setupMs = (test.setup?.duration || 0) * 1000;
    const callMs  = (test.call?.duration  || 0) * 1000;
    const tearMs  = (test.teardown?.duration || 0) * 1000;
    const testDuration = setupMs + callMs + tearMs;
    const browser = extractBrowser(test.nodeid);

    // Prefer crash.message (concise) then longrepr (verbose) for the error
    const crashMsg = test.call?.crash?.message || null;
    const longrepr  = test.call?.longrepr || null;
    const failureMessages = longrepr ? [longrepr] : (crashMsg ? [crashMsg] : []);

    suiteMap[filePath].tests.push({
      title: testTitle,
      fullName: test.nodeid,
      status: test.outcome,
      duration: testDuration,
      ancestorTitles: [],
      failureMessages,
      numPassingAsserts: 0,
      stdout: test.call?.stdout || null,
      crash: crashMsg,
      browser,
      setupMs,
      callMs,
      tearMs
    });

    if (test.outcome === 'passed') suiteMap[filePath].passed++;
    else suiteMap[filePath].failed++;
    suiteMap[filePath].total++;
    suiteMap[filePath].duration += testDuration;
  });

  const suites = Object.values(suiteMap).map(s => {
    const parts = s.filePath.replace(/\\/g, '/').split('/');
    const fileName = parts[parts.length - 1].replace('.py', '');
    const category = extractCategoryFromPath(s.filePath);
    const browser = s.tests[0]?.browser || null;

    return {
      name: fileName,
      fullPath: s.filePath,
      status: s.failed > 0 ? 'failed' : 'passed',
      passed: s.passed,
      failed: s.failed,
      total: s.total,
      duration: s.duration,
      category,
      browser,
      tests: s.tests
    };
  });

  const failedTests = [];
  suites.forEach(suite => {
    suite.tests.filter(t => t.status === 'failed').forEach(t => {
      failedTests.push({
        title: t.title,
        fullName: t.fullName,
        suite: suite.name,
        category: suite.category,
        failureMessages: t.failureMessages,
        duration: t.duration,
        stdout: t.stdout,
        crash: t.crash,
        browser: t.browser,
        setupMs: t.setupMs,
        callMs: t.callMs,
        tearMs: t.tearMs
      });
    });
  });

  const categoryMap = {};
  suites.forEach(s => {
    if (!categoryMap[s.category]) categoryMap[s.category] = { passed: 0, failed: 0, total: 0 };
    categoryMap[s.category].passed += s.passed;
    categoryMap[s.category].failed += s.failed;
    categoryMap[s.category].total += s.total;
  });

  const totalTests = summary.total;
  const passedTests = summary.passed;
  const failedTestCount = summary.failed;
  const passRate = totalTests > 0 ? Math.round((passedTests / totalTests) * 100) : 0;
  const totalDurationMs = duration * 1000;

  return {
    format: 'playwright',
    summary: {
      totalSuites: suites.length,
      passedSuites: suites.filter(s => s.status === 'passed').length,
      failedSuites: suites.filter(s => s.status === 'failed').length,
      totalTests,
      passedTests,
      failedTests: failedTestCount,
      passRate,
      success: failedTestCount === 0,
      startTime: created * 1000,
      totalDuration: totalDurationMs
    },
    suites,
    failedTests,
    categories: Object.entries(categoryMap).map(([name, stats]) => ({ name, ...stats }))
  };
}

// ── Routes ──────────────────────────────────────────────────────────────────

app.post('/api/parse', upload.single('report'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const text = req.file.buffer.toString('utf-8');
    const data = JSON.parse(text);
    const fmt = detectFormat(data);
    if (fmt === 'jest') return res.json(processJestReport(data));
    if (fmt === 'playwright') return res.json(processPlaywrightReport(data));
    res.status(400).json({ error: 'Unknown report format. Supported: Jest JSON and Playwright/pytest JSON.' });
  } catch (err) {
    res.status(400).json({ error: 'Invalid JSON file: ' + err.message });
  }
});

app.post('/api/analyze', async (req, res) => {
  const { failedTests } = req.body;
  if (!failedTests?.length) return res.json({ analyses: [] });

  const analyses = [];

  for (const t of failedTests) {
    const error  = (t.crash || t.failureMessages?.[0] || '').slice(0, 900);
    const stdout = t.stdout ? `\nConsole output: ${t.stdout.slice(0, 350)}` : '';

    const prompt =
`You are a senior QA engineer. A test has failed — write ONE short paragraph (3-5 sentences, plain English, no bullet points) that explains:
1. What the test was verifying
2. What went wrong and why it failed
3. What the developer should fix

Test: ${t.title}
Suite: ${t.suite}
Error: ${error}${stdout}`;

    try {
      const analysis = await askGroq(prompt);
      analyses.push({ id: t.fullName, analysis });
    } catch (err) {
      console.error('Groq error for', t.title, '—', err.message);
      analyses.push({ id: t.fullName, analysis: null });
    }

    // small gap to respect Groq free-tier rate limit
    await new Promise(r => setTimeout(r, 300));
  }

  res.json({ analyses });
});

app.get('/api/health', (req, res) => res.json({ ok: true }));

const PORT = 3001;
app.listen(PORT, () => console.log(`QA Backend running on http://localhost:${PORT}`));
