# 🍎 mac-worth-it

> **Should I upgrade my Mac?** — A local dashboard that analyzes your Mac's real-world utilization and gives you a personalized upgrade verdict.

![mac-worth-it screenshot](https://via.placeholder.com/800x450/0a0a0f/6c63ff?text=mac-worth-it+dashboard)

## What it does

1. **Collects** system utilization data from your Mac — CPU, memory pressure, disk usage, thermal state, battery health, and top processes
2. **Visualizes** it in a beautiful local web dashboard with dark theme, smooth animations, and color-coded gauges
3. **Compares** your current usage against newer Mac specs (M4, M4 Pro, M4 Max)
4. **Verdicts** — gives you a personalized, plain-English recommendation like:
   - *"Your Mac is coasting. Save your money."*
   - *"Your Mac is screaming for help."*
   - *"Your Intel Mac is living in the past."*

## Quick Start

```bash
# With npx (no install required)
npx mac-worth-it

# Or install globally
npm install -g mac-worth-it
mac-worth-it

# Or clone and run locally
git clone https://github.com/faraz525/mac-worth-it
cd mac-worth-it
npm install && npm start
```

Then open **http://localhost:3847** in your browser. It opens automatically!

## Dashboard Features

| Panel | What it shows |
|-------|---------------|
| **System Overview** | Model, chip, RAM, uptime |
| **CPU** | Usage gauge, user/sys split, load average, history sparkline |
| **Memory** | Pressure bar, wired/active/inactive/compressed breakdown, swap usage |
| **Storage** | Disk donut chart, used/available space |
| **Thermal** | CPU/GPU temps (with sudo), fan speed, thermal state |
| **Battery** | Charge level, health percentage, cycle count |
| **Top Processes** | Top 8 processes by CPU with mini bar charts |
| **Headroom Score** | 0–100 score across CPU, memory, disk, thermal, battery |
| **vs. New Macs** | Performance multipliers vs M4, M4 Pro, M4 Max |
| **The Verdict** | Plain-English upgrade recommendation with suggested model |

## Headroom Score

The **Headroom Score** (0–100) measures how much runway your Mac has left:

- **80–100** 🟢 Plenty of headroom — save your money
- **55–79** 🟡 Some pressure — upgrade would be nice someday
- **35–54** 🟠 Regularly hitting limits — upgrade recommended
- **0–34**  🔴 Mac is struggling — upgrade now

## Sudo for Enhanced Metrics

For CPU/GPU temperature and fan speed data, run with sudo:

```bash
sudo mac-worth-it
```

Without sudo, thermal data is limited to macOS thermal state (nominal/moderate/heavy/throttling).

## Privacy

- **100% local** — all data stays on your machine
- No telemetry, no analytics, no network requests except loading Chart.js from CDN
- Open source — read the code yourself

## Architecture

```
mac-worth-it/
├── bin/
│   └── collect.sh        # Bash script: collects metrics via native macOS tools
├── src/
│   ├── server.js          # Express server + API routes
│   ├── collector.js       # Node wrapper around collect.sh
│   ├── comparisons.js     # Mac specs + comparison logic + verdict generation
│   └── cli.js             # npx entry point
├── public/
│   ├── index.html         # Single-page dashboard
│   ├── style.css          # Dark theme (Vercel/Linear aesthetic)
│   └── app.js             # Vanilla JS — Chart.js charts, live updates
└── data/
    └── metrics.json       # Latest collected metrics (auto-generated)
```

## How It Works

1. `collect.sh` uses native macOS tools: `system_profiler`, `sysctl`, `vm_stat`, `iostat`, `ioreg`, `ps aux`, optionally `powermetrics`
2. Data is output as JSON and cached to `data/metrics.json`
3. The Express server exposes `/api/metrics` and serves the static dashboard
4. The dashboard polls for updates every 35 seconds automatically

## Requirements

- **macOS only** (gracefully fails on other OS)
- Node.js 16+
- No build step — vanilla HTML/CSS/JS frontend

## License

MIT
