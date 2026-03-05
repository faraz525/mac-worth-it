# Persistent History & Kill Switch Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add background monitoring daemon with persistent history storage, configurable retention, and a kill switch to stop monitoring and wipe all data.

**Architecture:** A `--monitor` flag spawns a detached background Node process that collects metrics at 5-min intervals and appends to a JSONL history file. A `--reset` flag kills the daemon via PID file and deletes the data directory. The dashboard server reads history on startup for trend data. Retention is controlled by `--history-days N` (default 7).

**Tech Stack:** Node.js (no new dependencies), JSONL file storage, process.pid for daemon management.

---

### Task 1: Create the history storage module

**Files:**
- Create: `src/history.js`

**Step 1: Write `src/history.js`**

This module handles reading/writing/pruning the JSONL history file.

```js
'use strict';

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const HISTORY_FILE = path.join(DATA_DIR, 'history.jsonl');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function appendEntry(metrics) {
  ensureDataDir();
  const entry = JSON.stringify({
    ...metrics,
    _recordedAt: Date.now(),
  });
  fs.appendFileSync(HISTORY_FILE, entry + '\n');
}

function readHistory() {
  if (!fs.existsSync(HISTORY_FILE)) return [];
  const lines = fs.readFileSync(HISTORY_FILE, 'utf8').split('\n').filter(Boolean);
  const entries = [];
  for (const line of lines) {
    try {
      entries.push(JSON.parse(line));
    } catch (_) {
      // skip malformed lines
    }
  }
  return entries;
}

function pruneHistory(maxAgeDays) {
  const entries = readHistory();
  const cutoff = Date.now() - maxAgeDays * 86400000;
  const kept = entries.filter(e => (e._recordedAt || 0) > cutoff);
  ensureDataDir();
  fs.writeFileSync(HISTORY_FILE, kept.map(e => JSON.stringify(e)).join('\n') + (kept.length ? '\n' : ''));
  return { before: entries.length, after: kept.length };
}

function wipeData() {
  if (fs.existsSync(DATA_DIR)) {
    fs.rmSync(DATA_DIR, { recursive: true, force: true });
  }
}

function getHistorySummary(entries) {
  if (!entries.length) return null;

  const cpuValues = entries.map(e => parseFloat(e.cpu?.usedPercent) || 0);
  const memValues = entries.map(e => parseFloat(e.memory?.pressurePercent) || 0);
  const diskValues = entries.map(e => parseFloat(e.disk?.usedPercent) || 0);

  const summarize = (vals) => ({
    avg: Math.round(vals.reduce((a, b) => a + b, 0) / vals.length),
    peak: Math.round(Math.max(...vals)),
    current: Math.round(vals[vals.length - 1] || 0),
  });

  return {
    cpu: summarize(cpuValues),
    memory: summarize(memValues),
    disk: summarize(diskValues),
    entries: entries.length,
    oldestAt: entries[0]?._recordedAt || null,
    newestAt: entries[entries.length - 1]?._recordedAt || null,
  };
}

module.exports = {
  DATA_DIR,
  HISTORY_FILE,
  appendEntry,
  readHistory,
  pruneHistory,
  wipeData,
  getHistorySummary,
};
```

**Step 2: Commit**

```bash
git add src/history.js
git commit -m "feat: add history storage module (JSONL append, prune, summary)"
```

---

### Task 2: Create the background monitor daemon

**Files:**
- Create: `src/monitor.js`

**Step 1: Write `src/monitor.js`**

This is the script that runs as a detached background process.

