# Crabdeck Claw Cloud City v6.6.3 — PowerShell Smoke Suite (Parity with smoke.sh)
# Copyright (c) 2026 Christopher Clark, Fast Chase LLC | License: MIT OR Apache-2.0
$ErrorActionPreference = "Stop"
$BaseUrl = if ($env:CRABDECK_API_URL) { $env:CRABDECK_API_URL } else { "http://127.0.0.1:8080" }

Write-Host "[SMOKE] Verifying Crabdeck Claw Cloud City v6.6.3 at $BaseUrl"

$health = Invoke-RestMethod -Uri "$BaseUrl/health" -Method Get
if ($health.status -ne "ok") { throw "/health failed" }

$manifest = Invoke-RestMethod -Uri "$BaseUrl/api/manifest" -Method Get
if ($manifest.version -ne "6.6.3") { throw "/api/manifest version mismatch" }

$citizens = Invoke-RestMethod -Uri "$BaseUrl/api/citizens" -Method Get
if ($citizens.total_citizens -ne 126) { throw "/api/citizens count mismatch" }

# Expect 401 on unsigned /api/city/tick
try {
    Invoke-WebRequest -Uri "$BaseUrl/api/city/tick" -Method Post -ContentType "application/json" -Body '{"node_id":"smoke","epoch":1,"command_id":"cmd_smoke_1","utc_minute":0}' | Out-Null
    throw "Unsigned /api/city/tick should have returned 401"
} catch {
    if ($_.Exception.Response.StatusCode.value__ -ne 401) { throw }
}

# Expect 401 on unsigned /api/webhooks/cloudwatch-alarm
try {
    Invoke-WebRequest -Uri "$BaseUrl/api/webhooks/cloudwatch-alarm" -Method Post -ContentType "application/json" -Body '{"alarm_name":"smoke-test","ecs_memory_pct":88.5,"alb_5xx_count":7,"region":"us-east-1"}' | Out-Null
    throw "Unsigned /api/webhooks/cloudwatch-alarm should have returned 401"
} catch {
    if ($_.Exception.Response.StatusCode.value__ -ne 401) { throw }
}

$bandit = Invoke-RestMethod -Uri "$BaseUrl/api/bandit/reward" -Method Post -ContentType "application/json" -Body '{"node_id":"smoke","epoch":1,"command_id":"cmd_bandit_1","arm":"hermes3:3b","reward":0.95}'
if ($bandit.arm -ne "hermes3:3b") { throw "/api/bandit/reward failed" }

Write-Host "[VERIFIED] All Crabdeck v6.6.3 PowerShell smoke assertions passed."
