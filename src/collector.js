'use strict';

const { execFile, exec } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

const COLLECT_SCRIPT = path.join(__dirname, '..', 'bin', 'collect.sh');
const DATA_DIR = path.join(__dirname, '..', 'data');
const METRICS_FILE = path.join(DATA_DIR, 'metrics.json');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function collectMetrics({ sudo = false } = {}) {
  return new Promise((resolve, reject) => {
    if (os.platform() !== 'darwin') {
      reject(new Error('mac-worth-it only works on macOS'));
      return;
    }

    ensureDataDir();

    const cmd = sudo ? 'sudo' : 'bash';
    const args = sudo ? ['bash', COLLECT_SCRIPT] : [COLLECT_SCRIPT];

    execFile(cmd, args, { timeout: 45000, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        console.error('Collection error:', err.message);
        // Try to return cached data if available
        if (fs.existsSync(METRICS_FILE)) {
          try {
            const cached = JSON.parse(fs.readFileSync(METRICS_FILE, 'utf8'));
            cached._cached = true;
            resolve(cached);
            return;
          } catch (_) {}
        }
        reject(err);
        return;
      }

      try {
        const data = JSON.parse(stdout);
        data._cached = false;

        // Write to file
        fs.writeFileSync(METRICS_FILE, JSON.stringify(data, null, 2));
        resolve(data);
      } catch (parseErr) {
        console.error('Parse error:', parseErr.message);
        console.error('Raw output:', stdout.slice(0, 500));
        reject(parseErr);
      }
    });
  });
}

function getLastMetrics() {
  if (fs.existsSync(METRICS_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(METRICS_FILE, 'utf8'));
    } catch (_) {
      return null;
    }
  }
  return null;
}

module.exports = { collectMetrics, getLastMetrics, METRICS_FILE };

// Run directly
if (require.main === module) {
  collectMetrics()
    .then(data => {
      console.log(JSON.stringify(data, null, 2));
    })
    .catch(err => {
      console.error('Failed:', err.message);
      process.exit(1);
    });
}
