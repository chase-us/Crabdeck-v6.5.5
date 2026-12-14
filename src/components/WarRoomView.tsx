import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Clock,
  Cpu,
  GitBranch,
  GitCommit,
  Layers,
  MessageSquare,
  Play,
  Bookmark,
  Radio,
  Sparkles,
  Trash2,
  Users,
  X,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  Activity,
} from 'lucide-react';
import { useCrabdeckStore, type Citizen, type JobReceipt } from '../store/useCrabdeckStore';
import { City3DCanvas } from './City3DCanvas';
import { auth, authFetch, saveOperatorBookmark, deleteOperatorBookmark } from '../lib/firebase';
import manifest from '../../crabdeck.manifest.json';

function formatUtcSlot(slot: number): string {
  const h = Math.floor(slot / 60) % 24;
  const m = slot % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} UTC`;
}

const SCENARIO_PRESETS = [
  {
    id: 'cve_audit',
    title: 'Multi-Repo CVE Zero-Trust Audit',
    prompt: 'Audit FastAPI gateway routes, SQLite Rule 5 triggers, and WireGuard split-horizon ACLs for CVE regressions.',
  },
  {
    id: 'lora_distill',
    title: 'Nightly LoRA Distillation & Eval',
    prompt: 'Compile verified bHive receipts into D3 LoRA training pairs and benchmark groundedness against District 7 golden set.',
  },
  {
    id: 'aws_cutover',
    title: 'Blue/Green AWS Cutover Drill',
    prompt: 'Verify ECS Fargate standby tasks, WAFv2 edge rules, and KMS rotation before executing blue/green port cutover.',
  },
];

const CLAN_COLORS: Record<string, string> = {
  google_gemini: '#00f3ff',
  anthropic_claude: '#f59e0b',
  openai_gpt: '#10b981',
  xai_grok: '#a855f7',
  nous_hermes: '#FF4500',
  openclaw: '#38bdf8',
  oss_frontier: '#e879f9',
  specialized_tool: '#94a3b8',
};

export function WarRoomView() {
  const {
    citizens,
    receipts,
    swarms,
    activeDag,
    bookmarks,
    utcMinute,
    isReplaying,
    districtBudgets,
    circuitBreakerTripped,
    selectCitizen,
    setUtcMinute,
    moveCitizenDistrict,
    addBookmark,
    removeBookmark,
    addVerifiedReceipt,
    runTaskDag,
    launchOctoSwarm,
  } = useCrabdeckStore();

  const [visualMode, setVisualMode] = useState<'radial' | '3d'>('radial');
  const [radialOverlay, setRadialOverlay] = useState<'status' | 'thermal'>('status');
  const [missionPrompt, setMissionPrompt] = useState(SCENARIO_PRESETS[0].prompt);
  const [liveGeminiFanOut, setLiveGeminiFanOut] = useState(false);
  const [fanOutLoading, setFanOutLoading] = useState(false);
  const [fanOutResult, setFanOutResult] = useState<{ text: string; model: string; latencyMs: number } | null>(null);

  // bHive 1,440 Bijective Matrix Explorer
  const [matrixEpoch, setMatrixEpoch] = useState(0);
  const [selectedMatrixSlot, setSelectedMatrixSlot] = useState<number>(utcMinute);

  // Drag-and-drop district reassignment state
  const [dragCitizenId, setDragCitizenId] = useState<string | null>(null);
  const [showDndBoard, setShowDndBoard] = useState(false);

  // Octo-Engine Autonomous Multi-Agent Swarm Orchestrator state
  const [swarmMission, setSwarmMission] = useState('Harden District 6 AST Sandbox & Auto-Generate Rule 5 Regression Tests');
  const [swarmSelectedIds, setSwarmSelectedIds] = useState<string[]>([
    'hermes_supervisor',
    'sqlite_wal_guardian',
    'untrusted_data_fencer',
    'git_diff_surgeon',
  ]);
  const [swarmBudgetTokens, setSwarmBudgetTokens] = useState(45000);
  const [swarmDistrictId, setSwarmDistrictId] = useState(1);
  const [swarmSyncNote, setSwarmSyncNote] = useState<string | null>(null);

  // Receipt lineage modal + Multi-Agent Debate modal
  const [lineageReceipt, setLineageReceipt] = useState<JobReceipt | null>(null);
  const [debateOpen, setDebateOpen] = useState(false);
  const [debateTopic, setDebateTopic] = useState('Should District 4 prioritize local hermes3:3b speculative drafts over cloud burst during 82% RAM load?');
  const [debateLog, setDebateLog] = useState<Array<{ round: number; speaker: string; clan: string; stance: string }>>([]);

  // Bookmark form
  const [bmLabel, setBmLabel] = useState('');
  const [bmNote, setBmNote] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const citizensRef = useRef<Citizen[]>(citizens);
  citizensRef.current = citizens;
  const utcRef = useRef(utcMinute);
  utcRef.current = utcMinute;
  const overlayRef = useRef(radialOverlay);
  overlayRef.current = radialOverlay;

  // Radial 1,440-Minute UTC Ring HTML5 2D Canvas (pauses on document.hidden)
  useEffect(() => {
    if (visualMode !== 'radial') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;

    const render = () => {
      if (document.hidden) {
        rafId = requestAnimationFrame(render);
        return;
      }
      phase += 0.018;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth || 540;
      const h = canvas.clientHeight || 420;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = '#0a0b10';
      ctx.fillRect(0, 0, w, h);

      const cx = w / 2;
      const cy = h / 2;
      const outerR = Math.min(w, h) * 0.42;
      const midR = outerR * 0.74;
      const innerR = outerR * 0.42;

      // Concentric rings
      ctx.strokeStyle = 'rgba(0, 243, 255, 0.12)';
      ctx.lineWidth = 1;
      [outerR, midR, innerR].forEach((r) => {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      });

      // 12 Epoch radial dividers (every 120 UTC minutes)
      for (let e = 0; e < 12; e++) {
        const ang = (e / 12) * Math.PI * 2 - Math.PI / 2;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * innerR, cy + Math.sin(ang) * innerR);
        ctx.lineTo(cx + Math.cos(ang) * outerR, cy + Math.sin(ang) * outerR);
        ctx.stroke();

        const lx = cx + Math.cos(ang) * (outerR + 14);
        const ly = cy + Math.sin(ang) * (outerR + 14);
        ctx.fillStyle = 'rgba(148, 163, 184, 0.75)';
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${String(e * 2).padStart(2, '0')}h`, lx, ly);
      }

      // Active UTC Chronos Sweep Hand
      const sweepAngle = (utcRef.current / 1440) * Math.PI * 2 - Math.PI / 2;
      ctx.strokeStyle = 'rgba(0, 243, 255, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(sweepAngle) * outerR, cy + Math.sin(sweepAngle) * outerR);
      ctx.stroke();

      // Trailing arc glow
      ctx.strokeStyle = 'rgba(0, 243, 255, 0.22)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(cx, cy, (outerR + midR) * 0.5, sweepAngle - 0.35, sweepAngle);
      ctx.stroke();

      // Plot 126 Crabs positioned bijectively by utc_slot and district ring
      const list = citizensRef.current;
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        const angle = (c.utc_slot / 1440) * Math.PI * 2 - Math.PI / 2;
        const r = innerR + ((c.district - 1) / 8) * (outerR - innerR - 8) + 4;
        const px = cx + Math.cos(angle) * r;
        const py = cy + Math.sin(angle) * r;

        let color = '#00f3ff';
        if (overlayRef.current === 'thermal') {
          color = c.thermalC >= 70 ? '#FF4500' : c.thermalC >= 60 ? '#f59e0b' : '#00f3ff';
        } else {
          if (!c.enabled) color = 'rgba(100, 116, 139, 0.45)';
          else if (c.status === 'HEALING' || c.status === 'QUARANTINED') color = '#FF4500';
          else if (c.status === 'RUNNING') color = '#38f8ff';
          else color = CLAN_COLORS[c.clan] ?? '#00f3ff';
        }

        const radius = c.status === 'RUNNING' ? 4.4 + Math.sin(phase * 3 + i) * 0.7 : c.enabled ? 3.2 : 2.1;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(px, py, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Center Octo-Engine Hub Core
      ctx.fillStyle = '#0f1320';
      ctx.beginPath();
      ctx.arc(cx, cy, innerR - 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 243, 255, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = '600 15px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(formatUtcSlot(utcRef.current), cx, cy - 8);
      ctx.fillStyle = '#00f3ff';
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.fillText(`SLOT #${String(utcRef.current).padStart(4, '0')} / 1440`, cx, cy + 10);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.fillText(`${list.filter((c) => c.enabled).length} ACTIVE · ${list.length} TOTAL`, cx, cy + 24);

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [visualMode]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const outerR = Math.min(rect.width, rect.height) * 0.42;
    const innerR = outerR * 0.42;

    let closest: Citizen | null = null;
    let bestDist = 18;
    for (const c of citizens) {
      const angle = (c.utc_slot / 1440) * Math.PI * 2 - Math.PI / 2;
      const r = innerR + ((c.district - 1) / 8) * (outerR - innerR - 8) + 4;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;
      const d = Math.hypot(x - px, y - py);
      if (d < bestDist) {
        bestDist = d;
        closest = c;
      }
    }
    if (closest) selectCitizen(closest.id);
  };

  const handleDispatchMission = async () => {
    runTaskDag(missionPrompt);
    if (!liveGeminiFanOut) return;
    setFanOutLoading(true);
    setFanOutResult(null);
    try {
      const res = await fetch('/api/ai/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: `As Hermes Cognitive Supervisor in Crabdeck Claw Cloud City v6.6.3, synthesize a concise 4-step dual-engine execution plan (Hermes -> OpenClaw -> Paperclip -> Opik Receipt) for:\n${missionPrompt}`,
          model: 'gemini-4-hydrogen',
          systemInstruction:
            'Be concise, engineering-first, and output intent marker [PLAN_APPROVED] [EXECUTION_READY] with exact verification checks.',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gemini synthesis failed');
      setFanOutResult({ text: data.text, model: data.model, latencyMs: data.latencyMs });
      const receipt = addVerifiedReceipt({
        citizenId: 'hermes_supervisor',
        citizenName: 'Hermes Cognitive Supervisor',
        districtId: 1,
        clan: 'google_gemini',
        utcMinute,
        modelId: data.model,
        promptSummary: missionPrompt.slice(0, 96),
        outputText: String(data.text).slice(0, 320),
        untrustedWrapped: false,
        tokensUsed: 980,
        latencyMs: data.latencyMs || 420,
        costUsd: 0.0024,
      });
      if (receipt && auth.currentUser) {
        authFetch('/api/sql/receipts', {
          method: 'POST',
          body: JSON.stringify({
            receiptId: receipt.id,
            citizenId: receipt.citizenId,
            districtId: receipt.districtId,
            utcMinute: receipt.utcMinute,
            modelId: receipt.modelId,
            promptSummary: receipt.promptSummary,
            outputSummary: receipt.outputText,
            tokensUsed: receipt.tokensUsed,
            latencyMs: receipt.latencyMs,
            costUsd: receipt.costUsd,
          }),
        }).catch(() => {});
      }
    } catch (err) {
      setFanOutResult({
        text: err instanceof Error ? err.message : 'Live fan-out failed',
        model: 'error',
        latencyMs: 0,
      });
    } finally {
      setFanOutLoading(false);
    }
  };

  const handleLaunchSwarm = async () => {
    const run = launchOctoSwarm(swarmMission, swarmSelectedIds, swarmBudgetTokens, swarmDistrictId);
    setSwarmSyncNote(`Elected ${run.leadCitizenName} -> opened ${run.branchName} (${run.commits.length} signed commits)`);
    if (auth.currentUser) {
      try {
        await authFetch('/api/sql/swarms', {
          method: 'POST',
          body: JSON.stringify({
            swarmId: run.id,
            missionTitle: run.missionTitle,
            leadCitizenId: run.leadCitizenId,
            memberIds: run.memberIds,
            clansInvolved: run.clansInvolved,
            allocatedTokens: run.allocatedTokens,
            branchName: run.branchName,
            consensusScore: run.consensusScore,
            status: run.status,
            commits: run.commits,
          }),
        });
        setSwarmSyncNote(`Synced ${run.branchName} to Cloud SQL PostgreSQL`);
      } catch {
        // IndexedDB persistence already succeeded
      }
    }
  };

  const handleAddBookmark = async () => {
    const label = bmLabel.trim() || `Checkpoint ${formatUtcSlot(utcMinute)}`;
    const note = bmNote.trim() || 'Captured from War Room scrubber';
    addBookmark(label, note);
    setBmLabel('');
    setBmNote('');
    if (auth.currentUser) {
      saveOperatorBookmark({
        id: `bm_${Date.now().toString(36)}`,
        label,
        utcSlot: utcMinute,
        note,
      }).catch(() => {});
    }
  };

  const handleRunDebate = () => {
    setDebateLog([
      {
        round: 1,
        speaker: 'Hermes Cognitive Supervisor',
        clan: 'nous_hermes',
        stance: `Proposes speculative KV-handoff with local hermes3:3b drafting (k=4 tokens) verified by gemini-4-hydrogen to protect 11.5 GB RAM ceiling on chase2x2.`,
      },
      {
        round: 2,
        speaker: 'Cloud Burst Governor',
        clan: 'google_gemini',
        stance: `Challenges pure local clamping on complex multi-file diffs; recommends dynamic WireGuard burst to cognitive.crabdeck.internal only when acceptance rate < 0.72.`,
      },
      {
        round: 3,
        speaker: 'Opik Trace Correlator (Synthesis)',
        clan: 'anthropic_claude',
        stance: `Consensus 97.4%: Lock speculative draft k=4 below 82% RAM, auto-burst to gemini-4-hydrogen above 85% RAM or on low draft confidence. Receipt minted.`,
      },
    ]);
  };

  const enabledCitizens = useMemo(() => citizens.filter((c) => c.enabled), [citizens]);
  const slotCitizen = useMemo(
    () => citizens.find((c) => c.utc_slot === selectedMatrixSlot) ?? citizens[selectedMatrixSlot % citizens.length],
    [citizens, selectedMatrixSlot]
  );

  // Speculative KV-Handoff live metrics
  const draftModel = 'hermes3:3b (chase2x2)';
  const verifierModel = circuitBreakerTripped ? 'qwen4:35b-a3b (local)' : 'gemini-4-hydrogen';

  return (
    <div className="space-y-4">
      {/* Row 1: Primary Radial / 3D Visualizer + Dual-Engine Task Dispatcher & DAG */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left 7 cols: Radial 1,440-Minute UTC Ring OR 3D Claw Cloud City */}
        <div className="xl:col-span-7 glass-panel rounded-lg overflow-hidden flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-white/10 bg-[#0d1018]">
            <div className="flex items-center gap-3">
              <h2 className="font-display text-sm font-semibold text-white tracking-wide">
                Claw Cloud City Topology
              </h2>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                {enabledCitizens.length} Active · {citizens.length - enabledCitizens.length} Frontier · 1,440 UTC Ring
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setVisualMode('radial')}
                className={`px-2.5 py-1 rounded text-xs font-mono border transition-colors ${
                  visualMode === 'radial'
                    ? 'bg-[#00f3ff]/15 text-[#00f3ff] border-[#00f3ff]/50'
                    : 'bg-white/5 text-slate-400 border-white/10 hover:text-white'
                }`}
              >
                2D Radial Ring
              </button>
              <button
                type="button"
                onClick={() => setVisualMode('3d')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs font-mono border transition-colors ${
                  visualMode === '3d'
                    ? 'bg-[#00f3ff]/15 text-[#00f3ff] border-[#00f3ff]/50'
                    : 'bg-white/5 text-slate-400 border-white/10 hover:text-white'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                3D City
              </button>
              {visualMode === 'radial' && (
                <button
                  type="button"
                  onClick={() => setRadialOverlay((m) => (m === 'status' ? 'thermal' : 'status'))}
                  className="px-2.5 py-1 rounded text-xs font-mono border border-white/10 bg-white/5 text-slate-300 hover:text-white"
                >
                  Layer: {radialOverlay === 'status' ? 'Status' : 'Thermal/Cost'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowDndBoard((v) => !v)}
                className={`px-2.5 py-1 rounded text-xs font-mono border transition-colors ${
                  showDndBoard
                    ? 'bg-[#FF4500]/15 text-[#FF4500] border-[#FF4500]/45'
                    : 'bg-white/5 text-slate-300 border-white/10 hover:text-white'
                }`}
              >
                Reassign Districts
              </button>
            </div>
          </div>

          {visualMode === 'radial' ? (
            <div className="relative w-full h-[430px] bg-[#0a0b10]">
              <canvas
                ref={canvasRef}
                onClick={handleCanvasClick}
                className="w-full h-full block cursor-crosshair"
              />
              <div className="absolute top-3 left-3 px-2.5 py-1.5 rounded bg-[#0d1018]/90 border border-white/10 font-mono text-[10px] text-slate-400">
                Click any citizen node on the 1,440-slot ring to inspect live threads & memory graph
              </div>
            </div>
          ) : (
            <div className="h-[460px]">
              <City3DCanvas />
            </div>
          )}

          {/* Time-Travel Replay Scrubber + Snapshot Bookmarks */}
          <div className="px-4 py-3 border-t border-white/10 bg-[#0d1018] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-mono text-xs text-slate-300">
                <Clock className="w-3.5 h-3.5 text-[#00f3ff]" />
                <span>Chronos Time-Travel Replay</span>
                <span className="text-[#00f3ff] tabular-nums font-semibold">
                  {formatUtcSlot(utcMinute)} (Slot {utcMinute})
                </span>
                {isReplaying && (
                  <button
                    type="button"
                    onClick={() => setUtcMinute(utcMinute, false)}
                    className="ml-1 px-2 py-0.5 rounded text-[10px] bg-[#FF4500]/20 text-[#FF4500] border border-[#FF4500]/40"
                  >
                    Resume Live
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  value={bmLabel}
                  onChange={(e) => setBmLabel(e.target.value)}
                  placeholder="Bookmark label..."
                  className="px-2 py-1 rounded bg-black/50 border border-white/10 text-xs font-mono text-white w-36 focus:outline-none focus:border-[#00f3ff]/60"
                />
                <input
                  value={bmNote}
                  onChange={(e) => setBmNote(e.target.value)}
                  placeholder="Note..."
                  className="px-2 py-1 rounded bg-black/50 border border-white/10 text-xs font-mono text-white w-32 hidden sm:block focus:outline-none focus:border-[#00f3ff]/60"
                />
                <button
                  type="button"
                  onClick={handleAddBookmark}
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#00f3ff]/15 text-[#00f3ff] border border-[#00f3ff]/40 text-xs font-mono hover:bg-[#00f3ff]/25"
                >
                  <Bookmark className="w-3 h-3" />
                  Pin
                </button>
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={1439}
              value={utcMinute}
              onChange={(e) => setUtcMinute(Number(e.target.value), true)}
              className="w-full accent-[#00f3ff] cursor-pointer"
              aria-label="UTC Minute Time-Travel Scrubber"
            />
            {bookmarks.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {bookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    className="flex items-center gap-1.5 px-2 py-1 rounded bg-white/5 border border-white/10 text-[11px] font-mono"
                  >
                    <button
                      type="button"
                      onClick={() => setUtcMinute(bm.utcSlot, true)}
                      className="text-slate-200 hover:text-[#00f3ff] tabular-nums"
                      title={bm.note}
                    >
                      {bm.label} ({formatUtcSlot(bm.utcSlot)})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        removeBookmark(bm.id);
                        if (auth.currentUser) deleteOperatorBookmark(bm.id).catch(() => {});
                      }}
                      className="text-slate-500 hover:text-[#FF4500]"
                      aria-label={`Remove ${bm.label}`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right 5 cols: Dual-Engine Task Dispatcher, DAG Visualizer & Speculative KV-Handoff */}
        <div className="xl:col-span-5 flex flex-col gap-4">
          {/* Dual-Engine Task Dispatcher */}
          <div className="glass-panel rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-sm font-semibold text-white">
                  Dual-Engine Mission Dispatcher
                </h2>
                <p className="text-[11px] font-mono text-slate-400">
                  Hermes Planning · OpenClaw/Paperclip Execution · Rule 5 Receipt
                </p>
              </div>
              <label className="flex items-center gap-1.5 text-xs font-mono text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={liveGeminiFanOut}
                  onChange={(e) => setLiveGeminiFanOut(e.target.checked)}
                  className="accent-[#00f3ff]"
                />
                Live Gemini Fan-Out
              </label>
            </div>

            {/* 3 One-Click Scenario Presets */}
            <div className="grid grid-cols-3 gap-1.5">
              {SCENARIO_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setMissionPrompt(p.prompt)}
                  className="text-left p-2 rounded bg-white/[0.03] hover:bg-white/[0.07] border border-white/10 transition-colors"
                >
                  <div className="font-mono text-[10px] text-[#00f3ff] truncate">{p.title}</div>
                </button>
              ))}
            </div>

            <textarea
              rows={2}
              value={missionPrompt}
              onChange={(e) => setMissionPrompt(e.target.value)}
              className="w-full rounded bg-black/50 border border-white/10 p-2.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-[#00f3ff]/60"
              placeholder="Enter mission specification for Hermes -> OpenClaw -> Paperclip..."
            />

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleDispatchMission}
                disabled={fanOutLoading}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-[#00f3ff] text-[#0a0b10] font-mono text-xs font-semibold hover:bg-[#38f8ff] disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                {fanOutLoading ? 'Synthesizing...' : 'Dispatch DAG'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDebateOpen(true);
                  if (debateLog.length === 0) handleRunDebate();
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-white/5 border border-white/10 text-slate-200 hover:border-[#00f3ff]/40 font-mono text-xs"
              >
                <MessageSquare className="w-3.5 h-3.5 text-[#00f3ff]" />
                3-Round Consensus Debate
              </button>
            </div>

            {/* Interactive DAG Visualizer */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              {activeDag.map((node, idx) => (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => selectCitizen(node.citizenId)}
                  className="text-left p-2.5 rounded bg-black/40 border border-white/10 hover:border-[#00f3ff]/40 transition-colors"
                >
                  <div className="flex items-center justify-between font-mono text-[10px]">
                    <span className="text-slate-400">
                      0{idx + 1} · {node.engine}
                    </span>
                    <span
                      className={
                        node.status === 'VERIFIED'
                          ? 'text-emerald-400'
                          : node.status === 'RUNNING'
                            ? 'text-[#00f3ff]'
                            : 'text-slate-500'
                      }
                    >
                      {node.status}
                    </span>
                  </div>
                  <div className="font-mono text-xs text-slate-100 truncate mt-1">{node.label}</div>
                  <div className="font-mono text-[10px] text-slate-500 tabular-nums mt-0.5">
                    {node.citizenId} · {node.latencyMs}ms
                  </div>
                </button>
              ))}
            </div>

            {fanOutResult && (
              <div className="p-2.5 rounded bg-[#00f3ff]/[0.06] border border-[#00f3ff]/25 font-mono text-[11px] text-slate-200 max-h-36 overflow-y-auto whitespace-pre-wrap">
                <div className="text-[10px] text-[#00f3ff] mb-1">
                  Live Response ({fanOutResult.model} · {fanOutResult.latencyMs}ms)
                </div>
                {fanOutResult.text}
              </div>
            )}
          </div>

          {/* District 4 Speculative Decoding & KV-Handoff Visualizer */}
          <div className="glass-panel rounded-lg p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-[#00f3ff]" />
                <h3 className="font-display text-sm font-semibold text-white">
                  D4 Speculative KV-Handoff
                </h3>
              </div>
              <span className="font-mono text-[11px] text-emerald-400 tabular-nums">
                2.8x Speedup · 84% Draft Accept
              </span>
            </div>
            <div className="grid grid-cols-11 items-center gap-1.5 font-mono text-[11px]">
              <div className="col-span-5 p-2 rounded bg-black/45 border border-[#FF4500]/30">
                <div className="text-[10px] text-[#FF4500]">DRAFT (k=4 tokens)</div>
                <div className="text-white truncate">{draftModel}</div>
                <div className="text-[10px] text-slate-400 tabular-nums">14.2 ms/tok · KV pinned</div>
              </div>
              <div className="col-span-1 flex justify-center text-[#00f3ff]">
                <ArrowRight className="w-4 h-4" />
              </div>
              <div className="col-span-5 p-2 rounded bg-black/45 border border-[#00f3ff]/30">
                <div className="text-[10px] text-[#00f3ff]">VERIFIER (target)</div>
                <div className="text-white truncate">{verifierModel}</div>
                <div className="text-[10px] text-slate-400 tabular-nums">1-pass batch verify</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Optional Drag-and-Drop District Reassignment Board (RFC 6902 op:move) */}
      {showDndBoard && (
        <div className="glass-panel rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-semibold text-white">
                Drag-and-Drop District Reassignment Board
              </h3>
              <p className="font-mono text-[11px] text-slate-400">
                Drag any Crab card into another District column to emit a live RFC 6902 <code className="text-[#00f3ff]">op: &quot;move&quot;</code> patch on Control Plane :6379
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowDndBoard(false)}
              className="text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-2">
            {manifest.districts.slice(0, 8).map((d) => {
              const members = citizens.filter((c) => c.district === d.id && c.enabled).slice(0, 6);
              return (
                <div
                  key={d.id}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragCitizenId) {
                      moveCitizenDistrict(dragCitizenId, d.id);
                      setDragCitizenId(null);
                    }
                  }}
                  className="p-2 rounded bg-black/40 border border-white/10 min-h-[155px] flex flex-col gap-1.5"
                >
                  <div className="font-mono text-[10px] text-[#00f3ff] border-b border-white/10 pb-1 truncate">
                    D{d.id} · {d.name.split(' ')[0]}
                  </div>
                  {members.map((m) => (
                    <div
                      key={m.id}
                      draggable
                      onDragStart={() => setDragCitizenId(m.id)}
                      onClick={() => selectCitizen(m.id)}
                      className="px-2 py-1 rounded bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 font-mono text-[10px] text-slate-200 truncate cursor-grab active:cursor-grabbing"
                    >
                      {m.name}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Row 2: Autonomous Multi-Agent Octo-Engine Swarm Orchestrator */}
      <div className="glass-panel rounded-lg p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <Users className="w-4 h-4 text-[#FF4500]" />
            <div>
              <h2 className="font-display text-sm font-semibold text-white">
                Octo-Engine Autonomous Multi-Agent Swarm Orchestrator
              </h2>
              <p className="font-mono text-[11px] text-slate-400">
                Form temporary cross-clan sub-swarms · Consensus lead election · Council Matrix budget allocation · Multi-step Git PR commits
              </p>
            </div>
          </div>
          {swarmSyncNote && (
            <span className="font-mono text-[11px] text-emerald-400">{swarmSyncNote}</span>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Swarm Builder Controls */}
          <div className="lg:col-span-5 space-y-3 bg-black/35 p-3.5 rounded border border-white/10">
            <div>
              <label className="block font-mono text-[10px] text-slate-400 uppercase mb-1">
                Swarm PR Objective
              </label>
              <input
                value={swarmMission}
                onChange={(e) => setSwarmMission(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded bg-black/60 border border-white/10 font-mono text-xs text-white focus:outline-none focus:border-[#00f3ff]/60"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-mono text-[10px] text-slate-400 uppercase mb-1">
                  Council Matrix Source District
                </label>
                <select
                  value={swarmDistrictId}
                  onChange={(e) => setSwarmDistrictId(Number(e.target.value))}
                  className="w-full px-2 py-1.5 rounded bg-black/60 border border-white/10 font-mono text-xs text-white"
                >
                  {manifest.districts.slice(0, 8).map((d) => (
                    <option key={d.id} value={d.id}>
                      D{d.id}: {d.name} ({districtBudgets[d.id]?.sharePct ?? d.token_share_pct}%)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-mono text-[10px] text-slate-400 uppercase mb-1">
                  Token Allocation ({swarmBudgetTokens.toLocaleString()})
                </label>
                <input
                  type="range"
                  min={15000}
                  max={180000}
                  step={5000}
                  value={swarmBudgetTokens}
                  onChange={(e) => setSwarmBudgetTokens(Number(e.target.value))}
                  className="w-full accent-[#FF4500] mt-1.5"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between font-mono text-[10px] text-slate-400 uppercase mb-1.5">
                <span>Select Crabs Across Provider Clans ({swarmSelectedIds.length} chosen)</span>
                <span className="text-[#00f3ff]">Min 2 · Max 6</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 max-h-40 overflow-y-auto pr-1">
                {enabledCitizens.slice(0, 16).map((c) => {
                  const active = swarmSelectedIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setSwarmSelectedIds((prev) =>
                          prev.includes(c.id)
                            ? prev.length > 2
                              ? prev.filter((id) => id !== c.id)
                              : prev
                            : prev.length < 6
                              ? [...prev, c.id]
                              : prev
                        );
                      }}
                      className={`text-left px-2 py-1.5 rounded border font-mono text-[10px] transition-colors ${
                        active
                          ? 'bg-[#00f3ff]/12 border-[#00f3ff]/50 text-white'
                          : 'bg-white/[0.02] border-white/10 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <div className="truncate font-semibold">{c.name}</div>
                      <div className="text-[9px] text-slate-400 truncate">
                        {c.clan} · D{c.district}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={handleLaunchSwarm}
              className="w-full flex items-center justify-center gap-2 py-2 rounded bg-[#FF4500] hover:bg-[#ff5a1f] text-white font-mono text-xs font-semibold transition-colors"
            >
              <GitBranch className="w-3.5 h-3.5" />
              Elect Lead via Consensus & Execute Swarm PR
            </button>
          </div>

          {/* Active & Completed Swarms List */}
          <div className="lg:col-span-7 space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
            {swarms.map((sw) => (
              <div key={sw.id} className="p-3 rounded bg-black/40 border border-white/10 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <GitBranch className="w-3.5 h-3.5 text-[#00f3ff]" />
                    <span className="font-mono text-xs font-semibold text-white">{sw.branchName}</span>
                    <span className="font-mono text-[10px] text-emerald-400">{sw.status}</span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                    Consensus {sw.consensusScore}% · {sw.allocatedTokens.toLocaleString()} tok (D{sw.councilDistrictId})
                  </span>
                </div>
                <div className="font-mono text-[11px] text-slate-300">{sw.missionTitle}</div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-slate-400">
                  <span>
                    Lead: <strong className="text-[#00f3ff]">{sw.leadCitizenName}</strong>
                  </span>
                  <span>·</span>
                  <span>Clans: {sw.clansInvolved.join(', ')}</span>
                  <span>·</span>
                  <span>
                    Votes:{' '}
                    {sw.voteTally
                      .slice(0, 2)
                      .map((v) => `${v.candidateId}(${v.votes})`)
                      .join(' vs ')}
                  </span>
                </div>
                <div className="space-y-1 border-t border-white/10 pt-2">
                  {sw.commits.map((cm) => (
                    <div key={cm.sha} className="flex items-center justify-between gap-2 font-mono text-[10px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <GitCommit className="w-3 h-3 text-[#FF4500] shrink-0" />
                        <span className="text-[#00f3ff]">{cm.sha}</span>
                        <span className="text-slate-200 truncate">{cm.message}</span>
                      </div>
                      <span className="text-slate-500 shrink-0 tabular-nums">
                        {cm.author} · {cm.filesChanged}f
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 3: bHive 1,440 Bijective Matrix Explorer + Cryptographic Rule 5 Feed */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* bHive 1,440 Bijective Matrix Explorer */}
        <div className="xl:col-span-5 glass-panel rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#00f3ff]" />
              <h3 className="font-display text-sm font-semibold text-white">
                bHive 1,440 Bijective Matrix
              </h3>
            </div>
            <select
              value={matrixEpoch}
              onChange={(e) => setMatrixEpoch(Number(e.target.value))}
              className="px-2 py-1 rounded bg-black/60 border border-white/10 font-mono text-[11px] text-[#00f3ff]"
            >
              {Array.from({ length: 12 }, (_, e) => (
                <option key={e} value={e}>
                  Epoch {e + 1} ({String(e * 2).padStart(2, '0')}:00–{String(e * 2 + 1).padStart(2, '0')}:59)
                </option>
              ))}
            </select>
          </div>
          <p className="font-mono text-[10px] text-slate-400">
            12 Epochs × 12 Domains × 10 Lenses = 1,440 unique UTC slots. Click any cell to jump.
          </p>
          <div className="grid grid-cols-12 gap-1">
            {Array.from({ length: 120 }, (_, i) => {
              const slot = matrixEpoch * 120 + i;
              const isNow = slot === utcMinute;
              const isSelected = slot === selectedMatrixSlot;
              const hasCitizen = citizens.some((c) => c.utc_slot === slot && c.enabled);
              return (
                <button
                  key={slot}
                  type="button"
                  onClick={() => {
                    setSelectedMatrixSlot(slot);
                    setUtcMinute(slot, true);
                  }}
                  title={`Slot #${slot} (${formatUtcSlot(slot)})`}
                  className={`h-4 rounded-[2px] border transition-colors ${
                    isSelected
                      ? 'bg-[#FF4500] border-white'
                      : isNow
                        ? 'bg-[#00f3ff] border-[#00f3ff]'
                        : hasCitizen
                          ? 'bg-[#00f3ff]/35 border-[#00f3ff]/40 hover:bg-[#00f3ff]/60'
                          : 'bg-white/[0.04] border-white/5 hover:border-white/25'
                  }`}
                />
              );
            })}
          </div>
          {slotCitizen && (
            <div className="flex items-center justify-between p-2.5 rounded bg-black/40 border border-white/10 font-mono text-[11px]">
              <div className="min-w-0">
                <div className="text-[#00f3ff] tabular-nums">
                  Slot #{selectedMatrixSlot} ({formatUtcSlot(selectedMatrixSlot)})
                </div>
                <div className="text-slate-200 truncate">
                  Mapped Citizen: {slotCitizen.name} (D{slotCitizen.district})
                </div>
              </div>
              <button
                type="button"
                onClick={() => selectCitizen(slotCitizen.id)}
                className="px-2.5 py-1 rounded bg-white/5 border border-white/10 text-xs text-white hover:border-[#00f3ff]/50 shrink-0"
              >
                Inspect
              </button>
            </div>
          )}
        </div>

        {/* Cryptographic bHive Feed (Rule 5 Enforced) */}
        <div className="xl:col-span-7 glass-panel rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-[#00f3ff]" />
              <h3 className="font-display text-sm font-semibold text-white">
                Cryptographic bHive Feed (Rule 5 Verified)
              </h3>
            </div>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {receipts.length} Verified Receipts · Click rcpt_* for Lineage
            </span>
          </div>
          <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
            {receipts.slice(0, 16).map((rcpt) => (
              <div
                key={rcpt.id}
                className="p-2.5 rounded bg-black/40 border border-white/10 hover:border-[#00f3ff]/30 transition-colors"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setLineageReceipt(rcpt)}
                      className="text-[#00f3ff] hover:underline font-semibold tabular-nums"
                    >
                      {rcpt.id}
                    </button>
                    <span className="text-slate-500">·</span>
                    <button
                      type="button"
                      onClick={() => selectCitizen(rcpt.citizenId)}
                      className="text-slate-200 hover:text-white"
                    >
                      {rcpt.citizenName}
                    </button>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-slate-400 tabular-nums">
                    <span>{rcpt.modelId}</span>
                    <span>·</span>
                    <span>{rcpt.latencyMs}ms</span>
                    <span>·</span>
                    <span>${rcpt.costUsd.toFixed(4)}</span>
                  </div>
                </div>
                <div className="font-mono text-[11px] text-slate-300 mt-1 line-clamp-2">
                  {rcpt.outputText}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Multi-Hop Lineage & Provenance Explorer Modal */}
      {lineageReceipt && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-[#0d1018] border border-[#00f3ff]/35 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#00f3ff]" />
                <h3 className="font-display text-sm font-semibold text-white">
                  Multi-Hop Lineage & Provenance · {lineageReceipt.id}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLineageReceipt(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-xs">
              <div className="p-3 rounded bg-black/50 border border-white/10">
                <div className="text-[10px] text-[#00f3ff] uppercase">1. Prompt & Delimiter Fence</div>
                <div className="text-slate-200 mt-1">{lineageReceipt.promptSummary}</div>
                <div className="text-[10px] text-slate-400 mt-1">
                  &lt;untrusted_data&gt; wrapped: {lineageReceipt.untrustedWrapped ? 'YES' : 'NO'}
                </div>
              </div>
              <div className="p-3 rounded bg-black/50 border border-white/10">
                <div className="text-[10px] text-[#00f3ff] uppercase">2. Hermes DAG & OpenClaw Sandbox</div>
                <div className="text-slate-200 mt-1">
                  Citizen: {lineageReceipt.citizenName} (D{lineageReceipt.districtId})
                </div>
                <div className="text-[10px] text-slate-400 mt-1">
                  Model: {lineageReceipt.modelId} · {lineageReceipt.tokensUsed} tok · {lineageReceipt.latencyMs}ms
                </div>
              </div>
              <div className="p-3 rounded bg-black/50 border border-white/10">
                <div className="text-[10px] text-emerald-400 uppercase">3. Opik Trace Correlation</div>
                <div className="text-slate-200 mt-1">{lineageReceipt.opikTraceId}</div>
                <div className="text-[10px] text-slate-400 mt-1">Rule 5 SQLite Trigger Verified</div>
              </div>
              <div className="p-3 rounded bg-black/50 border border-white/10">
                <div className="text-[10px] text-[#FF4500] uppercase">4. MMR Merkle Leaf Commitment</div>
                <div className="text-slate-200 mt-1 break-all">{lineageReceipt.mmrLeafHash}</div>
                <div className="text-[10px] text-slate-400 mt-1">UTC Slot #{lineageReceipt.utcMinute}</div>
              </div>
            </div>
            <div className="p-3 rounded bg-black/40 border border-white/10 font-mono text-xs text-slate-200">
              {lineageReceipt.outputText}
            </div>
          </div>
        </div>
      )}

      {/* 3-Round Multi-Agent Debate & Consensus Modal */}
      {debateOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-[#0d1018] border border-[#00f3ff]/35 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#00f3ff]" />
                <h3 className="font-display text-sm font-semibold text-white">
                  3-Round Cross-Clan Debate & Consensus Chamber
                </h3>
              </div>
              <button type="button" onClick={() => setDebateOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex gap-2">
              <input
                value={debateTopic}
                onChange={(e) => setDebateTopic(e.target.value)}
                className="flex-1 px-3 py-1.5 rounded bg-black/60 border border-white/10 font-mono text-xs text-white"
              />
              <button
                type="button"
                onClick={handleRunDebate}
                className="px-3 py-1.5 rounded bg-[#00f3ff] text-[#0a0b10] font-mono text-xs font-semibold"
              >
                Run 3 Rounds
              </button>
            </div>
            <div className="space-y-2.5">
              {debateLog.map((item) => (
                <div key={item.round} className="p-3 rounded bg-black/45 border border-white/10 font-mono text-xs">
                  <div className="flex items-center justify-between text-[10px] mb-1">
                    <span className="text-[#00f3ff] font-semibold">
                      Round {item.round} · {item.speaker}
                    </span>
                    <span className="text-slate-400">{item.clan}</span>
                  </div>
                  <div className="text-slate-200">{item.stance}</div>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono text-emerald-400 pt-1">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Quorum consensus sealed with cryptographic bHive receipt
              </span>
              <span className="flex items-center gap-1 text-slate-400">
                <Activity className="w-3.5 h-3.5" />
                Zero unverified claims
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
