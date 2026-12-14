#!/usr/bin/env bash
# Crabdeck Claw Cloud City v6.6.3 — POSIX Smoke Suite (LF)
# Copyright (c) 2026 Christopher Clark, Fast Chase LLC | License: MIT OR Apache-2.0
set -euo pipefail

BASE_URL="${CRABDECK_API_URL:-http://127.0.0.1:8080}"
echo "[SMOKE] Verifying Crabdeck Claw Cloud City v6.6.3 at ${BASE_URL}"

curl -fsS "${BASE_URL}/health" | grep -q '"status":"ok"'
curl -fsS "${BASE_URL}/api/manifest" | grep -q '"version":"6.6.3"'
curl -fsS "${BASE_URL}/api/citizens" | grep -q '"total_citizens":126'

# Expect 401 when unsigned HMAC sent to /api/city/tick and /api/webhooks/cloudwatch-alarm
TICK_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST "${BASE_URL}/api/city/tick" \
  -H "Content-Type: application/json" \
  -d '{"node_id":"smoke","epoch":1,"command_id":"cmd_smoke_1","utc_minute":0}')
test "${TICK_CODE}" -eq 401

CW_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST "${BASE_URL}/api/webhooks/cloudwatch-alarm" \
  -H "Content-Type: application/json" \
  -d '{"alarm_name":"smoke-test","ecs_memory_pct":88.5,"alb_5xx_count":7,"region":"us-east-1"}')
test "${CW_CODE}" -eq 401

curl -fsS -X POST "${BASE_URL}/api/bandit/reward" \
  -H "Content-Type: application/json" \
  -d '{"node_id":"smoke","epoch":1,"command_id":"cmd_bandit_1","arm":"hermes3:3b","reward":0.95}' | grep -q '"arm":"hermes3:3b"'

echo "[VERIFIED] All Crabdeck v6.6.3 smoke assertions passed."
