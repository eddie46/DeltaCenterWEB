import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import type { WaveMenuId, WaveTelemetryState } from '../lib/waveIdSerial';

interface WaveIdBench3DProps {
  state: WaveTelemetryState;
  activeMenu: WaveMenuId;
  onSelectMenu: (menu: Exclude<WaveMenuId, 'beranda'>) => void;
  compact?: boolean;
}

type CameraPresetId = 'iso' | 'front' | 'screen' | 'ports' | 'solder';

interface CameraPreset {
  id: CameraPresetId;
  label: string;
  pos: [number, number, number];
  target: [number, number, number];
}

const CAMERA_PRESETS: CameraPreset[] = [
  { id: 'iso', label: 'Isometrik', pos: [4.2, 3.6, 5.2], target: [0.35, 0.72, 0.1] },
  { id: 'front', label: 'Depan', pos: [0.1, 2.2, 5.4], target: [0.1, 0.8, 0.1] },
  { id: 'screen', label: 'Layar TFT', pos: [-0.55, 2.05, 2.75], target: [-0.55, 0.96, 0.45] },
  { id: 'ports', label: 'Port & Probe', pos: [-0.3, 1.35, 3.55], target: [-0.3, 0.42, 0.95] },
  { id: 'solder', label: 'Solder C210', pos: [3.3, 2.35, 3.1], target: [2.45, 0.6, 0.0] },
];

// Reusable vectors for zero-GC animation/damping loop
const _desiredPos = new THREE.Vector3();
const _desiredTarget = new THREE.Vector3();
const _pointer = new THREE.Vector2();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/**
 * Generates procedural ESD Silicone Repair Mat texture (grid, screw slots, ruler).
 */
function createEsdMatTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#182433';
  ctx.fillRect(0, 0, 1024, 1024);

  // Fine anti-static matte speckle
  ctx.fillStyle = 'rgba(255, 255, 255, 0.018)';
  for (let i = 0; i < 1600; i++) {
    const x = (i * 197) % 1024;
    const y = (i * 353) % 1024;
    ctx.fillRect(x, y, 2, 2);
  }

  // Calibration workbench grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 1;
  for (let x = 64; x < 1024; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 48);
    ctx.lineTo(x, 976);
    ctx.stroke();
  }
  for (let y = 64; y < 1024; y += 64) {
    ctx.beginPath();
    ctx.moveTo(48, y);
    ctx.lineTo(976, y);
    ctx.stroke();
  }

  // Outer raised silicone lip frame
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
  ctx.lineWidth = 4;
  ctx.strokeRect(36, 36, 952, 952);

  // Recessed SMD screw compartments along front edge
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const bx = 76 + i * 110;
    ctx.fillStyle = '#131D2A';
    ctx.fillRect(bx, 868, 92, 64);
    ctx.strokeRect(bx, 868, 92, 64);
  }

  // Ruler ticks along bottom front edge
  ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.font = 'bold 14px "JetBrains Mono", monospace';
  ctx.fillText('ESD SAFE BENCH MAT · 500°C HEAT RESISTANT · DELTA CENTER', 76, 956);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Generates radial contact shadow texture for soft grounding under chassis & stand.
 */
function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 22, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
  grad.addColorStop(0.65, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(canvas);
}

/**
 * Generates anodized brushed metal texture for the aluminum faceplate silkscreen.
 */
