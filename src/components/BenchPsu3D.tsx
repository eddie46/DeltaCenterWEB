import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import type { WaveTelemetryState } from '../lib/waveIdSerial';
import {
  createBenchStudioRig,
  disposeSceneObjects,
  type CameraPreset,
} from './three/benchShared';

interface BenchPsu3DProps {
  state: WaveTelemetryState;
  onToggleOutput: () => void;
  onSwitchMode: (mode: 'PSU' | 'MBR') => void;
  onSetVoltage: (volts: number) => void;
  onResetOcp: () => void;
}

const PSU_CAMERA_PRESETS: CameraPreset[] = [
  { id: 'iso', label: 'Isometrik', pos: [3.2, 2.55, 4.75], target: [0.0, 0.98, 0.25] },
  { id: 'front', label: 'Panel Depan', pos: [0.0, 1.25, 4.55], target: [0.0, 1.05, 0.2] },
  { id: 'display', label: 'Layar LED', pos: [-0.65, 1.48, 2.75], target: [-0.65, 1.32, 0.7] },
  { id: 'terminals', label: 'Terminal & Kabel', pos: [0.35, 1.05, 3.2], target: [0.3, 0.42, 1.1] },
];

const _desiredPos = new THREE.Vector3();
const _desiredTarget = new THREE.Vector3();
const _pointer = new THREE.Vector2();

/**
 * Draws brushed anodized aluminum faceplate texture for a real Korad/Sugon style Bench DC PSU.
 */
function createPsuFaceplateTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 640;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1B2029';
  ctx.fillRect(0, 0, 1024, 640);

  // Fine brushed grain
  for (let y = 0; y < 640; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(0, y, 1024, 1);
  }

  // Header brand bar
  ctx.fillStyle = '#E2E8F0';
  ctx.font = 'bold 28px "JetBrains Mono", monospace';
  ctx.fillText('DELTA PSU-3005D · MBR SHORT KILLER', 40, 50);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText('DC 1.25–30V / 5A · WAVEID CH2', 984, 50);
  ctx.textAlign = 'left';

  // Hairline accent rule
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(40, 68);
  ctx.lineTo(984, 68);
  ctx.stroke();

  // Knob labels (right side)
  ctx.textAlign = 'center';
  ctx.fillStyle = '#38BDF8';
  ctx.font = 'bold 17px "JetBrains Mono", monospace';
  ctx.fillText('VOLTAGE ADJ', 725, 310);

  ctx.fillStyle = '#FBBF24';
  ctx.fillText('OCP LIMIT (A)', 905, 310);

  // Memory button labels (below display)
  ctx.fillStyle = '#CBD5E1';
  ctx.font = 'bold 15px "JetBrains Mono", monospace';
  const memLabels = ['M1 · 1.8V', 'M2 · 4.2V', 'M3 · 5.0V', 'M4 · 12V'];
  memLabels.forEach((lbl, idx) => {
    ctx.fillText(lbl, 118 + idx * 124, 434);
  });

  // Output & Mode labels
  ctx.fillStyle = '#94A3B8';
  ctx.font = 'bold 15px "JetBrains Mono", monospace';
  ctx.fillText('POWER', 110, 594);
  ctx.fillText('MODE', 278, 594);
  ctx.fillStyle = '#34D399';
  ctx.fillText('OUT ON/OFF', 450, 594);

  // Binding post labels (lower right)
  ctx.fillStyle = '#F87171';
  ctx.font = 'bold 20px "JetBrains Mono", monospace';
  ctx.fillText('OUTPUT +', 672, 596);
  ctx.fillStyle = '#4ADE80';
  ctx.fillText('GND', 798, 596);
  ctx.fillStyle = '#94A3B8';
  ctx.fillText('OUTPUT −', 920, 596);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Redraws live 7-segment Bench PSU / MBR LED screen CanvasTexture.
 */
