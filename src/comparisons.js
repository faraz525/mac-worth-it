'use strict';

// Mac comparison data — current generation specs and pricing
// Performance multipliers are relative to M1 base (1.0)
// Sources: Apple specs, Geekbench data, internal benchmarks (approximate)

const MAC_MODELS = [
  {
    id: 'mac-mini-m4',
    name: 'Mac Mini (M4)',
    price: 499,
    chip: 'M4',
    year: 2024,
    type: 'desktop',
    specs: {
      cpuCores: 10,
      gpuCores: 10,
      memoryGB: 16,
      storageGB: 256,
    },
    perf: {
      // Multipliers vs M1 (1.0 baseline)
      singleCore: 1.45,
      multiCore: 2.1,
      gpu: 2.4,
      neural: 3.2,
      memory: 2.0,
    },
    highlights: [
      '10-core CPU (4P + 6E)',
      '10-core GPU',
      'Up to 32GB unified memory',
      'Thunderbolt 4, HDMI 2.1',
      'Best value Mac ever',
    ],
    emoji: '🖥️',
    tagline: 'Tiny but mighty desktop',
  },
  {
    id: 'mbp-m5-14',
    name: 'MacBook Pro 14" (M5)',
    price: 1599,
    chip: 'M5',
    year: 2025,
    type: 'laptop',
    specs: {
      cpuCores: 10,
      gpuCores: 10,
      memoryGB: 24,
      storageGB: 512,
    },
    perf: {
      singleCore: 1.6,
      multiCore: 2.5,
      gpu: 2.8,
      neural: 4.0,
      memory: 2.5,
    },
    highlights: [
      '10-core CPU (4P + 6E)',
      '10-core GPU',
      'Up to 32GB unified memory',
      'Liquid Retina XDR display',
      '24-hour battery life',
      'Thunderbolt 4',
    ],
    emoji: '✨',
    tagline: 'Latest chip, best value Pro',
  },
  {
    id: 'mbp-m4-14',
    name: 'MacBook Pro 14" (M4)',
    price: 1599,
    chip: 'M4',
    year: 2024,
    type: 'laptop',
    specs: {
      cpuCores: 10,
      gpuCores: 10,
      memoryGB: 16,
      storageGB: 512,
    },
    perf: {
      singleCore: 1.45,
      multiCore: 2.1,
      gpu: 2.4,
      neural: 3.2,
      memory: 2.0,
    },
    highlights: [
      '10-core CPU (4P + 6E)',
      '10-core GPU',
      'Up to 32GB unified memory',
      'Stunning Liquid Retina XDR display',
      '24-hour battery life',
    ],
    emoji: '💻',
    tagline: 'Pro laptop, everyday price',
  },
  {
    id: 'mbp-m4-pro',
    name: 'MacBook Pro 14" (M4 Pro)',
    price: 1999,
    chip: 'M4 Pro',
    year: 2024,
    type: 'laptop',
    specs: {
      cpuCores: 14,
      gpuCores: 20,
      memoryGB: 24,
      storageGB: 512,
    },
    perf: {
      singleCore: 1.5,
      multiCore: 3.0,
      gpu: 3.8,
      neural: 3.8,
      memory: 3.0,
    },
    highlights: [
      '14-core CPU (10P + 4E)',
      '20-core GPU',
      'Up to 64GB unified memory',
      '273 GB/s memory bandwidth',
      'Thunderbolt 5 support',
    ],
    emoji: '🚀',
    tagline: 'Serious pro performance',
  },
  {
    id: 'mbp-m4-max',
    name: 'MacBook Pro 16" (M4 Max)',
    price: 3499,
    chip: 'M4 Max',
    year: 2024,
    type: 'laptop',
    specs: {
      cpuCores: 16,
      gpuCores: 40,
      memoryGB: 48,
      storageGB: 1024,
    },
    perf: {
      singleCore: 1.52,
      multiCore: 3.5,
      gpu: 6.2,
      neural: 4.2,
      memory: 5.5,
    },
    highlights: [
      '16-core CPU (12P + 4E)',
      '40-core GPU',
      'Up to 128GB unified memory',
      '546 GB/s memory bandwidth',
      'For the most demanding workloads',
    ],
    emoji: '⚡',
    tagline: 'Maximum performance, no compromises',
  },
];

