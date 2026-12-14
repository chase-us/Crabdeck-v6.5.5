import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import { useCrabdeckStore, type Citizen } from '../store/useCrabdeckStore';
import manifest from '../../crabdeck.manifest.json';

type CameraPreset = 'overview' | 'citadel' | 'district6' | 'top';

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  overview: { pos: [22, 16, 24], target: [0, 1.5, 0] },
  citadel: { pos: [7, 6.5, 8], target: [0, 3.2, 0] },
  district6: { pos: [-14, 7, -10], target: [-6, 1.5, -5] },
  top: { pos: [0.1, 34, 4], target: [0, 0, 0] },
};

// Module-scoped scratch helpers for zero-GC animation loop
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

function createProceduralGridTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0d1018';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(0, 243, 255, 0.14)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 512; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0,0,0,0.65)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(canvas);
}

// Composite 8-part procedural Octo-Engine Sovereign Citadel Spire (bottom-center pivot y=0)
function buildOctoCitadelGroup(): THREE.Group {
  const group = new THREE.Group();

  const darkAlloy = new THREE.MeshStandardMaterial({
    color: 0x181d2b,
    metalness: 0.82,
    roughness: 0.28,
  });
  const mattePlinth = new THREE.MeshStandardMaterial({
    color: 0x10141f,
    metalness: 0.35,
    roughness: 0.72,
  });
  const cyanAccent = new THREE.MeshStandardMaterial({
    color: 0x00f3ff,
    emissive: 0x00a8b8,
    emissiveIntensity: 0.85,
    metalness: 0.6,
    roughness: 0.2,
  });
  const clawOrange = new THREE.MeshStandardMaterial({
    color: 0xff4500,
    emissive: 0x992600,
    emissiveIntensity: 0.55,
    metalness: 0.7,
    roughness: 0.3,
  });

  // 1. Hexagonal stepped base plinth
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.1, 0.8, 6), mattePlinth);
  plinth.position.y = 0.4;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // 2. Lathed metallic central core spire
  const lathePts = [
    new THREE.Vector2(0.0, 0.8),
    new THREE.Vector2(1.9, 0.8),
    new THREE.Vector2(1.45, 2.2),
    new THREE.Vector2(1.65, 4.4),
    new THREE.Vector2(1.0, 6.2),
    new THREE.Vector2(0.45, 7.6),
    new THREE.Vector2(0.0, 8.2),
  ];
  const core = new THREE.Mesh(new THREE.LatheGeometry(lathePts, 24), darkAlloy);
  core.castShadow = true;
  core.receiveShadow = true;
  group.add(core);

  // 3. Cyan telemetry ring collar
  const cyanRing = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.12, 16, 48), cyanAccent);
  cyanRing.rotation.x = Math.PI / 2;
  cyanRing.position.y = 3.2;
  group.add(cyanRing);

  // 4. Secondary upper orange control plane ring
  const orangeRing = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.08, 12, 40), clawOrange);
  orangeRing.rotation.x = Math.PI / 2;
  orangeRing.position.y = 5.4;
  group.add(orangeRing);

  // 5-8. Four bevelled structural flying buttresses around the spire
  const buttressShape = new THREE.Shape();
  buttressShape.moveTo(0, 0);
  buttressShape.lineTo(1.2, 0);
  buttressShape.lineTo(0.45, 3.8);
  buttressShape.lineTo(0, 4.2);
  buttressShape.closePath();
  const buttressGeo = new THREE.ExtrudeGeometry(buttressShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  buttressGeo.translate(0, 0, -0.12);

  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(buttressGeo, darkAlloy);
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    fin.position.set(Math.cos(angle) * 1.4, 0.75, Math.sin(angle) * 1.4);
    fin.rotation.y = -angle;
    fin.castShadow = true;
    group.add(fin);
  }

  // 9. Crown orbital telemetry beacon
  const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), cyanAccent);
  crown.position.y = 8.9;
  crown.name = 'citadel_crown';
  group.add(crown);

  return group;
}

// Composite 4-part District Beacon Tower (bottom-center pivot y=0)
function buildDistrictPylon(colorHex: string): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x161b28, metalness: 0.78, roughness: 0.32 });
  const matteTrim = new THREE.MeshStandardMaterial({ color: 0x0e121c, metalness: 0.25, roughness: 0.78 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.6,
    metalness: 0.5,
    roughness: 0.22,
  });

  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.05, 0.35, 6), matteTrim);
  foot.position.y = 0.175;
  g.add(foot);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.52, 2.4, 8), baseMat);
  shaft.position.y = 1.5;
  shaft.castShadow = true;
  g.add(shaft);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.06, 10, 24), accentMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 2.35;
  g.add(collar);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.65, 6), accentMat);
  cap.position.y = 3.05;
  g.add(cap);

  return g;
}

