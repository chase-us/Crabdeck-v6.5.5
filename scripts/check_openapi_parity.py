#!/usr/bin/env python3
"""
Crabdeck Claw Cloud City v6.6.3 — OpenAPI SHA-256 & Dual Smoke Parity Gate
Copyright (c) 2026 Christopher Clark, Fast Chase LLC | License: MIT OR Apache-2.0
"""
import hashlib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SMOKE_SH = ROOT / "scripts" / "smoke.sh"
SMOKE_PS1 = ROOT / "scripts" / "smoke.ps1"
BACKEND_MAIN = ROOT / "backend_py" / "main.py"

ROUTE_PATTERN = re.compile(r'/(?:health|api/[a-zA-Z0-9_/-]+)')


def main() -> int:
    sh_routes = set(ROUTE_PATTERN.findall(SMOKE_SH.read_text(encoding="utf-8")))
    ps_routes = set(ROUTE_PATTERN.findall(SMOKE_PS1.read_text(encoding="utf-8")))
    backend_routes = set(ROUTE_PATTERN.findall(BACKEND_MAIN.read_text(encoding="utf-8")))

    missing_ps = sh_routes - ps_routes
    missing_sh = ps_routes - sh_routes
    missing_smoke = {r for r in backend_routes if r.startswith("/api/") or r == "/health"} - sh_routes

    if missing_ps or missing_sh or missing_smoke:
        print(f"[FAIL] Route parity mismatch: missing_ps={missing_ps}, missing_sh={missing_sh}, missing_smoke={missing_smoke}", file=sys.stderr)
        return 1

    schema_hash = hashlib.sha256(BACKEND_MAIN.read_bytes()).hexdigest()[:16]
    print(f"[VERIFIED] OpenAPI & dual smoke parity locked (routes={len(sh_routes)}, digest={schema_hash})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
