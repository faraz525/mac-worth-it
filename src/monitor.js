'use strict';

const fs = require('fs');
const path = require('path');

const { collectMetrics } = require('./collector');
const { appendEntry, pruneHistory, DATA_DIR } = require('./history');

const PID_FILE = path.join(DATA_DIR, 'monitor.pid');

const DEFAULT_INTERVAL_MS = 300000;
const DEFAULT_HISTORY_DAYS = 7;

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
  try {
    fs.unlinkSync(PID_FILE);
  } catch (_) {
    // PID file may already be gone
  }
}

async function collect(useSudo) {
  try {
    const metrics = await collectMetrics({ sudo: useSudo });
    appendEntry(metrics);
  } catch (_) {
    // Daemon must not crash on collection errors
  }
}

async function run() {
  const intervalMs = parseInt(process.env.MONITOR_INTERVAL_MS, 10) || DEFAULT_INTERVAL_MS;
  const historyDays = parseInt(process.env.HISTORY_DAYS, 10) || DEFAULT_HISTORY_DAYS;
  const useSudo = process.env.MAC_WORTH_IT_SUDO === '1';

  writePid();

  process.on('SIGTERM', () => {
    removePid();
    process.exit(0);
  });

  process.on('SIGINT', () => {
    removePid();
    process.exit(0);
  });

  pruneHistory(historyDays);

  await collect(useSudo);

  setInterval(() => {
    collect(useSudo);
  }, intervalMs);
}

run();
