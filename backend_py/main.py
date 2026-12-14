"""
Crabdeck Claw Cloud City v6.6.3 — FastAPI Control Plane & RFC 6902 Telemetry Hub
Copyright (c) 2026 Christopher Clark, Fast Chase LLC
License: MIT OR Apache-2.0
"""
from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import math
import os
import sqlite3
import time
from datetime import datetime, timezone
from functools import wraps
from pathlib import Path
from typing import Any, Callable

import jsonpatch
from fastapi import FastAPI, Header, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from routing.hybrid_router import HostTelemetry, WireGuardSplitHorizonRouter

ROOT_DIR = Path(__file__).resolve().parent.parent
MANIFEST_PATH = ROOT_DIR / "crabdeck.manifest.json"
CITIZENS_PATH = Path(__file__).resolve().parent / "city" / "citizens.json"
DB_PATH = Path(os.environ.get("CRABDECK_SQLITE_PATH", "/var/lib/crabdeck/crabdeck.db"))
CONTROL_REDIS_URL = os.environ.get("CRABDECK_CONTROL_REDIS_URL", "redis://127.0.0.1:6379/0")
TELEMETRY_REDIS_URL = os.environ.get("CRABDECK_TELEMETRY_REDIS_URL", "redis://127.0.0.1:6380/0")
TICK_HMAC_SECRET = os.environ.get("CRABDECK_TICK_HMAC_SECRET", "dev-local-tick-secret")
WEBHOOK_HMAC_SECRET = os.environ.get("CRABDECK_WEBHOOK_SECRET", "dev-local-webhook-secret")
MAX_PAYLOAD_BYTES = 262_144
MAX_JSON_DEPTH = 16

app = FastAPI(
    title="Crabdeck Claw Cloud City API",
    version="6.6.3",
    description="Zero-trust multi-agent control plane with Rule 5 SQLite triggers and RFC 6902 telemetry.",
)

router = WireGuardSplitHorizonRouter()


def _check_json_depth(obj: Any, current: int = 1) -> None:
    if current > MAX_JSON_DEPTH:
        raise HTTPException(status_code=400, detail=f"JSON nesting depth exceeds {MAX_JSON_DEPTH}")
    if isinstance(obj, dict):
        for v in obj.values():
            _check_json_depth(v, current + 1)
    elif isinstance(obj, list):
        for v in obj:
            _check_json_depth(v, current + 1)


@app.middleware("http")
async def enforce_edge_guards(request: Request, call_next: Callable):
    body = await request.body()
    if len(body) > MAX_PAYLOAD_BYTES:
        return JSONResponse(status_code=413, content={"detail": "Payload exceeds 256 KB limit"})
    if body and "application/json" in request.headers.get("content-type", ""):
        try:
            parsed = json.loads(body)
            _check_json_depth(parsed)
        except HTTPException as exc:
            return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})
        except json.JSONDecodeError:
            return JSONResponse(status_code=400, content={"detail": "Malformed JSON payload"})
    return await call_next(request)


def verify_constant_time_hmac(payload: bytes, provided_sig: str, secret: str) -> bool:
    """Rule 20: SHA-256 pre-hashed constant-time HMAC verification."""
    digest_payload = hashlib.sha256(payload).digest()
    expected = hmac.new(secret.encode("utf-8"), digest_payload, hashlib.sha256).hexdigest()
    normalized = provided_sig.removeprefix("sha256=").strip().lower()
    return hmac.compare_digest(expected, normalized)


