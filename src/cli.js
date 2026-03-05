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

const historyDaysIdx = args.indexOf('--history-days');
const historyDays = historyDaysIdx !== -1
  ? parseInt(args[historyDaysIdx + 1], 10) || 7
  : 7;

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
      process.kill(existingPid, 0);
      console.log(`\x1b[33mMonitor already running (PID ${existingPid}). Use --reset to stop it.\x1b[0m`);
      process.exit(0);
    } catch (_) {
      // Stale PID file, continue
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
