'use strict';

const express = require('express');
const path = require('path');
const os = require('os');
const { collectMetrics, getLastMetrics } = require('./collector');
const { compareWithNewMacs } = require('./comparisons');

if (os.platform() !== 'darwin') {
  console.error('\x1b[31m✗ mac-worth-it only works on macOS. Sorry!\x1b[0m');
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 3847;

app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

// ─── State ───────────────────────────────────────────────────────────────────
let latestMetrics = null;
let latestComparison = null;
let isCollecting = false;
let lastCollectedAt = null;
const metricsHistory = []; // rolling window for sparklines

function processMetrics(raw) {
  const comparison = compareWithNewMacs(raw);
  latestMetrics = raw;
  latestComparison = comparison;
  lastCollectedAt = Date.now();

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
    const raw = await collectMetrics();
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
      const raw = await collectMetrics();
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

  res.json({
    metrics: latestMetrics,
    comparison: latestComparison,
    history: metricsHistory,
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
