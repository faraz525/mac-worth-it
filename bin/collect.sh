#!/usr/bin/env bash
# mac-worth-it collector
# Collects system metrics from macOS using native tools
# Outputs JSON to stdout

set -euo pipefail

# ─── Helpers ────────────────────────────────────────────────────────────────
json_escape() {
  # Escape a string for JSON
  printf '%s' "$1" | python3 -c 'import json,sys; print(json.dumps(sys.stdin.read()))' 2>/dev/null || \
  printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g; s/$/\\n/g' | tr -d '\n' | sed 's/\\n$//'
}

command_exists() {
  command -v "$1" &>/dev/null
}

# Ensure bc outputs leading zero (e.g. .08 -> 0.08)
fix_leading_dot() { echo "$1" | sed 's/^\./0./; s/^-\./-0./'; }

# ─── Timestamp ───────────────────────────────────────────────────────────────
TIMESTAMP=$(date -u +"%Y-%m-%dT%H:%M:%SZ")

# ─── OS / Hardware Info ──────────────────────────────────────────────────────
OS_VERSION=$(sw_vers -productVersion 2>/dev/null || echo "unknown")
OS_BUILD=$(sw_vers -buildVersion 2>/dev/null || echo "unknown")
HOSTNAME=$(hostname -s 2>/dev/null || echo "unknown")

# Chip / Model
HW_MODEL=$(system_profiler SPHardwareDataType 2>/dev/null | awk -F': ' '/Model Name/{print $2}' | xargs || echo "unknown")
CHIP_NAME=$(system_profiler SPHardwareDataType 2>/dev/null | awk -F': ' '/Chip/{print $2}' | xargs || echo "unknown")
SERIAL=$(system_profiler SPHardwareDataType 2>/dev/null | awk -F': ' '/Serial Number/{print $2}' | xargs || echo "unknown")

# CPU cores
CPU_PHYSICAL=$(sysctl -n hw.physicalcpu 2>/dev/null || echo "0")
CPU_LOGICAL=$(sysctl -n hw.logicalcpu 2>/dev/null || echo "0")
CPU_BRAND=$(sysctl -n machdep.cpu.brand_string 2>/dev/null || echo "$CHIP_NAME")

# ─── Memory ──────────────────────────────────────────────────────────────────
MEM_TOTAL_BYTES=$(sysctl -n hw.memsize 2>/dev/null || echo "0")
MEM_TOTAL_GB=$(echo "scale=1; $MEM_TOTAL_BYTES / 1073741824" | bc 2>/dev/null || echo "0")

# vm_stat for memory pressure
VM_STAT=$(vm_stat 2>/dev/null || echo "")
PAGE_SIZE=$(vm_stat 2>/dev/null | awk '/page size/ {print $8}' || echo "4096")

parse_vm_stat() {
  echo "$VM_STAT" | awk -F':' "/^$1/"'{gsub(/[^0-9]/,"",$2); print $2+0}'
}

PAGES_FREE=$(parse_vm_stat "Pages free")
PAGES_ACTIVE=$(parse_vm_stat "Pages active")
PAGES_INACTIVE=$(parse_vm_stat "Pages inactive")
PAGES_WIRED=$(parse_vm_stat "Pages wired down")
PAGES_COMPRESSED=$(parse_vm_stat "Pages occupied by compressor")
PAGES_SPECULATIVE=$(parse_vm_stat "Pages speculative")

calc_mem_gb() {
  local pages=${1:-0}
  local result
  result=$(echo "scale=2; $pages * $PAGE_SIZE / 1073741824" | bc 2>/dev/null || echo "0")
  fix_leading_dot "$result"
}

MEM_FREE_GB=$(calc_mem_gb "${PAGES_FREE:-0}")
MEM_ACTIVE_GB=$(calc_mem_gb "$PAGES_ACTIVE")
MEM_INACTIVE_GB=$(calc_mem_gb "$PAGES_INACTIVE")
MEM_WIRED_GB=$(calc_mem_gb "$PAGES_WIRED")
MEM_COMPRESSED_GB=$(calc_mem_gb "$PAGES_COMPRESSED")

