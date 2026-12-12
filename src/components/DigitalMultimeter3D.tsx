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

export type DmmRangeMode = 'VOLT' | 'DIODE' | 'OHM' | 'TEMP';

interface DigitalMultimeter3DProps {
  state: WaveTelemetryState;
  holdActive: boolean;
  heldValue: string | null;
  beepEnabled: boolean;
  onSelectMode: (mode: DmmRangeMode) => void;
  onToggleHold: () => void;
  onResetMinMax: () => void;
  onZeroProbe: () => void;
  onToggleBeep: () => void;
}

const DMM_CAMERA_PRESETS: CameraPreset[] = [
  { id: 'iso', label: 'Isometrik', pos: [2.75, 2.7, 4.35], target: [0.0, 1.05, 0.28] },
  { id: 'front', label: 'Depan LCD', pos: [0.0, 2.25, 3.85], target: [0.0, 1.15, 0.25] },
  { id: 'dial', label: 'Selektor Putar', pos: [0.0, 1.85, 2.75], target: [0.0, 0.92, 0.45] },
  { id: 'probes', label: 'Jack & Probe', pos: [0.25, 1.35, 3.5], target: [0.05, 0.28, 1.15] },
];

// Physical rotary dial angles (radians around local +Z, 0 = straight up)
const DIAL_ANGLE_MAP: Record<DmmRangeMode, number> = {
  VOLT: 0.72,   // Upper-left (~10:30 o'clock)
  DIODE: 0.24,  // Upper-center-left (~11:30 o'clock)
  OHM: -0.24,   // Upper-center-right (~12:30 o'clock)
  TEMP: -0.72,  // Upper-right (~1:30 o'clock)
};

const _desiredPos = new THREE.Vector3();
const _desiredTarget = new THREE.Vector3();
const _pointer = new THREE.Vector2();

/**
 * Generates crisp Fluke / Uni-T style front fascia silkscreen with rotary dial range markings.
 */
function createDmmFasciaTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 1280;
  const ctx = canvas.getContext('2d')!;

  // Matte charcoal ABS body face
  ctx.fillStyle = '#1D222B';
  ctx.fillRect(0, 0, 768, 1280);

  // Subtle top brand nameplate
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(62, 42, 224, 42);
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 26px "JetBrains Mono", monospace';
  ctx.fillText('DELTA DMM-87', 76, 72);

  ctx.fillStyle = '#94A3B8';
  ctx.font = 'bold 18px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText('TRUE RMS · WAVEID', 706, 70);
  ctx.textAlign = 'left';

  // Function button silkscreen labels (row below LCD)
  ctx.textAlign = 'center';
  ctx.font = 'bold 18px "JetBrains Mono", monospace';
  const btnLabels = ['HOLD', 'MIN/MAX', 'ZERO', 'BEEP'];
  btnLabels.forEach((lbl, idx) => {
    ctx.fillStyle = idx === 0 ? '#FBBF24' : '#CBD5E1';
    ctx.fillText(lbl, 148 + idx * 157, 476);
  });

  // Circular rotary dial faceplate markings around center (384, 770)
  const cx = 384;
  const cy = 770;

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 195, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 164, -Math.PI * 0.85, -Math.PI * 0.15);
  ctx.stroke();

  // Range labels around the upper arc matching DIAL_ANGLE_MAP
  const rangeMarks: { angle: number; main: string; sub: string; color: string }[] = [
    { angle: 0.72, main: 'V⎓', sub: 'DC VOLT', color: '#34D399' },
    { angle: 0.24, main: '→|•', sub: 'DIODE', color: '#FBBF24' },
    { angle: -0.24, main: 'Ω', sub: 'OHM', color: '#38BDF8' },
    { angle: -0.72, main: '°C', sub: 'SUHU', color: '#FB923C' },
  ];

  rangeMarks.forEach((m) => {
    // Tick line from inner to outer ring (angle 0 = up -> -PI/2 in canvas coords)
    const canvasAngle = -Math.PI / 2 - m.angle;
    const tx1 = cx + Math.cos(canvasAngle) * 142;
    const ty1 = cy + Math.sin(canvasAngle) * 142;
    const tx2 = cx + Math.cos(canvasAngle) * 168;
    const ty2 = cy + Math.sin(canvasAngle) * 168;

    ctx.strokeStyle = m.color;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(tx1, ty1);
    ctx.lineTo(tx2, ty2);
    ctx.stroke();

    const lx = cx + Math.cos(canvasAngle) * 234;
    const ly = cy + Math.sin(canvasAngle) * 234;

    ctx.fillStyle = m.color;
    ctx.font = 'bold 34px "JetBrains Mono", monospace';
    ctx.fillText(m.main, lx, ly);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = 'bold 15px "JetBrains Mono", monospace';
    ctx.fillText(m.sub, lx, ly + 22);
  });

  // OFF label on left side
  ctx.fillStyle = '#64748B';
  ctx.font = 'bold 22px "JetBrains Mono", monospace';
  ctx.fillText('OFF', cx - 225, cy + 8);

  // Bottom Banana Jack Markings
  ctx.font = 'bold 20px "JetBrains Mono", monospace';
  ctx.fillStyle = '#F87171';
  ctx.fillText('10A FUSED', 176, 1054);
  ctx.fillStyle = '#E2E8F0';
  ctx.fillText('COM (−)', 384, 1054);
  ctx.fillStyle = '#F87171';
  ctx.fillText('V Ω →|• °C', 592, 1054);

  // Safety rating print at bottom
  ctx.fillStyle = '#64748B';
  ctx.font = 'bold 16px "JetBrains Mono", monospace';
  ctx.fillText('CAT III 600V · AUTO RANGE · SMD PROBE', 384, 1236);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Redraws authentic backlit Digital Multimeter LCD CanvasTexture (Fluke/Uni-T look).
 */