function drawPsuLedDisplay(canvas: HTMLCanvasElement, state: WaveTelemetryState) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  const isMbr = !state.psu.ocpEnabled;
  const outOn = isMbr ? state.psu.mbrOutput : state.psu.psuOutput;

  // Deep smoked acrylic LED bezel background
  ctx.fillStyle = '#05070B';
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal scanlines
  ctx.fillStyle = 'rgba(255,255,255,0.015)';
  for (let y = 0; y < h; y += 4) {
    ctx.fillRect(0, y, w, 1);
  }

  // Top status annunciator strip (CV / CC / OCP / MBR / OUT)
  const badges = [
    { label: isMbr ? 'MBR MODE' : 'PSU CV', active: true, color: isMbr ? '#EF4444' : '#38BDF8' },
    { label: 'OCP', active: state.psu.ocpEnabled, color: state.psu.ocpTripped ? '#EF4444' : '#10B981' },
    { label: 'TRIP!', active: state.psu.ocpTripped, color: '#EF4444' },
    { label: state.psu.pwmEnabled && isMbr ? `PWM ${state.psu.pwmDur}ms` : 'DC OUT', active: outOn, color: outOn ? (isMbr ? '#EF4444' : '#10B981') : '#475569' },
  ];

  let bx = 22;
  ctx.font = 'bold 17px "JetBrains Mono", monospace';
  badges.forEach((b) => {
    const bw = b.label.length * 12 + 22;
    ctx.fillStyle = b.active ? `${b.color}28` : '#0F1520';
    ctx.fillRect(bx, 16, bw, 30);
    ctx.strokeStyle = b.active ? b.color : '#1E293B';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, 16, bw, 30);
    ctx.fillStyle = b.active ? b.color : '#334155';
    ctx.fillText(b.label, bx + 11, 37);
    bx += bw + 12;
  });

  // Dim unlit "88.88" ghost segments behind real digits (classic benchtop PSU look!)
  ctx.font = 'bold 92px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(34, 211, 238, 0.08)';
  ctx.fillText('88.88', 24, 152);
  ctx.fillStyle = isMbr ? 'rgba(239, 68, 68, 0.08)' : 'rgba(251, 191, 36, 0.08)';
  ctx.fillText('8.888', 24, 256);

  // Live glowing Voltage LED numerals
  const voltStr = state.psu.volt.toFixed(2).padStart(5, '0');
  ctx.fillStyle = outOn ? '#22D3EE' : '#0E7490';
  ctx.fillText(voltStr, 24, 152);

  ctx.font = 'bold 40px "JetBrains Mono", monospace';
  ctx.fillStyle = '#38BDF8';
  ctx.fillText('V', 316, 152);

  // Live glowing Current LED numerals
  const currStr = state.psu.curr.toFixed(3);
  ctx.font = 'bold 92px "JetBrains Mono", monospace';
  ctx.fillStyle = state.psu.ocpTripped
    ? '#EF4444'
    : isMbr
      ? '#F87171'
      : outOn
        ? '#FBBF24'
        : '#92400E';
  ctx.fillText(currStr, 24, 256);

  ctx.font = 'bold 40px "JetBrains Mono", monospace';
  ctx.fillStyle = isMbr ? '#F87171' : '#FBBF24';
  ctx.fillText('A', 316, 256);

  // Right-side Setpoint & Power Telemetry Column
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(372, 66);
  ctx.lineTo(372, 286);
  ctx.stroke();

  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.fillStyle = '#64748B';
  ctx.fillText('SET VOLT', 392, 94);
  ctx.font = 'bold 28px "JetBrains Mono", monospace';
  ctx.fillStyle = '#E2E8F0';
  ctx.fillText(`${state.psu.setVolt.toFixed(2)}V`, 392, 128);

  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.fillStyle = '#64748B';
  ctx.fillText(isMbr ? 'MAX PEAK' : 'SET OCP', 392, 168);
  ctx.font = 'bold 28px "JetBrains Mono", monospace';
  ctx.fillStyle = isMbr ? '#F87171' : '#34D399';
  ctx.fillText(
    isMbr ? `${state.psu.peakCurr.toFixed(2)}A` : `${state.psu.ocpThreshold.toFixed(1)}A`,
    392,
    202
  );

  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.fillStyle = '#64748B';
  ctx.fillText('POWER', 392, 240);
  ctx.font = 'bold 26px "JetBrains Mono", monospace';
  ctx.fillStyle = '#38BDF8';
  ctx.fillText(`${(state.psu.volt * state.psu.curr).toFixed(2)}W`, 392, 274);

  // Bottom bargraph meter inside LED display
  const barY = 300;
  const barW = w - 44;
  const segCount = 32;
  const maxScale = isMbr ? 5.0 : Math.max(3.0, state.psu.ocpThreshold);
  const activeSegs = Math.round(Math.min(1, state.psu.curr / maxScale) * segCount);
  const segW = barW / segCount;

  for (let i = 0; i < segCount; i++) {
    const lit = i < activeSegs;
    const ratio = i / segCount;
    ctx.fillStyle = !lit
      ? '#111827'
      : ratio > 0.8 || isMbr
        ? '#EF4444'
        : ratio > 0.55
          ? '#F59E0B'
          : '#10B981';
    ctx.fillRect(22 + i * segW, barY, segW - 3, 18);
  }
}

