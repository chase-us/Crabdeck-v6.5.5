#!/usr/bin/env python3
"""
Crabdeck Claw Cloud City v6.6.3 — Model ID Policy Guard
Blocks retired gemini-4-argon and deprecated legacy models outside manifest allowlists.
Copyright (c) 2026 Christopher Clark, Fast Chase LLC | License: MIT OR Apache-2.0
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = json.loads((ROOT / "crabdeck.manifest.json").read_text(encoding="utf-8"))
BLOCKED = set(MANIFEST["invariants"]["blocked_models"])
SCAN_DIRS = [ROOT / "src", ROOT / "backend_py"]
IGNORE_FILES = {"check_model_ids.py", "crabdeck.manifest.json", "hybrid_router.py", "BLUEPRINT_POINTER.md"}


def main() -> int:
    violations: list[str] = []
    for scan_dir in SCAN_DIRS:
        if not scan_dir.exists():
            continue
        for file_path in scan_dir.rglob("*"):
            if not file_path.is_file() or file_path.name in IGNORE_FILES:
                continue
            if file_path.suffix not in {".ts", ".tsx", ".py", ".json"}:
                continue
            text = file_path.read_text(encoding="utf-8", errors="ignore")
            for idx, line in enumerate(text.splitlines(), start=1):
                if "blocked_models" in line or "BLOCKED_MODELS" in line or "block" in line.lower():
                    continue
                for bad in BLOCKED:
                    if bad in line:
                        violations.append(f"{file_path.relative_to(ROOT)}:{idx} references blocked model '{bad}'")

    if violations:
        for v in violations:
            print(f"[FAIL] {v}", file=sys.stderr)
        return 1

    print(f"[VERIFIED] Model ID policy passed. Default={MANIFEST['invariants']['CRABDECK_LLM_MODEL']}, blocked={sorted(BLOCKED)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