MEM_FREE_GB=${MEM_FREE_GB:-0}
MEM_FREE_GB=$(fix_leading_dot "$MEM_FREE_GB")
MEM_USED_GB=$(echo "scale=2; ${MEM_TOTAL_GB:-0} - ${MEM_FREE_GB:-0}" | bc 2>/dev/null || echo "0")
MEM_USED_GB=$(fix_leading_dot "$MEM_USED_GB")
MEM_PRESSURE_PCT=$(echo "scale=1; (${PAGES_ACTIVE:-0} + ${PAGES_WIRED:-0} + ${PAGES_COMPRESSED:-0}) * 100 / (${PAGES_FREE:-0} + ${PAGES_ACTIVE:-0} + ${PAGES_INACTIVE:-0} + ${PAGES_WIRED:-0} + ${PAGES_COMPRESSED:-0} + ${PAGES_SPECULATIVE:-0} + 1)" | bc 2>/dev/null || echo "0")
MEM_PRESSURE_PCT=$(fix_leading_dot "$MEM_PRESSURE_PCT")

# Swap
SWAP_USED_MB=$(sysctl -n vm.swapusage 2>/dev/null | awk '{gsub(/M/,""); for(i=1;i<=NF;i++) if($i=="used=" || $i=="used:") print $(i+1)+0}' || echo "0")
SWAP_USED_MB=${SWAP_USED_MB:-0}

# ─── CPU Usage ───────────────────────────────────────────────────────────────
# Use top in batch mode for one sample
TOP_OUT=$(top -l 2 -n 0 -s 1 2>/dev/null || echo "")
CPU_USER=$(echo "$TOP_OUT" | awk '/CPU usage/ {gsub(/%/,""); print $3+0}' | tail -1)
CPU_SYS=$(echo "$TOP_OUT" | awk '/CPU usage/ {gsub(/%/,""); print $5+0}' | tail -1)
CPU_IDLE=$(echo "$TOP_OUT" | awk '/CPU usage/ {gsub(/%/,""); print $7+0}' | tail -1)
CPU_USER=${CPU_USER:-0}
CPU_SYS=${CPU_SYS:-0}
CPU_IDLE=${CPU_IDLE:-0}
CPU_USED=$(echo "scale=1; $CPU_USER + $CPU_SYS" | bc 2>/dev/null || echo "0")

# Load averages
LOAD_1=$(sysctl -n vm.loadavg 2>/dev/null | awk '{print $2}' || echo "0")
LOAD_5=$(sysctl -n vm.loadavg 2>/dev/null | awk '{print $3}' || echo "0")
LOAD_15=$(sysctl -n vm.loadavg 2>/dev/null | awk '{print $4}' || echo "0")

# ─── Disk ────────────────────────────────────────────────────────────────────
DISK_OUT=$(df -H / 2>/dev/null | tail -1 || echo "")
DISK_TOTAL=$(echo "$DISK_OUT" | awk '{print $2}' | tr -d 'Gi' || echo "0")
DISK_USED=$(echo "$DISK_OUT" | awk '{print $3}' | tr -d 'Gi' || echo "0")
DISK_AVAIL=$(echo "$DISK_OUT" | awk '{print $4}' | tr -d 'Gi' || echo "0")
DISK_PCT=$(echo "$DISK_OUT" | awk '{gsub(/%/,""); print $5+0}' || echo "0")

# Disk I/O (iostat - sample once)
IOSTAT_OUT=$(iostat -d disk0 2>/dev/null | tail -1 || echo "")
DISK_READ_KB=$(echo "$IOSTAT_OUT" | awk '{print $3+0}' || echo "0")
DISK_WRITE_KB=$(echo "$IOSTAT_OUT" | awk '{print $4+0}' || echo "0")

# ─── Thermal ─────────────────────────────────────────────────────────────────
# Try powermetrics (needs sudo) — degrade gracefully
THERMAL_LEVEL="unknown"
CPU_TEMP=""
GPU_TEMP=""
FAN_SPEED=""