function createFaceplateSilkscreen(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#181C23';
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle horizontal brushed aluminum grain
  for (let y = 0; y < 512; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(0, y, 1024, 1);
  }

  // Brand silkscreen top-left
  ctx.fillStyle = '#E2E8F0';
  ctx.font = 'bold 26px "JetBrains Mono", monospace';
  ctx.fillText('WAVEID · R-PHONE V3', 44, 48);

  ctx.fillStyle = '#38BDF8';
  ctx.font = '600 15px "JetBrains Mono", monospace';
  ctx.fillText('MULTI-FUNCTION WORKSTATION', 44, 72);

  // Subtle divider line
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(44, 88);
  ctx.lineTo(980, 88);
  ctx.stroke();

  // Bottom port silkscreen markings
  ctx.font = 'bold 16px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#38BDF8';
  ctx.fillText('USB IN/OUT', 135, 442);
  ctx.fillStyle = '#F87171';
  ctx.fillText('PSU +', 355, 442);
  ctx.fillStyle = '#94A3B8';
  ctx.fillText('GND -', 455, 442);
  ctx.fillStyle = '#FBBF24';
  ctx.fillText('PROBE', 615, 442);
  ctx.fillStyle = '#94A3B8';
  ctx.fillText('COM', 715, 442);
  ctx.fillStyle = '#FB923C';
  ctx.fillText('ENCODER', 865, 442);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Redraws live 2.8" IPS TFT Screen texture with real WaveID telemetry.
 */
function drawTftScreenCanvas(
  canvas: HTMLCanvasElement,
  state: WaveTelemetryState,
  activeMenu: WaveMenuId
) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = '#060A10';
  ctx.fillRect(0, 0, w, h);

  // Top status bar on TFT
  ctx.fillStyle = '#0E1726';
  ctx.fillRect(0, 0, w, 46);
  ctx.fillStyle = '#38BDF8';
  ctx.font = 'bold 20px "JetBrains Mono", monospace';
  ctx.fillText('WAVEID V3', 16, 30);

  ctx.fillStyle = state.connected ? '#34D399' : '#94A3B8';
  ctx.textAlign = 'right';
  ctx.font = 'bold 16px "JetBrains Mono", monospace';
  ctx.fillText(state.connected ? `USB OK · ${state.fwVersion}` : 'STANDBY', w - 16, 30);
  ctx.textAlign = 'left';

  // Active mode indicator strip
  const modeLabel: Record<WaveMenuId, string> = {
    beranda: 'ALL-IN-ONE MONITOR',
    usb: 'CH1 · USB DOCTOR',
    'psu-mbr': state.psu.ocpEnabled ? 'CH2 · DC PSU (OCP ON)' : 'CH2 · MBR SHORT KILLER',
    multimeter: `DMM · PROBE ${state.probe.activeMode}`,
    osc: 'DSO · INA3221 CH3',
    solder: `REWORK · SOLDER ${state.solder.tipName}`,
    rffe: 'MIPI RFFE SCANNER',
    uart: 'UART2 BOOT LOG',
    speaker: 'AF SPEAKER TESTER',
    setting: 'SYSTEM CONFIG',
  };

  ctx.fillStyle = '#1E293B';
  ctx.fillRect(16, 56, w - 32, 32);
  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 16px "JetBrains Mono", monospace';
  ctx.fillText(modeLabel[activeMenu], 28, 78);

  // Main live numeric readout based on active mode
  if (activeMenu === 'multimeter') {
    const val =
      state.probe.activeMode === 'VOLT'
        ? state.probe.voltDisplay
        : state.probe.activeMode === 'DIODE'
          ? state.probe.diodeState === 'SHORT'
            ? 'SHORT 0mV'
            : state.probe.diodeDisplay
          : state.probe.activeMode === 'OHM'
            ? state.probe.ohmDisplay
            : state.probe.tempDisplay;
    ctx.fillStyle = state.probe.diodeState === 'SHORT' ? '#F87171' : '#34D399';
    ctx.font = 'bold 64px "JetBrains Mono", monospace';
    ctx.fillText(val, 22, 178);
  } else if (activeMenu === 'solder') {
    ctx.fillStyle = '#FB923C';
    ctx.font = 'bold 68px "JetBrains Mono", monospace';
    ctx.fillText(`${state.solder.tempC}°C`, 22, 176);
    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 22px "JetBrains Mono", monospace';
    ctx.fillText(`SET ${state.solder.setTempC}°C  PWM ${state.solder.powerPct}%`, 24, 218);
  } else if (activeMenu === 'usb') {
    ctx.fillStyle = '#22D3EE';
    ctx.font = 'bold 54px "JetBrains Mono", monospace';
    ctx.fillText(`${state.usb.volt.toFixed(2)}V`, 20, 162);
    ctx.fillStyle = '#FBBF24';
    ctx.fillText(`${state.usb.curr.toFixed(3)}A`, 246, 162);
    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 18px "JetBrains Mono", monospace';
    ctx.fillText(
      `${state.usb.charge}  D+:${state.usb.dp.toFixed(2)}V  D-:${state.usb.dm.toFixed(2)}V`,
      22,
      204
    );
  } else {
    // PSU / MBR / Overview 2-row readout
    ctx.fillStyle = '#22D3EE';
    ctx.font = 'bold 54px "JetBrains Mono", monospace';
    ctx.fillText(`${state.psu.volt.toFixed(2)}V`, 20, 160);
    ctx.fillStyle = state.psu.ocpTripped ? '#F87171' : '#FBBF24';
    ctx.fillText(`${state.psu.curr.toFixed(3)}A`, 246, 160);
    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 17px "JetBrains Mono", monospace';
    ctx.fillText(
      `SET ${state.psu.setVolt.toFixed(1)}V · OCP ${state.psu.ocpThreshold.toFixed(1)}A · C210 ${state.solder.tempC}°C`,
      22,
      198
    );
  }

  // Mini live waveform grid at bottom of TFT
  const gx = 18;
  const gy = 224;
  const gw = w - 36;
  const gh = 114;
  ctx.fillStyle = '#09111B';
  ctx.fillRect(gx, gy, gw, gh);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.2)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(gx, gy + (gh / 4) * i);
    ctx.lineTo(gx + gw, gy + (gh / 4) * i);
    ctx.stroke();
  }
  for (let j = 1; j < 8; j++) {
    ctx.beginPath();
    ctx.moveTo(gx + (gw / 8) * j, gy);
    ctx.lineTo(gx + (gw / 8) * j, gy + gh);
    ctx.stroke();
  }

  // Plot actual curve (OSC samples or PSU/USB current history)
  const curveVals =
    activeMenu === 'osc' && state.osc.samples.length > 1
      ? state.osc.samples
      : activeMenu === 'usb' && state.usb.history.length > 1
        ? state.usb.history.map((p) => p.a)
        : state.psu.history.length > 1
          ? state.psu.history.map((p) => p.a)
          : [];

  if (curveVals.length > 1) {
    const maxV = Math.max(...curveVals, 1.0);
    const minV = Math.min(...curveVals, 0);
    const span = Math.max(maxV - minV, 0.2);
    ctx.strokeStyle = activeMenu === 'osc' ? '#22D3EE' : '#F59E0B';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    curveVals.forEach((v, idx) => {
      const px = gx + (idx / (curveVals.length - 1)) * gw;
      const py = gy + gh - 8 - ((v - minV) / span) * (gh - 16);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
  } else {
    // Baseline reference flatline at 0
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(gx + 4, gy + gh - 14);
    ctx.lineTo(gx + gw - 4, gy + gh - 14);
    ctx.stroke();
  }
}

/**
 * Redraws secondary 0.96" OLED status mini-screen.
 */
function drawMiniOledCanvas(canvas: HTMLCanvasElement, state: WaveTelemetryState) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = '#030712';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#38BDF8';
  ctx.font = 'bold 20px "JetBrains Mono", monospace';
  ctx.fillText('OLED STATUS', 12, 28);

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '18px "JetBrains Mono", monospace';
  ctx.fillText(`USB: ${state.usb.volt.toFixed(1)}V ${state.usb.curr.toFixed(2)}A`, 12, 62);
  ctx.fillText(`DMM: ${state.probe.activeMode}`, 12, 90);
  ctx.fillStyle = '#FB923C';
  ctx.fillText(`TIP: ${state.solder.tempC}°C`, 12, 118);
}

