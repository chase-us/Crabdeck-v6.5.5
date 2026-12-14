"""
Crabdeck Claw Cloud City v6.6.3 — WireGuard Split-Horizon Hybrid Router
Copyright (c) 2026 Christopher Clark, Fast Chase LLC
License: MIT OR Apache-2.0
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Literal


@dataclass(frozen=True)
class HostTelemetry:
    ram_pct: float
    apu_temp_c: float
    queue_depth: int = 0
    wireguard_up: bool = True


@dataclass(frozen=True)
class RoutingDecision:
    target_plane: Literal["local_chase2x2", "aws_ecs_burst"]
    endpoint: str
    model_id: str
    reason: str
    estimated_latency_ms: int


LOCAL_3B_LORA_MODELS = {
    "hermes3:3b",
    "crabdeck-sec:3b",
    "crabdeck-tsx:3b",
}

BLOCKED_MODELS = {
    "gemini-4-argon",
    "gemini-1.5-flash",
    "gemini-1.5-pro",
    "gemini-2.0-flash",
}


class WireGuardSplitHorizonRouter:
    """Routes low-latency 3B LoRA tasks to local chase2x2 (10.47.3.1) while
    bursting heavy 1,440-thread Arena fan-outs and 1M-context synthesis to
    AWS ECS via split-horizon DNS (cognitive.crabdeck.internal).
    """

    def __init__(
        self,
        local_primary_url: str = "http://10.47.3.1:11434",
        local_speculative_url: str = "http://10.47.3.1:11435",
        aws_internal_dns: str = "https://cognitive.crabdeck.internal",
        ram_clamp_pct: float = 85.0,
        thermal_clamp_c: float = 83.0,
    ) -> None:
        self.local_primary_url = local_primary_url
        self.local_speculative_url = local_speculative_url
        self.aws_internal_dns = aws_internal_dns
        self.ram_clamp_pct = ram_clamp_pct
        self.thermal_clamp_c = thermal_clamp_c

    def route(
        self,
        requested_model: str,
        context_tokens: int,
        concurrent_threads: int,
        chase2x2: HostTelemetry,
        speculative: bool = False,
    ) -> RoutingDecision:
        if requested_model in BLOCKED_MODELS:
            raise ValueError(f"Blocked model rejected by manifest policy: {requested_model}")

        heavy_workload = (
            concurrent_threads >= 64
            or context_tokens > 4096
            or requested_model in {"qwen4:35b-a3b", "gemini-4-hydrogen", "gemini-4-neon", "gemini-4-carbon"}
        )

        local_healthy = (
            chase2x2.wireguard_up
            and chase2x2.ram_pct < self.ram_clamp_pct
            and chase2x2.apu_temp_c < self.thermal_clamp_c
        )

        if requested_model in LOCAL_3B_LORA_MODELS and not heavy_workload and local_healthy:
            endpoint = self.local_speculative_url if speculative else self.local_primary_url
            return RoutingDecision(
                target_plane="local_chase2x2",
                endpoint=endpoint,
                model_id=requested_model,
                reason=(
                    f"chase2x2 healthy (RAM {chase2x2.ram_pct:.1f}% < {self.ram_clamp_pct}%, "
                    f"APU {chase2x2.apu_temp_c:.1f}C < {self.thermal_clamp_c}C)"
                ),
                estimated_latency_ms=138 if speculative else 155,
            )

        burst_reason = (
            "1440-thread Arena / 1M-context burst"
            if heavy_workload
            else (
                f"chase2x2 clamped (RAM {chase2x2.ram_pct:.1f}% / APU {chase2x2.apu_temp_c:.1f}C / "
                f"WG={'up' if chase2x2.wireguard_up else 'down'})"
            )
        )
        burst_model = (
            "qwen4:35b-a3b"
            if context_tokens > 32768
            else ("gemini-4-hydrogen" if requested_model in LOCAL_3B_LORA_MODELS else requested_model)
        )
        return RoutingDecision(
            target_plane="aws_ecs_burst",
            endpoint=self.aws_internal_dns,
            model_id=burst_model,
            reason=burst_reason,
            estimated_latency_ms=340,
        )
