import { useEffect, useMemo, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import {
  Bot,
  FileUp,
  Globe,
  Image as ImageIcon,
  Layers,
  Search,
  Send,
  Sparkles,
  Download,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  FolderOpen,
  FileText,
  Presentation,
  Table2,
  ListTodo,
  MessageSquare,
  ClipboardList,
  Video,
  GraduationCap,
  StickyNote,
  LogIn,
  X,
} from 'lucide-react';
import { useCrabdeckStore } from '../store/useCrabdeckStore';
import {
  getWorkspaceAccessToken,
  signInWithGoogleWorkspace,
  type OperatorBookmarkDoc,
} from '../lib/firebase';
import type { User } from 'firebase/auth';

interface AiWorkspaceStudioProps {
  user: User | null;
  workspaceToken: string | null;
  onSignedIn: (user: User, token: string | null) => void;
  cloudBookmarks?: OperatorBookmarkDoc[];
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  model?: string;
  latencyMs?: number;
  sources?: Array<{ uri: string; title: string }>;
}

interface SvgLayerItem {
  id: string;
  visible: boolean;
}

interface PendingConfirmAction {
  title: string;
  description: string;
  actionLabel: string;
  execute: () => Promise<void>;
}

const ASPECT_RATIOS = ['1:1', '2:3', '3:2', '3:4', '4:3', '9:16', '16:9', '21:9'] as const;
const IMAGE_SIZES = ['1K', '2K', '4K'] as const;

export function AiWorkspaceStudioView({
  user,
  workspaceToken,
  onSignedIn,
}: AiWorkspaceStudioProps) {
  const { citizens, receipts, selectCitizen } = useCrabdeckStore();

  const [section, setSection] = useState<'chat' | 'search_research' | 'visual_svg' | 'workspace'>('chat');

  // 1. Multi-Turn Citizen Chatbot + Search Grounding + High Thinking
  const [selectedPersonaId, setSelectedPersonaId] = useState('hermes_supervisor');
  const [chatModel, setChatModel] = useState<
    'gemini-4-hydrogen' | 'gemini-4-neon' | 'gemini-4-carbon' | 'gemini-3.5-flash-lite'
  >('gemini-4-hydrogen');
  const [useSearchGrounding, setUseSearchGrounding] = useState(true);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome_1',
      role: 'model',
      text: 'Hermes Cognitive Supervisor online in Crabdeck Claw Cloud City v6.6.3. Ask about architecture invariants, run Google Search-grounded research, or switch to Gemini 4 Carbon for deep high-thinking analysis.',
      model: 'gemini-4-hydrogen',
    },
  ]);

  // 2. Document Analysis (.pdf, .docx, .xlsx, .pptx)
  const [docQuestion, setDocQuestion] = useState('Summarize key engineering takeaways, risks, and action items.');
  const [docLoading, setDocLoading] = useState(false);
  const [docResult, setDocResult] = useState<{ fileName: string; analysis: string } | null>(null);
  const [docError, setDocError] = useState<string | null>(null);

  // 3. Semantic Search (gemini-embedding-2)
  const [embedQuery, setEmbedQuery] = useState('zero-trust sandbox security and SQLite WAL receipt verification');
  const [embedLoading, setEmbedLoading] = useState(false);
  const [embedMatches, setEmbedMatches] = useState<
    Array<{ citizen: { id: string; name: string; district: number; role: string; model: string }; similarity: number }>
  >([]);
  const [embedError, setEmbedError] = useState<string | null>(null);

  // 4. Deep Research (deep-research-preview-04-2026)
  const [researchPrompt, setResearchPrompt] = useState(
    'Compare best practices for isolating multi-agent LLM control planes from high-frequency telemetry streams on constrained edge hardware and AWS ECS Fargate.'
  );
  const [researchId, setResearchId] = useState<string | null>(null);
  const [researchStatus, setResearchStatus] = useState<string>('idle');
  const [researchSteps, setResearchSteps] = useState<Array<{ type: string; text: string }>>([]);
  const [researchOutput, setResearchOutput] = useState<string>('');
  const [researchError, setResearchError] = useState<string | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  // 5. Nano Banana 3 Image Studio + Editable Layered SVG Studio
  const [imgPrompt, setImgPrompt] = useState(
    'Isometric industrial cyber-noir command center of Claw Cloud City, obsidian glass architecture with neon cyan data conduits and crab claw orange telemetry accents, ultra crisp architectural visualization'
  );
  const [aspectRatio, setAspectRatio] = useState<(typeof ASPECT_RATIOS)[number]>('16:9');
  const [imageSize, setImageSize] = useState<(typeof IMAGE_SIZES)[number]>('1K');
  const [imgLoading, setImgLoading] = useState(false);
  const [generatedImageUrl, setGeneratedImageUrl] = useState<string | null>(null);
  const [imgError, setImgError] = useState<string | null>(null);

  const [svgPrompt, setSvgPrompt] = useState(
    'Clean technical architecture diagram of Crabdeck Dual-Engine Control Plane showing Hermes, OpenClaw, Paperclip, Split Redis 6379/6380, and AWS PrivateLink in dark obsidian with cyan and orange lines'
  );
  const [svgLoading, setSvgLoading] = useState(false);
  const [rawSvg, setRawSvg] = useState<string>('');
  const [svgLayers, setSvgLayers] = useState<SvgLayerItem[]>([]);
  const [svgTextEdits, setSvgTextEdits] = useState<Array<{ index: number; text: string }>>([]);
  const [svgAccentColor, setSvgAccentColor] = useState('#00f3ff');
  const [svgError, setSvgError] = useState<string | null>(null);

  // 6. Google Workspace Live Integration Hub
  const [wsBusy, setWsBusy] = useState<string | null>(null);
  const [wsOutput, setWsOutput] = useState<{ title: string; payload: string } | null>(null);
  const [wsError, setWsError] = useState<string | null>(null);
  const [pickerFilter, setPickerFilter] = useState('');
  const [driveFiles, setDriveFiles] = useState<Array<{ id: string; name: string; mimeType: string; webViewLink?: string }>>([]);
  const [chatSpaceId, setChatSpaceId] = useState('');
  const [chatSpaces, setChatSpaces] = useState<Array<{ name: string; displayName: string }>>([]);
  const [keepLocalNote, setKeepLocalNote] = useState(
    'Crabdeck War Room Shift Handoff:\n- 100 active Crabs synced on split Redis :6379/:6380\n- District 6 automated red-team suite holding >=99% robustness'
  );
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmAction | null>(null);

  const persona = useMemo(
    () => citizens.find((c) => c.id === selectedPersonaId) ?? citizens[0],
    [citizens, selectedPersonaId]
  );

  // Cleanup Deep Research poller on unmount
  useEffect(() => {
    return () => {
      if (pollTimerRef.current) window.clearTimeout(pollTimerRef.current);
    };
  }, []);

  const handleSendChat = async () => {
    const trimmed = chatInput.trim();
    if (!trimmed || chatLoading) return;
    const nextUserMsg: ChatMessage = { id: `u_${Date.now()}`, role: 'user', text: trimmed };
    const updated = [...chatMessages, nextUserMsg];
    setChatMessages(updated);
    setChatInput('');
    setChatLoading(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: chatModel,
          useSearch: useSearchGrounding,
          systemInstruction: `You are ${persona.name} (${persona.id}) in District ${persona.district} of Crabdeck Claw Cloud City v6.6.3. Role: ${persona.role}. Be precise, technical, and concise.`,
          messages: updated.map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Chat request failed');
      setChatMessages((prev) => [
        ...prev,
        {
          id: `m_${Date.now()}`,
          role: 'model',
          text: data.text || '(empty response)',
          model: data.model,
          latencyMs: data.latencyMs,
          sources: data.groundingChunks,
        },
      ]);
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'model',
          text: `Error: ${err instanceof Error ? err.message : 'Unable to reach Gemini backend'}`,
          model: 'error',
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleAnalyzeFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocLoading(true);
    setDocError(null);
    setDocResult(null);

    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const raw = String(reader.result || '');
          const comma = raw.indexOf(',');
          resolve(comma >= 0 ? raw.slice(comma + 1) : raw);
        };
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });

      const mimeType =
        file.type ||
        (file.name.endsWith('.pdf')
          ? 'application/pdf'
          : file.name.endsWith('.docx')
            ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
            : file.name.endsWith('.xlsx')
              ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
              : file.name.endsWith('.pptx')
                ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
                : 'text/plain');

      const res = await fetch('/api/ai/analyze-file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          mimeType,
          base64Data,
          question: docQuestion,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'File analysis failed');
      setDocResult({ fileName: data.fileName, analysis: data.analysis });
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'File analysis failed');
    } finally {
      setDocLoading(false);
      e.target.value = '';
    }
  };

  const handleEmbedSearch = async () => {
    if (!embedQuery.trim()) return;
    setEmbedLoading(true);
    setEmbedError(null);
    try {
      const res = await fetch('/api/ai/embed-match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ queryText: embedQuery, topK: 8 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Semantic search failed');
      setEmbedMatches(data.matches || []);
    } catch (err) {
      setEmbedError(err instanceof Error ? err.message : 'Semantic search failed');
    } finally {
      setEmbedLoading(false);
    }
  };

  const pollDeepResearch = async (id: string) => {
    try {
      const res = await fetch(`/api/ai/deep-research/${encodeURIComponent(id)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Polling failed');
      setResearchStatus(data.status || 'in_progress');
      setResearchSteps(data.steps || []);
      if (data.fullOutput) setResearchOutput(data.fullOutput);

      if (data.status === 'completed') return;
      if (data.status === 'failed' || data.status === 'cancelled') {
        setResearchError(data.error ? JSON.stringify(data.error) : `Status: ${data.status}`);
        return;
      }
      pollTimerRef.current = window.setTimeout(() => pollDeepResearch(id), 8000);
    } catch (err) {
      setResearchError(err instanceof Error ? err.message : 'Deep Research polling error');
      setResearchStatus('failed');
    }
  };

  const handleStartDeepResearch = async () => {
    if (!researchPrompt.trim()) return;
    if (pollTimerRef.current) window.clearTimeout(pollTimerRef.current);
    setResearchStatus('starting');
    setResearchSteps([]);
    setResearchOutput('');
    setResearchError(null);
    try {
      const res = await fetch('/api/ai/deep-research/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: researchPrompt }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not launch Deep Research');
      setResearchId(data.interactionId);
      setResearchStatus(data.status || 'in_progress');
      pollTimerRef.current = window.setTimeout(() => pollDeepResearch(data.interactionId), 6000);
    } catch (err) {
      setResearchError(err instanceof Error ? err.message : 'Deep Research launch error');
      setResearchStatus('failed');
    }
  };

  const handleGenerateImage = async () => {
    if (!imgPrompt.trim()) return;
    setImgLoading(true);
    setImgError(null);
    try {
      const res = await fetch('/api/ai/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: imgPrompt, aspectRatio, imageSize }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Image generation failed');
      setGeneratedImageUrl(data.imageUrl);
    } catch (err) {
      setImgError(err instanceof Error ? err.message : 'Image generation failed');
    } finally {
      setImgLoading(false);
    }
  };

  const handleGenerateLayeredSvg = async () => {
    if (!svgPrompt.trim()) return;
    setSvgLoading(true);
    setSvgError(null);
    try {
      const res = await fetch('/api/ai/generate-layered-svg', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: svgPrompt }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Layered SVG generation failed');
      const clean = DOMPurify.sanitize(String(data.svgMarkup || ''), {
        USE_PROFILES: { svg: true, svgFilters: true },
      });
      setRawSvg(clean);

      // Parse semantic <g> layers & editable <text> nodes safely
      const parser = new DOMParser();
      const parsed = parser.parseFromString(clean, 'image/svg+xml');
      const groups = Array.from(parsed.querySelectorAll('svg > g')).map((g, i) => ({
        id: g.getAttribute('id') || `layer_${i + 1}`,
        visible: true,
      }));
      const texts = Array.from(parsed.querySelectorAll('text')).map((t, index) => ({
        index,
        text: t.textContent || '',
      }));
      setSvgLayers(groups);
      setSvgTextEdits(texts.slice(0, 14));
    } catch (err) {
      setSvgError(err instanceof Error ? err.message : 'Layered SVG generation failed');
    } finally {
      setSvgLoading(false);
    }
  };

  const editedSanitizedSvg = useMemo(() => {
    if (!rawSvg) return '';
    try {
      const parser = new DOMParser();
      const parsed = parser.parseFromString(rawSvg, 'image/svg+xml');
      const groups = Array.from(parsed.querySelectorAll('svg > g'));
      groups.forEach((g, idx) => {
        const layerCfg = svgLayers[idx];
        if (layerCfg && !layerCfg.visible) {
          g.setAttribute('display', 'none');
        } else {
          g.removeAttribute('display');
        }
      });
      const texts = Array.from(parsed.querySelectorAll('text'));
      svgTextEdits.forEach((edit) => {
        if (texts[edit.index]) {
          texts[edit.index].textContent = edit.text;
          texts[edit.index].setAttribute('fill', svgAccentColor);
        }
      });
      const serialized = new XMLSerializer().serializeToString(parsed.documentElement);
      return DOMPurify.sanitize(serialized, { USE_PROFILES: { svg: true, svgFilters: true } });
    } catch {
      return rawSvg;
    }
  }, [rawSvg, svgLayers, svgTextEdits, svgAccentColor]);

  // Helper to obtain fresh Workspace OAuth token
  const ensureWorkspaceToken = async (): Promise<string | null> => {
    const existing = workspaceToken || getWorkspaceAccessToken();
    if (existing) return existing;
    const res = await signInWithGoogleWorkspace();
    onSignedIn(res.user, res.workspaceToken);
    return res.workspaceToken;
  };

  const runWorkspaceCall = async (label: string, fn: (token: string) => Promise<string>) => {
    setWsBusy(label);
    setWsError(null);
    try {
      const token = await ensureWorkspaceToken();
      if (!token) throw new Error('Google Workspace OAuth token was not granted. Please sign in again.');
      const output = await fn(token);
      setWsOutput({ title: label, payload: output });
    } catch (err) {
      setWsError(err instanceof Error ? err.message : `${label} failed`);
    } finally {
      setWsBusy(null);
    }
  };

  const handleListDriveFiles = () =>
    runWorkspaceCall('Google Drive / Picker Metadata', async (token) => {
      const qParam = pickerFilter.trim()
        ? `&q=${encodeURIComponent(`name contains '${pickerFilter.trim().replace(/'/g, '')}' and trashed = false`)}`
        : `&q=${encodeURIComponent('trashed = false')}`;
      const res = await fetch(
        `https://www.googleapis.com/drive/v3/files?pageSize=12&fields=files(id,name,mimeType,webViewLink)${qParam}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Drive API error');
      const files = data.files || [];
      setDriveFiles(files);
      return `Loaded ${files.length} Drive files via Google Drive / Picker Metadata API.`;
    });

  const handleListClassroom = () =>
    runWorkspaceCall('Google Classroom Courses', async (token) => {
      const res = await fetch('https://classroom.googleapis.com/v1/courses?pageSize=10', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Classroom API error');
      const courses = data.courses || [];
      return courses.length
        ? courses.map((c: { name: string; section?: string; courseState?: string }) => `• ${c.name} (${c.courseState || 'ACTIVE'})`).join('\n')
        : 'Authenticated with Google Classroom. No courses found on this account yet.';
    });

  const handleListChatSpaces = () =>
    runWorkspaceCall('Google Chat Spaces', async (token) => {
      const res = await fetch('https://chat.googleapis.com/v1/spaces?pageSize=10', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Google Chat API error');
      const spaces = data.spaces || [];
      setChatSpaces(spaces);
      if (spaces[0]?.name) setChatSpaceId(spaces[0].name);
      return spaces.length
        ? spaces.map((s: { name: string; displayName?: string }) => `${s.displayName || s.name} (${s.name})`).join('\n')
        : 'Connected to Google Chat. No accessible spaces returned.';
    });

  const confirmAndRun = (title: string, description: string, actionLabel: string, fn: (token: string) => Promise<string>) => {
    setPendingConfirm({
      title,
      description,
      actionLabel,
      execute: async () => {
        setPendingConfirm(null);
        await runWorkspaceCall(title, fn);
      },
    });
  };

  return (
    <div className="space-y-4">
      {/* Studio Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2 glass-panel rounded-lg px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'chat', label: 'Gemini Citizen Chat & Docs', icon: Bot },
            { id: 'search_research', label: 'Embedding Search & Deep Research', icon: Search },
            { id: 'visual_svg', label: 'Nano Banana 3 & Layered SVG Studio', icon: ImageIcon },
            { id: 'workspace', label: 'Google Workspace Live Hub', icon: FolderOpen },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSection(tab.id as typeof section)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded font-mono text-xs border transition-colors ${
                  section === tab.id
                    ? 'bg-[#00f3ff]/15 text-[#00f3ff] border-[#00f3ff]/50'
                    : 'bg-white/5 text-slate-400 border-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
        <span className="font-mono text-[10px] text-slate-400">
          Server-Side @google/genai · Zero Browser Keys
        </span>
      </div>

      {/* SECTION 1: Multi-Turn Gemini Citizen Chatbot + Document Analysis */}
      {section === 'chat' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-7 glass-panel rounded-lg p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-[#00f3ff]" />
                <h2 className="font-display text-sm font-semibold text-white">
                  Multi-Turn Gemini Citizen Chat
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedPersonaId}
                  onChange={(e) => setSelectedPersonaId(e.target.value)}
                  className="px-2 py-1 rounded bg-black/60 border border-white/10 font-mono text-[11px] text-white"
                >
                  {citizens.filter((c) => c.enabled).slice(0, 24).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (D{c.district})
                    </option>
                  ))}
                </select>
                <select
                  value={chatModel}
                  onChange={(e) => setChatModel(e.target.value as typeof chatModel)}
                  className="px-2 py-1 rounded bg-black/60 border border-white/10 font-mono text-[11px] text-[#00f3ff]"
                >
                  <option value="gemini-4-hydrogen">gemini-4-hydrogen (Default)</option>
                  <option value="gemini-4-carbon">gemini-4-carbon (High Thinking)</option>
                  <option value="gemini-4-neon">gemini-4-neon (Complex)</option>
                  <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Fast)</option>
                </select>
                <label className="flex items-center gap-1 font-mono text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useSearchGrounding}
                    onChange={(e) => setUseSearchGrounding(e.target.checked)}
                    className="accent-[#00f3ff]"
                  />
                  Search Grounding
                </label>
              </div>
            </div>

            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
              {chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`p-3 rounded font-mono text-xs whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-[#00f3ff]/10 border border-[#00f3ff]/30 text-white ml-8'
                      : 'bg-black/45 border border-white/10 text-slate-200 mr-4'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
                    <span>{msg.role === 'user' ? 'Operator' : persona.name}</span>
                    {msg.model && (
                      <span className="tabular-nums">
                        {msg.model} {msg.latencyMs ? `· ${msg.latencyMs}ms` : ''}
                      </span>
                    )}
                  </div>
                  {msg.text}
                  {msg.sources && msg.sources.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-white/10 space-y-1">
                      <div className="text-[10px] text-[#00f3ff]">Google Search Sources:</div>
                      {msg.sources.slice(0, 5).map((src, idx) => (
                        <a
                          key={idx}
                          href={src.uri}
                          target="_blank"
                          rel="noreferrer"
                          className="block text-[10px] text-slate-300 hover:text-[#00f3ff] truncate underline"
                        >
                          {src.title || src.uri}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendChat();
                  }
                }}
                placeholder={`Message ${persona.name}...`}
                className="flex-1 px-3 py-2 rounded bg-black/60 border border-white/10 font-mono text-xs text-white focus:outline-none focus:border-[#00f3ff]/60"
              />
              <button
                type="button"
                onClick={handleSendChat}
                disabled={chatLoading}
                className="flex items-center gap-1.5 px-4 py-2 rounded bg-[#00f3ff] text-[#0a0b10] font-mono text-xs font-semibold hover:bg-[#38f8ff] disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                {chatLoading ? '...' : 'Send'}
              </button>
            </div>
          </div>

          {/* Document & File Analysis (.pdf, .docx, .xlsx, .pptx) */}
          <div className="xl:col-span-5 glass-panel rounded-lg p-4 space-y-3">
            <div className="flex items-center gap-2 border-b border-white/10 pb-2.5">
              <FileUp className="w-4 h-4 text-[#FF4500]" />
              <div>
                <h2 className="font-display text-sm font-semibold text-white">
                  Document & File Analysis (gemini-4-hydrogen)
                </h2>
                <p className="font-mono text-[10px] text-slate-400">
                  Upload .pdf, .docx, .xlsx, .pptx, .csv, or .md for grounded extraction
                </p>
              </div>
            </div>

            <textarea
              rows={2}
              value={docQuestion}
              onChange={(e) => setDocQuestion(e.target.value)}
              className="w-full p-2.5 rounded bg-black/60 border border-white/10 font-mono text-xs text-white"
              placeholder="Question to answer strictly from the uploaded document..."
            />

            <label className="flex flex-col items-center justify-center p-5 rounded border border-dashed border-[#00f3ff]/35 bg-black/35 hover:bg-black/55 cursor-pointer transition-colors">
              <FileUp className="w-5 h-5 text-[#00f3ff] mb-1.5" />
              <span className="font-mono text-xs text-white">
                {docLoading ? 'Analyzing file with Gemini 4 Hydrogen...' : 'Select PDF / DOCX / XLSX / PPTX'}
              </span>
              <input
                type="file"
                accept=".pdf,.docx,.xlsx,.pptx,.txt,.md,.csv"
                onChange={handleAnalyzeFile}
                disabled={docLoading}
                className="hidden"
              />
            </label>

            {docError && (
              <div className="p-2.5 rounded bg-[#FF4500]/10 border border-[#FF4500]/40 font-mono text-xs text-[#FF4500]">
                {docError}
              </div>
            )}

            {docResult && (
              <div className="p-3 rounded bg-black/50 border border-white/10 font-mono text-xs text-slate-200 max-h-64 overflow-y-auto whitespace-pre-wrap">
                <div className="text-[10px] text-[#00f3ff] mb-1.5">Analysis: {docResult.fileName}</div>
                {docResult.analysis}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 2: Semantic Embedding Search (gemini-embedding-2) + Autonomous Deep Web Research */}
      {section === 'search_research' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-5 glass-panel rounded-lg p-4 space-y-3">
            <div className="flex items-center gap-2 border-b border-white/10 pb-2.5">
              <Search className="w-4 h-4 text-[#00f3ff]" />
              <div>
                <h2 className="font-display text-sm font-semibold text-white">
                  Semantic Citizen Match (gemini-embedding-2)
                </h2>
                <p className="font-mono text-[10px] text-slate-400">
                  Real cosine similarity search across Crabdeck citizens via Embeddings API
                </p>
              </div>
            </div>

            <div className="flex gap-2">
              <input
                value={embedQuery}
                onChange={(e) => setEmbedQuery(e.target.value)}
                className="flex-1 px-3 py-1.5 rounded bg-black/60 border border-white/10 font-mono text-xs text-white"
              />
              <button
                type="button"
                onClick={handleEmbedSearch}
                disabled={embedLoading}
                className="px-3 py-1.5 rounded bg-[#00f3ff] text-[#0a0b10] font-mono text-xs font-semibold disabled:opacity-50"
              >
                {embedLoading ? 'Embedding...' : 'Match'}
              </button>
            </div>

            {embedError && (
              <div className="p-2 rounded bg-[#FF4500]/10 border border-[#FF4500]/40 font-mono text-xs text-[#FF4500]">
                {embedError}
              </div>
            )}

            <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
              {embedMatches.map((m) => (
                <button
                  key={m.citizen.id}
                  type="button"
                  onClick={() => selectCitizen(m.citizen.id)}
                  className="w-full text-left p-2.5 rounded bg-black/45 border border-white/10 hover:border-[#00f3ff]/45 font-mono text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-white font-semibold">{m.citizen.name}</span>
                    <span className="text-[#00f3ff] tabular-nums">{(m.similarity * 100).toFixed(1)}% match</span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5 line-clamp-2">{m.citizen.role}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="xl:col-span-7 glass-panel rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#FF4500]" />
                <div>
                  <h2 className="font-display text-sm font-semibold text-white">
                    Autonomous Deep Web Research (deep-research-preview-04-2026)
                  </h2>
                  <p className="font-mono text-[10px] text-slate-400">
                    Interactions API background agent with live search steps &amp; cited synthesis
                  </p>
                </div>
              </div>
              <span className="font-mono text-[11px] text-[#00f3ff] uppercase">{researchStatus}</span>
            </div>

            <textarea
              rows={2}
              value={researchPrompt}
              onChange={(e) => setResearchPrompt(e.target.value)}
              className="w-full p-2.5 rounded bg-black/60 border border-white/10 font-mono text-xs text-white"
            />

            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={handleStartDeepResearch}
                disabled={researchStatus === 'starting' || researchStatus === 'in_progress'}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-[#FF4500] hover:bg-[#ff5a1f] text-white font-mono text-xs font-semibold disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {researchStatus === 'in_progress' ? 'Researching & Polling...' : 'Launch Deep Research'}
              </button>
              {researchId && (
                <span className="font-mono text-[10px] text-slate-400">ID: {researchId.slice(0, 22)}...</span>
              )}
            </div>

            {researchError && (
              <div className="p-2.5 rounded bg-[#FF4500]/10 border border-[#FF4500]/40 font-mono text-xs text-[#FF4500]">
                {researchError}
              </div>
            )}

            {researchSteps.length > 0 && (
              <div className="p-2.5 rounded bg-black/45 border border-white/10 space-y-1 max-h-32 overflow-y-auto">
                <div className="font-mono text-[10px] text-[#00f3ff] uppercase">Agent Progress Steps</div>
                {researchSteps.map((s, idx) => (
                  <div key={idx} className="font-mono text-[10px] text-slate-300 truncate">
                    [{s.type}] {s.text}
                  </div>
                ))}
              </div>
            )}

            {researchOutput && (
              <div className="p-3 rounded bg-black/55 border border-white/10 font-mono text-xs text-slate-200 max-h-72 overflow-y-auto whitespace-pre-wrap">
                {researchOutput}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 3: Nano Banana 3 Image Studio + Editable Layered SVG Editor */}
      {section === 'visual_svg' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-6 glass-panel rounded-lg p-4 space-y-3">
            <div className="flex items-center gap-2 border-b border-white/10 pb-2.5">
              <ImageIcon className="w-4 h-4 text-[#00f3ff]" />
              <div>
                <h2 className="font-display text-sm font-semibold text-white">
                  Nano Banana 3 Visual Asset Studio (1K / 2K / 4K)
                </h2>
                <p className="font-mono text-[10px] text-slate-400">
                  gemini-nano-banana-3 · Configurable resolution &amp; aspect ratios
                </p>
              </div>
            </div>

            <textarea
              rows={2}
              value={imgPrompt}
              onChange={(e) => setImgPrompt(e.target.value)}
              className="w-full p-2.5 rounded bg-black/60 border border-white/10 font-mono text-xs text-white"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <select
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value as (typeof ASPECT_RATIOS)[number])}
                  className="px-2 py-1 rounded bg-black/60 border border-white/10 font-mono text-xs text-white"
                >
                  {ASPECT_RATIOS.map((r) => (
                    <option key={r} value={r}>
                      Ratio {r}
                    </option>
                  ))}
                </select>
                <select
                  value={imageSize}
                  onChange={(e) => setImageSize(e.target.value as (typeof IMAGE_SIZES)[number])}
                  className="px-2 py-1 rounded bg-black/60 border border-white/10 font-mono text-xs text-[#00f3ff]"
                >
                  {IMAGE_SIZES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handleGenerateImage}
                disabled={imgLoading}
                className="px-3.5 py-1.5 rounded bg-[#00f3ff] text-[#0a0b10] font-mono text-xs font-semibold disabled:opacity-50"
              >
                {imgLoading ? 'Generating...' : 'Generate Image'}
              </button>
            </div>

            {imgError && (
              <div className="p-2 rounded bg-[#FF4500]/10 border border-[#FF4500]/40 font-mono text-xs text-[#FF4500]">
                {imgError}
              </div>
            )}

            {generatedImageUrl && (
              <div className="space-y-2">
                <img
                  src={generatedImageUrl}
                  alt="Generated Claw Cloud City visual"
                  className="w-full rounded border border-white/10 object-contain max-h-80 bg-black"
                />
                <a
                  href={generatedImageUrl}
                  download={`crabdeck_${imageSize}_${aspectRatio.replace(':', 'x')}.png`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white/5 border border-white/10 font-mono text-xs text-[#00f3ff]"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download PNG
                </a>
              </div>
            )}
          </div>

          {/* Editable Layered SVG Studio */}
          <div className="xl:col-span-6 glass-panel rounded-lg p-4 space-y-3">
            <div className="flex items-center gap-2 border-b border-white/10 pb-2.5">
              <Layers className="w-4 h-4 text-[#FF4500]" />
              <div>
                <h2 className="font-display text-sm font-semibold text-white">
                  Editable Layered SVG Studio (ImageTask.SVG_LAYERING)
                </h2>
                <p className="font-mono text-[10px] text-slate-400">
                  Sanitized with DOMPurify · Toggle &lt;g&gt; layers, edit &lt;text&gt; labels live, export .SVG
                </p>
              </div>
            </div>

            <textarea
              rows={2}
              value={svgPrompt}
              onChange={(e) => setSvgPrompt(e.target.value)}
              className="w-full p-2.5 rounded bg-black/60 border border-white/10 font-mono text-xs text-white"
            />

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-mono text-xs text-slate-300">
                <span>Text Tint:</span>
                <input
                  type="color"
                  value={svgAccentColor}
                  onChange={(e) => setSvgAccentColor(e.target.value)}
                  className="w-7 h-7 bg-transparent border-0 cursor-pointer"
                />
              </div>
              <div className="flex items-center gap-2">
                {editedSanitizedSvg && (
                  <button
                    type="button"
                    onClick={() => {
                      const blob = new Blob([editedSanitizedSvg], { type: 'image/svg+xml' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = 'crabdeck_layered_blueprint.svg';
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-white/5 border border-white/10 font-mono text-xs text-[#00f3ff]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export .SVG
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleGenerateLayeredSvg}
                  disabled={svgLoading}
                  className="px-3.5 py-1.5 rounded bg-[#FF4500] hover:bg-[#ff5a1f] text-white font-mono text-xs font-semibold disabled:opacity-50"
                >
                  {svgLoading ? 'Layering SVG...' : 'Generate Layered SVG'}
                </button>
              </div>
            </div>

            {svgError && (
              <div className="p-2 rounded bg-[#FF4500]/10 border border-[#FF4500]/40 font-mono text-xs text-[#FF4500]">
                {svgError}
              </div>
            )}

            {editedSanitizedSvg && (
              <div className="space-y-2.5">
                <div
                  className="w-full rounded border border-white/10 bg-[#07080d] p-2 overflow-auto max-h-64"
                  dangerouslySetInnerHTML={{ __html: editedSanitizedSvg }}
                />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  <div className="p-2.5 rounded bg-black/45 border border-white/10 space-y-1 max-h-36 overflow-y-auto">
                    <div className="font-mono text-[10px] text-[#00f3ff] uppercase">SVG &lt;g&gt; Layers</div>
                    {svgLayers.map((l, idx) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() =>
                          setSvgLayers((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, visible: !item.visible } : item))
                          )
                        }
                        className="w-full flex items-center justify-between px-2 py-1 rounded bg-white/[0.03] font-mono text-[11px] text-slate-200"
                      >
                        <span className="truncate">{l.id}</span>
                        {l.visible ? <Eye className="w-3.5 h-3.5 text-[#00f3ff]" /> : <EyeOff className="w-3.5 h-3.5 text-slate-500" />}
                      </button>
                    ))}
                  </div>
                  <div className="p-2.5 rounded bg-black/45 border border-white/10 space-y-1 max-h-36 overflow-y-auto">
                    <div className="font-mono text-[10px] text-[#FF4500] uppercase">Editable &lt;text&gt; Nodes</div>
                    {svgTextEdits.map((t) => (
                      <input
                        key={t.index}
                        value={t.text}
                        onChange={(e) =>
                          setSvgTextEdits((prev) =>
                            prev.map((item) => (item.index === t.index ? { ...item, text: e.target.value } : item))
                          )
                        }
                        className="w-full px-2 py-1 rounded bg-black/60 border border-white/10 font-mono text-[10px] text-white"
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 4: Google Workspace Live Integration Hub */}
      {section === 'workspace' && (
        <div className="space-y-4">
          <div className="glass-panel rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-white">
                Google Workspace Live Integration Hub
              </h2>
              <p className="font-mono text-[11px] text-slate-400">
                Client-side OAuth Bearer flow (in-memory only) · Explicit confirmation gate before every write action
              </p>
            </div>
            {user ? (
              <div className="flex items-center gap-2 font-mono text-xs text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                <span>{user.email}</span>
                {!workspaceToken && (
                  <button
                    type="button"
                    onClick={() => ensureWorkspaceToken().catch((e) => setWsError(String(e)))}
                    className="px-2.5 py-1 rounded bg-[#00f3ff]/15 border border-[#00f3ff]/40 text-[#00f3ff] text-[11px]"
                  >
                    Refresh Workspace Token
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await signInWithGoogleWorkspace();
                    onSignedIn(res.user, res.workspaceToken);
                  } catch (err) {
                    setWsError(err instanceof Error ? err.message : 'Sign-in cancelled');
                  }
                }}
                className="flex items-center gap-2 px-4 py-2 rounded bg-white text-[#1f1f1f] font-medium text-xs hover:bg-slate-100"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign in with Google Workspace
              </button>
            )}
          </div>

          {wsError && (
            <div className="p-3 rounded bg-[#FF4500]/10 border border-[#FF4500]/40 font-mono text-xs text-[#FF4500]">
              {wsError}
            </div>
          )}

          {wsOutput && (
            <div className="p-3 rounded bg-[#00f3ff]/[0.06] border border-[#00f3ff]/35 font-mono text-xs text-slate-200 whitespace-pre-wrap">
              <div className="text-[10px] text-[#00f3ff] uppercase mb-1">{wsOutput.title}</div>
              {wsOutput.payload}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {/* Drive & Picker Metadata */}
            <div className="glass-panel rounded-lg p-3.5 space-y-2.5">
              <div className="flex items-center gap-2 font-display text-xs font-semibold text-white">
                <FolderOpen className="w-4 h-4 text-[#00f3ff]" />
                Drive &amp; Picker File Browser
              </div>
              <div className="flex gap-1.5">
                <input
                  value={pickerFilter}
                  onChange={(e) => setPickerFilter(e.target.value)}
                  placeholder="Filter Drive files..."
                  className="flex-1 px-2 py-1 rounded bg-black/60 border border-white/10 font-mono text-[11px] text-white"
                />
                <button
                  type="button"
                  onClick={handleListDriveFiles}
                  disabled={Boolean(wsBusy)}
                  className="px-2.5 py-1 rounded bg-[#00f3ff]/15 border border-[#00f3ff]/40 text-[#00f3ff] font-mono text-[11px]"
                >
                  Browse
                </button>
              </div>
              {driveFiles.length > 0 && (
                <div className="space-y-1 max-h-28 overflow-y-auto font-mono text-[10px]">
                  {driveFiles.map((f) => (
                    <div key={f.id} className="truncate text-slate-300">
                      • {f.name}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Docs, Slides, Sheets */}
            <div className="glass-panel rounded-lg p-3.5 space-y-2">
              <div className="flex items-center gap-2 font-display text-xs font-semibold text-white">
                <FileText className="w-4 h-4 text-[#00f3ff]" />
                Docs · Slides · Sheets Export
              </div>
              <p className="font-mono text-[10px] text-slate-400">
                Create live artifacts from current War Room state ({receipts.length} verified receipts).
              </p>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    confirmAndRun(
                      'Create Google Doc Report',
                      'Create a new Google Doc titled "Crabdeck War Room Mission Report" in your Drive?',
                      'Create Doc',
                      async (token) => {
                        const res = await fetch('https://docs.googleapis.com/v1/documents', {
                          method: 'POST',
                          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                          body: JSON.stringify({ title: `Crabdeck War Room Report ${new Date().toISOString().slice(0, 10)}` }),
                        });
                        const data = await res.json();
                        if (!res.ok) throw new Error(data.error?.message || 'Docs API error');
                        return `Created Google Doc ID: ${data.documentId} (${data.title})`;
                      }
                    )
                  }
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-white/5 border border-white/10 font-mono text-[11px] text-slate-200 hover:border-[#00f3ff]/50"
                >
                  <FileText className="w-3 h-3 text-[#00f3ff]" />
                  New Doc
                </button>
                <button
                  type="button"
                  onClick={() =>
                    confirmAndRun(
                      'Create Google Slides Deck',
                      'Create a new Google Slides executive brief deck in your Drive?',
                      'Create Slides',
                      async (token) => {
                        const res = await fetch('https://slides.googleapis.com/v1/presentations', {
                          method: 'POST',
                          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                          body: JSON.stringify({ title: `Crabdeck Claw Cloud City Brief ${new Date().toISOString().slice(0, 10)}` }),
                        });
                        const data = await res.json();
                        if (!res.ok) throw new Error(data.error?.message || 'Slides API error');
                        return `Created Slides Deck ID: ${data.presentationId}`;
                      }
                    )
                  }
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-white/5 border border-white/10 font-mono text-[11px] text-slate-200 hover:border-[#00f3ff]/50"
                >
                  <Presentation className="w-3 h-3 text-[#FF4500]" />
                  New Slides
                </button>
                <button
                  type="button"
                  onClick={() =>
                    confirmAndRun(
                      'Export KPIs to Google Sheets',
                      'Create a new Google Sheet containing Crabdeck district telemetry?',
                      'Create Sheet',
                      async (token) => {
                        const res = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
                          method: 'POST',
                          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            properties: { title: `Crabdeck District KPIs ${new Date().toISOString().slice(0, 10)}` },
                          }),
                        });
                        const data = await res.json();
                        if (!res.ok) throw new Error(data.error?.message || 'Sheets API error');
                        return `Created Google Sheet: ${data.spreadsheetUrl || data.spreadsheetId}`;
                      }
                    )
                  }
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-white/5 border border-white/10 font-mono text-[11px] text-slate-200 hover:border-[#00f3ff]/50"
                >
                  <Table2 className="w-3 h-3 text-emerald-400" />
                  New Sheet
                </button>
              </div>
            </div>

            {/* Tasks, Forms, Meet */}
            <div className="glass-panel rounded-lg p-3.5 space-y-2">
              <div className="flex items-center gap-2 font-display text-xs font-semibold text-white">
                <ListTodo className="w-4 h-4 text-[#FF4500]" />
                Tasks · Forms · Meet
              </div>
              <p className="font-mono text-[10px] text-slate-400">
                Dispatch operator tasks, incident audit forms, or instant War Room Meet rooms.
              </p>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    confirmAndRun(
                      'Create Google Task',
                      'Add a follow-up task "Verify Crabdeck 2-of-3 Quorum & Rule 5 Audit" to your default Tasks list?',
                      'Create Task',
                      async (token) => {
                        const res = await fetch('https://tasks.googleapis.com/tasks/v1/lists/@default/tasks', {
                          method: 'POST',
                          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            title: 'Verify Crabdeck 2-of-3 Quorum & Rule 5 Audit',
                            notes: `Synced from Crabdeck v6.6.3 (${receipts.length} receipts active).`,
                          }),
                        });
                        const data = await res.json();
                        if (!res.ok) throw new Error(data.error?.message || 'Tasks API error');
                        return `Created Google Task: ${data.title} (ID: ${data.id})`;
                      }
                    )
                  }
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-white/5 border border-white/10 font-mono text-[11px] text-slate-200 hover:border-[#00f3ff]/50"
                >
                  <ListTodo className="w-3 h-3 text-[#00f3ff]" />
                  Add Task
                </button>
                <button
                  type="button"
                  onClick={() =>
                    confirmAndRun(
                      'Create Google Form',
                      'Create an Incident Post-Mortem Review Form in Google Forms?',
                      'Create Form',
                      async (token) => {
                        const res = await fetch('https://forms.googleapis.com/v1/forms', {
                          method: 'POST',
                          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            info: { title: 'Crabdeck District 6 Incident Review' },
                          }),
                        });
                        const data = await res.json();
                        if (!res.ok) throw new Error(data.error?.message || 'Forms API error');
                        return `Created Google Form: ${data.responderUri || data.formId}`;
                      }
                    )
                  }
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-white/5 border border-white/10 font-mono text-[11px] text-slate-200 hover:border-[#00f3ff]/50"
                >
                  <ClipboardList className="w-3 h-3 text-purple-400" />
                  New Form
                </button>
                <button
                  type="button"
                  onClick={() =>
                    confirmAndRun(
                      'Create Google Meet War Room',
                      'Provision a live Google Meet space for incident coordination?',
                      'Create Meet Space',
                      async (token) => {
                        const res = await fetch('https://meet.googleapis.com/v2/spaces', {
                          method: 'POST',
                          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                          body: JSON.stringify({}),
                        });
                        const data = await res.json();
                        if (!res.ok) throw new Error(data.error?.message || 'Meet API error');
                        return `Provisioned Meet Space: ${data.meetingUri || data.name}`;
                      }
                    )
                  }
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-white/5 border border-white/10 font-mono text-[11px] text-slate-200 hover:border-[#00f3ff]/50"
                >
                  <Video className="w-3 h-3 text-emerald-400" />
                  Launch Meet
                </button>
              </div>
            </div>

            {/* Google Chat */}
            <div className="glass-panel rounded-lg p-3.5 space-y-2">
              <div className="flex items-center gap-2 font-display text-xs font-semibold text-white">
                <MessageSquare className="w-4 h-4 text-[#00f3ff]" />
                Google Chat Alerts
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={handleListChatSpaces}
                  className="px-2.5 py-1 rounded bg-white/5 border border-white/10 font-mono text-[11px] text-slate-200"
                >
                  List Spaces
                </button>
                <button
                  type="button"
                  disabled={!chatSpaceId}
                  onClick={() =>
                    confirmAndRun(
                      'Post Alert to Google Chat',
                      `Post Crabdeck health summary into space ${chatSpaceId}?`,
                      'Post Message',
                      async (token) => {
                        const res = await fetch(`https://chat.googleapis.com/v1/${chatSpaceId}/messages`, {
                          method: 'POST',
                          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            text: `[Crabdeck v6.6.3] War Room nominal: 100 active Crabs online, ${receipts.length} verified Rule 5 receipts.`,
                          }),
                        });
                        const data = await res.json();
                        if (!res.ok) throw new Error(data.error?.message || 'Chat post error');
                        return `Posted message to ${chatSpaceId} (${data.name})`;
                      }
                    )
                  }
                  className="px-2.5 py-1 rounded bg-[#00f3ff]/15 border border-[#00f3ff]/40 text-[#00f3ff] font-mono text-[11px] disabled:opacity-40"
                >
                  Post Status
                </button>
              </div>
              {chatSpaces.length > 0 && (
                <select
                  value={chatSpaceId}
                  onChange={(e) => setChatSpaceId(e.target.value)}
                  className="w-full px-2 py-1 rounded bg-black/60 border border-white/10 font-mono text-[10px] text-white"
                >
                  {chatSpaces.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.displayName || s.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Google Classroom */}
            <div className="glass-panel rounded-lg p-3.5 space-y-2">
              <div className="flex items-center gap-2 font-display text-xs font-semibold text-white">
                <GraduationCap className="w-4 h-4 text-emerald-400" />
                Google Classroom Courses
              </div>
              <p className="font-mono text-[10px] text-slate-400">
                Inspect Academy courses, coursework, and announcements directly via Classroom API.
              </p>
              <button
                type="button"
                onClick={handleListClassroom}
                className="px-2.5 py-1 rounded bg-white/5 border border-white/10 font-mono text-[11px] text-[#00f3ff] hover:border-[#00f3ff]/50"
              >
                Load Classroom Courses
              </button>
            </div>

            {/* Local Keep-Compatible Shift Notes */}
            <div className="glass-panel rounded-lg p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-display text-xs font-semibold text-white">
                  <StickyNote className="w-4 h-4 text-amber-400" />
                  Shift Notes (Keep-Compatible Export)
                </div>
              </div>
              <textarea
                rows={2}
                value={keepLocalNote}
                onChange={(e) => setKeepLocalNote(e.target.value)}
                className="w-full p-2 rounded bg-black/60 border border-white/10 font-mono text-[10px] text-slate-200"
              />
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([keepLocalNote], { type: 'text/plain;charset=utf-8' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'crabdeck_keep_note.txt';
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="px-2.5 py-1 rounded bg-white/5 border border-white/10 font-mono text-[10px] text-amber-300"
              >
                Export Note (.txt)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Confirmation Modal for Mutating Google Workspace API Actions */}
      {pendingConfirm && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#0d1018] border border-[#FF4500]/50 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#FF4500]">
                <AlertTriangle className="w-4 h-4" />
                <h3 className="font-display text-sm font-semibold text-white">{pendingConfirm.title}</h3>
              </div>
              <button type="button" onClick={() => setPendingConfirm(null)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="font-mono text-xs text-slate-300">{pendingConfirm.description}</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="px-3 py-1.5 rounded bg-white/5 border border-white/10 font-mono text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={pendingConfirm.execute}
                className="px-3.5 py-1.5 rounded bg-[#FF4500] text-white font-mono text-xs font-semibold hover:bg-[#ff5a1f]"
              >
                Confirm {pendingConfirm.actionLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