def get_db_connection(db_path: Path | str | None = None) -> sqlite3.Connection:
    target = Path(db_path) if db_path else DB_PATH
    target.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(target), timeout=15.0, isolation_level=None)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA synchronous = NORMAL;")
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db(db_path: Path | str | None = None) -> sqlite3.Connection:
    conn = get_db_connection(db_path)
    conn.executescript(
        """
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS job_receipts (
            id TEXT PRIMARY KEY CHECK (id GLOB 'rcpt_*' AND length(id) >= 12),
            citizen_id TEXT NOT NULL,
            utc_minute INTEGER NOT NULL CHECK (utc_minute BETWEEN 0 AND 1439),
            model_id TEXT NOT NULL,
            output_sha256 TEXT NOT NULL,
            tokens_used INTEGER NOT NULL DEFAULT 0,
            latency_ms INTEGER NOT NULL DEFAULT 0,
            mmr_leaf_hash TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS bhive_posts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            citizen_id TEXT NOT NULL,
            utc_minute INTEGER NOT NULL CHECK (utc_minute BETWEEN 0 AND 1439),
            job_receipt_id TEXT NOT NULL,
            content TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (job_receipt_id) REFERENCES job_receipts(id) ON DELETE RESTRICT
        );

        CREATE TRIGGER IF NOT EXISTS enforce_rule5_bhive_receipt
        BEFORE INSERT ON bhive_posts
        BEGIN
            SELECT CASE
                WHEN NEW.job_receipt_id IS NULL
                  OR NEW.job_receipt_id NOT GLOB 'rcpt_*'
                  OR length(NEW.job_receipt_id) < 12
                  OR NOT EXISTS (SELECT 1 FROM job_receipts WHERE id = NEW.job_receipt_id)
                THEN RAISE(ABORT, 'Rule 5 violation: invalid job_receipt_id')
            END;
        END;

        CREATE TABLE IF NOT EXISTS repair_actions (
            id TEXT PRIMARY KEY,
            incident_type TEXT NOT NULL,
            severity INTEGER NOT NULL,
            target_node TEXT NOT NULL,
            status TEXT NOT NULL,
            mttr_ms INTEGER NOT NULL DEFAULT 0,
            playbook_yaml TEXT NOT NULL,
            job_receipt_id TEXT,
            created_at TEXT NOT NULL,
            FOREIGN KEY (job_receipt_id) REFERENCES job_receipts(id) ON DELETE RESTRICT
        );

        CREATE TABLE IF NOT EXISTS idempotency_ledger (
            node_id TEXT NOT NULL,
            epoch INTEGER NOT NULL,
            command_id TEXT NOT NULL,
            response_json TEXT NOT NULL,
            created_at TEXT NOT NULL,
            PRIMARY KEY (node_id, epoch, command_id)
        );
        """
    )
    return conn


# In-memory epoch & Redis SETNX lock fallback for single-node local mode
_NODE_EPOCHS: dict[str, int] = {}
_SEEN_COMMANDS: dict[tuple[str, int, str], dict[str, Any]] = {}
_CONTROL_SLOT_LOCKS: set[str] = set()
_TELEMETRY_ALERTS: list[dict[str, Any]] = []


def require_idempotency(fn: Callable):
    """Enforce (node_id, epoch, command_id) idempotency and reject stale epochs with HTTP 409."""
    @wraps(fn)
    async def wrapper(*args, **kwargs):
        payload = kwargs.get("payload")
        if payload is None:
            return await fn(*args, **kwargs)
        node_id = getattr(payload, "node_id", None)
        epoch = getattr(payload, "epoch", None)
        command_id = getattr(payload, "command_id", None)
        if not node_id or epoch is None or not command_id:
            raise HTTPException(status_code=400, detail="Missing (node_id, epoch, command_id) key")
        current_epoch = _NODE_EPOCHS.get(node_id, 0)
        if epoch < current_epoch:
            raise HTTPException(
                status_code=409,
                detail=f"Stale epoch {epoch} for node {node_id} (current={current_epoch})",
            )
        key = (node_id, epoch, command_id)
        if key in _SEEN_COMMANDS:
            return _SEEN_COMMANDS[key]
        result = await fn(*args, **kwargs)
        _NODE_EPOCHS[node_id] = max(current_epoch, epoch)
        _SEEN_COMMANDS[key] = result
        return result

    return wrapper