if command_exists powermetrics && [ "$(id -u)" = "0" ]; then
  # macOS doesn't have `timeout` — use a background process with kill
  PM_OUT=""
  PM_TMPFILE=$(mktemp /tmp/mac-worth-it-pm.XXXXXX)
  powermetrics --samplers thermal -n 1 -i 1000 > "$PM_TMPFILE" 2>/dev/null &
  PM_PID=$!
  ( sleep 5 && kill "$PM_PID" 2>/dev/null ) &
  KILL_PID=$!
  wait "$PM_PID" 2>/dev/null
  kill "$KILL_PID" 2>/dev/null
  wait "$KILL_PID" 2>/dev/null
  PM_OUT=$(cat "$PM_TMPFILE" 2>/dev/null || echo "")
  rm -f "$PM_TMPFILE"

  if [ -n "$PM_OUT" ]; then
    CPU_TEMP=$(echo "$PM_OUT" | grep -i "CPU die temperature" | awk '{print $NF}' | tr -d 'C' | head -1 || echo "")
    GPU_TEMP=$(echo "$PM_OUT" | grep -i "GPU die temperature" | awk '{print $NF}' | tr -d 'C' | head -1 || echo "")
    FAN_SPEED=$(echo "$PM_OUT" | grep -i "Fan" | awk '{print $NF}' | head -1 || echo "")
    THERMAL_LEVEL=$(echo "$PM_OUT" | grep -i "thermal level" | awk '{print $NF}' | head -1 || echo "nominal")
  fi
fi

# Try ioreg for thermal pressure
THERMAL_PRESSURE=$(ioreg -r -c IOResourceMatchingService 2>/dev/null | grep -i "thermalPressureLevel" | awk -F'"' '{print $4}' | head -1 || echo "")
if [ -z "$THERMAL_PRESSURE" ]; then
  THERMAL_PRESSURE=$(pmset -g therm 2>/dev/null | grep "CPU_Speed_Limit" | awk '{print $3}' | head -1 || echo "100")
fi

# Thermal state from macOS
THERMAL_STATE=$(sysctl -n machdep.xcpm.cpu_thermal_level 2>/dev/null || echo "0")

# ─── Battery ─────────────────────────────────────────────────────────────────
BATTERY_JSON="{}"
BATT_OUT=$(system_profiler SPPowerDataType 2>/dev/null || echo "")

if [ -n "$BATT_OUT" ]; then
  BATT_PERCENT=$(echo "$BATT_OUT" | awk -F': ' '/State of Charge/{print $2+0}' | head -1 || echo "")
  BATT_HEALTH=$(echo "$BATT_OUT" | awk -F': ' '/Condition/{print $2}' | xargs | head -1 || echo "")
  BATT_CYCLE=$(echo "$BATT_OUT" | awk -F': ' '/Cycle Count/{print $2+0}' | head -1 || echo "")
  BATT_CAPACITY=$(echo "$BATT_OUT" | awk -F': ' '/Full Charge Capacity/{print $2+0}' | head -1 || echo "")
  BATT_DESIGN=$(echo "$BATT_OUT" | awk -F': ' '/Design Capacity/{print $2+0}' | head -1 || echo "")
  BATT_CHARGING=$(echo "$BATT_OUT" | awk -F': ' '/Charging/{print $2}' | xargs | head -1 || echo "")
  BATT_AC_RAW=$(pmset -g batt 2>/dev/null | grep -c "AC Power" || echo "0")
  BATT_AC=$(echo "$BATT_AC_RAW" | head -1 | tr -d '[:space:]')
  BATT_AC=${BATT_AC:-0}

  if [ -n "$BATT_PERCENT" ]; then
    BATT_HEALTH_PCT=""
    if [ -n "$BATT_CAPACITY" ] && [ -n "$BATT_DESIGN" ] && [ "$BATT_DESIGN" -gt "0" ] 2>/dev/null; then
      BATT_HEALTH_PCT=$(echo "scale=1; $BATT_CAPACITY * 100 / $BATT_DESIGN" | bc 2>/dev/null || echo "")
    fi
    BATTERY_JSON=$(cat <<ENDBATT
{
  "percent": ${BATT_PERCENT:-0},
  "health": "${BATT_HEALTH:-unknown}",
  "healthPercent": ${BATT_HEALTH_PCT:-0},
  "cycleCounts": ${BATT_CYCLE:-0},
  "capacity": ${BATT_CAPACITY:-0},
  "designCapacity": ${BATT_DESIGN:-0},
  "charging": ${BATT_AC:-0},
  "hasBattery": true
}
ENDBATT
)
  else
    BATTERY_JSON='{"hasBattery": false}'
  fi
fi

# ─── Top Processes ───────────────────────────────────────────────────────────
# Get top 10 processes by CPU
PROCS_JSON="[]"
PS_OUT=$(ps aux 2>/dev/null | tail -n +2 | sort -rk3 | head -10 || echo "")

