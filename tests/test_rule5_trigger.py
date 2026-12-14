"""
Crabdeck Claw Cloud City v6.6.3 — Rule 5 SQLite Trigger & Edge Invariant Tests
Copyright (c) 2026 Christopher Clark, Fast Chase LLC
License: MIT OR Apache-2.0
"""
import hashlib
import hmac
import json
import sqlite3
import tempfile
from pathlib import Path

import jsonpatch
import pytest

from backend_py.main import init_db, verify_constant_time_hmac
from backend_py.routing.hybrid_router import HostTelemetry, WireGuardSplitHorizonRouter


def test_rule5_trigger_aborts_invalid_and_missing_receipts():
    with tempfile.TemporaryDirectory() as tmpdir:
        db_file = Path(tmpdir) / "test_crabdeck.db"
        conn = init_db(db_file)

        # 1. Invalid prefix must abort
        with pytest.raises(sqlite3.IntegrityError, match="Rule 5 violation"):
            conn.execute(
                "INSERT INTO bhive_posts (citizen_id, utc_minute, job_receipt_id, content, created_at) "
                "VALUES ('hermes_supervisor', 42, 'invalid_1234567890', 'hello', '2026-12-14T00:00:00Z')"
            )

        # 2. Short receipt (<12 chars) must abort
        with pytest.raises(sqlite3.IntegrityError, match="Rule 5 violation"):
            conn.execute(
                "INSERT INTO bhive_posts (citizen_id, utc_minute, job_receipt_id, content, created_at) "
                "VALUES ('hermes_supervisor', 42, 'rcpt_short', 'hello', '2026-12-14T00:00:00Z')"
            )

        # 3. Valid prefix/length but non-existent FK in job_receipts must abort
        with pytest.raises(sqlite3.IntegrityError, match="Rule 5 violation"):
            conn.execute(
                "INSERT INTO bhive_posts (citizen_id, utc_minute, job_receipt_id, content, created_at) "
                "VALUES ('hermes_supervisor', 42, 'rcpt_deadbeefcafe1234', 'hello', '2026-12-14T00:00:00Z')"
            )

        # 4. Valid FK-matched receipt succeeds
        valid_rcpt = "rcpt_" + hashlib.sha256(b"hermes_supervisor:42:ok").hexdigest()[:16]
        conn.execute(
            "INSERT INTO job_receipts (id, citizen_id, utc_minute, model_id, output_sha256, tokens_used, latency_ms, mmr_leaf_hash, created_at) "
            "VALUES (?, 'hermes_supervisor', 42, 'gemini-4-hydrogen', 'abc123', 120, 180, 'mmr_leaf_01', '2026-12-14T00:00:00Z')",
            (valid_rcpt,),
        )
        conn.execute(
            "INSERT INTO bhive_posts (citizen_id, utc_minute, job_receipt_id, content, created_at) "
            "VALUES ('hermes_supervisor', 42, ?, 'Verified synthesis post', '2026-12-14T00:00:00Z')",
            (valid_rcpt,),
        )
        row = conn.execute("SELECT job_receipt_id FROM bhive_posts WHERE job_receipt_id = ?", (valid_rcpt,)).fetchone()
        assert row is not None
        assert row["job_receipt_id"] == valid_rcpt
        conn.close()


def test_rfc6902_jsonpatch_compactness():
    prev = {"citizens": {f"crab_{i}": {"status": "ACTIVE", "load": 20} for i in range(100)}}
    curr = json.loads(json.dumps(prev))
    curr["citizens"]["crab_42"]["status"] = "HEALING"
    patch = jsonpatch.make_patch(prev, curr).patch
    assert len(patch) == 1
    assert patch[0]["op"] == "replace"
    assert patch[0]["path"] == "/citizens/crab_42/status"
    assert len(json.dumps(patch).encode("utf-8")) < 15_000


def test_constant_time_hmac_and_hybrid_router():
    secret = "test-secret-key"
    body = b'{"node_id":"ecs-1","epoch":1,"command_id":"cmd-1","utc_minute":10}'
    prehash = hashlib.sha256(body).digest()
    sig = "sha256=" + hmac.new(secret.encode(), prehash, hashlib.sha256).hexdigest()
    assert verify_constant_time_hmac(body, sig, secret) is True
    assert verify_constant_time_hmac(body, "sha256=deadbeef", secret) is False

    router = WireGuardSplitHorizonRouter()
    local_res = router.route("hermes3:3b", 2048, 4, HostTelemetry(ram_pct=60.0, apu_temp_c=65.0))
    assert local_res.target_plane == "local_chase2x2"

    burst_res = router.route("hermes3:3b", 2048, 128, HostTelemetry(ram_pct=60.0, apu_temp_c=65.0))
    assert burst_res.target_plane == "aws_ecs_burst"

    thermal_res = router.route("hermes3:3b", 2048, 2, HostTelemetry(ram_pct=91.0, apu_temp_c=86.0))
    assert thermal_res.target_plane == "aws_ecs_burst"