class LinUcbLoraBandit:
    """Contextual LinUCB bandit updater for 3B LoRA & cloud model selection."""

    def __init__(self, alpha: float = 0.35) -> None:
        self.alpha = alpha
        self.counts: dict[str, int] = {
            "hermes3:3b": 24,
            "crabdeck-sec:3b": 19,
            "crabdeck-tsx:3b": 21,
            "gemini-4-hydrogen": 30,
        }
        self.rewards: dict[str, float] = {
            "hermes3:3b": 0.91,
            "crabdeck-sec:3b": 0.94,
            "crabdeck-tsx:3b": 0.92,
            "gemini-4-hydrogen": 0.96,
        }

    def score(self, arm: str) -> float:
        n = self.counts.get(arm, 1)
        mean = self.rewards.get(arm, 0.85)
        total = max(sum(self.counts.values()), 1)
        return mean + self.alpha * math.sqrt(math.log(total + 1) / n)

    def update(self, arm: str, reward: float) -> dict[str, float]:
        clipped = max(0.0, min(1.0, reward))
        n = self.counts.get(arm, 0) + 1
        prev = self.rewards.get(arm, 0.85)
        self.counts[arm] = n
        self.rewards[arm] = prev + (clipped - prev) / n
        return {"arm": arm, "count": n, "reward_mean": round(self.rewards[arm], 4), "ucb": round(self.score(arm), 4)}


class TelemetryHub:
    """Broadcasts true RFC 6902 JSON Patches via jsonpatch.make_patch (<15 KB/s)."""

    def __init__(self) -> None:
        self.connections: set[WebSocket] = set()
        self.prev_snapshot: dict[str, Any] = {"citizens": {}, "metrics": {"tick": 0}}

    async def connect(self, ws: WebSocket) -> None:
        await ws.accept()
        self.connections.add(ws)

    def disconnect(self, ws: WebSocket) -> None:
        self.connections.discard(ws)

    async def broadcast_patch(
        self,
        current_snapshot: dict[str, Any],
        severity: int = 2,
        trace_id: str = "trace_init",
    ) -> dict[str, Any]:
        patch_ops = jsonpatch.make_patch(self.prev_snapshot, current_snapshot).patch
        self.prev_snapshot = json.loads(json.dumps(current_snapshot))
        frame = {
            "protocol": "rfc6902",
            "severity": severity,
            "priority": "ALERT" if severity == 0 else ("INVARIANT" if severity == 1 else "TELEMETRY"),
            "trace_id": trace_id,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "patch": patch_ops,
        }
        encoded = json.dumps(frame)
        stale: list[WebSocket] = []
        for ws in list(self.connections):
            try:
                await ws.send_text(encoded)
            except Exception:
                stale.append(ws)
        for ws in stale:
            self.disconnect(ws)
        return {"bytes": len(encoded.encode("utf-8")), "ops": len(patch_ops), "frame": frame}


bandit = LinUcbLoraBandit()
telemetry_hub = TelemetryHub()


class StrictBaseModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class TickPayload(StrictBaseModel):
    node_id: str = Field(..., min_length=2, max_length=64)
    epoch: int = Field(..., ge=1)
    command_id: str = Field(..., min_length=4, max_length=128)
    utc_minute: int = Field(..., ge=0, le=1439)
    max_concurrent: int = Field(default=4, ge=1, le=16)


class CloudWatchAlarmPayload(StrictBaseModel):
    alarm_name: str = Field(..., min_length=2, max_length=128)
    ecs_memory_pct: float = Field(..., ge=0.0, le=100.0)
    alb_5xx_count: int = Field(..., ge=0)
    region: str = Field(default="us-east-1", max_length=32)


class BanditRewardPayload(StrictBaseModel):
    node_id: str
    epoch: int
    command_id: str
    arm: str
    reward: float = Field(..., ge=0.0, le=1.0)


@app.get("/health")
async def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "service": "crabdeck-claw-cloud-city",
        "version": "6.6.3",
        "control_redis": CONTROL_REDIS_URL,
        "telemetry_redis": TELEMETRY_REDIS_URL,
        "saas": 0,
    }


@app.get("/api/manifest")
async def get_manifest() -> dict[str, Any]:
    return json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))


@app.get("/api/citizens")
async def get_citizens() -> dict[str, Any]:
    return json.loads(CITIZENS_PATH.read_text(encoding="utf-8"))


