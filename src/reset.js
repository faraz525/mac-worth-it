'use strict';

const fs = require('fs');
const path = require('path');
const { wipeData, DATA_DIR } = require('./history');

const PID_FILE = path.join(DATA_DIR, 'monitor.pid');

function stopMonitor() {
  let raw;
  try {
    raw = fs.readFileSync(PID_FILE, 'utf8');
  } catch (_) {
    return { stopped: false, reason: 'no-pid-file' };
  }

  const pid = parseInt(raw.trim(), 10);
  if (isNaN(pid)) {
    return { stopped: false, reason: 'invalid-pid' };
  }

  try {
    process.kill(pid, 'SIGTERM');
    return { stopped: true, pid };
  } catch (err) {
    if (err.code === 'ESRCH') {
      try { fs.unlinkSync(PID_FILE); } catch (_) { /* ignore */ }
      return { stopped: false, reason: 'process-not-found', pid };
    }
    return { stopped: false, reason: err.message, pid };
  }
}

function reset() {
  console.log('\x1b[1m\x1b[36mmac-worth-it reset\x1b[0m\n');

  const result = stopMonitor();
  if (result.stopped) {
    console.log(`\x1b[32m  Stopped monitor (PID ${result.pid})\x1b[0m`);
  } else if (result.reason === 'no-pid-file') {
    console.log('\x1b[33m  No monitor running (no PID file)\x1b[0m');
  } else if (result.reason === 'process-not-found') {
    console.log(`\x1b[33m  Monitor already stopped (stale PID ${result.pid})\x1b[0m`);
  } else if (result.reason === 'invalid-pid') {
    console.log('\x1b[33m  Invalid PID file\x1b[0m');
  } else {
    console.log(`\x1b[31m  Failed to stop monitor: ${result.reason}\x1b[0m`);
  }

  wipeData();
  console.log('\x1b[32m  Wiped all collected data\x1b[0m');

  console.log('\n\x1b[32mDone. All monitoring data has been removed.\x1b[0m');
}

if (require.main === module) {
  reset();
}

module.exports = { stopMonitor, reset };