export function WaveIdBench3D({
  state,
  activeMenu,
  onSelectMenu,
  compact = false,
}: WaveIdBench3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const [activePreset, setActivePreset] = useState<CameraPresetId>('iso');
  const [hoveredHotspot, setHoveredHotspot] = useState<string | null>(null);
  const [webglLost, setWebglLost] = useState(false);

  // Refs synced with React props so WebGL canvas never remounts
  const stateRef = useRef(state);
  const activeMenuRef = useRef(activeMenu);
  const onSelectMenuRef = useRef(onSelectMenu);
  stateRef.current = state;
  activeMenuRef.current = activeMenu;
  onSelectMenuRef.current = onSelectMenu;

  // Imperative handles created inside Three.js setup
  const apiRef = useRef<{
    setCameraPreset: (preset: CameraPreset) => void;
    updateTelemetryVisuals: () => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = container.clientWidth || 960;
    const height = container.clientHeight || (compact ? 320 : 420);

    // 1. Scene & Studio Atmosphere
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0B1018');
    scene.fog = new THREE.FogExp2('#0B1018', 0.042);

    // 2. Camera
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 60);
    camera.position.set(4.2, 3.6, 5.2);

    // 3. Renderer (ACESFilmic + SRGB + Software GL guard)
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // 4. Mandatory RoomEnvironment IBL
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmremGenerator.dispose();

    // 5. Balanced 3-Point Studio Lighting (Warm Key + Cool Hemi Fill + Rim)
    const hemiLight = new THREE.HemisphereLight('#B8D4F8', '#1A202C', 0.65);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFF3E0', 2.2);
    keyLight.position.set(4.5, 7.5, 5.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 22;
    keyLight.shadow.camera.left = -5.5;
    keyLight.shadow.camera.right = 5.5;
    keyLight.shadow.camera.top = 5.5;
    keyLight.shadow.camera.bottom = -5.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#60A5FA', 1.15);
    rimLight.position.set(-5.0, 4.0, -4.5);
    scene.add(rimLight);

    // 6. Workbench ESD Silicone Mat + Ground Plane (Y = 0)
    const workbenchFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 36),
      new THREE.MeshStandardMaterial({ color: '#0C111A', roughness: 0.9, metalness: 0.05 })
    );
    workbenchFloor.rotation.x = -Math.PI / 2;
    workbenchFloor.position.y = -0.03;
    workbenchFloor.receiveShadow = true;
    scene.add(workbenchFloor);

    const esdMatTex = createEsdMatTexture(maxAniso);
    const esdMat = new THREE.Mesh(
      new THREE.BoxGeometry(8.6, 0.05, 5.4),
      new THREE.MeshStandardMaterial({
        map: esdMatTex,
        roughness: 0.78,
        metalness: 0.04,
      })
    );
    esdMat.position.set(0.55, 0.0, 0.25);
    esdMat.receiveShadow = true;
    scene.add(esdMat);

    // Soft radial contact shadow directly beneath chassis & solder stand
    const shadowTex = createContactShadowTexture();
    const chassisShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(4.8, 3.0),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      })
    );
    chassisShadow.rotation.x = -Math.PI / 2;
    chassisShadow.position.set(-0.2, 0.032, 0.0);
    scene.add(chassisShadow);

    const standShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.0, 2.2),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      })
    );
    standShadow.rotation.x = -Math.PI / 2;
    standShadow.position.set(2.55, 0.032, 0.05);
    scene.add(standShadow);

    // =========================================================================
    // 7. COMPOSITE 3D WAVEID / R-PHONE V3 WORKSTATION CHASSIS (12+ PARTS)
    // =========================================================================
    const workstationGroup = new THREE.Group();
    workstationGroup.position.set(-0.25, 0.025, 0.0);
    scene.add(workstationGroup);

    // Shared PBR Materials with distinct roughness/metalness contrast
    const brushedAlumMat = new THREE.MeshPhysicalMaterial({
      color: '#232A35',
      metalness: 0.85,
      roughness: 0.28,
      clearcoat: 0.15,
      clearcoatRoughness: 0.35,
    });
    const darkRubberMat = new THREE.MeshStandardMaterial({
      color: '#111318',
      metalness: 0.05,
      roughness: 0.88,
    });
    const chromeMetalMat = new THREE.MeshStandardMaterial({
      color: '#D4DBE6',
      metalness: 0.95,
      roughness: 0.16,
    });
    const brassMetalMat = new THREE.MeshStandardMaterial({
      color: '#D6A84A',
      metalness: 0.92,
      roughness: 0.22,
    });
    const cobaltTrimMat = new THREE.MeshStandardMaterial({
      color: '#2563EB',
      emissive: '#1D4ED8',
      emissiveIntensity: 0.45,
      roughness: 0.3,
      metalness: 0.4,
    });

    // Part 1: 4 Anti-Slip Rubber Feet (bottom-grounded)
    const footGeo = new THREE.CylinderGeometry(0.18, 0.2, 0.09, 20);
    [
      [-1.55, 0.045, -0.78],
      [1.55, 0.045, -0.78],
      [-1.55, 0.045, 0.78],
      [1.55, 0.045, 0.78],
    ].forEach(([fx, fy, fz]) => {
      const foot = new THREE.Mesh(footGeo, darkRubberMat);
      foot.position.set(fx, fy, fz);
      foot.castShadow = true;
      workstationGroup.add(foot);
    });

    // Part 2: CNC Extruded Angled Aluminum Main Body (sloped desktop bench ergonomics)
    const sideProfile = new THREE.Shape();
    sideProfile.moveTo(-1.05, 0.08);
    sideProfile.lineTo(1.05, 0.08);
    sideProfile.lineTo(1.05, 0.78); // front bottom lip height
    sideProfile.lineTo(0.45, 1.56); // angled top front edge (~22° display face)
    sideProfile.lineTo(-1.05, 1.56); // rear top deck
    sideProfile.closePath();

    const bodyGeo = new THREE.ExtrudeGeometry(sideProfile, {
      depth: 3.55,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 4,
    });
    bodyGeo.center();
    // Rotate so width (3.55) runs along X and angled face faces +Z
    bodyGeo.rotateY(Math.PI / 2);

    const chassisMesh = new THREE.Mesh(bodyGeo, brushedAlumMat);
    chassisMesh.position.set(0, 0.86, 0);
    chassisMesh.castShadow = true;
    chassisMesh.receiveShadow = true;
    workstationGroup.add(chassisMesh);

    // Part 3: Side Cooling Vent Slots (InstancedMesh for crisp low-draw-call detail)
    const ventGeo = new THREE.BoxGeometry(0.03, 0.045, 0.75);
    const ventInst = new THREE.InstancedMesh(ventGeo, darkRubberMat, 12);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 6; i++) {
      dummy.position.set(-1.84, 0.42 + i * 0.13, -0.2);
      dummy.updateMatrix();
      ventInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(1.84, 0.42 + i * 0.13, -0.2);
      dummy.updateMatrix();
      ventInst.setMatrixAt(i + 6, dummy.matrix);
    }
    ventInst.computeBoundingSphere();
    workstationGroup.add(ventInst);

    // Angled Front Faceplate Group (aligned precisely to the sloped front bezel)
    const frontSlopeAngle = -Math.atan2(1.05 - 0.45, 1.56 - 0.78); // ~ -0.65 rad
    const faceplateGroup = new THREE.Group();
    faceplateGroup.position.set(0, 1.18, 0.78);
    faceplateGroup.rotation.x = frontSlopeAngle;
    workstationGroup.add(faceplateGroup);

    // Part 4: Silkscreened Anodized Front Panel Plate
    const faceplateTex = createFaceplateSilkscreen(maxAniso);
    const faceplateMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.44, 1.14, 0.04),
      new THREE.MeshStandardMaterial({
        map: faceplateTex,
        metalness: 0.45,
        roughness: 0.42,
      })
    );
    faceplateMesh.receiveShadow = true;
    faceplateGroup.add(faceplateMesh);

    // Part 5: Live 2.8" IPS TFT Primary Display (Dynamic CanvasTexture)
    const tftCanvas = document.createElement('canvas');
    tftCanvas.width = 512;
    tftCanvas.height = 356;
    drawTftScreenCanvas(tftCanvas, stateRef.current, activeMenuRef.current);
    const tftTex = new THREE.CanvasTexture(tftCanvas);
    tftTex.colorSpace = THREE.SRGBColorSpace;
    tftTex.anisotropy = maxAniso;

    const tftScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(1.52, 0.82),
      new THREE.MeshStandardMaterial({
        map: tftTex,
        emissiveMap: tftTex,
        emissive: new THREE.Color('#FFFFFF'),
        emissiveIntensity: 0.82,
        roughness: 0.14,
        metalness: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    tftScreen.position.set(-0.56, 0.06, 0.026);
    faceplateGroup.add(tftScreen);

    // Recessed glossy glass cover over TFT
    const tftGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(1.56, 0.86),
      new THREE.MeshPhysicalMaterial({
        color: '#FFFFFF',
        transparent: true,
        opacity: 0.14,
        roughness: 0.05,
        metalness: 0.1,
        clearcoat: 1.0,
        depthWrite: false,
      })
    );
    tftGlass.position.set(-0.56, 0.06, 0.032);
    tftGlass.renderOrder = 2;
    faceplateGroup.add(tftGlass);

    // Part 6: Secondary 0.96" OLED Mini Display
    const oledCanvas = document.createElement('canvas');
    oledCanvas.width = 256;
    oledCanvas.height = 140;
    drawMiniOledCanvas(oledCanvas, stateRef.current);
    const oledTex = new THREE.CanvasTexture(oledCanvas);
    oledTex.colorSpace = THREE.SRGBColorSpace;
    oledTex.anisotropy = maxAniso;

    const oledScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.68, 0.36),
      new THREE.MeshStandardMaterial({
        map: oledTex,
        emissiveMap: oledTex,
        emissive: new THREE.Color('#FFFFFF'),
        emissiveIntensity: 0.85,
        roughness: 0.16,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    oledScreen.position.set(0.64, 0.25, 0.026);
    faceplateGroup.add(oledScreen);

    // Part 7: CNC Knurled Aluminum Rotary Encoder Knob (LatheGeometry)
    const knobGroup = new THREE.Group();
    knobGroup.position.set(1.3, 0.08, 0.04);
    faceplateGroup.add(knobGroup);

    const knobProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.24, 0.0),
      new THREE.Vector2(0.24, 0.04),
      new THREE.Vector2(0.21, 0.06),
      new THREE.Vector2(0.21, 0.24),
      new THREE.Vector2(0.18, 0.27),
      new THREE.Vector2(0.0, 0.27),
    ];
    const knobGeo = new THREE.LatheGeometry(knobProfile, 36);
    knobGeo.rotateX(Math.PI / 2);
    const knobMesh = new THREE.Mesh(knobGeo, chromeMetalMat);
    knobMesh.castShadow = true;
    knobGroup.add(knobMesh);

    const knobRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.22, 0.014, 12, 32),
      cobaltTrimMat
    );
    knobRing.position.z = 0.03;
    knobGroup.add(knobRing);

    const knobPointer = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, 0.1, 0.02),
      new THREE.MeshStandardMaterial({ color: '#38BDF8', emissive: '#0284C7', emissiveIntensity: 0.8 })
    );
    knobPointer.position.set(0, 0.09, 0.275);
    knobGroup.add(knobPointer);

    // Part 8: 4 Tactile Front Pushbuttons + Live Status LED Indicator
    const btnGeo = new THREE.CylinderGeometry(0.075, 0.082, 0.06, 20);
    btnGeo.rotateX(Math.PI / 2);
    const btnPositions = [
      [0.44, -0.18],
      [0.64, -0.18],
      [0.84, -0.18],
      [1.04, -0.18],
    ];
    btnPositions.forEach(([bx, by], idx) => {
      const btnMat = new THREE.MeshStandardMaterial({
        color: idx === 2 ? '#16A34A' : '#2D3440',
        roughness: 0.45,
        metalness: 0.2,
      });
      const btn = new THREE.Mesh(btnGeo, btnMat);
      btn.position.set(bx, by, 0.04);
      faceplateGroup.add(btn);
    });

    const statusLedMat = new THREE.MeshStandardMaterial({
      color: '#10B981',
      emissive: '#10B981',
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const statusLed = new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 16), statusLedMat);
    statusLed.position.set(1.3, 0.38, 0.03);
    faceplateGroup.add(statusLed);

    // =========================================================================
    // 8. LOWER FRONT IO BAY: USB PORTS + 4MM BANANA JACKS + CURVED PROBE LEADS
    // =========================================================================
    const lowerIoY = 0.42;
    const lowerIoZ = 1.1;

    // USB-A & USB-C Metal Port Housings (Left side)
    const usbAHousing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.08), chromeMetalMat);
    usbAHousing.position.set(-1.32, lowerIoY + 0.08, lowerIoZ);
    workstationGroup.add(usbAHousing);

    const usbATongue = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.04, 0.09),
      new THREE.MeshStandardMaterial({ color: '#2563EB', roughness: 0.4 })
    );
    usbATongue.position.set(-1.32, lowerIoY + 0.1, lowerIoZ + 0.005);
    workstationGroup.add(usbATongue);

    const usbCHousing = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.08), chromeMetalMat);
    usbCHousing.position.set(-1.32, lowerIoY - 0.1, lowerIoZ);
    workstationGroup.add(usbCHousing);

    // 4 Banana Terminal Sockets (PSU +, PSU -, DMM PROBE +, COM -)
    const buildBananaJack = (x: number, ringColor: string) => {
      const g = new THREE.Group();
      g.position.set(x, lowerIoY, lowerIoZ);

      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.115, 0.125, 0.12, 24),
        new THREE.MeshStandardMaterial({ color: ringColor, roughness: 0.38, metalness: 0.1 })
      );
      collar.rotation.x = Math.PI / 2;
      g.add(collar);

      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.068, 0.068, 0.14, 20),
        brassMetalMat
      );
      barrel.rotation.x = Math.PI / 2;
      g.add(barrel);

      const hole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.042, 0.042, 0.148, 16),
        darkRubberMat
      );
      hole.rotation.x = Math.PI / 2;
      g.add(hole);

      workstationGroup.add(g);
    };

    buildBananaJack(-0.58, '#DC2626'); // PSU +
    buildBananaJack(-0.2, '#1E293B');  // PSU GND
    buildBananaJack(0.42, '#F59E0B');  // DMM PROBE +
    buildBananaJack(0.8, '#1E293B');   // DMM COM -

    // Curved Silicone Multimeter Probe Cable + Needle Probe resting on ESD mat
    const buildProbeLead = (
      startX: number,
      endX: number,
      endZ: number,
      wireColor: string
    ) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(startX, lowerIoY, lowerIoZ + 0.08),
        new THREE.Vector3(startX + 0.08, 0.24, lowerIoZ + 0.55),
        new THREE.Vector3((startX + endX) * 0.5, 0.06, lowerIoZ + 0.95),
        new THREE.Vector3(endX, 0.075, endZ),
      ]);
      const cableMesh = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 28, 0.028, 10, false),
        new THREE.MeshStandardMaterial({ color: wireColor, roughness: 0.62, metalness: 0.05 })
      );
      cableMesh.castShadow = true;
      workstationGroup.add(cableMesh);

      // Probe Pen Handle resting flush on mat
      const handleGroup = new THREE.Group();
      handleGroup.position.set(endX, 0.075, endZ);
      handleGroup.rotation.y = startX > 0.6 ? -0.42 : 0.35;

      const handleBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.048, 0.055, 0.72, 16),
        new THREE.MeshStandardMaterial({ color: wireColor, roughness: 0.45, metalness: 0.08 })
      );
      handleBody.rotation.x = Math.PI / 2;
      handleBody.position.z = 0.34;
      handleBody.castShadow = true;
      handleGroup.add(handleBody);

      const needleTip = new THREE.Mesh(
        new THREE.ConeGeometry(0.016, 0.22, 12),
        chromeMetalMat
      );
      needleTip.rotation.x = Math.PI / 2;
      needleTip.position.z = 0.81;
      handleGroup.add(needleTip);

      workstationGroup.add(handleGroup);
    };

    buildProbeLead(0.42, 0.15, 2.02, '#DC2626'); // Red probe
    buildProbeLead(0.8, 1.05, 1.98, '#1E293B');  // Black COM probe

    // =========================================================================
    // 9. C210 MICRO-SOLDERING STATION STAND & HANDLE (RIGHT SIDE OF BENCH)
    // =========================================================================
    const solderGroup = new THREE.Group();
    solderGroup.position.set(2.55, 0.025, 0.05);
    scene.add(solderGroup);

    // Weighted Brushed Steel Base
    const standBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.12, 0.14, 1.48),
      brushedAlumMat
    );
    standBase.position.y = 0.07;
    standBase.castShadow = true;
    standBase.receiveShadow = true;
    solderGroup.add(standBase);

    // Brass Tip-Cleaning Wool Cup
    const brassCup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.25, 0.18, 24),
      brassMetalMat
    );
    brassCup.position.set(0, 0.19, 0.36);
    brassCup.castShadow = true;
    solderGroup.add(brassCup);

    // Angled Cradle Pillar
    const cradlePillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.22, 0.78, 20),
      brushedAlumMat
    );
    cradlePillar.position.set(0, 0.48, -0.25);
    cradlePillar.rotation.x = 0.38;
    cradlePillar.castShadow = true;
    solderGroup.add(cradlePillar);

    // C210 Ergonomic Micro-Soldering Pen Handle (docked in cradle)
    const ironGroup = new THREE.Group();
    ironGroup.position.set(0, 0.78, -0.18);
    ironGroup.rotation.x = 0.62;
    solderGroup.add(ironGroup);

    const ironGrip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.095, 1.05, 20),
      darkRubberMat
    );
    ironGrip.position.y = 0.35;
    ironGrip.castShadow = true;
    ironGroup.add(ironGrip);

    const ironCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.095, 0.08, 20),
      new THREE.MeshStandardMaterial({ color: '#EA580C', metalness: 0.55, roughness: 0.3 })
    );
    ironCollar.position.y = -0.14;
    ironGroup.add(ironCollar);

    const ironBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.055, 0.58, 16),
      chromeMetalMat
    );
    ironBarrel.position.y = -0.46;
    ironGroup.add(ironBarrel);

    const ironTipMat = new THREE.MeshStandardMaterial({
      color: '#CBD5E1',
      emissive: '#F97316',
      emissiveIntensity: 0.0,
      metalness: 0.9,
      roughness: 0.2,
    });
    const ironTip = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.16, 16), ironTipMat);
    ironTip.rotation.x = Math.PI;
    ironTip.position.y = -0.82;
    ironGroup.add(ironTip);

    // =========================================================================
    // 10. SIMPLIFIED INTERACTIVE RAYCAST HITBOXES (LAYER 1)
    // =========================================================================
    const hitboxMeshes: THREE.Mesh[] = [];
    const registerHotspot = (
      size: [number, number, number],
      pos: [number, number, number],
      menuId: Exclude<WaveMenuId, 'beranda'>,
      label: string,
      parent: THREE.Object3D = workstationGroup
    ) => {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(size[0], size[1], size[2]),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      box.position.set(pos[0], pos[1], pos[2]);
      box.userData = { menuId, label };
      parent.add(box);
      hitboxMeshes.push(box);
    };

    registerHotspot([1.65, 0.95, 0.25], [-0.56, 0.06, 0.06], 'osc', 'Layar TFT · Buka Oscilloscope', faceplateGroup);
    registerHotspot([0.75, 0.75, 0.35], [1.3, 0.08, 0.12], 'psu-mbr', 'Rotary Knob · Buka PSU & MBR', faceplateGroup);
    registerHotspot([0.55, 0.45, 0.35], [-1.32, lowerIoY, lowerIoZ + 0.05], 'usb', 'Port USB · Buka USB Doctor');
    registerHotspot([0.82, 0.36, 0.35], [-0.39, lowerIoY, lowerIoZ + 0.08], 'psu-mbr', 'Terminal PSU · Buka PSU & MBR');
    registerHotspot([1.2, 0.42, 1.45], [0.6, 0.22, 1.65], 'multimeter', 'Probe DMM · Buka Multimeter');
    registerHotspot([1.25, 1.55, 1.6], [0, 0.75, 0], 'solder', 'Station C210 · Buka Solder C210', solderGroup);

    // =========================================================================
    // 11. ORBIT CONTROLS & ON-DEMAND RENDER ENGINE (SOFTWARE WEBGL SAFE)
    // =========================================================================
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0.35, 0.72, 0.1);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 2.4;
    controls.maxDistance = 12.0;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.update();

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let isTransitioning = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        renderDirty = false;
        const dt = Math.min((now - lastTime) / 1000, 0.05);
        lastTime = now;

        if (isTransitioning) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _desiredPos.x, 7, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _desiredPos.y, 7, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _desiredPos.z, 7, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _desiredTarget.x, 7, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _desiredTarget.y, 7, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _desiredTarget.z, 7, dt);

          const distPos = camera.position.distanceTo(_desiredPos);
          const distTgt = controls.target.distanceTo(_desiredTarget);
          if (distPos < 0.02 && distTgt < 0.02) {
            camera.position.copy(_desiredPos);
            controls.target.copy(_desiredTarget);
            isTransitioning = false;
          } else {
            renderDirty = true;
          }
        }

        const needsDamp = controls.update();
        if (needsDamp && !isSoftwareGl) {
          renderDirty = true;
        }

        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    // Cancel camera preset glide as soon as user drags
    const onControlStart = () => {
      isTransitioning = false;
    };
    const onControlChange = () => {
      requestRender();
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    // Throttled Raycasting for Hover & Click Hotspots
    const raycaster = new THREE.Raycaster();
    let pointerDownPos = { x: 0, y: 0 };
    let lastMoveTs = 0;

    const getHitHotspot = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_pointer, camera);
      const hits = raycaster.intersectObjects(hitboxMeshes, false);
      return hits[0]?.object ?? null;
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastMoveTs < 40) return;
      lastMoveTs = now;
      const hit = getHitHotspot(e.clientX, e.clientY);
      const label = hit ? String(hit.userData.label) : null;
      setHoveredHotspot(label);
      renderer.domElement.style.cursor = label ? 'pointer' : 'grab';
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return; // was orbit drag, not click
      const hit = getHitHotspot(e.clientX, e.clientY);
      if (hit?.userData.menuId) {
        onSelectMenuRef.current(hit.userData.menuId as Exclude<WaveMenuId, 'beranda'>);
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglLost(true);
    };
    const onContextRestored = () => {
      setWebglLost(false);
      requestRender();
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // ResizeObserver for crisp container responsiveness
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const nw = Math.max(300, Math.floor(entry.contentRect.width));
      const nh = Math.max(240, Math.floor(entry.contentRect.height));
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      requestRender();
    });
    resizeObserver.observe(container);

    // Pre-warm shaders on GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Expose imperative update hook
    apiRef.current = {
      setCameraPreset: (preset: CameraPreset) => {
        _desiredPos.set(...preset.pos);
        _desiredTarget.set(...preset.target);
        if (isSoftwareGl) {
          camera.position.copy(_desiredPos);
          controls.target.copy(_desiredTarget);
          isTransitioning = false;
        } else {
          isTransitioning = true;
        }
        requestRender();
      },
      updateTelemetryVisuals: () => {
        const s = stateRef.current;
        const menu = activeMenuRef.current;

        // Redraw live TFT & mini OLED textures
        drawTftScreenCanvas(tftCanvas, s, menu);
        tftTex.needsUpdate = true;
        drawMiniOledCanvas(oledCanvas, s);
        oledTex.needsUpdate = true;

        // Rotate rotary encoder knob based on PSU voltage or Solder temp
        knobGroup.rotation.z =
          menu === 'solder'
            ? -((s.solder.setTempC - 150) / 300) * Math.PI * 1.5
            : -((s.psu.setVolt - 1.25) / 28.75) * Math.PI * 1.5;

        // Update physical status LED color
        if (s.psu.ocpTripped || s.psu.mbrOutput) {
          statusLedMat.color.set('#EF4444');
          statusLedMat.emissive.set('#EF4444');
        } else if (s.psu.psuOutput) {
          statusLedMat.color.set('#10B981');
          statusLedMat.emissive.set('#10B981');
        } else if (s.solder.tempC > 120) {
          statusLedMat.color.set('#F97316');
          statusLedMat.emissive.set('#F97316');
        } else {
          statusLedMat.color.set('#38BDF8');
          statusLedMat.emissive.set('#38BDF8');
        }

        // Glow C210 iron tip proportionally when hot (> 150°C)
        const heatRatio = Math.min(1, Math.max(0, (s.solder.tempC - 140) / 260));
        ironTipMat.emissiveIntensity = heatRatio * 1.4;

        requestRender();
      },
    };

    requestRender();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry?.dispose();
          const mat = mesh.material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat?.dispose();
        }
      });

      esdMatTex.dispose();
      shadowTex.dispose();
      faceplateTex.dispose();
      tftTex.dispose();
      oledTex.dispose();
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      apiRef.current = null;
    };
  }, [compact]);

  // Sync live telemetry onto the 3D TFT/OLED displays without remounting WebGL
  useEffect(() => {
    apiRef.current?.updateTelemetryVisuals();
  }, [state, activeMenu]);

  const handlePresetClick = (preset: CameraPreset) => {
    setActivePreset(preset.id);
    apiRef.current?.setCameraPreset(preset);
  };

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-zinc-800 bg-[#0B1018] ${
        compact ? 'h-[300px] sm:h-[340px]' : 'h-[360px] sm:h-[430px]'
      }`}
    >
      {/* Isolated WebGL Mount Container */}
      <div ref={mountRef} className="h-full w-full" />

      {/* Fallback when WebGL context is lost */}
      {webglLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0B1018] p-6 text-center">
          <p className="font-mono text-xs text-zinc-400">
            Konteks grafis 3D sedang dipulihkan...
          </p>
        </div>
      )}

      {/* Minimal Top-Left Hardware Spec Label (zero pill clutter, solid backing, no backdrop-filter) */}
      <div className="pointer-events-none absolute top-3.5 left-3.5 z-10 rounded-lg border border-zinc-800 bg-[#0B1018]/92 px-3 py-1.5">
        <p className="font-mono text-[11px] font-semibold text-zinc-100">
          WaveID / R-Phone V3 · 3D Workstation
        </p>
        <p className="font-mono text-[10px] text-zinc-400">
          {hoveredHotspot ?? 'Geser untuk putar 360° · Klik port / layar / solder'}
        </p>
      </div>

      {/* Collapsible Unified Bottom Camera Dock (Zero Viewport Occlusion, no backdrop-filter) */}
      <div className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="mb-1.5 inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-[#0B1018]/95 px-2.5 py-1 font-mono text-[10px] font-medium text-zinc-300 transition-colors hover:border-blue-500 hover:text-white"
        >
          {dockOpen ? (
            <>
              <ChevronDown className="h-3 w-3" aria-hidden="true" />
              <span>Sembunyikan Sudut</span>
            </>
          ) : (
            <>
              <ChevronUp className="h-3 w-3" aria-hidden="true" />
              <span>Sudut Kamera 3D</span>
            </>
          )}
        </button>

        {dockOpen && (
          <div className="flex max-w-[92vw] items-center gap-1 overflow-x-auto rounded-lg border border-zinc-800 bg-[#0B1018]/95 p-1">
            {CAMERA_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => handlePresetClick(preset)}
                className={`min-h-8 shrink-0 rounded-md px-2.5 font-mono text-[11px] font-medium whitespace-nowrap transition-colors ${
                  activePreset === preset.id
                    ? 'bg-blue-600 text-white'
                    : 'text-zinc-300 hover:bg-zinc-800 hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handlePresetClick(CAMERA_PRESETS[0])}
              title="Reset Kamera"
              aria-label="Reset Kamera 3D"
              className="inline-flex min-h-8 shrink-0 items-center justify-center rounded-md px-2 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