```js
'use strict';

const fs = require('fs');
const path = require('path');
const { collectMetrics } = require('./collector');
const { appendEntry, pruneHistory, DATA_DIR } = require('./history');

const PID_FILE = path.join(DATA_DIR, 'monitor.pid');
const INTERVAL_MS = parseInt(process.env.MONITOR_INTERVAL_MS, 10) || 300000; // 5 min
const HISTORY_DAYS = parseInt(process.env.HISTORY_DAYS, 10) || 7;
const USE_SUDO = process.env.MAC_WORTH_IT_SUDO === '1';

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function writePid() {
  ensureDataDir();
  fs.writeFileSync(PID_FILE, String(process.pid));
}

function removePid() {
  try { fs.unlinkSync(PID_FILE); } catch (_) {}
}

async function collect() {
  try {
    const raw = await collectMetrics({ sudo: USE_SUDO });
    appendEntry(raw);
  } catch (err) {
    // silently continue — daemon should not crash
  }
}

async function run() {
  writePid();
  process.on('SIGTERM', () => { removePid(); process.exit(0); });
  process.on('SIGINT', () => { removePid(); process.exit(0); });

  // Prune old data on startup
  pruneHistory(HISTORY_DAYS);

  // Collect immediately, then on interval
  await collect();
  setInterval(collect, INTERVAL_MS);
}

run();
```

**Step 2: Commit**

```bash
git add src/monitor.js
git commit -m "feat: add background monitor daemon with PID file management"
```

---

### Task 3: Create the reset (kill switch) module

**Files:**
- Create: `src/reset.js`

**Step 1: Write `src/reset.js`**

