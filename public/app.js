'use strict';

// ─── State ─────────────────────────────────────────────────────────────────
let cpuGaugeChart = null;
let cpuHistoryChart = null;
let diskDonutChart = null;
let headroomRadarChart = null;
let appData = null;

// ─── Utilities ─────────────────────────────────────────────────────────────
function $(id) { return document.getElementById(id); }

function fmt(val, suffix = '') {
  if (val === null || val === undefined || val === '' || val === 'null') return '—';
  return `${val}${suffix}`;
}

function fmtPct(val) {
  const n = parseFloat(val);
  if (isNaN(n)) return '—';
  return `${n.toFixed(1)}%`;
}

function fmtGB(val) {
  const n = parseFloat(val);
  if (isNaN(n)) return '—';
  return `${n.toFixed(1)} GB`;
}

function scoreColor(score) {
  if (score >= 75) return '#22c55e';
  if (score >= 55) return '#f59e0b';
  if (score >= 35) return '#f97316';
  return '#ef4444';
}

function urgencyColor(urgency) {
  if (!urgency) return '#6c63ff';
  if (urgency.includes('low')) return '#22c55e';
  if (urgency === 'medium') return '#f97316';
  return '#ef4444';
}

function colorClass(score) {
  if (score >= 75) return 'badge-green';
  if (score >= 55) return 'badge-yellow';
  if (score >= 35) return 'badge-orange';
  return 'badge-red';
}

function colorClassName(score) {
  if (score >= 75) return 'color-green';
  if (score >= 55) return 'color-yellow';
  if (score >= 35) return 'color-orange';
  return 'color-red';
}