// Chip-to-performance multiplier mapping (vs M1 = 1.0 baseline)
const CHIP_MULTIPLIERS = {
  'M1': { singleCore: 1.0, multiCore: 1.0, gpu: 1.0, neural: 1.0, memory: 1.0 },
  'M1 Pro': { singleCore: 1.05, multiCore: 1.7, gpu: 1.9, neural: 1.3, memory: 2.0 },
  'M1 Max': { singleCore: 1.05, multiCore: 1.75, gpu: 3.5, neural: 1.3, memory: 4.0 },
  'M1 Ultra': { singleCore: 1.05, multiCore: 3.2, gpu: 6.5, neural: 2.6, memory: 8.0 },
  'M2': { singleCore: 1.18, multiCore: 1.35, gpu: 1.35, neural: 1.5, memory: 1.2 },
  'M2 Pro': { singleCore: 1.2, multiCore: 2.0, gpu: 2.3, neural: 1.9, memory: 2.4 },
  'M2 Max': { singleCore: 1.2, multiCore: 2.1, gpu: 4.0, neural: 1.9, memory: 4.8 },
  'M2 Ultra': { singleCore: 1.2, multiCore: 3.8, gpu: 7.5, neural: 3.8, memory: 9.5 },
  'M3': { singleCore: 1.35, multiCore: 1.55, gpu: 1.8, neural: 2.1, memory: 1.6 },
  'M3 Pro': { singleCore: 1.38, multiCore: 2.3, gpu: 2.8, neural: 2.6, memory: 2.8 },
  'M3 Max': { singleCore: 1.4, multiCore: 2.6, gpu: 5.0, neural: 2.6, memory: 5.5 },
  'M4': { singleCore: 1.45, multiCore: 2.1, gpu: 2.4, neural: 3.2, memory: 2.0 },
  'M4 Pro': { singleCore: 1.5, multiCore: 3.0, gpu: 3.8, neural: 3.8, memory: 3.0 },
  'M4 Max': { singleCore: 1.52, multiCore: 3.5, gpu: 6.2, neural: 4.2, memory: 5.5 },
  'M5': { singleCore: 1.6, multiCore: 2.5, gpu: 2.8, neural: 4.0, memory: 2.5 },
  'Intel Core i5': { singleCore: 0.72, multiCore: 0.55, gpu: 0.3, neural: 0.0, memory: 0.5 },
  'Intel Core i7': { singleCore: 0.82, multiCore: 0.72, gpu: 0.35, neural: 0.0, memory: 0.6 },
  'Intel Core i9': { singleCore: 0.88, multiCore: 0.85, gpu: 0.4, neural: 0.0, memory: 0.7 },
};

function detectChipMultiplier(chipString) {
  if (!chipString) return null;
  const chip = chipString.trim();

  // Direct match
  if (CHIP_MULTIPLIERS[chip]) return { chip, ...CHIP_MULTIPLIERS[chip] };

  // Partial match (longest wins)
  const keys = Object.keys(CHIP_MULTIPLIERS).sort((a, b) => b.length - a.length);
  for (const key of keys) {
    if (chip.toLowerCase().includes(key.toLowerCase())) {
      return { chip: key, ...CHIP_MULTIPLIERS[key] };
    }
  }
  return null;
}