```js
'use strict';

const fs = require('fs');
const path = require('path');
const { wipeData, DATA_DIR } = require('./history');

const PID_FILE = path.join(DATA_DIR, 'monitor.pid');

function stopMonitor() {
  if (!fs.existsSync(PID_FILE)) {
    return { stopped: false, reason: 'no-pid-file' };
  }

  const pid = parseInt(fs.readFileSync(PID_FILE, 'utf8').trim(), 10);
  if (!pid || isNaN(pid)) {
    return { stopped: false, reason: 'invalid-pid' };
  }

  try {
    process.kill(pid, 'SIGTERM');
    return { stopped: true, pid };
  } catch (err) {
    if (err.code === 'ESRCH') {
      // Process already dead — clean up stale PID file
      try { fs.unlinkSync(PID_FILE); } catch (_) {}
      return { stopped: false, reason: 'process-not-found', pid };
    }
    return { stopped: false, reason: err.message, pid };
  }
}

function reset() {
  console.log('\x1b[1m\x1b[36mmac-worth-it reset\x1b[0m\n');

  // 1. Stop monitor
  const result = stopMonitor();
  if (result.stopped) {
    console.log(`\x1b[32m  Stopped monitor daemon (PID ${result.pid})\x1b[0m`);
  } else if (result.reason === 'no-pid-file') {
    console.log('\x1b[33m  No monitor daemon running\x1b[0m');
  } else if (result.reason === 'process-not-found') {
    console.log(`\x1b[33m  Monitor (PID ${result.pid}) already stopped, cleaned up stale PID file\x1b[0m`);
  } else {
    console.log(`\x1b[31m  Could not stop monitor: ${result.reason}\x1b[0m`);
  }

  // 2. Wipe data
  wipeData();
  console.log('\x1b[32m  Wiped all collected data\x1b[0m');

  console.log('\n\x1b[32mDone. All monitoring data has been removed.\x1b[0m');
}

module.exports = { stopMonitor, reset };

if (require.main === module) {
  reset();
}
```

**Step 2: Commit**

```bash
git add src/reset.js
git commit -m "feat: add reset module (kill switch) to stop daemon and wipe data"
```

---

### Task 4: Update CLI to handle all flags

**Files:**
- Modify: `src/cli.js`

**Step 1: Rewrite `src/cli.js`**

```js
#!/usr/bin/env node
'use strict';

const os = require('os');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

if (os.platform() !== 'darwin') {
  console.error('mac-worth-it only works on macOS. Sorry!');
  process.exit(1);
}

const args = process.argv.slice(2);
const useSudo = args.includes('--sudo');
const doReset = args.includes('--reset');
const doMonitor = args.includes('--monitor');

const historyDaysArg = args.find((_, i) => args[i - 1] === '--history-days');
const historyDays = historyDaysArg ? parseInt(historyDaysArg, 10) : 7;

if (useSudo) {
  process.env.MAC_WORTH_IT_SUDO = '1';
}

if (doReset) {
  require('./reset').reset();
  process.exit(0);
}

if (doMonitor) {
  const DATA_DIR = path.join(__dirname, '..', 'data');
  const PID_FILE = path.join(DATA_DIR, 'monitor.pid');

  // Check if already running
  if (fs.existsSync(PID_FILE)) {
    const existingPid = parseInt(fs.readFileSync(PID_FILE, 'utf8').trim(), 10);
    try {
      process.kill(existingPid, 0); // test if alive
      console.log(`\x1b[33mMonitor already running (PID ${existingPid}). Use --reset to stop it.\x1b[0m`);
      process.exit(0);
    } catch (_) {
      // stale PID file, continue
    }
  }

  const env = {
    ...process.env,
    HISTORY_DAYS: String(historyDays),
  };

  const child = spawn(process.execPath, [path.join(__dirname, 'monitor.js')], {
    detached: true,
    stdio: 'ignore',
    env,
  });
  child.unref();

  console.log('\x1b[1m\x1b[36mmac-worth-it monitor\x1b[0m\n');
  console.log(`\x1b[32m  Started background monitor (PID ${child.pid})\x1b[0m`);
  console.log(`\x1b[90m  Collecting every 5 minutes, keeping ${historyDays} days of history\x1b[0m`);
  console.log(`\x1b[90m  Run with --reset to stop and wipe all data\x1b[0m`);
  process.exit(0);
}

// Default: start dashboard server
process.env.HISTORY_DAYS = String(historyDays);
require('./server.js');
```

**Step 2: Commit**

```bash
git add src/cli.js
git commit -m "feat: update CLI with --monitor, --reset, --history-days flags"
```

---

### Task 5: Update server to serve history data

**Files:**
- Modify: `src/server.js`

**Step 1: Add history imports and API endpoint**

Add to top of server.js after existing requires:
```js
const { readHistory, appendEntry, pruneHistory, getHistorySummary } = require('./history');
```

In `processMetrics`, also append to history:
```js
appendEntry(raw);
```

Add new API route before the SPA catch-all:
```js
// GET /api/history — historical summary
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

  res.json({ summary, sparklines });
});
```

Also update `/api/metrics` response to include `historySummary`:
```js
// Add inside the /api/metrics handler, after processMetrics
const entries = readHistory();
const historySummary = getHistorySummary(entries);
// Include historySummary in the response JSON
```

Check if monitor daemon is running and include that status:
```js
const fs = require('fs');
const monitorPidFile = path.join(__dirname, '..', 'data', 'monitor.pid');
function isMonitorRunning() {
  try {
    const pid = parseInt(fs.readFileSync(monitorPidFile, 'utf8').trim(), 10);
    process.kill(pid, 0);
    return true;
  } catch (_) {
    return false;
  }
}
```

**Step 2: Commit**

```bash
git add src/server.js
git commit -m "feat: serve history data and monitor status from API"
```

---

### Task 6: Update dashboard to show historical trends

**Files:**
- Modify: `public/app.js`
- Modify: `public/index.html`

**Step 1: Add monitoring badge to header in `index.html`**

After the `last-updated` span, add:
```html
<span id="monitor-badge" class="chip chip-accent" style="display:none">Monitoring</span>
```

**Step 2: Add history fetch and rendering in `app.js`**

After `fetchAndRender`, add a `fetchHistory()` function that calls `/api/history` and renders peak/avg indicators next to existing headroom bars.

Update the headroom breakdown rows to show `current / peak` instead of just current value.

Update CPU sparkline to use historical data when available (from `/api/history` sparklines).

**Step 3: Add monitor badge logic**

In `renderAll`, check `data.monitorRunning` and show/hide the badge.

**Step 4: Commit**

```bash
git add public/app.js public/index.html
git commit -m "feat: show historical trends and monitor status in dashboard"
```

---

### Task 7: Update `.gitignore` and clean up

**Files:**
- Modify or create: `.gitignore`

**Step 1: Ensure data directory is gitignored**

```
data/
```

**Step 2: Commit**

```bash
git add .gitignore
git commit -m "chore: gitignore data directory"
```