function formatUptime(seconds) {
  const s = parseInt(seconds) || 0;
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function setTextContent(id, val) {
  const el = $(id);
  if (el) el.textContent = val;
}

function addClassConditional(el, cls, condition) {
  if (!el) return;
  if (condition) el.classList.add(cls);
  else el.classList.remove(cls);
}

// ─── Loading Sequence ───────────────────────────────────────────────────────
const loadingSteps = [
  'Reading system metrics',
  'Analyzing CPU performance',
  'Checking memory pressure',
  'Inspecting disk health',
  'Running comparison models',
  'Computing headroom score',
  'Generating upgrade verdict',
];

let stepIdx = 0;
const stepInterval = setInterval(() => {
  stepIdx = (stepIdx + 1) % loadingSteps.length;
  const el = $('loading-step');
  if (el) el.textContent = loadingSteps[stepIdx];
}, 700);

// ─── Fetch + Render ─────────────────────────────────────────────────────────
async function fetchAndRender(forceRefresh = false) {
  try {
    const url = forceRefresh ? '/api/metrics?refresh=1' : '/api/metrics';
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    appData = data;
    renderAll(data);
  } catch (err) {
    console.error('Fetch error:', err);
    showError(err.message);
  }
}

function showError(msg) {
  clearInterval(stepInterval);
  const loadingEl = $('loading-screen');
  if (loadingEl) {
    loadingEl.innerHTML = `
      <div class="loading-content">
        <div class="loading-logo">⚠️</div>
        <div class="loading-title">Collection failed</div>
        <div class="loading-sub">${msg}</div>
        <button onclick="location.reload()" style="
          margin-top: 20px; padding: 10px 24px;
          background: #6c63ff; color: white; border: none;
          border-radius: 8px; cursor: pointer; font-size: 14px;
        ">Retry</button>
      </div>`;
  }
}

// ─── Main Render ────────────────────────────────────────────────────────────
function renderAll(data) {
  clearInterval(stepInterval);

  const { metrics, comparison, history, collectedAt } = data;
  if (!metrics) { showError('No metrics data returned'); return; }

  renderHeader(metrics, collectedAt);
  renderVerdictBanner(comparison);
  renderOverview(metrics);
  renderCPU(metrics, history);
  renderMemory(metrics);
  renderDisk(metrics);
  renderThermal(metrics);
  renderBattery(metrics);
  renderProcesses(metrics);
  renderHistorySummary(data.historySummary);
  renderHeadroom(comparison, history);
  renderComparison(comparison);
  renderVerdictDetail(comparison);

  const monitorBadge = $('monitor-badge');
  if (monitorBadge) {
    monitorBadge.style.display = data.monitorRunning ? 'inline-flex' : 'none';
  }

  // Show app, hide loading
  const loadingEl = $('loading-screen');
  const appEl = $('app');
  if (loadingEl) {
    loadingEl.classList.add('fade-out');
    setTimeout(() => { loadingEl.style.display = 'none'; }, 400);
  }
  if (appEl) appEl.classList.remove('hidden');
}

// ─── Header ─────────────────────────────────────────────────────────────────
function renderHeader(m, collectedAt) {
  setTextContent('hostname', m.hostname || 'Mac');
  setTextContent('chip-name', m.hardware?.chip || m.hardware?.cpuBrand || 'Unknown chip');
  setTextContent('os-version', `macOS ${m.os?.version || '—'}`);

  if (collectedAt) {
    const ago = Math.round((Date.now() - collectedAt) / 1000);
    setTextContent('last-updated', ago < 5 ? 'Just now' : `${ago}s ago`);
  }
}

// ─── Verdict Banner ─────────────────────────────────────────────────────────
function renderVerdictBanner(comparison) {
  if (!comparison) return;
  const { verdict, headroom } = comparison;
  if (!verdict) return;

  const banner = $('verdict-banner');
  if (banner) banner.classList.remove('hidden');

  setTextContent('verdict-emoji', verdict.emoji);
  setTextContent('verdict-headline', verdict.verdict);
  setTextContent('verdict-sub', verdict.recommendation);

  // Headroom ring
  const score = headroom?.total ?? 50;
  const ringFill = $('ring-fill');
  const ringValue = $('ring-value');
  const circumference = 314;
  const offset = circumference - (score / 100) * circumference;

  if (ringFill) {
    ringFill.style.strokeDashoffset = offset;
    ringFill.style.stroke = scoreColor(score);
  }
  if (ringValue) {
    ringValue.textContent = score;
    ringValue.style.color = scoreColor(score);
  }

  // Color the banner based on urgency
  const banner2 = $('verdict-banner');
  if (banner2) {
    banner2.style.borderBottomColor = urgencyColor(verdict.urgency);
  }
}

// ─── Overview ────────────────────────────────────────────────────────────────
function renderOverview(m) {
  setTextContent('hw-model', m.hardware?.model || '—');
  setTextContent('hw-memory', fmtGB(m.hardware?.memoryGB));
  setTextContent('hw-cores', m.hardware?.cpuPhysical
    ? `${m.hardware.cpuPhysical}P / ${m.hardware.cpuLogical}L`
    : '—');
  setTextContent('hw-uptime', formatUptime(m.uptime));
}

// ─── CPU ─────────────────────────────────────────────────────────────────────
function renderCPU(m, history) {
  const cpu = m.cpu || {};
  const used = parseFloat(cpu.usedPercent) || 0;

  // Badge
  const badge = $('cpu-badge');
  if (badge) {
    badge.textContent = `${used.toFixed(1)}%`;
    badge.className = `card-badge ${colorClass(100 - used)}`;
  }

  setTextContent('cpu-user', fmtPct(cpu.userPercent));
  setTextContent('cpu-sys', fmtPct(cpu.sysPercent));
  setTextContent('cpu-load', fmt(parseFloat(cpu.load1).toFixed(2)));

  // Gauge (half-donut)
  const gCtx = $('cpu-gauge')?.getContext('2d');
  if (gCtx) {
    if (cpuGaugeChart) cpuGaugeChart.destroy();
    const color = scoreColor(100 - used);
    cpuGaugeChart = new Chart(gCtx, {
      type: 'doughnut',
      data: {
        datasets: [{
          data: [used, 100 - used],
          backgroundColor: [color, '#1e1e28'],
          borderWidth: 0,
          circumference: 180,
          rotation: -90,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        cutout: '75%',
        plugins: {
          legend: { display: false },
          tooltip: { enabled: false },
        },
        animation: { animateRotate: true, duration: 1000 },
      },
    });
  }

  // Sparkline history
  const hCtx = $('cpu-history')?.getContext('2d');
  if (hCtx && history && history.length > 0) {
    if (cpuHistoryChart) cpuHistoryChart.destroy();
    const labels = history.map((_, i) => i);
    const vals = history.map(h => parseFloat(h.cpu) || 0);
    cpuHistoryChart = new Chart(hCtx, {
      type: 'line',
      data: {
        labels,
        datasets: [{
          data: vals,
          borderColor: '#6c63ff',
          backgroundColor: 'rgba(108,99,255,0.1)',
          borderWidth: 1.5,
          fill: true,
          tension: 0.4,
          pointRadius: 0,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { display: false },
          y: { display: false, min: 0, max: 100 },
        },
        plugins: { legend: { display: false }, tooltip: { enabled: false } },
        animation: { duration: 300 },
      },
    });
  }
}

// ─── Memory ──────────────────────────────────────────────────────────────────
function renderMemory(m) {
  const mem = m.memory || {};
  const total = parseFloat(mem.totalGB) || 1;
  const wired = parseFloat(mem.wiredGB) || 0;
  const active = parseFloat(mem.activeGB) || 0;
  const inactive = parseFloat(mem.inactiveGB) || 0;
  const compressed = parseFloat(mem.compressedGB) || 0;
  const pressure = parseFloat(mem.pressurePercent) || 0;

  // Badge
  const badge = $('mem-badge');
  if (badge) {
    badge.textContent = `${pressure.toFixed(0)}%`;
    badge.className = `card-badge ${colorClass(100 - pressure)}`;
  }

  // Bar segments
  const pct = (v) => `${Math.min(100, (v / total) * 100).toFixed(2)}%`;
  const seg = (id, w) => { const el = $(id); if (el) el.style.width = w; };

  seg('seg-wired', pct(wired));
  seg('seg-active', pct(active));
  seg('seg-inactive', pct(inactive));
  seg('seg-compressed', pct(compressed));

  setTextContent('lbl-wired', fmtGB(wired));
  setTextContent('lbl-active', fmtGB(active));
  setTextContent('lbl-inactive', fmtGB(inactive));
  setTextContent('lbl-compressed', fmtGB(compressed));

  const swap = parseFloat(mem.swapUsedMB) || 0;
  const swapStr = swap > 1024 ? `${(swap / 1024).toFixed(1)} GB` : `${swap.toFixed(0)} MB`;

  setTextContent('mem-pressure', fmtPct(pressure));
  setTextContent('mem-swap', swap === 0 ? 'None' : swapStr);
  setTextContent('mem-total', fmtGB(total));
}

// ─── Disk ─────────────────────────────────────────────────────────────────────
function renderDisk(m) {
  const disk = m.disk || {};
  const used = parseFloat(disk.usedPercent) || 0;

  const badge = $('disk-badge');
  if (badge) {
    badge.textContent = `${used.toFixed(0)}%`;
    badge.className = `card-badge ${colorClass(100 - used)}`;
  }

  setTextContent('disk-used-label', disk.usedGB || '—');
  setTextContent('disk-total', disk.totalGB || '—');
  setTextContent('disk-avail', disk.availGB || '—');

  const dCtx = $('disk-donut')?.getContext('2d');
  if (dCtx) {
    if (diskDonutChart) diskDonutChart.destroy();
    const color = scoreColor(100 - used);
    diskDonutChart = new Chart(dCtx, {
      type: 'doughnut',
      data: {
        datasets: [{
          data: [used, 100 - used],
          backgroundColor: [color, '#1e1e28'],
          borderWidth: 0,
        }],
      },
      options: {
        responsive: false,
        cutout: '70%',
        plugins: {
          legend: { display: false },
          tooltip: { enabled: false },
        },
        animation: { animateRotate: true, duration: 1000 },
      },
    });
  }
}

// ─── Thermal ─────────────────────────────────────────────────────────────────
function renderThermal(m) {
  const thermal = m.thermal || {};

  const state = parseInt(thermal.thermalState) || 0;
  const hasPowermetrics = thermal.cpuTemp && thermal.cpuTemp !== 'null' && thermal.cpuTemp !== '';

  // Badge
  const badge = $('thermal-badge');
  if (badge) {
    if (state === 0) { badge.textContent = 'Cool'; badge.className = 'card-badge badge-green'; }
    else if (state === 1) { badge.textContent = 'Warm'; badge.className = 'card-badge badge-yellow'; }
    else if (state === 2) { badge.textContent = 'Hot'; badge.className = 'card-badge badge-orange'; }
    else { badge.textContent = 'Throttling'; badge.className = 'card-badge badge-red'; }
  }

  setTextContent('thermal-cpu', hasPowermetrics ? `${thermal.cpuTemp}°C` : '—');
  setTextContent('thermal-gpu', (thermal.gpuTemp && thermal.gpuTemp !== 'null') ? `${thermal.gpuTemp}°C` : '—');
  setTextContent('thermal-fan', (thermal.fanSpeed && thermal.fanSpeed !== 'null') ? `${thermal.fanSpeed} RPM` : '—');

  const stateLabels = ['Nominal', 'Moderate', 'Heavy', 'Throttling'];
  setTextContent('thermal-state', stateLabels[state] || 'Unknown');

  const note = $('thermal-note');
  if (note) {
    note.style.display = hasPowermetrics ? 'none' : 'block';
  }
}

// ─── Battery ─────────────────────────────────────────────────────────────────
function renderBattery(m) {
  const batt = m.battery || {};

  if (!batt.hasBattery) {
    const card = $('battery-card');
    if (card) {
      card.querySelector('.battery-visual').innerHTML = `
        <div style="text-align:center; color: var(--text-dim); width: 100%; padding: 20px 0; font-size: 14px;">
          🖥️ No battery — desktop Mac
        </div>`;
    }
    return;
  }

  const pct = parseInt(batt.percent) || 0;
  const charging = parseInt(batt.charging) > 0;
  const health = parseFloat(batt.healthPercent) || 0;
  const cycles = parseInt(batt.cycleCounts) || 0;

  setTextContent('battery-pct', `${pct}%`);

  const fill = $('battery-fill');
  if (fill) {
    fill.style.width = `${pct}%`;
    const col = pct > 50 ? '#22c55e' : pct > 20 ? '#f59e0b' : '#ef4444';
    fill.style.background = charging ? '#3b82f6' : col;
  }

  const badge = $('batt-badge');
  if (badge) {
    badge.textContent = charging ? '⚡ Charging' : `${pct}%`;
    badge.className = `card-badge ${charging ? 'badge-green' : (pct > 50 ? 'badge-green' : pct > 20 ? 'badge-yellow' : 'badge-red')}`;
  }

  setTextContent('batt-health', batt.health || '—');
  setTextContent('batt-cycles', cycles > 0 ? cycles.toLocaleString() : '—');

  const cap = parseInt(batt.capacity) || 0;
  const design = parseInt(batt.designCapacity) || 0;
  setTextContent('batt-cap', (cap > 0 && design > 0) ? `${cap}/${design} mAh` : '—');

  const healthFill = $('batt-health-fill');
  if (healthFill) {
    healthFill.style.width = `${health}%`;
    healthFill.style.background = health > 80 ? '#22c55e' : health > 60 ? '#f59e0b' : '#ef4444';
  }
  setTextContent('batt-health-pct', health > 0 ? `${health.toFixed(1)}%` : '—');
}

// ─── Processes ───────────────────────────────────────────────────────────────
function renderProcesses(m) {
  const procs = m.processes || [];
  const container = $('processes-list');
  if (!container) return;

  if (!procs.length) {
    container.innerHTML = '<div class="proc-placeholder">No process data</div>';
    return;
  }

  const maxCpu = Math.max(...procs.map(p => parseFloat(p.cpu) || 0), 1);

  container.innerHTML = procs.slice(0, 8).map((p, i) => {
    const cpu = parseFloat(p.cpu) || 0;
    const barWidth = Math.min(100, (cpu / maxCpu) * 100);
    const name = p.name || 'unknown';
    const mem = `${parseFloat(p.mem).toFixed(1)}%`;

    return `
      <div class="proc-row">
        <span class="proc-rank">${i + 1}</span>
        <span class="proc-name" title="${name}">${name}</span>
        <div class="proc-cpu-bar-wrap">
          <div class="proc-cpu-track">
            <div class="proc-cpu-fill" style="width: ${barWidth}%"></div>
          </div>
          <div class="proc-cpu-label">${cpu.toFixed(1)}%</div>
        </div>
        <span class="proc-mem">${mem}</span>
      </div>`;
  }).join('');
}

// ─── Headroom ─────────────────────────────────────────────────────────────────
function renderHeadroom(comparison, history) {
  if (!comparison?.headroom) return;
  const { total, breakdown } = comparison.headroom;

  const container = $('headroom-breakdown');
  if (container) {
    const items = [
      { label: 'CPU', key: 'cpu' },
      { label: 'Memory', key: 'memory' },
      { label: 'Disk', key: 'disk' },
      { label: 'Thermal', key: 'thermal' },
      { label: 'Battery', key: 'battery' },
    ];

    const summary = window._historySummary;

    container.innerHTML = items.map(({ label, key }) => {
      const val = breakdown[key] ?? 50;
      const color = scoreColor(val);
      const histKey = key === 'thermal' || key === 'battery' ? null : key;
      const histHtml = (summary && histKey && summary[histKey])
        ? `<div class="hb-history">avg ${summary[histKey].avg}% &middot; peak ${summary[histKey].peak}%</div>`
        : '';
      return `
        <div class="hb-row">
          <span class="hb-label">${label}</span>
          <div class="hb-track">
            <div class="hb-fill" style="width: ${val}%; background: ${color}"></div>
          </div>
          <span class="hb-val ${colorClassName(val)}">${val}</span>
          ${histHtml}
        </div>`;
    }).join('');
  }

  // Radar chart for headroom
  const rCtx = $('headroom-chart')?.getContext('2d');
  if (rCtx && comparison.headroom.breakdown) {
    if (headroomRadarChart) headroomRadarChart.destroy();
    const b = comparison.headroom.breakdown;
    headroomRadarChart = new Chart(rCtx, {
      type: 'radar',
      data: {
        labels: ['CPU', 'Memory', 'Disk', 'Thermal', 'Battery'],
        datasets: [{
          label: 'Your Mac',
          data: [b.cpu, b.memory, b.disk, b.thermal, b.battery],
          backgroundColor: 'rgba(108, 99, 255, 0.2)',
          borderColor: '#6c63ff',
          pointBackgroundColor: '#6c63ff',
          pointRadius: 4,
          borderWidth: 2,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          r: {
            min: 0, max: 100,
            ticks: { display: false, stepSize: 25 },
            grid: { color: '#2a2a38' },
            angleLines: { color: '#2a2a38' },
            pointLabels: {
              color: '#8888a8',
              font: { size: 11 },
            },
          },
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#18181f',
            borderColor: '#2a2a38',
            borderWidth: 1,
            titleColor: '#e8e8f0',
            bodyColor: '#8888a8',
          },
        },
      },
    });
  }
}

// ─── History Summary ──────────────────────────────────────────────────────────
function renderHistorySummary(summary) {
  window._historySummary = summary || null;
}

// ─── Comparison Panel ─────────────────────────────────────────────────────────
function renderComparison(comparison) {
  if (!comparison?.comparisons) return;
  const container = $('comparison-list');
  if (!container) return;

  const suggestedId = comparison.verdict?.suggestedModel?.id;

  container.innerHTML = comparison.comparisons.map(model => {
    const { speedup } = model;
    const isHighlighted = model.id === suggestedId;

    const fmtSpeedup = (v) => {
      if (!v) return { label: '—', cls: 'same' };
      const n = parseFloat(v);
      if (n > 1.15) return { label: `${n.toFixed(1)}×`, cls: 'up' };
      if (n < 0.9) return { label: `${n.toFixed(1)}×`, cls: 'down' };
      return { label: `~${n.toFixed(1)}×`, cls: 'same' };
    };

    const multi = fmtSpeedup(speedup?.multiCore);
    const single = fmtSpeedup(speedup?.singleCore);
    const gpu = fmtSpeedup(speedup?.gpu);

    const hlsTag = model.highlights.slice(0, 3).map(h =>
      `<span class="highlight-tag">${h}</span>`
    ).join('');

    return `
      <div class="compare-card ${isHighlighted ? 'highlight-card' : ''}">
        <div class="compare-header">
          <span class="compare-emoji">${model.emoji}</span>
          <span class="compare-name">${model.name}${isHighlighted ? ' ⭐' : ''}</span>
          <span class="compare-price">$${model.price.toLocaleString()}</span>
        </div>
        <div class="compare-speedups">
          <div class="speedup-item">
            <span class="speedup-label">Multi-core</span>
            <span class="speedup-val ${multi.cls}">${multi.label}</span>
          </div>
          <div class="speedup-item">
            <span class="speedup-label">Single-core</span>
            <span class="speedup-val ${single.cls}">${single.label}</span>
          </div>
          <div class="speedup-item">
            <span class="speedup-label">GPU</span>
            <span class="speedup-val ${gpu.cls}">${gpu.label}</span>
          </div>
        </div>
        <div class="compare-highlights">${hlsTag}</div>
      </div>`;
  }).join('');
}

// ─── Verdict Detail ───────────────────────────────────────────────────────────
function renderVerdictDetail(comparison) {
  if (!comparison?.verdict) return;
  const { verdict, headroom } = comparison;
  const suggested = verdict.suggestedModel;

  const container = $('verdict-detail');
  if (!container) return;

  const urgencyClass = `urgency-${(verdict.urgency || 'medium').replace('-low', '').replace('-', '')}`;

  const suggestedHtml = suggested ? `
    <div class="verdict-suggested">
      <div class="suggested-title">Recommended Upgrade</div>
      <div class="suggested-model-header">
        <span class="suggested-emoji">${suggested.emoji}</span>
        <div>
          <div class="suggested-name">${suggested.name}</div>
          <div class="suggested-price">Starting at $${suggested.price.toLocaleString()}</div>
        </div>
      </div>
      <div class="suggested-tagline">${suggested.tagline}</div>
      <div class="suggested-highlights">
        ${suggested.highlights.map(h => `
          <div class="suggested-hl-item">
            <span class="hl-check">✓</span>
            <span>${h}</span>
          </div>`).join('')}
      </div>
    </div>` : '';

  container.innerHTML = `
    <div class="verdict-main">
      <div class="verdict-big-emoji">${verdict.emoji}</div>
      <div class="verdict-big-text">${verdict.verdict}</div>
      <div class="verdict-recommendation">${verdict.recommendation}</div>
      <div class="verdict-urgency-badge ${urgencyClass}">
        Upgrade urgency: ${(verdict.urgency || 'medium').replace('-', ' ')}
      </div>
    </div>
    ${suggestedHtml}`;
}

// ─── Refresh Button ───────────────────────────────────────────────────────────
function setupRefresh() {
  const btn = $('refresh-btn');
  if (!btn) return;

  btn.addEventListener('click', async () => {
    btn.classList.add('spinning');
    btn.disabled = true;

    try {
      await fetchAndRender(true);
    } finally {
      btn.classList.remove('spinning');
      btn.disabled = false;
      setTextContent('last-updated', 'Just now');
    }
  });
}

// ─── Auto-refresh timer ──────────────────────────────────────────────────────
function setupAutoRefresh() {
  let elapsed = 0;
  setInterval(() => {
    elapsed += 5;
    const el = $('last-updated');
    if (el && appData) {
      const ago = Math.round((Date.now() - (appData.collectedAt || Date.now())) / 1000);
      el.textContent = ago < 5 ? 'Just now' : `${ago}s ago`;
    }
  }, 5000);

  // Re-fetch every 35 seconds silently
  setInterval(async () => {
    try {
      const res = await fetch('/api/metrics');
      if (res.ok) {
        const data = await res.json();
        appData = data;
        // Only update dynamic parts without full re-render flicker
        if (data.metrics) {
          const m = data.metrics;
          // Update CPU badge
          const cpuUsed = parseFloat(m.cpu?.usedPercent) || 0;
          const badge = $('cpu-badge');
          if (badge) badge.textContent = `${cpuUsed.toFixed(1)}%`;
          setTextContent('last-updated', 'Just now');
        }
      }
    } catch (_) {}
  }, 35000);
}

// ─── Boot ─────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  setupRefresh();
  setupAutoRefresh();

  // Kick off first load with a small delay for the loading animation to play
  setTimeout(() => {
    fetchAndRender();
  }, 800);
});
