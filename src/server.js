'use strict';

const express = require('express');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { collectMetrics, getLastMetrics } = require('./collector');
const { compareWithNewMacs } = require('./comparisons');
const { readHistory, appendEntry, pruneHistory, getHistorySummary, DATA_DIR } = require('./history');

if (os.platform() !== 'darwin') {
  console.error('\x1b[31m✗ mac-worth-it only works on macOS. Sorry!\x1b[0m');
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 3847;
const useSudo = process.env.MAC_WORTH_IT_SUDO === '1';

app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

// ─── State ───────────────────────────────────────────────────────────────────
let latestMetrics = null;
let latestComparison = null;
let isCollecting = false;
let lastCollectedAt = null;
const metricsHistory = []; // rolling window for sparklines

const monitorPidFile = path.join(DATA_DIR, 'monitor.pid');

function isMonitorRunning() {
  try {
    const pid = parseInt(fs.readFileSync(monitorPidFile, 'utf8').trim(), 10);
    process.kill(pid, 0);
    return true;
  } catch (_) {
    return false;
  }
}

function processMetrics(raw) {
  const comparison = compareWithNewMacs(raw);
  latestMetrics = raw;
  latestComparison = comparison;
  lastCollectedAt = Date.now();

  // Append to persistent history
  appendEntry(raw);

  // Keep rolling history (max 60 entries for sparklines)
  metricsHistory.push({
    timestamp: raw.timestamp,
    cpu: raw.cpu?.usedPercent || 0,
    memory: raw.memory?.pressurePercent || 0,
    disk: raw.disk?.usedPercent || 0,
  });
  if (metricsHistory.length > 60) metricsHistory.shift();
}

async function triggerCollection() {
  if (isCollecting) return;
  isCollecting = true;
  try {
    const raw = await collectMetrics({ sudo: useSudo });
    processMetrics(raw);
  } catch (err) {
    console.error('Collection failed:', err.message);
  } finally {
    isCollecting = false;
  }
}

// ─── API Routes ───────────────────────────────────────────────────────────────

// GET /api/metrics — current metrics + comparison
app.get('/api/metrics', async (req, res) => {
  const forceRefresh = req.query.refresh === '1';

  if (!latestMetrics || forceRefresh) {
    try {
      const raw = await collectMetrics({ sudo: useSudo });
      processMetrics(raw);
    } catch (err) {
      // Try cached
      const cached = getLastMetrics();
      if (cached) {
        processMetrics(cached);
      } else {
        return res.status(503).json({ error: 'Collection failed', details: err.message });
      }
    }
  }

  const historyEntries = readHistory();
  const historySummary = getHistorySummary(historyEntries);

  res.json({
    metrics: latestMetrics,
    comparison: latestComparison,
    history: metricsHistory,
    historySummary,
    monitorRunning: isMonitorRunning(),
    collectedAt: lastCollectedAt,
    collecting: isCollecting,
  });
});

// POST /api/collect — trigger fresh collection
app.post('/api/collect', async (req, res) => {
  if (isCollecting) {
    return res.json({ status: 'already_collecting' });
  }
  res.json({ status: 'started' });
  triggerCollection();
});

// GET /api/status — lightweight ping
app.get('/api/status', (req, res) => {
  res.json({
    ok: true,
    platform: os.platform(),
    collecting: isCollecting,
    hasData: !!latestMetrics,
    lastCollectedAt,
  });
});

// GET /api/history — historical summary + sparkline data
app.get('/api/history', (req, res) => {
  const historyDays = parseInt(process.env.HISTORY_DAYS, 10) || 7;
  pruneHistory(historyDays);
  const entries = readHistory();
  const summary = getHistorySummary(entries);

  // Downsample for sparklines (max 120 points)
  const maxPoints = 120;
  let sparklineData = entries;
  if (entries.length > maxPoints) {
    const step = Math.ceil(entries.length / maxPoints);
    sparklineData = entries.filter((_, i) => i % step === 0);
  }

  const sparklines = sparklineData.map(e => ({
    timestamp: e._recordedAt,
    cpu: parseFloat(e.cpu?.usedPercent) || 0,
    memory: parseFloat(e.memory?.pressurePercent) || 0,
    disk: parseFloat(e.disk?.usedPercent) || 0,
  }));

  res.json({ summary, sparklines, monitorRunning: isMonitorRunning() });
});

// ─── Serve SPA ────────────────────────────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// ─── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  const url = `http://localhost:${PORT}`;
  console.log('\x1b[1m\x1b[36m');
  console.log('╔════════════════════════════════════════╗');
  console.log('║       🍎  mac-worth-it  v1.0           ║');
  console.log('╚════════════════════════════════════════╝');
  console.log('\x1b[0m');
  console.log(`\x1b[32m✓ Dashboard running at \x1b[1m${url}\x1b[0m`);
  console.log('\x1b[90m  Collecting initial metrics...\x1b[0m\n');

  // Trigger initial collection on startup
  triggerCollection();

  // Auto-refresh every 30 seconds
  setInterval(triggerCollection, 30_000);

  // Open browser after a short delay (if not in CI)
  if (!process.env.CI) {
    setTimeout(() => {
      const { exec } = require('child_process');
      exec(`open ${url}`, () => {});
    }, 1500);
  }
});

module.exports = app;