if [ -n "$PS_OUT" ]; then
  PROCS_JSON="["
  FIRST=true
  while IFS= read -r line; do
    USER=$(echo "$line" | awk '{print $1}')
    PID=$(echo "$line" | awk '{print $2}')
    CPU=$(echo "$line" | awk '{print $3}')
    MEM=$(echo "$line" | awk '{print $4}')
    CMD=$(echo "$line" | awk '{for(i=11;i<=NF;i++) printf "%s ", $i; print ""}' | xargs | cut -c1-60)
    NAME=$(basename "$CMD" 2>/dev/null | cut -c1-40 || echo "$CMD")

    if [ "$FIRST" = true ]; then
      FIRST=false
    else
      PROCS_JSON="$PROCS_JSON,"
    fi
    PROCS_JSON="$PROCS_JSON{\"pid\":$PID,\"user\":\"$USER\",\"cpu\":$CPU,\"mem\":$MEM,\"name\":\"$NAME\"}"
  done <<< "$PS_OUT"
  PROCS_JSON="$PROCS_JSON]"
fi

# ─── GPU (Apple Silicon) ─────────────────────────────────────────────────────
GPU_RENDERER=$(system_profiler SPDisplaysDataType 2>/dev/null | awk -F': ' '/Chipset Model/{print $2}' | head -1 | xargs || echo "unknown")
GPU_VRAM=$(system_profiler SPDisplaysDataType 2>/dev/null | awk -F': ' '/VRAM/{print $2}' | head -1 | xargs || echo "shared")
GPU_CORES=$(system_profiler SPHardwareDataType 2>/dev/null | awk -F': ' '/Total Number of Cores/{print $2}' | head -1 | xargs || echo "unknown")

# ─── Network (optional quick check) ─────────────────────────────────────────
BOOT_TIME=$(sysctl -n kern.boottime 2>/dev/null | awk '{gsub(/[^0-9 ]/,""); print $1}' || echo "")
if [ -n "$BOOT_TIME" ] && [ "$BOOT_TIME" -gt 0 ] 2>/dev/null; then
  UPTIME_SECS=$(( $(date +%s) - BOOT_TIME ))
else
  UPTIME_SECS=0
fi

# ─── Assemble JSON ───────────────────────────────────────────────────────────
cat <<EOF
{
  "timestamp": "$TIMESTAMP",
  "hostname": "$HOSTNAME",
  "os": {
    "version": "$OS_VERSION",
    "build": "$OS_BUILD"
  },
  "hardware": {
    "model": "$HW_MODEL",
    "chip": "$CHIP_NAME",
    "cpuBrand": "$CPU_BRAND",
    "cpuPhysical": $CPU_PHYSICAL,
    "cpuLogical": $CPU_LOGICAL,
    "memoryGB": $MEM_TOTAL_GB,
    "serial": "$SERIAL"
  },
  "cpu": {
    "usedPercent": $CPU_USED,
    "userPercent": $CPU_USER,
    "sysPercent": $CPU_SYS,
    "idlePercent": $CPU_IDLE,
    "load1": $LOAD_1,
    "load5": $LOAD_5,
    "load15": $LOAD_15
  },
  "memory": {
    "totalGB": $MEM_TOTAL_GB,
    "usedGB": $MEM_USED_GB,
    "freeGB": $MEM_FREE_GB,
    "activeGB": $MEM_ACTIVE_GB,
    "inactiveGB": $MEM_INACTIVE_GB,
    "wiredGB": $MEM_WIRED_GB,
    "compressedGB": $MEM_COMPRESSED_GB,
    "pressurePercent": $MEM_PRESSURE_PCT,
    "swapUsedMB": $SWAP_USED_MB
  },
  "disk": {
    "totalGB": "$DISK_TOTAL",
    "usedGB": "$DISK_USED",
    "availGB": "$DISK_AVAIL",
    "usedPercent": $DISK_PCT,
    "readKBs": $DISK_READ_KB,
    "writeKBs": $DISK_WRITE_KB
  },
  "thermal": {
    "level": "$THERMAL_LEVEL",
    "pressure": "$THERMAL_PRESSURE",
    "thermalState": $THERMAL_STATE,
    "cpuTemp": "${CPU_TEMP:-null}",
    "gpuTemp": "${GPU_TEMP:-null}",
    "fanSpeed": "${FAN_SPEED:-null}"
  },
  "battery": $BATTERY_JSON,
  "gpu": {
    "renderer": "$GPU_RENDERER",
    "vram": "$GPU_VRAM",
    "cores": "$GPU_CORES"
  },
  "processes": $PROCS_JSON,
  "uptime": $UPTIME_SECS
}
EOF