function drawDmmLcdCanvas(
  canvas: HTMLCanvasElement,
  state: WaveTelemetryState,
  holdActive: boolean,
  heldValue: string | null,
  beepEnabled: boolean
) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  const mode = state.probe.activeMode;
  const isShort = mode === 'DIODE' && state.probe.diodeState === 'SHORT';

  // Authentic backlit LCD glass background (turns warning crimson-tint on SHORT)
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  if (isShort) {
    grad.addColorStop(0, '#450A0A');
    grad.addColorStop(1, '#260606');
  } else {
    grad.addColorStop(0, '#9DB49E');
    grad.addColorStop(1, '#849D86');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const inkPrimary = isShort ? '#FCA5A5' : '#0B1510';
  const inkMuted = isShort ? 'rgba(252,165,165,0.45)' : 'rgba(11,21,16,0.38)';
  const inkGhost = isShort ? 'rgba(252,165,165,0.08)' : 'rgba(11,21,16,0.07)';

  // Top LCD annunciators (AUTO, DC, HOLD, BEEP, MODE)
  ctx.font = 'bold 20px "JetBrains Mono", monospace';
  ctx.fillStyle = inkPrimary;
  ctx.fillText(mode === 'VOLT' ? 'DC VOLT' : mode === 'DIODE' ? 'DIODE →|•' : mode === 'OHM' ? 'OHM Ω' : 'NTC TEMP', 20, 34);

  ctx.textAlign = 'right';
  const flags: string[] = ['AUTO'];
  if (holdActive) flags.push('HOLD');
  if (beepEnabled && mode === 'DIODE') flags.push('BEEP');
  if (isShort) flags.push('SHORT!');
  ctx.fillText(flags.join(' · '), w - 20, 34);
  ctx.textAlign = 'left';

  // Thin divider line
  ctx.strokeStyle = inkMuted;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(18, 46);
  ctx.lineTo(w - 18, 46);
  ctx.stroke();

  // Live reading string
  const liveVal =
    mode === 'VOLT'
      ? state.probe.voltDisplay
      : mode === 'DIODE'
        ? isShort
          ? '0.000 V'
          : state.probe.diodeDisplay
        : mode === 'OHM'
          ? state.probe.ohmDisplay
          : state.probe.tempDisplay;
  const shownText = holdActive && heldValue ? heldValue : liveVal;

  // Dim LCD 8888 ghost digits behind live number
  ctx.font = 'bold 94px "JetBrains Mono", monospace';
  ctx.fillStyle = inkGhost;
  ctx.fillText('8.888', 22, 162);

  // Sharp live LCD main digits
  ctx.fillStyle = inkPrimary;
  ctx.font = shownText.length > 8 ? 'bold 68px "JetBrains Mono", monospace' : 'bold 88px "JetBrains Mono", monospace';
  ctx.fillText(shownText, 22, 162);

  // Secondary MIN/MAX & status row
  ctx.font = 'bold 18px "JetBrains Mono", monospace';
  ctx.fillStyle = inkPrimary;
  const minTxt = state.probe.minVal !== null ? state.probe.minVal.toFixed(2) : '--';
  const maxTxt = state.probe.maxVal !== null ? state.probe.maxVal.toFixed(2) : '--';
  ctx.fillText(`MIN ${minTxt}   MAX ${maxTxt}`, 22, 204);

  ctx.textAlign = 'right';
  ctx.fillText(
    mode === 'DIODE'
      ? state.probe.diodeState
      : mode === 'OHM'
        ? state.probe.ohmOpen
          ? 'OL'
          : 'OK'
        : mode === 'TEMP'
          ? state.probe.tempValid
            ? 'NTC OK'
            : 'OPEN'
          : state.probe.voltStable
            ? 'STABIL'
            : 'LIVE',
    w - 22,
    204
  );
  ctx.textAlign = 'left';

  // 40-segment LCD analog bargraph at bottom of LCD
  const barVal =
    mode === 'VOLT'
      ? Math.abs(state.probe.volt) / 20
      : mode === 'DIODE'
        ? state.probe.diodeState === 'OPEN'
          ? 0
          : state.probe.diodeVdrop / 2.0
        : mode === 'OHM'
          ? state.probe.ohmOpen
            ? 0
            : Math.min(1, state.probe.ohmValue / 10000)
          : state.probe.tempValid
            ? Math.max(0, state.probe.tempC) / 150
            : 0;

  const segs = 36;
  const activeCount = Math.round(Math.min(1, Math.max(0, barVal)) * segs);
  const bx = 22;
  const by = 226;
  const bw = w - 44;
  const sw = bw / segs;

  for (let i = 0; i < segs; i++) {
    ctx.fillStyle = i < activeCount ? inkPrimary : inkGhost;
    const tall = i % 5 === 0 ? 24 : 16;
    ctx.fillRect(bx + i * sw, by + (24 - tall), sw - 3, tall);
  }
}

