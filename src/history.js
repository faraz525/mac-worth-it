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
  const entry = { ...metrics, _recordedAt: Date.now() };
  fs.appendFileSync(HISTORY_FILE, JSON.stringify(entry) + '\n');
}

function readHistory() {
  if (!fs.existsSync(HISTORY_FILE)) {
    return [];
  }

  const content = fs.readFileSync(HISTORY_FILE, 'utf8');
  const lines = content.split('\n').filter(line => line.trim() !== '');

  const entries = [];
  for (const line of lines) {
    try {
      entries.push(JSON.parse(line));
    } catch (_) {
      // Skip malformed lines
    }
  }

  return entries;
}

function pruneHistory(maxAgeDays) {
  const entries = readHistory();
  const before = entries.length;
  const cutoff = Date.now() - (maxAgeDays * 24 * 60 * 60 * 1000);

  const kept = entries.filter(entry => entry._recordedAt >= cutoff);
  const after = kept.length;

  ensureDataDir();
  const content = kept.map(entry => JSON.stringify(entry)).join('\n');
  fs.writeFileSync(HISTORY_FILE, content.length > 0 ? content + '\n' : '');

  return { before, after };
}

function wipeData() {
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
}

function getHistorySummary(entries) {
  if (!entries || entries.length === 0) {
    return null;
  }

  const cpuValues = entries.map(e => parseFloat(e.cpu?.usedPercent) || 0);
  const memValues = entries.map(e => parseFloat(e.memory?.pressurePercent) || 0);
  const diskValues = entries.map(e => parseFloat(e.disk?.usedPercent) || 0);

  const avg = (arr) => Math.round(arr.reduce((sum, v) => sum + v, 0) / arr.length);
  const peak = (arr) => Math.round(Math.max(...arr));
  const current = (arr) => Math.round(arr[arr.length - 1]);

  const timestamps = entries
    .map(e => e._recordedAt)
    .filter(t => typeof t === 'number');

  return {
    cpu: { avg: avg(cpuValues), peak: peak(cpuValues), current: current(cpuValues) },
    memory: { avg: avg(memValues), peak: peak(memValues), current: current(memValues) },
    disk: { avg: avg(diskValues), peak: peak(diskValues), current: current(diskValues) },
    entries: entries.length,
    oldestAt: timestamps.length > 0 ? Math.min(...timestamps) : null,
    newestAt: timestamps.length > 0 ? Math.max(...timestamps) : null,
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