export function City3DCanvas() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const citizens = useCrabdeckStore((s) => s.citizens);
  const selectCitizen = useCrabdeckStore((s) => s.selectCitizen);

  const citizensRef = useRef<Citizen[]>(citizens);
  citizensRef.current = citizens;

  const [mode, setMode] = useState<'status' | 'thermal'>('status');
  const modeRef = useRef<'status' | 'thermal'>(mode);
  modeRef.current = mode;

  const [preset, setPreset] = useState<CameraPreset>('overview');
  const presetRef = useRef<CameraPreset | null>('overview');
  const [dockCollapsed, setDockCollapsed] = useState(false);

  useEffect(() => {
    presetRef.current = preset;
  }, [preset]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || 960;
    const height = container.clientHeight || 520;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0b10);
    scene.fog = new THREE.FogExp2(0x0a0b10, 0.015);

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 200);
    camera.position.set(22, 16, 24);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // Mandatory studio environment reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    // Warm key light + cool HemisphereLight fill + rim accent
    const keyLight = new THREE.DirectionalLight(0xffe8cc, 1.55);
    keyLight.position.set(18, 28, 16);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.left = -22;
    keyLight.shadow.camera.right = 22;
    keyLight.shadow.camera.top = 22;
    keyLight.shadow.camera.bottom = -22;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight(0x7dd3fc, 0x111827, 0.72);
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(0x00f3ff, 0.65);
    rimLight.position.set(-18, 12, -16);
    scene.add(rimLight);

    // Ground plane + procedural grid + contact shadow grounding
    const gridTex = createProceduralGridTexture();
    gridTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const floorMat = new THREE.MeshStandardMaterial({
      map: gridTex,
      roughness: 0.78,
      metalness: 0.22,
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(46, 64), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const shadowTex = createContactShadowTexture();
    const contactPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(11, 11),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.55 })
    );
    contactPlane.rotation.x = -Math.PI / 2;
    contactPlane.position.y = 0.02;
    scene.add(contactPlane);

    // Outer 1,440-minute UTC Ring Track (offset Y=+0.04 to prevent Z-fighting)
    const ringTrack = new THREE.Mesh(
      new THREE.RingGeometry(13.6, 14.3, 96),
      new THREE.MeshStandardMaterial({
        color: 0x00f3ff,
        emissive: 0x005f6b,
        emissiveIntensity: 0.45,
        roughness: 0.35,
        metalness: 0.7,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    ringTrack.rotation.x = -Math.PI / 2;
    ringTrack.position.y = 0.04;
    scene.add(ringTrack);

    // Central Octo-Engine Sovereign Citadel
    const citadel = buildOctoCitadelGroup();
    scene.add(citadel);

    // 9 District Pylons around inner ring (radius 8.8)
    manifest.districts.forEach((d, idx) => {
      const angle = (idx / manifest.districts.length) * Math.PI * 2;
      const pylon = buildDistrictPylon(d.color);
      pylon.position.set(Math.cos(angle) * 8.8, 0, Math.sin(angle) * 8.8);
      scene.add(pylon);
    });

    // InstancedMesh for all 126 LLM Citizen Nodes
    const nodeGeo = new THREE.CylinderGeometry(0.32, 0.42, 0.85, 6);
    nodeGeo.translate(0, 0.425, 0); // Bottom-center pivot flush on ground
    const nodeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.3,
      metalness: 0.65,
    });
    const maxCount = 140;
    const instanced = new THREE.InstancedMesh(nodeGeo, nodeMat, maxCount);
    instanced.frustumCulled = false;
    instanced.castShadow = !isSoftwareGl;
    instanced.receiveShadow = true;
    scene.add(instanced);

    const updateCitizenInstances = (elapsed: number) => {
      const list = citizensRef.current;
      instanced.count = Math.min(list.length, maxCount);
      for (let i = 0; i < instanced.count; i++) {
        const c = list[i];
        const angle = (c.utc_slot / 1440) * Math.PI * 2;
        const radius = c.district === 9 ? 16.5 : 11.4 + (c.district % 3) * 1.1;
        const pulse = c.status === 'RUNNING' ? 1.15 + Math.sin(elapsed * 4 + i) * 0.18 : 1.0;
        const heightScale = c.enabled ? (0.8 + (c.tokensBurned % 4000) / 3000) * pulse : 0.45;
        _dummy.position.set(Math.cos(angle) * radius, 0.02, Math.sin(angle) * radius);
        _dummy.rotation.set(0, -angle, 0);
        _dummy.scale.set(1, heightScale, 1);
        _dummy.updateMatrix();
        instanced.setMatrixAt(i, _dummy.matrix);

        if (modeRef.current === 'thermal') {
          const heat = Math.min(1, Math.max(0, (c.thermalC - 40) / 45));
          _color.setRGB(0.1 + heat * 0.9, 0.85 - heat * 0.65, 1.0 - heat * 0.9);
        } else if (!c.enabled) {
          _color.setHex(0x6d28d9);
        } else if (c.status === 'HEALING' || c.status === 'QUARANTINED') {
          _color.setHex(0xff4500);
        } else if (c.status === 'RUNNING') {
          _color.setHex(0x00f3ff);
        } else {
          _color.setHex(0x38bdf8);
        }
        instanced.setColorAt(i, _color);
      }
      instanced.instanceMatrix.needsUpdate = true;
      if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;
    };

    updateCitizenInstances(0);
    instanced.computeBoundingSphere();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.minDistance = 6;
    controls.maxDistance = 48;
    controls.target.set(0, 1.5, 0);
    controls.addEventListener('start', () => {
      presetRef.current = null;
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycaster for clicking any of the 126 citizen nodes
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObject(instanced);
      if (hits.length > 0 && hits[0].instanceId !== undefined) {
        const hitCitizen = citizensRef.current[hits[0].instanceId];
        if (hitCitizen) selectCitizen(hitCitizen.id);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      if (document.hidden) {
        frameId = window.setTimeout(tick, 350);
        return;
      }

      const dt = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();

      const crown = citadel.getObjectByName('citadel_crown');
      if (crown) {
        crown.rotation.y += dt * 0.9;
        crown.position.y = 8.9 + Math.sin(elapsed * 2.2) * 0.18;
      }

      if (presetRef.current) {
        const cfg = CAMERA_PRESETS[presetRef.current];
        _targetPos.set(...cfg.pos);
        _targetLook.set(...cfg.target);
        const alpha = 1 - Math.exp(-4.5 * dt);
        camera.position.lerp(_targetPos, alpha);
        controls.target.lerp(_targetLook, alpha);
        if (camera.position.distanceTo(_targetPos) < 0.08) {
          presetRef.current = null;
        }
      }

      updateCitizenInstances(elapsed);
      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 960;
      const h = container.clientHeight || 520;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      controls.dispose();
      nodeGeo.dispose();
      nodeMat.dispose();
      floorMat.dispose();
      gridTex.dispose();
      shadowTex.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [selectCitizen]);

  return (
    <div className="relative w-full h-[540px] rounded-xl overflow-hidden border border-white/10 bg-[#0a0b10]">
      <div ref={mountRef} className="w-full h-full" />

      {/* Minimal Top-Left Viewport Label (solid rgba surface, no backdrop-filter over WebGL) */}
      <div className="absolute top-3 left-3 z-10 px-3 py-1.5 rounded-lg bg-[#0d1018]/92 border border-white/10 text-xs text-slate-300 pointer-events-none">
        <span className="font-semibold text-white">3D Claw Cloud City Topology</span>
        <span className="mx-2 text-slate-600">·</span>
        <span className="font-mono text-[#00f3ff]">126 Instanced Crabs</span>
        <span className="mx-2 text-slate-600">·</span>
        <span>Click any spire node to inspect</span>
      </div>

      {/* Unified Collapsible Bottom Control Dock (solid rgba, <= 15% footprint) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center">
        <button
          type="button"
          onClick={() => setDockCollapsed((c) => !c)}
          className="mb-1 flex items-center gap-1.5 px-3 py-1 rounded-t-lg bg-[#0d1018]/94 border border-white/10 text-[11px] font-medium text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
        >
          {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          {dockCollapsed ? 'Show 3D Controls' : 'Hide Controls'}
        </button>

        {!dockCollapsed && (
          <div className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-xl bg-[#0d1018]/94 border border-white/12 shadow-xl">
            <div className="flex items-center gap-1 pr-2 border-r border-white/10">
              {(['overview', 'citadel', 'district6', 'top'] as CameraPreset[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPreset(key)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    preset === key
                      ? 'bg-[#00f3ff]/15 text-[#00f3ff] border border-[#00f3ff]/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {key === 'overview'
                    ? 'Overview'
                    : key === 'citadel'
                      ? 'Octo Citadel'
                      : key === 'district6'
                        ? 'D6 Gate'
                        : 'Top Ring'}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setMode('status')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                  mode === 'status' ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Status Mode
              </button>
              <button
                type="button"
                onClick={() => setMode('thermal')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                  mode === 'thermal' ? 'bg-[#FF4500]/20 text-[#FF4500]' : 'text-slate-400 hover:text-white'
                }`}
              >
                Thermal Heatmap
              </button>
              <button
                type="button"
                onClick={() => setPreset('overview')}
                className="p-1.5 rounded-md text-slate-400 hover:text-white cursor-pointer"
                title="Reset Camera"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
