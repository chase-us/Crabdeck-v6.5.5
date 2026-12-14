#!/usr/bin/env bash
# Crabdeck Claw Cloud City v6.6.3 — Clean Temp-Dir Nuclear Restore Drill (POSIX)
# Copyright (c) 2026 Christopher Clark, Fast Chase LLC | License: MIT OR Apache-2.0
set -euo pipefail

TMP_RESTORE="$(mktemp -d)"
trap 'rm -rf "${TMP_RESTORE}"' EXIT

echo "[DRILL] Restoring lockfile + manifest + citizen registry into ${TMP_RESTORE}"
cp crabdeck.manifest.json BLUEPRINT_POINTER.md package.json "${TMP_RESTORE}/"
mkdir -p "${TMP_RESTORE}/backend_py/city"
cp backend_py/city/citizens.json "${TMP_RESTORE}/backend_py/city/"

python3 - <<PY
import hashlib, json
from pathlib import Path
p = Path("${TMP_RESTORE}")
m = json.loads((p / "crabdeck.manifest.json").read_text())
c = json.loads((p / "backend_py/city/citizens.json").read_text())
assert m["version"] == "6.6.3"
assert len(c["citizens"]) == 126
print("[VERIFIED] Clean temp restore intact | manifest sha256:", hashlib.sha256((p / "crabdeck.manifest.json").read_bytes()).hexdigest()[:16])
PY