export function BenchPsu3D({
  state,
  onToggleOutput,
  onSwitchMode,
  onSetVoltage,
  onResetOcp,
}: BenchPsu3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const [activePreset, setActivePreset] = useState('iso');
  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null);
  const [webglLost, setWebglLost] = useState(false);

  const stateRef = useRef(state);
  const callbacksRef = useRef({ onToggleOutput, onSwitchMode, onSetVoltage, onResetOcp });
  stateRef.current = state;
  callbacksRef.current = { onToggleOutput, onSwitchMode, onSetVoltage, onResetOcp };

  const apiRef = useRef<{
    setCameraPreset: (preset: CameraPreset) => void;
    syncVisuals: () => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 960;
    const height = container.clientHeight || 400;

    const rig = createBenchStudioRig(container, width, height, [8.2, 5.2]);
    const { scene, renderer, envRT, esdMatTex, shadowTex, maxAniso, isSoftwareGl } = rig;

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 60);
    camera.position.set(3.2, 2.55, 4.75);

    // Soft contact shadow under heavy PSU chassis
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(5.1, 3.8),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
      })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0, 0.032, -0.08);
    scene.add(contactShadow);

    // =========================================================================
    // BENCHTOP DC POWER SUPPLY / MBR SHORT KILLER (KORAD / SUGON STYLE)
    // =========================================================================
    const psuGroup = new THREE.Group();
    psuGroup.position.set(0, 0.025, -0.15);
    scene.add(psuGroup);

    const chassisMat = new THREE.MeshPhysicalMaterial({
      color: '#252B36',
      metalness: 0.72,
      roughness: 0.36,
      clearcoat: 0.12,
      clearcoatRoughness: 0.4,
    });
    const darkRubberMat = new THREE.MeshStandardMaterial({
      color: '#11141B',
      roughness: 0.88,
      metalness: 0.05,
    });
    const bezelMat = new THREE.MeshStandardMaterial({
      color: '#171B22',
      roughness: 0.55,
      metalness: 0.25,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#DCE3EE',
      metalness: 0.94,
      roughness: 0.18,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#D6A84A',
      metalness: 0.9,
      roughness: 0.24,
    });

    // 1. 4 Heavy Rubber Feet (grounded at Y = 0)
    const footGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.14, 24);
    [
      [-1.55, 0.07, -1.05],
      [1.55, 0.07, -1.05],
      [-1.55, 0.07, 0.78],
      [1.55, 0.07, 0.78],
    ].forEach(([fx, fy, fz]) => {
      const foot = new THREE.Mesh(footGeo, darkRubberMat);
      foot.position.set(fx, fy, fz);
      foot.castShadow = true;
      psuGroup.add(foot);
    });

    // 2. Main Powder-Coated Steel Bench PSU Housing (beveled ExtrudeGeometry)
    const bodyW = 3.76;
    const bodyH = 2.08;
    const bodyD = 2.42;
    const r = 0.08;
    const chassisShape = new THREE.Shape();
    chassisShape.moveTo(-bodyW / 2 + r, -bodyH / 2);
    chassisShape.lineTo(bodyW / 2 - r, -bodyH / 2);
    chassisShape.quadraticCurveTo(bodyW / 2, -bodyH / 2, bodyW / 2, -bodyH / 2 + r);
    chassisShape.lineTo(bodyW / 2, bodyH / 2 - r);
    chassisShape.quadraticCurveTo(bodyW / 2, bodyH / 2, bodyW / 2 - r, bodyH / 2);
    chassisShape.lineTo(-bodyW / 2 + r, bodyH / 2);
    chassisShape.quadraticCurveTo(-bodyW / 2, bodyH / 2, -bodyW / 2, bodyH / 2 - r);
    chassisShape.lineTo(-bodyW / 2, -bodyH / 2 + r);
    chassisShape.quadraticCurveTo(-bodyW / 2, -bodyH / 2, -bodyW / 2 + r, -bodyH / 2);

    const chassisGeo = new THREE.ExtrudeGeometry(chassisShape, {
      depth: bodyD,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 3,
    });
    chassisGeo.center();
    const chassisMesh = new THREE.Mesh(chassisGeo, chassisMat);
    chassisMesh.position.set(0, 1.18, -0.15);
    chassisMesh.castShadow = true;
    chassisMesh.receiveShadow = true;
    psuGroup.add(chassisMesh);

    // 3. Molded Front Bezel Rim Frame
    const bezelRim = new THREE.Mesh(new THREE.BoxGeometry(3.86, 2.18, 0.16), bezelMat);
    bezelRim.position.set(0, 1.18, 1.06);
    bezelRim.castShadow = true;
    psuGroup.add(bezelRim);

    // 4. Side Cooling Louver Slots (InstancedMesh, 2 sides x 9 vents)
    const ventGeo = new THREE.BoxGeometry(0.03, 0.055, 1.2);
    const ventInst = new THREE.InstancedMesh(ventGeo, darkRubberMat, 18);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 9; i++) {
      dummy.position.set(-1.93, 0.56 + i * 0.15, -0.25);
      dummy.updateMatrix();
      ventInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(1.93, 0.56 + i * 0.15, -0.25);
      dummy.updateMatrix();
      ventInst.setMatrixAt(i + 9, dummy.matrix);
    }
    ventInst.computeBoundingSphere();
    psuGroup.add(ventInst);

    // 5. Top Heavy-Duty Carry Handle (Chromed brackets + rubber grip)
    const handleGroup = new THREE.Group();
    handleGroup.position.set(0, 2.27, -0.15);
    psuGroup.add(handleGroup);
    [-0.95, 0.95].forEach((hx) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.16), chromeMat);
      post.position.set(hx, 0.08, 0);
      post.castShadow = true;
      handleGroup.add(post);
    });
    const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 2.02, 20), darkRubberMat);
    handleBar.rotation.z = Math.PI / 2;
    handleBar.position.set(0, 0.18, 0);
    handleBar.castShadow = true;
    handleGroup.add(handleBar);

    // 6. Silkscreened Anodized Front Panel Plate
    const faceplateTex = createPsuFaceplateTexture(maxAniso);
    const frontZ = 1.15;
    const faceplate = new THREE.Mesh(
      new THREE.PlaneGeometry(3.68, 2.02),
      new THREE.MeshStandardMaterial({
        map: faceplateTex,
        metalness: 0.42,
        roughness: 0.45,
      })
    );
    faceplate.position.set(0, 1.18, frontZ);
    psuGroup.add(faceplate);

    // 7. Recessed Smoked Glass 7-Segment LED Display Window
    const ledCanvas = document.createElement('canvas');
    ledCanvas.width = 560;
    ledCanvas.height = 336;
    drawPsuLedDisplay(ledCanvas, stateRef.current);
    const ledTex = new THREE.CanvasTexture(ledCanvas);
    ledTex.colorSpace = THREE.SRGBColorSpace;
    ledTex.anisotropy = maxAniso;

    const ledFrame = new THREE.Mesh(new THREE.BoxGeometry(2.14, 1.12, 0.04), darkRubberMat);
    ledFrame.position.set(-0.62, 1.42, frontZ + 0.01);
    psuGroup.add(ledFrame);

    const ledScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(2.04, 1.02),
      new THREE.MeshStandardMaterial({
        map: ledTex,
        emissiveMap: ledTex,
        emissive: new THREE.Color('#FFFFFF'),
        emissiveIntensity: 0.92,
        roughness: 0.14,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    ledScreen.position.set(-0.62, 1.42, frontZ + 0.032);
    psuGroup.add(ledScreen);

    // Glossy acrylic window over LED screen
    const ledGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(2.08, 1.06),
      new THREE.MeshPhysicalMaterial({
        color: '#FFFFFF',
        transparent: true,
        opacity: 0.12,
        roughness: 0.05,
        clearcoat: 1.0,
        depthWrite: false,
      })
    );
    ledGlass.position.set(-0.62, 1.42, frontZ + 0.038);
    ledGlass.renderOrder = 2;
    psuGroup.add(ledGlass);

    // 8. Dual Large Machined Rotary Knobs (VOLTAGE & OCP CURRENT)
    const buildRotaryKnob = (x: number, y: number, ringHex: string) => {
      const g = new THREE.Group();
      g.position.set(x, y, frontZ + 0.02);

      const profile = [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(0.28, 0),
        new THREE.Vector2(0.28, 0.05),
        new THREE.Vector2(0.23, 0.08),
        new THREE.Vector2(0.22, 0.28),
        new THREE.Vector2(0.19, 0.31),
        new THREE.Vector2(0, 0.31),
      ];
      const lathe = new THREE.LatheGeometry(profile, 36);
      lathe.rotateX(Math.PI / 2);
      const knobBody = new THREE.Mesh(lathe, darkRubberMat);
      knobBody.castShadow = true;
      g.add(knobBody);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.02, 28), chromeMat);
      cap.rotation.x = Math.PI / 2;
      cap.position.z = 0.31;
      g.add(cap);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.26, 0.016, 12, 32),
        new THREE.MeshStandardMaterial({
          color: ringHex,
          emissive: ringHex,
          emissiveIntensity: 0.45,
          roughness: 0.3,
        })
      );
      ring.position.z = 0.04;
      g.add(ring);

      const pointer = new THREE.Mesh(
        new THREE.BoxGeometry(0.028, 0.11, 0.025),
        new THREE.MeshStandardMaterial({ color: ringHex, emissive: ringHex, emissiveIntensity: 0.85 })
      );
      pointer.position.set(0, 0.09, 0.325);
      g.add(pointer);

      psuGroup.add(g);
      return g;
    };

    const voltKnob = buildRotaryKnob(0.79, 1.56, '#38BDF8');
    const ocpKnob = buildRotaryKnob(1.44, 1.56, '#F59E0B');

    // 9. 4 Preset Memory Tactile Keys (M1 1.8V, M2 4.2V, M3 5.0V, M4 12V)
    const memButtons: { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; volts: number }[] = [];
    const memPresets = [
      { volts: 1.8, label: 'M1 · Set 1.8V (VIO)' },
      { volts: 4.2, label: 'M2 · Set 4.2V (VBAT HP)' },
      { volts: 5.0, label: 'M3 · Set 5.0V (VBUS)' },
      { volts: 12.0, label: 'M4 · Set 12.0V' },
    ];
    const hitboxes: THREE.Mesh[] = [];
    const addHitbox = (
      size: [number, number, number],
      pos: [number, number, number],
      label: string,
      action: () => void
    ) => {
      const hb = new THREE.Mesh(
        new THREE.BoxGeometry(...size),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hb.position.set(...pos);
      hb.userData = { label, action };
      psuGroup.add(hb);
      hitboxes.push(hb);
    };

    memPresets.forEach((m, idx) => {
      const bx = -1.42 + idx * 0.45;
      const by = 0.72;
      const mat = new THREE.MeshStandardMaterial({
        color: '#2B3340',
        emissive: '#2563EB',
        emissiveIntensity: 0.0,
        roughness: 0.45,
        metalness: 0.2,
      });
      const btn = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.08), mat);
      btn.position.set(bx, by, frontZ + 0.03);
      btn.castShadow = true;
      psuGroup.add(btn);
      memButtons.push({ mesh: btn, mat, volts: m.volts });

      addHitbox([0.38, 0.24, 0.16], [bx, by, frontZ + 0.06], m.label, () => {
        callbacksRef.current.onSetVoltage(m.volts);
      });
    });

    // 10. Lower-Left Rocker Power Switch + PSU/MBR Toggle + Giant Illuminated OUTPUT Button
    const powerRocker = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.32, 0.1),
      new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.42 })
    );
    powerRocker.position.set(-1.45, 0.42, frontZ + 0.04);
    powerRocker.rotation.x = -0.15;
    psuGroup.add(powerRocker);

    const modeBtnMat = new THREE.MeshStandardMaterial({
      color: '#2563EB',
      emissive: '#2563EB',
      emissiveIntensity: 0.55,
      roughness: 0.35,
    });
    const modeBtn = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.09), modeBtnMat);
    modeBtn.position.set(-0.84, 0.42, frontZ + 0.04);
    modeBtn.castShadow = true;
    psuGroup.add(modeBtn);
    addHitbox([0.48, 0.32, 0.18], [-0.84, 0.42, frontZ + 0.06], 'Klik: Pindah Mode PSU / MBR', () => {
      callbacksRef.current.onSwitchMode(stateRef.current.psu.ocpEnabled ? 'MBR' : 'PSU');
    });

    const outputBtnMat = new THREE.MeshStandardMaterial({
      color: '#1E293B',
      emissive: '#10B981',
      emissiveIntensity: 0.15,
      roughness: 0.3,
    });
    const outputBtn = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.28, 0.11), outputBtnMat);
    outputBtn.position.set(-0.22, 0.42, frontZ + 0.05);
    outputBtn.castShadow = true;
    psuGroup.add(outputBtn);
    addHitbox([0.62, 0.36, 0.2], [-0.22, 0.42, frontZ + 0.08], 'Klik: Nyalakan / Matikan OUTPUT', () => {
      if (stateRef.current.psu.ocpTripped && stateRef.current.psu.ocpEnabled) {
        callbacksRef.current.onResetOcp();
      } else {
        callbacksRef.current.onToggleOutput();
      }
    });

    // Clickable Voltage knob step (+0.1V or cycle common HP voltages)
    addHitbox([0.62, 0.62, 0.4], [0.79, 1.56, frontZ + 0.18], 'Klik Knob Voltage: Pilih 4.2V VBAT HP', () => {
      const next = Math.abs(stateRef.current.psu.setVolt - 4.2) < 0.05 ? 5.0 : 4.2;
      callbacksRef.current.onSetVoltage(next);
    });

    // 11. 3 Heavy-Duty 4mm Binding Posts (+ Red, GND Green, - Black)
    const buildBindingPost = (x: number, colorHex: string) => {
      const g = new THREE.Group();
      g.position.set(x, 0.56, frontZ + 0.02);

      const baseFlange = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.17, 0.08, 24),
        new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.4, metalness: 0.1 })
      );
      baseFlange.rotation.x = Math.PI / 2;
      g.add(baseFlange);

      const brassShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.24, 20), brassMat);
      brassShaft.rotation.x = Math.PI / 2;
      brassShaft.position.z = 0.12;
      g.add(brassShaft);

      const capNut = new THREE.Mesh(
        new THREE.CylinderGeometry(0.135, 0.145, 0.16, 20),
        new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.35, metalness: 0.15 })
      );
      capNut.rotation.x = Math.PI / 2;
      capNut.position.z = 0.22;
      capNut.castShadow = true;
      g.add(capNut);

      const socketHole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 16), darkRubberMat);
      socketHole.rotation.x = Math.PI / 2;
      socketHole.position.z = 0.295;
      g.add(socketHole);

      psuGroup.add(g);
    };

    buildBindingPost(0.62, '#DC2626'); // + Red
    buildBindingPost(1.06, '#16A34A'); // GND Green
    buildBindingPost(1.5, '#1E293B');  // - Black

    // 12. Thick Red & Black Silicone Banana-to-Alligator Power Leads resting on ESD Mat
    const buildPowerLead = (
      postX: number,
      endX: number,
      endZ: number,
      colorHex: string,
      clipYaw: number
    ) => {
      // Shrouded banana plug inserted into binding post
      const plug = new THREE.Mesh(
        new THREE.CylinderGeometry(0.068, 0.062, 0.26, 16),
        new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.45 })
      );
      plug.rotation.x = Math.PI / 2;
      plug.position.set(postX, 0.56, frontZ + 0.38);
      plug.castShadow = true;
      psuGroup.add(plug);

      // Thick flexible silicone cable curving onto ESD mat
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(postX, 0.56, frontZ + 0.48),
        new THREE.Vector3(postX + (endX - postX) * 0.22, 0.28, frontZ + 0.92),
        new THREE.Vector3((postX + endX) * 0.55, 0.055, frontZ + 1.25),
        new THREE.Vector3(endX, 0.065, endZ),
      ]);
      const cable = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 32, 0.036, 12, false),
        new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.62, metalness: 0.04 })
      );
      cable.castShadow = true;
      psuGroup.add(cable);

      // Alligator Clip Boot + Metal Jaws resting flush on ESD mat
      const clipGroup = new THREE.Group();
      clipGroup.position.set(endX, 0.07, endZ);
      clipGroup.rotation.y = clipYaw;

      const boot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.052, 0.064, 0.34, 16),
        new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.48 })
      );
      boot.rotation.x = Math.PI / 2;
      boot.position.z = 0.16;
      boot.castShadow = true;
      clipGroup.add(boot);

      const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.042, 0.22), chromeMat);
      jaw.position.z = 0.42;
      jaw.castShadow = true;
      clipGroup.add(jaw);

      psuGroup.add(clipGroup);
    };

    buildPowerLead(0.62, 0.28, 2.38, '#DC2626', 0.32);  // Red + lead
    buildPowerLead(1.5, 1.38, 2.34, '#1E293B', -0.35);  // Black - lead

    // =========================================================================
    // ORBIT CONTROLS + ON-DEMAND RENDERING + DAMPED CAMERA TRANSITIONS
    // =========================================================================
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0.0, 0.98, 0.25);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 2.2;
    controls.maxDistance = 10.5;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.update();

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let isTransitioning = false;
    let targetVoltAngle = 0;
    let targetOcpAngle = 0;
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
          if (
            camera.position.distanceTo(_desiredPos) < 0.02 &&
            controls.target.distanceTo(_desiredTarget) < 0.02
          ) {
            camera.position.copy(_desiredPos);
            controls.target.copy(_desiredTarget);
            isTransitioning = false;
          } else {
            renderDirty = true;
          }
        }

        // Smooth physical knob rotation
        if (Math.abs(voltKnob.rotation.z - targetVoltAngle) > 0.005) {
          voltKnob.rotation.z = isSoftwareGl
            ? targetVoltAngle
            : THREE.MathUtils.damp(voltKnob.rotation.z, targetVoltAngle, 10, dt);
          if (!isSoftwareGl) renderDirty = true;
        }
        if (Math.abs(ocpKnob.rotation.z - targetOcpAngle) > 0.005) {
          ocpKnob.rotation.z = isSoftwareGl
            ? targetOcpAngle
            : THREE.MathUtils.damp(ocpKnob.rotation.z, targetOcpAngle, 10, dt);
          if (!isSoftwareGl) renderDirty = true;
        }

        const needsDamp = controls.update();
        if (needsDamp && !isSoftwareGl) renderDirty = true;

        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    const onControlStart = () => {
      isTransitioning = false;
    };
    const onControlChange = () => requestRender();
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    // Raycasting for clickable 3D PSU buttons & knobs
    const raycaster = new THREE.Raycaster();
    let downPos = { x: 0, y: 0 };
    let lastHoverTs = 0;

    const pickHit = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_pointer, camera);
      const hits = raycaster.intersectObjects(hitboxes, false);
      return hits[0]?.object ?? null;
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverTs < 40) return;
      lastHoverTs = now;
      const hit = pickHit(e.clientX, e.clientY);
      const label = hit ? String(hit.userData.label) : null;
      setHoveredLabel(label);
      renderer.domElement.style.cursor = label ? 'pointer' : 'grab';
    };

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
      const hit = pickHit(e.clientX, e.clientY);
      if (hit && typeof hit.userData.action === 'function') {
        hit.userData.action();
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

    if (!isSoftwareGl) renderer.compile(scene, camera);

    const syncVisuals = () => {
      const s = stateRef.current;
      const isMbr = !s.psu.ocpEnabled;
      const outOn = isMbr ? s.psu.mbrOutput : s.psu.psuOutput;

      drawPsuLedDisplay(ledCanvas, s);
      ledTex.needsUpdate = true;

      targetVoltAngle = -((s.psu.setVolt - 1.25) / 28.75) * Math.PI * 1.5 + Math.PI * 0.75;
      targetOcpAngle = -((s.psu.ocpThreshold - 0.5) / 9.5) * Math.PI * 1.5 + Math.PI * 0.75;

      // Update Mode button glow (Blue for PSU, Red for MBR)
      modeBtnMat.color.set(isMbr ? '#DC2626' : '#2563EB');
      modeBtnMat.emissive.set(isMbr ? '#DC2626' : '#2563EB');
      modeBtnMat.emissiveIntensity = 0.65;

      // Update OUTPUT button glow (Green when PSU ON, Red when MBR ON or Trip)
      if (s.psu.ocpTripped && !isMbr) {
        outputBtnMat.color.set('#DC2626');
        outputBtnMat.emissive.set('#EF4444');
        outputBtnMat.emissiveIntensity = 1.25;
      } else if (outOn) {
        const c = isMbr ? '#DC2626' : '#10B981';
        outputBtnMat.color.set(c);
        outputBtnMat.emissive.set(c);
        outputBtnMat.emissiveIntensity = 1.1;
      } else {
        outputBtnMat.color.set('#1E293B');
        outputBtnMat.emissive.set('#10B981');
        outputBtnMat.emissiveIntensity = 0.08;
      }

      // Highlight matching M1-M4 button
      memButtons.forEach((mb) => {
        const active = Math.abs(s.psu.setVolt - mb.volts) < 0.05;
        mb.mat.color.set(active ? (isMbr ? '#DC2626' : '#2563EB') : '#2B3340');
        mb.mat.emissive.set(isMbr ? '#EF4444' : '#3B82F6');
        mb.mat.emissiveIntensity = active ? 0.7 : 0.0;
      });

      requestRender();
    };

    apiRef.current = {
      setCameraPreset: (preset) => {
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
      syncVisuals,
    };

    syncVisuals();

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

      disposeSceneObjects(scene);
      esdMatTex.dispose();
      shadowTex.dispose();
      faceplateTex.dispose();
      ledTex.dispose();
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      apiRef.current = null;
    };
  }, []);

  useEffect(() => {
    apiRef.current?.syncVisuals();
  }, [state]);

  const handlePresetClick = (preset: CameraPreset) => {
    setActivePreset(preset.id);
    apiRef.current?.setCameraPreset(preset);
  };

  return (
    <div className="relative h-[370px] overflow-hidden rounded-xl border border-zinc-800 bg-[#0B1018] sm:h-[430px]">
      <div ref={mountRef} className="h-full w-full" />

      {webglLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0B1018] p-6 text-center">
          <p className="font-mono text-xs text-zinc-400">Memulihkan tampilan 3D Bench PSU...</p>
        </div>
      )}

      {/* Top-Left Spec Label (solid dark backing, zero backdrop-filter) */}
      <div className="pointer-events-none absolute top-3.5 left-3.5 z-10 rounded-lg border border-zinc-800 bg-[#0B1018]/92 px-3 py-1.5">
        <p className="font-mono text-[11px] font-semibold text-zinc-100">
          {state.psu.ocpEnabled ? '3D Bench DC Power Supply (PSU)' : '3D MBR Short Killer Injector'}
        </p>
        <p className="font-mono text-[10px] text-zinc-400">
          {hoveredLabel ?? 'Klik langsung tombol M1–M4, MODE, atau OUTPUT pada bodi 3D PSU'}
        </p>
      </div>

      {/* Collapsible Unified Bottom Camera Dock */}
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
              <span>Sudut Kamera PSU</span>
            </>
          )}
        </button>

        {dockOpen && (
          <div className="flex max-w-[92vw] items-center gap-1 overflow-x-auto rounded-lg border border-zinc-800 bg-[#0B1018]/95 p-1">
            {PSU_CAMERA_PRESETS.map((preset) => (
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
              onClick={() => handlePresetClick(PSU_CAMERA_PRESETS[0])}
              title="Reset Kamera"
              aria-label="Reset Kamera 3D PSU"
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