export function DigitalMultimeter3D({
  state,
  holdActive,
  heldValue,
  beepEnabled,
  onSelectMode,
  onToggleHold,
  onResetMinMax,
  onZeroProbe,
  onToggleBeep,
}: DigitalMultimeter3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const [activePreset, setActivePreset] = useState('iso');
  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null);
  const [webglLost, setWebglLost] = useState(false);

  const propsRef = useRef({
    state,
    holdActive,
    heldValue,
    beepEnabled,
    onSelectMode,
    onToggleHold,
    onResetMinMax,
    onZeroProbe,
    onToggleBeep,
  });
  propsRef.current = {
    state,
    holdActive,
    heldValue,
    beepEnabled,
    onSelectMode,
    onToggleHold,
    onResetMinMax,
    onZeroProbe,
    onToggleBeep,
  };

  const apiRef = useRef<{
    setCameraPreset: (preset: CameraPreset) => void;
    syncVisuals: () => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 960;
    const height = container.clientHeight || 420;

    const rig = createBenchStudioRig(container, width, height, [7.6, 5.2]);
    const { scene, renderer, envRT, esdMatTex, shadowTex, maxAniso, isSoftwareGl } = rig;

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 60);
    camera.position.set(2.75, 2.7, 4.35);

    // Soft radial contact shadow under tilted multimeter
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 3.6),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0, 0.032, 0.02);
    scene.add(contactShadow);

    // =========================================================================
    // REALISTIC 3D DIGITAL MULTIMETER (FLUKE / UNI-T STYLE) ON TILT KICKSTAND
    // =========================================================================
    const dmmRoot = new THREE.Group();
    dmmRoot.position.set(0, 0.03, 0.05);
    scene.add(dmmRoot);

    const yellowHolsterMat = new THREE.MeshStandardMaterial({
      color: '#EAB308',
      roughness: 0.72,
      metalness: 0.04,
    });
    const charcoalBodyMat = new THREE.MeshStandardMaterial({
      color: '#1C212A',
      roughness: 0.52,
      metalness: 0.16,
    });
    const darkRubberMat = new THREE.MeshStandardMaterial({
      color: '#101318',
      roughness: 0.85,
      metalness: 0.05,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#DCE3EE',
      metalness: 0.94,
      roughness: 0.16,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#D6A84A',
      metalness: 0.92,
      roughness: 0.22,
    });

    // Rear fold-out bench kickstand resting flush on ESD mat
    const kickstand = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.42, 0.08), darkRubberMat);
    kickstand.position.set(0, 0.68, -0.64);
    kickstand.rotation.x = 0.28;
    kickstand.castShadow = true;
    dmmRoot.add(kickstand);

    // Tilted handheld multimeter chassis group (~38° lean back so LCD & dial face technician)
    const meterBodyGroup = new THREE.Group();
    meterBodyGroup.position.set(0, 1.24, 0.08);
    meterBodyGroup.rotation.x = -0.58;
    dmmRoot.add(meterBodyGroup);

    // 1. Iconic Yellow Rugged Protective Rubber Holster (Rounded ExtrudeGeometry)
    const hw = 1.92;
    const hh = 3.04;
    const hr = 0.22;
    const holsterShape = new THREE.Shape();
    holsterShape.moveTo(-hw / 2 + hr, -hh / 2);
    holsterShape.lineTo(hw / 2 - hr, -hh / 2);
    holsterShape.quadraticCurveTo(hw / 2, -hh / 2, hw / 2, -hh / 2 + hr);
    holsterShape.lineTo(hw / 2, hh / 2 - hr);
    holsterShape.quadraticCurveTo(hw / 2, hh / 2, hw / 2 - hr, hh / 2);
    holsterShape.lineTo(-hw / 2 + hr, hh / 2);
    holsterShape.quadraticCurveTo(-hw / 2, hh / 2, -hw / 2, hh / 2 - hr);
    holsterShape.lineTo(-hw / 2, -hh / 2 + hr);
    holsterShape.quadraticCurveTo(-hw / 2, -hh / 2, -hw / 2 + hr, -hh / 2);

    const holsterGeo = new THREE.ExtrudeGeometry(holsterShape, {
      depth: 0.52,
      bevelEnabled: true,
      bevelThickness: 0.07,
      bevelSize: 0.06,
      bevelSegments: 4,
    });
    holsterGeo.center();
    const holsterMesh = new THREE.Mesh(holsterGeo, yellowHolsterMat);
    holsterMesh.castShadow = true;
    holsterMesh.receiveShadow = true;
    meterBodyGroup.add(holsterMesh);

    // Side rubber bumper grip ribs (InstancedMesh on left & right flanks)
    const ribGeo = new THREE.BoxGeometry(0.05, 0.14, 0.42);
    const ribInst = new THREE.InstancedMesh(ribGeo, darkRubberMat, 12);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 6; i++) {
      dummy.position.set(-1.02, -0.55 + i * 0.22, 0.0);
      dummy.updateMatrix();
      ribInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(1.02, -0.55 + i * 0.22, 0.0);
      dummy.updateMatrix();
      ribInst.setMatrixAt(i + 6, dummy.matrix);
    }
    ribInst.computeBoundingSphere();
    meterBodyGroup.add(ribInst);

    // 2. Recessed Charcoal Inner Instrument Core
    const innerBody = new THREE.Mesh(new THREE.BoxGeometry(1.68, 2.78, 0.56), charcoalBodyMat);
    innerBody.position.set(0, 0, 0.05);
    innerBody.castShadow = true;
    meterBodyGroup.add(innerBody);

    // 3. Crisp Silkscreened Front Fascia Plate
    const fasciaTex = createDmmFasciaTexture(maxAniso);
    const faceZ = 0.335;
    const fascia = new THREE.Mesh(
      new THREE.PlaneGeometry(1.64, 2.74),
      new THREE.MeshStandardMaterial({
        map: fasciaTex,
        roughness: 0.46,
        metalness: 0.14,
      })
    );
    fascia.position.set(0, 0, faceZ);
    meterBodyGroup.add(fascia);

    // 4. Recessed Backlit Digital Multimeter LCD Screen
    const lcdCanvas = document.createElement('canvas');
    lcdCanvas.width = 520;
    lcdCanvas.height = 270;
    drawDmmLcdCanvas(
      lcdCanvas,
      propsRef.current.state,
      propsRef.current.holdActive,
      propsRef.current.heldValue,
      propsRef.current.beepEnabled
    );
    const lcdTex = new THREE.CanvasTexture(lcdCanvas);
    lcdTex.colorSpace = THREE.SRGBColorSpace;
    lcdTex.anisotropy = maxAniso;

    const lcdBezel = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.78, 0.04), darkRubberMat);
    lcdBezel.position.set(0, 0.82, faceZ + 0.01);
    meterBodyGroup.add(lcdBezel);

    const lcdScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(1.36, 0.7),
      new THREE.MeshStandardMaterial({
        map: lcdTex,
        emissiveMap: lcdTex,
        emissive: new THREE.Color('#FFFFFF'),
        emissiveIntensity: 0.72,
        roughness: 0.16,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    lcdScreen.position.set(0, 0.82, faceZ + 0.032);
    meterBodyGroup.add(lcdScreen);

    const lcdGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(1.38, 0.72),
      new THREE.MeshPhysicalMaterial({
        color: '#FFFFFF',
        transparent: true,
        opacity: 0.14,
        roughness: 0.04,
        clearcoat: 1.0,
        depthWrite: false,
      })
    );
    lcdGlass.position.set(0, 0.82, faceZ + 0.038);
    lcdGlass.renderOrder = 2;
    meterBodyGroup.add(lcdGlass);

    // 5. 4 Soft-Rubber Function Keys below LCD (HOLD / MIN-MAX / ZERO / BEEP)
    const hitboxes: THREE.Mesh[] = [];
    const addHitbox = (
      size: [number, number, number],
      pos: [number, number, number],
      label: string,
      action: () => void,
      parent: THREE.Object3D = meterBodyGroup
    ) => {
      const hb = new THREE.Mesh(
        new THREE.BoxGeometry(...size),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hb.position.set(...pos);
      hb.userData = { label, action };
      parent.add(hb);
      hitboxes.push(hb);
    };

    const holdBtnMat = new THREE.MeshStandardMaterial({
      color: '#D97706',
      emissive: '#F59E0B',
      emissiveIntensity: 0.0,
      roughness: 0.55,
    });
    const beepBtnMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      emissive: '#10B981',
      emissiveIntensity: 0.0,
      roughness: 0.55,
    });

    const fnBtns = [
      { x: -0.5, label: 'Klik: HOLD / Tahan Angka', mat: holdBtnMat, act: () => propsRef.current.onToggleHold() },
      {
        x: -0.17,
        label: 'Klik: Reset MIN / MAX',
        mat: new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.55 }),
        act: () => propsRef.current.onResetMinMax(),
      },
      {
        x: 0.17,
        label: 'Klik: ZERO Kalibrasi Probe',
        mat: new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.55 }),
        act: () => propsRef.current.onZeroProbe(),
      },
      { x: 0.5, label: 'Klik: Buzzer Short PC ON/OFF', mat: beepBtnMat, act: () => propsRef.current.onToggleBeep() },
    ];

    fnBtns.forEach((b) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.07), b.mat);
      mesh.position.set(b.x, 0.25, faceZ + 0.03);
      mesh.castShadow = true;
      meterBodyGroup.add(mesh);
      addHitbox([0.28, 0.22, 0.16], [b.x, 0.25, faceZ + 0.06], b.label, b.act);
    });

    // 6. Iconic Central Physical Rotary Range Selector Dial (Lathe + Sculpted Bar)
    const dialCenterY = -0.28;
    const dialGroup = new THREE.Group();
    dialGroup.position.set(0, dialCenterY, faceZ + 0.01);
    meterBodyGroup.add(dialGroup);

    // Machined recessed circular collar
    const dialCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.025, 14, 36),
      darkRubberMat
    );
    dialCollar.position.z = 0.015;
    meterBodyGroup.add(dialCollar);
    dialCollar.position.set(0, dialCenterY, faceZ + 0.015);

    // Rotating dial disc (LatheGeometry)
    const dialProfile = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.33, 0),
      new THREE.Vector2(0.33, 0.07),
      new THREE.Vector2(0.30, 0.11),
      new THREE.Vector2(0, 0.11),
    ];
    const dialDiscGeo = new THREE.LatheGeometry(dialProfile, 36);
    dialDiscGeo.rotateX(Math.PI / 2);
    const dialDisc = new THREE.Mesh(dialDiscGeo, darkRubberMat);
    dialDisc.castShadow = true;
    dialGroup.add(dialDisc);

    // Sculpted ergonomic thumb bar across rotary switch
    const dialBar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.62, 0.14), charcoalBodyMat);
    dialBar.position.set(0, 0, 0.14);
    dialBar.castShadow = true;
    dialGroup.add(dialBar);

    // Bright yellow directional arrow tip at +Y end of thumb bar
    const pointerTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.055, 0.14, 4),
      new THREE.MeshStandardMaterial({
        color: '#FACC15',
        emissive: '#EAB308',
        emissiveIntensity: 0.45,
        roughness: 0.35,
      })
    );
    pointerTip.position.set(0, 0.26, 0.215);
    pointerTip.rotation.y = Math.PI / 4;
    dialGroup.add(pointerTip);

    // Clickable 3D dial range hitboxes around the upper arc (V, DIODE, OHM, TEMP)
    const rangeClicks: { mode: DmmRangeMode; angle: number; label: string }[] = [
      { mode: 'VOLT', angle: 0.72, label: 'Putar Selektor: DC VOLT (V⎓)' },
      { mode: 'DIODE', angle: 0.24, label: 'Putar Selektor: DIODE / BEEP SHORT (→|•)' },
      { mode: 'OHM', angle: -0.24, label: 'Putar Selektor: OHMMETER SMD (Ω)' },
      { mode: 'TEMP', angle: -0.72, label: 'Putar Selektor: SENSOR SUHU NTC (°C)' },
    ];

    rangeClicks.forEach((rc) => {
      // Polar offset on local XY of meterBodyGroup (angle 0 = +Y)
      const rad = 0.52;
      const hx = -Math.sin(rc.angle) * rad;
      const hy = dialCenterY + Math.cos(rc.angle) * rad;
      addHitbox([0.28, 0.28, 0.2], [hx, hy, faceZ + 0.08], rc.label, () => {
        propsRef.current.onSelectMode(rc.mode);
      });
    });

    // Clicking the center of the rotary knob cycles through the 4 modes smoothly
    addHitbox([0.52, 0.52, 0.26], [0, dialCenterY, faceZ + 0.15], 'Klik Knob Tengah: Putar ke Mode Berikutnya', () => {
      const order: DmmRangeMode[] = ['VOLT', 'DIODE', 'OHM', 'TEMP'];
      const cur = order.indexOf(propsRef.current.state.probe.activeMode);
      propsRef.current.onSelectMode(order[(cur + 1) % order.length]);
    });

    // 7. 3 Recessed Shrouded 4mm Banana Input Jacks (10A, COM, VΩ°C)
    const jackY = -1.04;
    const buildDmmJack = (x: number, ringHex: string) => {
      const g = new THREE.Group();
      g.position.set(x, jackY, faceZ + 0.01);

      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.125, 0.135, 0.07, 24),
        new THREE.MeshStandardMaterial({ color: ringHex, roughness: 0.38 })
      );
      collar.rotation.x = Math.PI / 2;
      g.add(collar);

      const brassInner = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.08, 20), brassMat);
      brassInner.rotation.x = Math.PI / 2;
      g.add(brassInner);

      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.086, 16), darkRubberMat);
      hole.rotation.x = Math.PI / 2;
      g.add(hole);

      meterBodyGroup.add(g);
    };

    buildDmmJack(-0.44, '#DC2626'); // 10A Fused
    buildDmmJack(0.0, '#1E293B');   // COM (-)
    buildDmmJack(0.44, '#DC2626');  // V Ω Diode °C (+)

    // 8. Plugged Right-Angle Shrouded Banana Boots + Curved Silicone Test Leads + SMD Needle Probes on ESD Mat
    const buildTestLeadAndNeedle = (
      localJackX: number,
      matEndX: number,
      matEndZ: number,
      colorHex: string,
      needleYaw: number
    ) => {
      // Right-angle boot plugged into meter jack
      const boot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.068, 0.068, 0.24, 16),
        new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.48 })
      );
      boot.rotation.x = Math.PI / 2;
      boot.position.set(localJackX, jackY, faceZ + 0.13);
      boot.castShadow = true;
      meterBodyGroup.add(boot);

      // Compute approximate world anchor at tip of plugged boot in dmmRoot coordinates
      const worldBootTip = new THREE.Vector3(localJackX, jackY, faceZ + 0.24);
      meterBodyGroup.updateMatrixWorld(true);
      worldBootTip.applyMatrix4(meterBodyGroup.matrix);

      const curve = new THREE.CatmullRomCurve3([
        worldBootTip,
        new THREE.Vector3(localJackX * 1.15, 0.22, worldBootTip.z + 0.45),
        new THREE.Vector3((localJackX + matEndX) * 0.55, 0.048, worldBootTip.z + 0.85),
        new THREE.Vector3(matEndX, 0.055, matEndZ),
      ]);
      const cable = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 32, 0.028, 12, false),
        new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.62, metalness: 0.04 })
      );
      cable.castShadow = true;
      dmmRoot.add(cable);

      // Precision Needle-Tip SMD Probe Pen resting on ESD mat
      const pen = new THREE.Group();
      pen.position.set(matEndX, 0.06, matEndZ);
      pen.rotation.y = needleYaw;

      const handle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.046, 0.056, 0.86, 18),
        new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.42 })
      );
      handle.rotation.x = Math.PI / 2;
      handle.position.z = 0.42;
      handle.castShadow = true;
      pen.add(handle);

      const fingerGuard = new THREE.Mesh(
        new THREE.CylinderGeometry(0.088, 0.088, 0.04, 18),
        darkRubberMat
      );
      fingerGuard.rotation.x = Math.PI / 2;
      fingerGuard.position.z = 0.72;
      pen.add(fingerGuard);

      const needleShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.28, 12), chromeMat);
      needleShaft.rotation.x = Math.PI / 2;
      needleShaft.position.z = 0.96;
      pen.add(needleShaft);

      const goldTip = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.14, 12), brassMat);
      goldTip.rotation.x = Math.PI / 2;
      goldTip.position.z = 1.17;
      pen.add(goldTip);

      dmmRoot.add(pen);
    };

    buildTestLeadAndNeedle(0.44, 1.38, 1.05, '#DC2626', -0.78);  // Red V/Ω/Diode Probe
    buildTestLeadAndNeedle(0.0, -1.35, 1.12, '#1E293B', 0.72);   // Black COM Probe

    // =========================================================================
    // ORBIT CONTROLS + ON-DEMAND RENDERING + SMOOTH DIAL ROTATION
    // =========================================================================
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0.0, 1.05, 0.28);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 2.0;
    controls.maxDistance = 9.5;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.update();

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let isTransitioning = false;
    let targetDialAngle = DIAL_ANGLE_MAP[propsRef.current.state.probe.activeMode];
    dialGroup.rotation.z = targetDialAngle;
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

        // Smooth physical rotation of rotary range selector switch
        if (Math.abs(dialGroup.rotation.z - targetDialAngle) > 0.004) {
          dialGroup.rotation.z = isSoftwareGl
            ? targetDialAngle
            : THREE.MathUtils.damp(dialGroup.rotation.z, targetDialAngle, 12, dt);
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

    // Raycasting for 3D rotary selector dial & function buttons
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
      const p = propsRef.current;
      drawDmmLcdCanvas(lcdCanvas, p.state, p.holdActive, p.heldValue, p.beepEnabled);
      lcdTex.needsUpdate = true;

      targetDialAngle = DIAL_ANGLE_MAP[p.state.probe.activeMode];
      holdBtnMat.emissiveIntensity = p.holdActive ? 0.9 : 0.0;
      beepBtnMat.emissiveIntensity = p.beepEnabled ? 0.8 : 0.0;
      beepBtnMat.color.set(p.beepEnabled ? '#10B981' : '#334155');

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
      fasciaTex.dispose();
      lcdTex.dispose();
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
  }, [state, holdActive, heldValue, beepEnabled]);

  const handlePresetClick = (preset: CameraPreset) => {
    setActivePreset(preset.id);
    apiRef.current?.setCameraPreset(preset);
  };

  return (
    <div className="relative h-[390px] overflow-hidden rounded-xl border border-zinc-800 bg-[#0B1018] sm:h-[450px]">
      <div ref={mountRef} className="h-full w-full" />

      {webglLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0B1018] p-6 text-center">
          <p className="font-mono text-xs text-zinc-400">Memulihkan tampilan 3D Multitester...</p>
        </div>
      )}

      {/* Minimal Top-Left Hardware Spec Label */}
      <div className="pointer-events-none absolute top-3.5 left-3.5 z-10 rounded-lg border border-zinc-800 bg-[#0B1018]/92 px-3 py-1.5">
        <p className="font-mono text-[11px] font-semibold text-zinc-100">
          3D Digital Multitester · Mode {state.probe.activeMode}
        </p>
        <p className="font-mono text-[10px] text-zinc-400">
          {hoveredLabel ?? 'Klik langsung sakelar putar V⎓ / →|• / Ω / °C atau tombol HOLD di bodi 3D'}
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
              <span>Sudut Kamera DMM</span>
            </>
          )}
        </button>

        {dockOpen && (
          <div className="flex max-w-[92vw] items-center gap-1 overflow-x-auto rounded-lg border border-zinc-800 bg-[#0B1018]/95 p-1">
            {DMM_CAMERA_PRESETS.map((preset) => (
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
              onClick={() => handlePresetClick(DMM_CAMERA_PRESETS[0])}
              title="Reset Kamera"
              aria-label="Reset Kamera 3D Multitester"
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