function computeHeadroomScore(metrics) {
  // Score 0–100: how much headroom does the user have?
  // High score = lots of headroom (Mac is underutilized = don't upgrade)
  // Low score = Mac is struggling (upgrade!)

  const weights = {
    cpu: 0.30,
    memory: 0.30,
    disk: 0.10,
    thermal: 0.20,
    battery: 0.10,
  };

  const cpu = metrics.cpu || {};
  const mem = metrics.memory || {};
  const disk = metrics.disk || {};
  const thermal = metrics.thermal || {};
  const battery = metrics.battery || {};

  // CPU headroom: 100 - avg_used
  const cpuUsed = parseFloat(cpu.usedPercent) || 0;
  const cpuScore = Math.max(0, 100 - cpuUsed);

  // Memory headroom
  const memPressure = parseFloat(mem.pressurePercent) || 0;
  const swapMB = parseFloat(mem.swapUsedMB) || 0;
  const swapPenalty = Math.min(30, swapMB / 100);
  const memScore = Math.max(0, 100 - memPressure - swapPenalty);

  // Disk headroom (free space)
  const diskUsed = parseFloat(disk.usedPercent) || 0;
  const diskScore = Math.max(0, 100 - diskUsed);

  // Thermal headroom
  let thermalScore = 100;
  const thermalState = parseInt(thermal.thermalState) || 0;
  if (thermalState > 0) thermalScore = Math.max(0, 100 - thermalState * 25);
  const pressure = String(thermal.pressure || '');
  if (pressure.includes('70') || pressure.includes('80')) thermalScore = Math.min(thermalScore, 60);
  if (pressure.includes('90') || pressure.includes('100')) thermalScore = Math.min(thermalScore, 30);

  // Battery health
  let batteryScore = 100;
  if (battery.hasBattery) {
    const healthPct = parseFloat(battery.healthPercent) || 100;
    batteryScore = Math.max(0, healthPct - 20) * 1.25;
    const cycles = parseInt(battery.cycleCounts) || 0;
    if (cycles > 800) batteryScore = Math.min(batteryScore, 40);
    else if (cycles > 500) batteryScore = Math.min(batteryScore, 65);
    else if (cycles > 300) batteryScore = Math.min(batteryScore, 80);
  }

  const score = (
    cpuScore * weights.cpu +
    memScore * weights.memory +
    diskScore * weights.disk +
    thermalScore * weights.thermal +
    batteryScore * weights.battery
  );

  return {
    total: Math.round(Math.min(100, Math.max(0, score))),
    breakdown: {
      cpu: Math.round(cpuScore),
      memory: Math.round(memScore),
      disk: Math.round(diskScore),
      thermal: Math.round(thermalScore),
      battery: Math.round(batteryScore),
    },
  };
}

function generateVerdict(metrics, headroom) {
  const score = headroom.total;
  const battery = metrics.battery || {};
  const mem = metrics.memory || {};
  const chip = metrics.hardware?.chip || '';
  const isIntel = chip.toLowerCase().includes('intel') || chip.toLowerCase().includes('core i');
  const isAppleSilicon = chip.startsWith('M');
  const swapMB = parseFloat(mem.swapUsedMB) || 0;
  const cycles = parseInt(battery.cycleCounts) || 0;
  const healthPct = parseFloat(battery.healthPercent) || 100;

  let verdict = '';
  let emoji = '';
  let color = '';
  let recommendation = '';
  let urgency = '';

  if (isIntel) {
    verdict = 'Your Intel Mac is living in the past.';
    emoji = '🏛️';
    color = 'red';
    urgency = 'high';
    recommendation = 'Apple Silicon offers 2-4x better performance per watt. Any M-series Mac will feel like a revelation.';
  } else if (score >= 80) {
    verdict = 'Your Mac is coasting. Save your money.';
    emoji = '😎';
    color = 'green';
    urgency = 'low';
    recommendation = "Your Mac has plenty of headroom. You're not hitting any walls. Come back in a year or two.";
  } else if (score >= 65) {
    verdict = "You're fine, but the future looks tempting.";
    emoji = '🤔';
    color = 'yellow';
    urgency = 'medium-low';
    recommendation = 'Your Mac handles most tasks well, but you might notice the ceiling occasionally. No rush.';
  } else if (score >= 45) {
    verdict = "Your Mac is working hard. An upgrade would be noticeable.";
    emoji = '😤';
    color = 'orange';
    urgency = 'medium';
    recommendation = 'You\'re regularly brushing against your Mac\'s limits. An upgrade would provide meaningful relief.';
  } else if (score >= 25) {
    verdict = "Your Mac is screaming for help.";
    emoji = '🆘';
    color = 'red';
    urgency = 'high';
    recommendation = 'Your system is consistently under heavy load. An upgrade would be transformative for your productivity.';
  } else {
    verdict = "Your Mac is on life support. Upgrade now.";
    emoji = '💀';
    color = 'red';
    urgency = 'critical';
    recommendation = "Your Mac is at its absolute limits. Every minute you wait is productivity lost. This upgrade isn't optional.";
  }

  // Battery-specific overrides
  if (battery.hasBattery && healthPct < 70 && cycles > 800) {
    verdict = "Your battery is dying. Your Mac might be, too.";
    emoji = '🪫';
    color = 'red';
    urgency = 'high';
    recommendation = "Even if performance is OK, a battery this degraded means your laptop is basically a desktop now. Time to upgrade (or at least get a battery replacement).";
  }

  // Swap pressure override
  if (swapMB > 2000) {
    if (score >= 65) {
      verdict = "That swap usage is a red flag.";
      emoji = '⚠️';
      color = 'orange';
      urgency = 'medium';
      recommendation = 'Your Mac is swapping to disk frequently — a clear sign you need more memory. More RAM or a new Mac would make a big difference.';
    }
  }

  // Suggested upgrade
  const currentMultipliers = detectChipMultiplier(chip);
  const suggestedModel = suggestUpgrade(metrics, score, currentMultipliers);

  return { verdict, emoji, color, urgency, recommendation, suggestedModel };
}

