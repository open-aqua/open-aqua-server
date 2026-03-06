#!/usr/bin/env bash
# Open Aqua Server — API Smoke Test
# Usage: ./scripts/test_api.sh [host] [api_key]
set -euo pipefail

HOST="${1:-http://localhost:3000}"
KEY="${2:-}"
H=(-H "Content-Type: application/json")
[ -n "$KEY" ] && H+=(-H "X-API-Key: $KEY")

pass=0 fail=0

check() {
    local method="$1" url="$2" expect="$3" body="${4:-}"
    local args=(-s -o /dev/null -w "%{http_code}" "${H[@]}")
    [ "$method" = "POST" ] && [ -n "$body" ] && args+=(-X POST -d "$body")
    local code
    code=$(curl "${args[@]}" "${HOST}${url}")
    if [ "$code" = "$expect" ]; then
        printf "  ✓ %-6s %-40s → %s\n" "$method" "$url" "$code"
        ((pass++))
    else
        printf "  ✗ %-6s %-40s → %s (expected %s)\n" "$method" "$url" "$code" "$expect"
        ((fail++))
    fi
}

echo ""
echo "Open Aqua Server — Smoke Test"
echo "Host: $HOST"
echo ""

echo "── Health ──"
check GET /health 200

echo ""
echo "── Telemetry Ingest ──"
check POST /api/v1/telemetry 201 \
    '{"device_id":"TEST001","ph":8.15,"ec_ms":52.1,"salinity_ppt":34.5,"sg":1.025,"temperature":25.2,"tds_ppm":33865,"status":0}'
check POST /api/v1/telemetry 201 \
    '{"device_id":"TEST001","ph":7.2,"temperature":30.5,"status":2}'
check POST /api/v1/telemetry 400 \
    '{"device_id":"TEST001","ph":99}'

echo ""
echo "── Telemetry Batch ──"
check POST /api/v1/telemetry/batch 201 \
    '[{"device_id":"TEST001","ph":8.1,"temperature":25.0,"status":0},{"device_id":"TEST001","ph":8.2,"temperature":25.1,"status":0}]'

echo ""
echo "── Telemetry Read ──"
check GET "/api/v1/telemetry?device_id=TEST001&limit=5" 200
check GET "/api/v1/telemetry/latest?device_id=TEST001" 200
check GET "/api/v1/telemetry/stats?device_id=TEST001&hours=1" 200
check GET "/api/v1/telemetry/history?device_id=TEST001&hours=1" 200
check GET "/api/v1/telemetry/hourly?device_id=TEST001&hours=24" 200

echo ""
echo "── Devices ──"
check GET /api/v1/devices 200

echo ""
echo "── Alerts ──"
check GET /api/v1/alerts 200
check GET /api/v1/alerts/active 200
check POST /api/v1/alerts/1/acknowledge 200

echo ""
echo "── System Health ──"
check GET /api/v1/health 200

echo ""
echo "══════════════════════════════"
printf "  Passed: %d  Failed: %d\n" "$pass" "$fail"
echo "══════════════════════════════"
[ "$fail" -eq 0 ] && exit 0 || exit 1