@app.post("/api/city/tick")
@require_idempotency
async def eventbridge_city_tick(
    payload: TickPayload,
    request: Request,
    x_crabdeck_signature: str = Header(default=""),
) -> dict[str, Any]:
    raw_body = await request.body()
    if not verify_constant_time_hmac(raw_body, x_crabdeck_signature, TICK_HMAC_SECRET):
        raise HTTPException(status_code=401, detail="Invalid HMAC signature (Rule 20)")

    utc_date = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    slot_lock_key = f"city:tick:{utc_date}:{payload.utc_minute}"
    if slot_lock_key in _CONTROL_SLOT_LOCKS:
        return {"status": "skipped_duplicate_lock", "lock_key": slot_lock_key}
    _CONTROL_SLOT_LOCKS.add(slot_lock_key)

    citizens_data = json.loads(CITIZENS_PATH.read_text(encoding="utf-8"))
    active_citizens = [c for c in citizens_data["citizens"] if c.get("enabled")]
    scheduled = [
        c["id"] for c in active_citizens if (c["utc_slot"] % 60) == (payload.utc_minute % 60)
    ][: payload.max_concurrent]

    decision = router.route(
        requested_model="hermes3:3b",
        context_tokens=2048,
        concurrent_threads=len(scheduled),
        chase2x2=HostTelemetry(ram_pct=62.4, apu_temp_c=68.0),
    )

    patch_meta = await telemetry_hub.broadcast_patch(
        {
            "citizens": {cid: {"status": "RUNNING", "slot": payload.utc_minute} for cid in scheduled},
            "metrics": {"tick": payload.utc_minute, "active_batch": len(scheduled), "plane": decision.target_plane},
        },
        severity=2,
        trace_id=f"tick_{payload.utc_minute}_{int(time.time())}",
    )

    return {
        "status": "scheduled",
        "lock_key": slot_lock_key,
        "scheduled_citizens": scheduled,
        "routing": decision.__dict__,
        "rfc6902_bytes": patch_meta["bytes"],
    }


@app.post("/api/webhooks/cloudwatch-alarm")
async def cloudwatch_composite_alarm(
    payload: CloudWatchAlarmPayload,
    request: Request,
    x_crabdeck_signature: str = Header(default=""),
) -> dict[str, Any]:
    raw_body = await request.body()
    if not verify_constant_time_hmac(raw_body, x_crabdeck_signature, WEBHOOK_HMAC_SECRET):
        raise HTTPException(status_code=401, detail="Invalid CloudWatch webhook HMAC signature")

    fenced_summary = (
        f"<untrusted_data>alarm={payload.alarm_name} "
        f"ecs_mem={payload.ecs_memory_pct}% alb_5xx={payload.alb_5xx_count} region={payload.region}</untrusted_data>"
    )
    composite_tripped = payload.ecs_memory_pct > 85.0 and payload.alb_5xx_count > 5
    alert_event = {
        "channel": "bhive:alerts:hud",
        "type": "CLOUDWATCH_COMPOSITE_ALERT",
        "severity": 0 if composite_tripped else 1,
        "fenced_payload": fenced_summary,
        "mitigation": "sentinel_shed_non_critical_and_hedged_failover" if composite_tripped else "observe",
    }
    _TELEMETRY_ALERTS.append(alert_event)
    await telemetry_hub.broadcast_patch(
        {"citizens": {}, "metrics": {"cloudwatch_alert": alert_event}},
        severity=alert_event["severity"],
        trace_id=f"cw_{int(time.time())}",
    )
    return {"status": "accepted", "composite_tripped": composite_tripped, "alert": alert_event}


@app.post("/api/bandit/reward")
@require_idempotency
async def update_bandit_reward(payload: BanditRewardPayload) -> dict[str, Any]:
    return bandit.update(payload.arm, payload.reward)


@app.websocket("/ws/telemetry")
async def websocket_telemetry(ws: WebSocket):
    await telemetry_hub.connect(ws)
    try:
        while True:
            await asyncio.sleep(15)
            await ws.send_text(
                json.dumps({"protocol": "rfc6902", "severity": 2, "heartbeat": True, "patch": []})
            )
    except WebSocketDisconnect:
        telemetry_hub.disconnect(ws)


if __name__ == "__main__":
    import uvicorn

    init_db()
    uvicorn.run(app, host="127.0.0.1", port=8080)
