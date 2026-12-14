#!/usr/bin/env python3
"""
Crabdeck Claw Cloud City v6.6.3 — Manifest & BLUEPRINT_POINTER.md Sync Checker
Copyright (c) 2026 Christopher Clark, Fast Chase LLC | License: MIT OR Apache-2.0
"""
import argparse
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = ROOT / "crabdeck.manifest.json"
POINTER = ROOT / "BLUEPRINT_POINTER.md"
CITIZENS = ROOT / "backend_py" / "city" / "citizens.json"


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="Fail if invariants drift")
    args = parser.parse_args()

    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    citizens = json.loads(CITIZENS.read_text(encoding="utf-8"))
    pointer_text = POINTER.read_text(encoding="utf-8")

    approx_tokens = int(len(pointer_text.split()) * 1.35)
    manifest_sha = hashlib.sha256(MANIFEST.read_bytes()).hexdigest()[:16]

    errors: list[str] = []
    if approx_tokens >= 1500:
        errors.append(f"BLUEPRINT_POINTER.md exceeds 1,500 tokens (~{approx_tokens})")
    if manifest["invariants"]["CRABDECK_SAAS"] != 0:
        errors.append("CRABDECK_SAAS must equal 0")
    if manifest["invariants"]["CRABDECK_LEGACY_BILLING"] != 0:
        errors.append("CRABDECK_LEGACY_BILLING must equal 0")
    if len(citizens["citizens"]) != 126:
        errors.append(f"Expected 126 citizens in citizens.json, found {len(citizens['citizens'])}")

    if errors:
        for e in errors:
            print(f"[FAIL] {e}", file=sys.stderr)
        return 1

    print(
        f"[VERIFIED] Manifest v{manifest['version']} (sha256:{manifest_sha}) | "
        f"BLUEPRINT_POINTER.md ~{approx_tokens} tokens | 126 citizens synced"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