function suggestUpgrade(metrics, score, currentMultipliers) {
  const mem = metrics.memory || {};
  const memTotal = parseFloat(mem.totalGB) || 8;
  const battery = metrics.battery || {};
  const hasBattery = battery.hasBattery;

  // If desktop or no battery preference indicated, show mini first
  // Otherwise suggest laptops
  let candidates = [...MAC_MODELS];

  // Sort by value: filter out models where current chip is already better/equal
  if (currentMultipliers) {
    candidates = candidates.filter(m => {
      const modelPerf = m.perf;
      // Suggest if the model's multi-core is meaningfully better (>20%)
      return modelPerf.multiCore > currentMultipliers.multiCore * 1.2;
    });
  }

  if (candidates.length === 0) candidates = [...MAC_MODELS];

  // Memory consideration
  if (memTotal >= 32) {
    candidates = candidates.filter(m => m.specs.memoryGB >= 24 || m.id.includes('pro') || m.id.includes('max'));
  }

  // Budget-sensitive (lower urgency → suggest cheaper option)
  if (score >= 45) {
    return candidates.sort((a, b) => a.price - b.price)[0] || MAC_MODELS[0];
  }

  // Higher urgency → suggest best value or most capable
  return candidates.sort((a, b) => (b.perf.multiCore / b.price) - (a.perf.multiCore / a.price))[0] || MAC_MODELS[1];
}

function compareWithNewMacs(metrics) {
  const chip = metrics.hardware?.chip || '';
  const currentMultipliers = detectChipMultiplier(chip);
  const headroom = computeHeadroomScore(metrics);
  const verdict = generateVerdict(metrics, headroom);

  const comparisons = MAC_MODELS.map(model => {
    let speedupMulti = null;
    let speedupSingle = null;
    let speedupGPU = null;

    if (currentMultipliers) {
      speedupMulti = (model.perf.multiCore / currentMultipliers.multiCore).toFixed(2);
      speedupSingle = (model.perf.singleCore / currentMultipliers.singleCore).toFixed(2);
      speedupGPU = (model.perf.gpu / currentMultipliers.gpu).toFixed(2);
    }

    return {
      ...model,
      speedup: {
        multiCore: speedupMulti,
        singleCore: speedupSingle,
        gpu: speedupGPU,
      },
    };
  });

  return {
    currentChip: chip,
    currentMultipliers,
    headroom,
    verdict,
    comparisons,
  };
}

module.exports = {
  MAC_MODELS,
  CHIP_MULTIPLIERS,
  detectChipMultiplier,
  computeHeadroomScore,
  generateVerdict,
  compareWithNewMacs,
};
