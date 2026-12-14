import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bot,
  Command,
  Download,
  Flame,
  LogIn,
  LogOut,
  Plus,
  Radio,
  ShieldAlert,
  Smartphone,
  Upload,
  Volume2,
  VolumeX,
  Wifi,
  Zap,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  initRxTelemetryBridge,
  rawTelemetryBus$,
  useCrabdeckStore,
} from './store/useCrabdeckStore';
import {
  initFirebaseAuth,
  logOutGoogle,
  signInWithGoogleWorkspace,
  testFirestoreConnection,
} from './lib/firebase';
import { WarRoomView } from './components/WarRoomView';
import { ChaosSecurityView } from './components/ChaosSecurityView';
import { ForgeQuorumView } from './components/ForgeQuorumView';
import { AnalyticsAwsView } from './components/AnalyticsAwsView';
import { AiWorkspaceStudioView } from './components/AiWorkspaceStudioView';
import { OverlaysAndConsole } from './components/OverlaysAndConsole';
import manifest from '../crabdeck.manifest.json';

type MainTab = 'war_room' | 'chaos_redteam' | 'forge_quorum' | 'analytics_aws' | 'ai_workspace';

export default function App() {
  const {
    wsLiveBridge,
    wsStatus,
    tokenBudgetUsd,
    currentSpendUsd,
    circuitBreakerTripped,
    localTrafficPct,
    patchBandwidthKbps,
    meshNodes,
    audioEnabled,
    redteamRunning,
    redteamRobustness,
    citizens,
    customEndpoints,
    districtBudgets,
    setTokenBudgetUsd,
    toggleAudio,
    toggleWsLiveBridge,
    setWsStatus,
    emitTickSimulation,
    triggerChaosFault,
    runRedteamProbe,
  } = useCrabdeckStore();

  const [activeTab, setActiveTab] = useState<MainTab>('war_room');
  const [commandOpen, setCommandOpen] = useState(false);
  const [endpointModalOpen, setEndpointModalOpen] = useState(false);
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [workspaceToken, setWorkspaceToken] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);

  const importRef = useRef<HTMLInputElement | null>(null);

  // Initialize RxJS clamping bus, Firebase Auth listener & Firestore connection check
  useEffect(() => {
    initRxTelemetryBridge();
    testFirestoreConnection().catch(() => {});
    const unsubscribe = initFirebaseAuth((u, tok) => {
      setUser(u);
      setWorkspaceToken(tok);
    });
    return () => unsubscribe();
  }, []);

  // Global Cmd/Ctrl + K command palette shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // 2.5s bHive Chronos telemetry simulation tick (strictly pauses on document.hidden)
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden && wsStatus !== 'CONNECTED') {
        emitTickSimulation();
      }
    }, 2500);
    return () => window.clearInterval(timer);
  }, [emitTickSimulation, wsStatus]);

  // 4.5s continuous District 6 automated red-teaming background probe (pauses on document.hidden)
  useEffect(() => {
    if (!redteamRunning) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        runRedteamProbe(false);
      }
    }, 4500);
    return () => window.clearInterval(timer);
  }, [redteamRunning, runRedteamProbe]);

  // Optional Live WebSocket bridge to local FastAPI engine (ws://127.0.0.1:8081)
  useEffect(() => {
    if (!wsLiveBridge) {
      setWsStatus('SIMULATED');
      return;
    }
    let ws: WebSocket | null = null;
    try {
      setWsStatus('CONNECTING');
      ws = new WebSocket('ws://127.0.0.1:8081');
      ws.onopen = () => setWsStatus('CONNECTED');
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          rawTelemetryBus$.next({
            id: `ws_${Date.now()}`,
            plane: 'telemetry_6380',
            severity: 2,
            traceId: String(msg.trace_id || 'ws_live_8081'),
            bytes: String(event.data).length,
            summary: `Live WS :8081 RFC6902 patch (${Array.isArray(msg.patch) ? msg.patch.length : 1} ops)`,
            patch: Array.isArray(msg.patch) ? msg.patch : [],
            timestamp: new Date().toISOString(),
          });
        } catch {
          // Ignore malformed frames
        }
      };
      ws.onerror = () => setWsStatus('FALLBACK');
      ws.onclose = () => {
        if (useCrabdeckStore.getState().wsLiveBridge) setWsStatus('FALLBACK');
      };
    } catch {
      setWsStatus('FALLBACK');
    }
    return () => {
      if (ws) ws.close();
    };
  }, [wsLiveBridge, setWsStatus]);

  const handleExportManifestBundle = () => {
    const runbook = `# Crabdeck Claw Cloud City v${manifest.version} — Tailored Operator Runbook
Generated: ${new Date().toISOString()}
Active Citizens: ${citizens.filter((c) => c.enabled).length} / ${citizens.length}
Circuit Breaker Ceiling: $${tokenBudgetUsd.toFixed(2)} USD
Custom Endpoints Registered: ${customEndpoints.length}

## 1. Local Hybrid Boot (chase2x2 16GB APU)
\`\`\`bash
docker compose -f infra/aws/docker-compose.local-hybrid.yml up -d
uvicorn backend_py.main:app --host 127.0.0.1 --port 8080
\`\`\`

## 2. Verification & Smoke Parity
\`\`\`bash
python3 scripts/sync_instructions.py --check
python3 scripts/check_model_ids.py
pytest tests/test_rule5_trigger.py
./scripts/smoke.sh
\`\`\`
`;
    const bundle = {
      manifest,
      operatorOverrides: {
        tokenBudgetUsd,
        districtBudgets,
        customEndpoints,
        enabledCitizenCount: citizens.filter((c) => c.enabled).length,
      },
      README_RUNBOOK_MD: runbook,
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `crabdeck_v${manifest.version}_manifest_and_runbook.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportManifest = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (parsed?.operatorOverrides?.tokenBudgetUsd) {
        setTokenBudgetUsd(Number(parsed.operatorOverrides.tokenBudgetUsd));
      }
      setImportNotice(`Imported manifest config from ${file.name}`);
      setTimeout(() => setImportNotice(null), 3500);
    } catch {
      setImportNotice('Invalid manifest JSON file');
      setTimeout(() => setImportNotice(null), 3500);
    } finally {
      e.target.value = '';
    }
  };

  const handleGoogleAuth = async () => {
    try {
      const res = await signInWithGoogleWorkspace();
      setUser(res.user);
      setWorkspaceToken(res.workspaceToken);
    } catch {
      // User dismissed popup
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0b10] text-slate-100 pb-12">
      {/* Top Sovereign HUD Header */}
      <header className="sticky top-0 z-30 bg-[#0a0b10]/95 backdrop-blur border-b border-white/10">
        <div className="max-w-[1640px] mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          {/* Brand & Version */}
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded bg-[#00f3ff]/10 border border-[#00f3ff]/45 flex items-center justify-center font-display font-bold text-[#00f3ff] text-sm">
              CD
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-sm font-bold text-white tracking-wide">
                  Crabdeck · Claw Cloud City
                </h1>
                <span className="font-mono text-[10px] text-[#00f3ff]">v{manifest.version}</span>
              </div>
              <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                100 Active Crabs · Local {localTrafficPct}% / AWS {100 - localTrafficPct}% · {patchBandwidthKbps} KB/s RFC6902
              </div>
            </div>
          </div>

          {/* Primary Navigation Tabs */}
          <nav className="flex flex-wrap items-center gap-1" aria-label="Primary sections">
            {[
              { id: 'war_room', label: 'War Room', icon: Radio },
              { id: 'chaos_redteam', label: `Chaos & D6 (${redteamRobustness.overall}%)`, icon: ShieldAlert },
              { id: 'forge_quorum', label: 'Forge & Quorum', icon: Flame },
              { id: 'analytics_aws', label: 'Analytics & AWS', icon: Activity },
              { id: 'ai_workspace', label: 'AI & Workspace', icon: Bot },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id as MainTab)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded font-mono text-xs border transition-colors ${
                    activeTab === item.id
                      ? 'bg-[#00f3ff]/15 text-[#00f3ff] border-[#00f3ff]/50'
                      : 'bg-white/[0.03] text-slate-300 border-white/10 hover:text-white hover:border-white/25'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right Controls: Audio, Cmd+K, +Model, Manifest, Google Auth */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="flex items-center gap-1 px-2 py-1 rounded bg-white/5 border border-white/10 font-mono text-[11px] text-slate-300 hover:border-[#00f3ff]/45"
              title="Command Palette (Cmd/Ctrl + K)"
            >
              <Command className="w-3 h-3 text-[#00f3ff]" />
              ⌘K
            </button>
            <button
              type="button"
              onClick={() => setEndpointModalOpen(true)}
              className="flex items-center gap-1 px-2 py-1 rounded bg-white/5 border border-white/10 font-mono text-[11px] text-slate-300 hover:border-[#00f3ff]/45"
            >
              <Plus className="w-3 h-3 text-[#00f3ff]" />
              Model
            </button>
            <button
              type="button"
              onClick={handleExportManifestBundle}
              className="p-1.5 rounded bg-white/5 border border-white/10 text-slate-300 hover:text-[#00f3ff]"
              title="Export Manifest + Tailored README_RUNBOOK.md"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => importRef.current?.click()}
              className="p-1.5 rounded bg-white/5 border border-white/10 text-slate-300 hover:text-[#00f3ff]"
              title="Import Manifest JSON"
            >
              <Upload className="w-3.5 h-3.5" />
            </button>
            <input ref={importRef} type="file" accept=".json" onChange={handleImportManifest} className="hidden" />
            <button
              type="button"
              onClick={toggleAudio}
              className={`p-1.5 rounded border ${
                audioEnabled
                  ? 'bg-[#00f3ff]/15 border-[#00f3ff]/50 text-[#00f3ff]'
                  : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
              }`}
              title="Scratch Master WebAudio Sonification"
            >
              {audioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>
            {user ? (
              <button
                type="button"
                onClick={() => logOutGoogle()}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-white/5 border border-white/10 font-mono text-[11px] text-slate-200 hover:border-[#FF4500]/50"
                title={`Signed in as ${user.email}`}
              >
                <LogOut className="w-3 h-3 text-[#FF4500]" />
                {user.displayName?.split(' ')[0] || 'Operator'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleGoogleAuth}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-white text-[#1f1f1f] font-medium text-xs hover:bg-slate-200"
              >
                <LogIn className="w-3 h-3" />
                Sign in with Google
              </button>
            )}
          </div>
        </div>

        {/* Secondary Operational Telemetry Strip: WireGuard Mesh, Circuit Breaker, Live WS, Quick Chaos */}
        <div className="border-t border-white/5 bg-[#0d1018]/90">
          <div className="max-w-[1640px] mx-auto px-4 py-1.5 flex flex-wrap items-center justify-between gap-3 font-mono text-[11px]">
            {/* WireGuard Mesh Health Mini-Widget */}
            <div className="flex flex-wrap items-center gap-3 text-slate-400 tabular-nums">
              <span className="text-slate-300">
                chase2x2 <span className={meshNodes.chase2x2.status === 'CLAMPED' ? 'text-[#FF4500]' : 'text-[#00f3ff]'}>{meshNodes.chase2x2.ramGb}/11.5GB · {meshNodes.chase2x2.tempC}°C</span>
              </span>
              <span>·</span>
              <span>
                macbookAir <span className="text-emerald-400">{meshNodes.macbookAir.latencyMs}ms</span>
              </span>
              <span>·</span>
              <button
                type="button"
                onClick={() => setMobilePreviewOpen(true)}
                className="inline-flex items-center gap-1 text-slate-300 hover:text-[#00f3ff]"
              >
                <Smartphone className="w-3 h-3 text-[#00f3ff]" />
                galaxyTermux {meshNodes.galaxyTermux.batteryPct}%
              </button>
            </div>

            {/* Token Circuit Breaker Slider + Live WS Toggle */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 tabular-nums">
                <span className={circuitBreakerTripped ? 'text-[#FF4500] font-semibold' : 'text-slate-400'}>
                  Breaker ${currentSpendUsd.toFixed(2)}/${tokenBudgetUsd.toFixed(2)}
                </span>
                <input
                  type="range"
                  min={0.5}
                  max={25}
                  step={0.5}
                  value={tokenBudgetUsd}
                  onChange={(e) => setTokenBudgetUsd(Number(e.target.value))}
                  className="w-20 accent-[#00f3ff]"
                  aria-label="Token Circuit Breaker USD Ceiling"
                />
              </div>

              <button
                type="button"
                onClick={toggleWsLiveBridge}
                className={`flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] ${
                  wsStatus === 'CONNECTED'
                    ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-400'
                    : wsLiveBridge
                      ? 'bg-[#FF4500]/15 border-[#FF4500]/45 text-[#FF4500]'
                      : 'bg-white/5 border-white/10 text-slate-300'
                }`}
              >
                <Wifi className="w-3 h-3" />
                {wsLiveBridge ? `WS :8081 (${wsStatus})` : 'Sim Bridge'}
              </button>

              {/* Quick Chaos Injection Toolbar */}
              <div className="hidden lg:flex items-center gap-1 pl-2 border-l border-white/10">
                <Zap className="w-3 h-3 text-[#FF4500]" />
                <button
                  type="button"
                  onClick={() => triggerChaosFault('ARENA_1440')}
                  className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-[#FF4500]/20 text-[10px] text-slate-300 hover:text-[#FF4500]"
                >
                  Arena 1440
                </button>
                <button
                  type="button"
                  onClick={() => triggerChaosFault('MEMORY_SPIKE')}
                  className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-[#FF4500]/20 text-[10px] text-slate-300 hover:text-[#FF4500]"
                >
                  RAM Spike
                </button>
                <button
                  type="button"
                  onClick={() => triggerChaosFault('MMR_DIVERGE')}
                  className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-[#FF4500]/20 text-[10px] text-slate-300 hover:text-[#FF4500]"
                >
                  MMR Split
                </button>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="max-w-[1640px] mx-auto px-4 py-4">
        {importNotice && (
          <div className="mb-3 px-3 py-2 rounded bg-[#00f3ff]/10 border border-[#00f3ff]/40 font-mono text-xs text-[#00f3ff]">
            {importNotice}
          </div>
        )}

        {activeTab === 'war_room' && <WarRoomView />}
        {activeTab === 'chaos_redteam' && <ChaosSecurityView />}
        {activeTab === 'forge_quorum' && <ForgeQuorumView />}
        {activeTab === 'analytics_aws' && <AnalyticsAwsView />}
        {activeTab === 'ai_workspace' && (
          <AiWorkspaceStudioView
            user={user}
            workspaceToken={workspaceToken}
            onSignedIn={(u, tok) => {
              setUser(u);
              setWorkspaceToken(tok);
            }}
          />
        )}
      </main>

      {/* Overlays, Inspector Drawer, Command Palette, Mobile Preview & Split-Pane Telemetry Console */}
      <OverlaysAndConsole
        commandOpen={commandOpen}
        setCommandOpen={setCommandOpen}
        endpointModalOpen={endpointModalOpen}
        setEndpointModalOpen={setEndpointModalOpen}
        mobilePreviewOpen={mobilePreviewOpen}
        setMobilePreviewOpen={setMobilePreviewOpen}
        onSwitchTab={(tab) => setActiveTab(tab)}
      />
    </div>
  );
}
