# Crabdeck Claw Cloud City v6.6.3 — Clean Temp-Dir Nuclear Restore Drill (PowerShell)
# Copyright (c) 2026 Christopher Clark, Fast Chase LLC | License: MIT OR Apache-2.0
$ErrorActionPreference = "Stop"
$TmpRestore = Join-Path ([System.IO.Path]::GetTempPath()) ("crabdeck-restore-" + [System.Guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path (Join-Path $TmpRestore "backend_py/city") -Force | Out-Null

try {
    Copy-Item "crabdeck.manifest.json", "BLUEPRINT_POINTER.md", "package.json" -Destination $TmpRestore
    Copy-Item "backend_py/city/citizens.json" -Destination (Join-Path $TmpRestore "backend_py/city/citizens.json")
    $m = Get-Content (Join-Path $TmpRestore "crabdeck.manifest.json") | ConvertFrom-Json
    $c = Get-Content (Join-Path $TmpRestore "backend_py/city/citizens.json") | ConvertFrom-Json
    if ($m.version -ne "6.6.3" -or $c.citizens.Count -ne 126) { throw "Restore integrity check failed" }
    Write-Host "[VERIFIED] Clean PowerShell temp restore intact (v$($m.version), $($c.citizens.Count) citizens)."
} finally {
    Remove-Item -Recurse -Force $TmpRestore -ErrorAction SilentlyContinue
}
