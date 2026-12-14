import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Cpu,
  Plus,
  Search,
  Smartphone,
  Terminal,
  X,
  BatteryCharging,
  Thermometer,
  ShieldCheck,
} from 'lucide-react';
import { useCrabdeckStore } from '../store/useCrabdeckStore';
import manifest from '../../crabdeck.manifest.json';

interface OverlaysProps {
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  endpointModalOpen: boolean;
  setEndpointModalOpen: (open: boolean) => void;
  mobilePreviewOpen: boolean;
  setMobilePreviewOpen: (open: boolean) => void;
  onSwitchTab: (tab: 'war_room' | 'chaos_redteam' | 'forge_quorum' | 'analytics_aws' | 'ai_workspace') => void;
}

export function OverlaysAndConsole({
  commandOpen,
  setCommandOpen,
  endpointModalOpen,
  setEndpointModalOpen,
  mobilePreviewOpen,
  setMobilePreviewOpen,
  onSwitchTab,
}: OverlaysProps) {
  const {
    citizens,
    selectedCitizenId,
    selectCitizen,
    cloneCitizenPersona,
    addCustomEndpoint,
    customEndpoints,
    controlFrames,
    telemetryFrames,
    meshNodes,
    triggerChaosFault,
    toggleWsLiveBridge,
    wsLiveBridge,
  } = useCrabdeckStore();

  const [consoleOpen, setConsoleOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');

  // Persona Cloner state
  const [cloneName, setCloneName] = useState('');
  const [cloneRole, setCloneRole] = useState('');

  // Custom Model / Endpoint state
  const [epName, setEpName] = useState('Local vLLM Worker');
  const [epClan, setEpClan] = useState('oss_frontier');
  const [epUrl, setEpUrl] = useState('http://10.47.3.1:11434');
  const [epModel, setEpModel] = useState('qwen4:35b-a3b');
  const [epDistrict, setEpDistrict] = useState(4);

  const selectedCitizen = useMemo(
    () => citizens.find((c) => c.id === selectedCitizenId) ?? null,
    [citizens, selectedCitizenId]
  );

  const filteredCitizens = useMemo(() => {
    const q = cmdQuery.trim().toLowerCase();
    if (!q) return citizens.slice(0, 10);
    return citizens
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.id.toLowerCase().includes(q) ||
          c.clan.toLowerCase().includes(q) ||
          c.role.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [citizens, cmdQuery]);

  return (
    <>
      {/* 1. Agent Inspector Slide-Over Drawer (Live Job, Threads, Persona Cloner & Multi-Tier Memory Graph SVG) */}
      {selectedCitizen && (
        <div className="fixed inset-y-0 right-0 z-40 w-full max-w-md bg-[#0c0e16] border-l border-[#00f3ff]/30 shadow-2xl flex flex-col">
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-[#0d1018]">
            <div>
              <div className="font-mono text-[10px] text-[#00f3ff] uppercase">
                District {selectedCitizen.district} · {selectedCitizen.clan} · Slot #{selectedCitizen.utc_slot}
              </div>
              <h3 className="font-display text-sm font-semibold text-white">{selectedCitizen.name}</h3>
            </div>
            <button
              type="button"
              onClick={() => selectCitizen(null)}
              className="text-slate-400 hover:text-white"
              aria-label="Close Inspector"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            <div className="grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
              <div className="p-2.5 rounded bg-black/50 border border-white/10">
                <div className="text-[10px] text-slate-400">Status</div>
                <div className="text-[#00f3ff] font-semibold mt-0.5">{selectedCitizen.status}</div>
              </div>
              <div className="p-2.5 rounded bg-black/50 border border-white/10">
                <div className="text-[10px] text-slate-400">Latency</div>
                <div className="text-white font-semibold mt-0.5">{selectedCitizen.latencyMs} ms</div>
              </div>
              <div className="p-2.5 rounded bg-black/50 border border-white/10">
                <div className="text-[10px] text-slate-400">Thermal</div>
                <div className="text-[#FF4500] font-semibold mt-0.5">{selectedCitizen.thermalC}°C</div>
              </div>
            </div>

            <div className="p-3 rounded bg-black/45 border border-white/10 font-mono text-xs space-y-1">
              <div className="text-[10px] text-slate-400 uppercase">Primary Mandate &amp; Model</div>
              <div className="text-slate-200">{selectedCitizen.role}</div>
              <div className="text-[11px] text-[#00f3ff] pt-1">
                Model: {selectedCitizen.model} · Receipt: {selectedCitizen.lastReceiptId}
              </div>
            </div>

            {/* Interactive Multi-Tier Memory Graph SVG */}
            <div className="p-3 rounded bg-black/45 border border-white/10 space-y-2">
              <div className="font-mono text-[10px] text-[#00f3ff] uppercase">
                Multi-Tier Memory Graph (4-Layer Vault)
              </div>
              <svg viewBox="0 0 360 130" className="w-full h-32 bg-[#07080d] rounded border border-white/5">
                <line x1="65" y1="65" x2="145" y2="30" stroke="#00f3ff" strokeWidth="1.2" strokeOpacity="0.6" />
                <line x1="65" y1="65" x2="145" y2="100" stroke="#FF4500" strokeWidth="1.2" strokeOpacity="0.6" />
                <line x1="195" y1="30" x2="290" y2="65" stroke="#00f3ff" strokeWidth="1.2" strokeOpacity="0.6" />
                <line x1="195" y1="100" x2="290" y2="65" stroke="#10b981" strokeWidth="1.2" strokeOpacity="0.6" />

                <rect x="14" y="45" width="96" height="40" rx="5" fill="#111827" stroke="#00f3ff" strokeWidth="1" />
                <text x="62" y="62" fill="#f8fafc" fontSize="9" textAnchor="middle" fontFamily="JetBrains Mono">Redis :6380</text>
                <text x="62" y="75" fill="#00f3ff" fontSize="8" textAnchor="middle" fontFamily="JetBrains Mono">Hot Context</text>

                <rect x="132" y="10" width="96" height="40" rx="5" fill="#111827" stroke="#00f3ff" strokeWidth="1" />
                <text x="180" y="27" fill="#f8fafc" fontSize="9" textAnchor="middle" fontFamily="JetBrains Mono">SQLite WAL</text>
                <text x="180" y="40" fill="#94a3b8" fontSize="8" textAnchor="middle" fontFamily="JetBrains Mono">Rule 5 Receipts</text>

                <rect x="132" y="80" width="96" height="40" rx="5" fill="#111827" stroke="#FF4500" strokeWidth="1" />
                <text x="180" y="97" fill="#f8fafc" fontSize="9" textAnchor="middle" fontFamily="JetBrains Mono">ChromaDB</text>
                <text x="180" y="110" fill="#FF4500" fontSize="8" textAnchor="middle" fontFamily="JetBrains Mono">SHA256 Dedup</text>

                <rect x="252" y="45" width="96" height="40" rx="5" fill="#111827" stroke="#10b981" strokeWidth="1" />
                <text x="300" y="62" fill="#f8fafc" fontSize="9" textAnchor="middle" fontFamily="JetBrains Mono">Neo4j / DuckDB</text>
                <text x="300" y="75" fill="#10b981" fontSize="8" textAnchor="middle" fontFamily="JetBrains Mono">Graph + Parquet</text>
              </svg>
            </div>

            {/* Active Threads */}
            <div className="space-y-1.5">
              <div className="font-mono text-[10px] text-slate-400 uppercase">Active Chronos Threads</div>
              {selectedCitizen.threads.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between p-2 rounded bg-white/[0.03] border border-white/10 font-mono text-[11px]"
                >
                  <span className="text-slate-200 truncate">{t.topic}</span>
                  <span className="text-slate-400 shrink-0 tabular-nums">
                    {t.messages} msgs · {t.updated}
                  </span>
                </div>
              ))}
            </div>

            {/* Clone & Customize Citizen Persona (<1,500 token budget) */}
            <div className="p-3 rounded bg-black/50 border border-[#00f3ff]/25 space-y-2">
              <div className="flex items-center gap-1.5 font-mono text-xs text-[#00f3ff]">
                <Copy className="w-3.5 h-3.5" />
                Clone &amp; Customize Citizen Persona (&lt;1,500 tok)
              </div>
              <input
                value={cloneName}
                onChange={(e) => setCloneName(e.target.value)}
                placeholder={`${selectedCitizen.name} Custom`}
                className="w-full px-2.5 py-1.5 rounded bg-black/70 border border-white/10 font-mono text-xs text-white"
              />
              <textarea
                rows={2}
                value={cloneRole}
                onChange={(e) => setCloneRole(e.target.value)}
                placeholder="Specialized role instructions (kept strictly <1,500 tokens)..."
                className="w-full p-2 rounded bg-black/70 border border-white/10 font-mono text-xs text-white"
              />
              <button
                type="button"
                onClick={() => {
                  cloneCitizenPersona(selectedCitizen.id, cloneName, cloneRole);
                  setCloneName('');
                  setCloneRole('');
                }}
                className="w-full py-1.5 rounded bg-[#00f3ff] text-[#0a0b10] font-mono text-xs font-semibold hover:bg-[#38f8ff]"
              >
                Spawn Citizen Variant
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Cmd/Ctrl + K Command Palette */}
      {commandOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-start justify-center pt-20 p-4"
          onClick={() => setCommandOpen(false)}
        >
          <div
            className="w-full max-w-xl bg-[#0d1018] border border-[#00f3ff]/40 rounded-lg overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 px-3.5 py-2.5 border-b border-white/10">
              <Search className="w-4 h-4 text-[#00f3ff]" />
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Search any of 126 Crabs, fire Chaos faults, or switch tabs..."
                className="flex-1 bg-transparent font-mono text-xs text-white focus:outline-none"
              />
              <button type="button" onClick={() => setCommandOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-2 max-h-80 overflow-y-auto space-y-2">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 px-1">
                <button
                  type="button"
                  onClick={() => {
                    triggerChaosFault('ARENA_1440');
                    setCommandOpen(false);
                  }}
                  className="px-2 py-1.5 rounded bg-[#FF4500]/15 border border-[#FF4500]/40 font-mono text-[10px] text-[#FF4500]"
                >
                  Fire Arena 1440
                </button>
                <button
                  type="button"
                  onClick={() => {
                    toggleWsLiveBridge();
                    setCommandOpen(false);
                  }}
                  className="px-2 py-1.5 rounded bg-[#00f3ff]/15 border border-[#00f3ff]/40 font-mono text-[10px] text-[#00f3ff]"
                >
                  {wsLiveBridge ? 'Switch to Sim' : 'Connect WS :8081'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSwitchTab('chaos_redteam');
                    setCommandOpen(false);
                  }}
                  className="px-2 py-1.5 rounded bg-white/5 border border-white/10 font-mono text-[10px] text-slate-200"
                >
                  Open Chaos Lab
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSwitchTab('ai_workspace');
                    setCommandOpen(false);
                  }}
                  className="px-2 py-1.5 rounded bg-white/5 border border-white/10 font-mono text-[10px] text-slate-200"
                >
                  Open AI Studio
                </button>
              </div>
              <div className="font-mono text-[10px] text-slate-500 px-2 pt-1 uppercase">Citizens Registry</div>
              {filteredCitizens.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    selectCitizen(c.id);
                    setCommandOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded hover:bg-white/[0.06] font-mono text-xs text-left"
                >
                  <div>
                    <span className="text-white">{c.name}</span>
                    <span className="text-slate-500 ml-2">({c.id})</span>
                  </div>
                  <span className="text-[10px] text-[#00f3ff]">
                    D{c.district} · {c.clan}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 3. Pluggable "+ Register Model / Endpoint" Modal */}
      {endpointModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-[#0d1018] border border-[#00f3ff]/40 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#00f3ff]" />
                <h3 className="font-display text-sm font-semibold text-white">
                  Register Local or Cloud Model Endpoint
                </h3>
              </div>
              <button type="button" onClick={() => setEndpointModalOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 font-mono text-xs">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Endpoint Label</label>
                <input
                  value={epName}
                  onChange={(e) => setEpName(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-black/60 border border-white/10 text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Provider Clan</label>
                <select
                  value={epClan}
                  onChange={(e) => setEpClan(e.target.value)}
                  className="w-full px-2 py-1.5 rounded bg-black/60 border border-white/10 text-white"
                >
                  {Object.keys(manifest.provider_clans).map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-[10px] text-slate-400 mb-1">Base URL (Ollama :11434 / vLLM / llama-server)</label>
                <input
                  value={epUrl}
                  onChange={(e) => setEpUrl(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-black/60 border border-white/10 text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Model ID (manifest allowlist enforced)</label>
                <input
                  value={epModel}
                  onChange={(e) => setEpModel(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-black/60 border border-white/10 text-[#00f3ff]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Target District</label>
                <select
                  value={epDistrict}
                  onChange={(e) => setEpDistrict(Number(e.target.value))}
                  className="w-full px-2 py-1.5 rounded bg-black/60 border border-white/10 text-white"
                >
                  {manifest.districts.slice(0, 8).map((d) => (
                    <option key={d.id} value={d.id}>
                      D{d.id} · {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-1 max-h-24 overflow-y-auto">
              {customEndpoints.map((ep) => (
                <div key={ep.id} className="flex justify-between font-mono text-[10px] text-slate-400 px-2 py-1 bg-black/40 rounded">
                  <span>{ep.name} ({ep.modelId})</span>
                  <span>{ep.baseUrl}</span>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEndpointModalOpen(false)}
                className="px-3 py-1.5 rounded bg-white/5 border border-white/10 font-mono text-xs text-slate-300"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  if (epModel.toLowerCase().includes('argon')) return;
                  addCustomEndpoint({
                    name: epName,
                    clan: epClan,
                    baseUrl: epUrl,
                    modelId: epModel,
                    districtId: epDistrict,
                  });
                  setEndpointModalOpen(false);
                }}
                className="px-3.5 py-1.5 rounded bg-[#00f3ff] text-[#0a0b10] font-mono text-xs font-semibold"
              >
                Register Endpoint
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Mobile / Galaxy Termux Companion Preview Drawer (ai.hermesclaw.crabdeck) */}
      {mobilePreviewOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-[330px] rounded-[28px] bg-[#090b12] border-2 border-[#00f3ff]/45 p-4 shadow-2xl space-y-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <div className="flex items-center gap-1.5 font-mono text-[11px] text-[#00f3ff]">
                <Smartphone className="w-3.5 h-3.5" />
                ai.hermesclaw.crabdeck
              </div>
              <button type="button" onClick={() => setMobilePreviewOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums">
              <div className="p-2.5 rounded bg-black/60 border border-white/10">
                <div className="flex items-center gap-1 text-[10px] text-slate-400">
                  <BatteryCharging className="w-3 h-3 text-emerald-400" />
                  Battery Guard
                </div>
                <div className="text-white font-semibold mt-0.5">{meshNodes.galaxyTermux.batteryPct}% (&gt;35% OK)</div>
              </div>
              <div className="p-2.5 rounded bg-black/60 border border-white/10">
                <div className="flex items-center gap-1 text-[10px] text-slate-400">
                  <Thermometer className="w-3 h-3 text-[#FF4500]" />
                  Thermal Clamp
                </div>
                <div className="text-white font-semibold mt-0.5">{meshNodes.galaxyTermux.tempC}°C (&lt;42°C)</div>
              </div>
            </div>
            <div className="p-3 rounded bg-black/60 border border-white/10 font-mono text-[10px] space-y-1 text-slate-300">
              <div className="text-[#00f3ff] font-semibold">WireGuard Node 10.47.3.3</div>
              <div>proot-distro Ubuntu + tmux watchdog: ACTIVE</div>
              <div>Offline replay queue: 0 pending patches</div>
              <div className="flex items-center gap-1 text-emerald-400 pt-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                Ed25519 Hardware Quorum Signer Ready
              </div>
            </div>
            <div className="flex items-center justify-center p-2 bg-black/40 rounded border border-white/10 font-mono text-[10px] text-slate-400">
              <Cpu className="w-3.5 h-3.5 mr-1.5 text-[#00f3ff]" />
              Latency to chase2x2 hub: {meshNodes.galaxyTermux.latencyMs}ms
            </div>
          </div>
        </div>
      )}

      {/* 5. Collapsible Bottom Split-Pane Telemetry Terminal (:6379 Control vs :6380 Telemetry) */}
      <div className="fixed bottom-0 inset-x-0 z-30 bg-[#090b11]/95 border-t border-white/15">
        <button
          type="button"
          onClick={() => setConsoleOpen((v) => !v)}
          className="w-full flex items-center justify-between px-4 py-1.5 font-mono text-[11px] hover:bg-white/[0.03]"
        >
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 text-[#00f3ff] font-semibold">
              <Terminal className="w-3.5 h-3.5" />
              Split-Plane Telemetry Console
            </span>
            <span className="text-slate-400 tabular-nums">
              Control :6379 ({controlFrames.length}) · Telemetry :6380 ({telemetryFrames.length}) · RxJS 100ms Clamp
            </span>
          </div>
          {consoleOpen ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronUp className="w-4 h-4 text-slate-400" />}
        </button>

        {consoleOpen && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 border-t border-white/10 max-h-56 overflow-hidden">
            <div className="bg-black/65 border border-[#FF4500]/30 rounded p-2.5 overflow-y-auto max-h-44 space-y-1 font-mono text-[10px]">
              <div className="text-[#FF4500] font-semibold uppercase pb-1 border-b border-white/10">
                Redis Control Plane (:6379) — Zero-Drop Severity 0/1 &amp; Epoch Locks
              </div>
              {controlFrames.slice(0, 14).map((f) => (
                <div key={f.id} className="text-slate-200 truncate">
                  <span className="text-[#FF4500]">[S{f.severity}]</span> {f.summary}
                </div>
              ))}
            </div>
            <div className="bg-black/65 border border-[#00f3ff]/30 rounded p-2.5 overflow-y-auto max-h-44 space-y-1 font-mono text-[10px]">
              <div className="text-[#00f3ff] font-semibold uppercase pb-1 border-b border-white/10">
                Redis Telemetry Plane (:6380) — RFC 6902 Clamped Diffs
              </div>
              {telemetryFrames.slice(0, 18).map((f) => (
                <div key={f.id} className="text-slate-300 truncate">
                  <span className="text-[#00f3ff]">[{f.bytes}B]</span> {f.summary}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
