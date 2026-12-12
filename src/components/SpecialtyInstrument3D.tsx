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

export type Specialty3DMode = 'usb' | 'osc' | 'solder';

interface SpecialtyInstrument3DProps {
  mode: Specialty3DMode;
  state: WaveTelemetryState;
  onAction?: (cmd: string) => void;
}

const PRESETS_BY_MODE: Record<Specialty3DMode, CameraPreset[]> = {
  usb: [
    { id: 'iso', label: 'Isometrik', pos: [2.5, 2.25, 3.6], target: [0, 0.35, 0] },
    { id: 'top', label: 'Layar Atas', pos: [0.0, 3.3, 1.4], target: [0, 0.3, 0] },
    { id: 'ports', label: 'Port USB-C/A', pos: [3.2, 1.2, 2.2], target: [0, 0.32, 0] },
  ],
  osc: [
    { id: 'iso', label: 'Isometrik', pos: [3.3, 2.45, 4.7], target: [0, 1.05, 0.2] },
    { id: 'screen', label: 'Layar Graticule', pos: [-0.55, 1.28, 3.35], target: [-0.55, 1.15, 0.5] },
    { id: 'knobs', label: 'Panel Knob', pos: [1.5, 1.35, 3.4], target: [1.0, 1.05, 0.5] },
  ],
  solder: [
    { id: 'iso', label: 'Isometrik', pos: [3.1, 2.45, 4.4], target: [0.35, 0.85, 0.1] },
    { id: 'station', label: 'Unit Suhu', pos: [-0.7, 1.35, 3.3], target: [-0.75, 0.88, 0.2] },
    { id: 'iron', label: 'Gagang C210', pos: [2.4, 1.75, 2.8], target: [1.35, 0.65, 0.1] },
  ],
};

const _desiredPos = new THREE.Vector3();
const _desiredTarget = new THREE.Vector3();
const _pointer = new THREE.Vector2();

function drawSpecialtyScreen(
  canvas: HTMLCanvasElement,
  mode: Specialty3DMode,
  state: WaveTelemetryState
) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = '#060A12';
  ctx.fillRect(0, 0, w, h);

  if (mode === 'usb') {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, w, 46);
    ctx.fillStyle = '#38BDF8';
    ctx.font = 'bold 22px "JetBrains Mono", monospace';
    ctx.fillText('POWER-Z USB DOCTOR', 16, 31);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#34D399';
    ctx.fillText(state.usb.charge, w - 16, 31);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#22D3EE';
    ctx.font = 'bold 74px "JetBrains Mono", monospace';
    ctx.fillText(`${state.usb.volt.toFixed(3)}V`, 20, 134);
    ctx.fillStyle = '#FBBF24';
    ctx.fillText(`${state.usb.curr.toFixed(3)}A`, 20, 214);
    ctx.fillStyle = '#34D399';
    ctx.font = 'bold 42px "JetBrains Mono", monospace';
    ctx.fillText(`${(state.usb.volt * state.usb.curr).toFixed(2)} W`, 20, 274);

    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 20px "JetBrains Mono", monospace';
    ctx.fillText(
      `D+ ${state.usb.dp.toFixed(2)}V   D- ${state.usb.dm.toFixed(2)}V   ${state.usb.mah.toFixed(0)}mAh`,
      20,
      316
    );
    return;
  }

  if (mode === 'osc') {
    // 10x8 Phosphor Oscilloscope Graticule
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 10; i++) {
      ctx.beginPath();
      ctx.moveTo((w / 10) * i, 44);
      ctx.lineTo((w / 10) * i, h - 34);
      ctx.stroke();
    }
    for (let j = 1; j < 8; j++) {
      ctx.beginPath();
      ctx.moveTo(0, 44 + ((h - 78) / 8) * j);
      ctx.lineTo(w, 44 + ((h - 78) / 8) * j);
      ctx.stroke();
    }

    ctx.fillStyle = '#0D1524';
    ctx.fillRect(0, 0, w, 42);
    ctx.fillStyle = '#22D3EE';
    ctx.font = 'bold 19px "JetBrains Mono", monospace';
    ctx.fillText(`CH1 ${state.osc.lastVolt.toFixed(2)}V · ${state.osc.sampleUs / 1000}ms/pt`, 14, 28);
    ctx.textAlign = 'right';
    ctx.fillStyle = state.osc.running ? '#34D399' : '#94A3B8';
    ctx.fillText(state.osc.running ? 'RUN · TRIG' : 'STOP', w - 14, 28);
    ctx.textAlign = 'left';

    const pts = state.osc.samples;
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (pts.length > 1) {
      const maxV = Math.max(...pts, 3.3);
      const minV = Math.min(...pts, 0);
      const span = Math.max(maxV - minV, 0.5);
      pts.forEach((v, idx) => {
        const px = 12 + (idx / (pts.length - 1)) * (w - 24);
        const py = h - 46 - ((v - minV) / span) * (h - 102);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
    } else {
      ctx.moveTo(12, h / 2);
      ctx.lineTo(w - 12, h / 2);
    }
    ctx.stroke();

    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 16px "JetBrains Mono", monospace';
    ctx.fillText(`SAMPLES: ${pts.length}   INA3221 CH3`, 14, h - 10);
    return;
  }

  // Solder C210 Station Display
  ctx.fillStyle = '#120C08';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#FB923C';
  ctx.font = 'bold 20px "JetBrains Mono", monospace';
  ctx.fillText(`SUGON C210 · ${state.solder.tipName}`, 18, 34);
  ctx.textAlign = 'right';
  ctx.fillStyle = state.solder.state === 'HEAT' ? '#F97316' : '#34D399';
  ctx.fillText(state.solder.state, w - 18, 34);
  ctx.textAlign = 'left';

  ctx.fillStyle = 'rgba(249, 115, 22, 0.1)';
  ctx.font = 'bold 116px "JetBrains Mono", monospace';
  ctx.fillText('888', 22, 168);
  ctx.fillStyle = '#FB923C';
  ctx.fillText(`${String(state.solder.tempC).padStart(3, '0')}`, 22, 168);
  ctx.font = 'bold 46px "JetBrains Mono", monospace';
  ctx.fillText('°C', 248, 168);

  ctx.fillStyle = '#E2E8F0';
  ctx.font = 'bold 24px "JetBrains Mono", monospace';
  ctx.fillText(`SET ${state.solder.setTempC}°C`, 22, 224);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#FBBF24';
  ctx.fillText(`PWM ${state.solder.powerPct}%`, w - 22, 224);
  ctx.textAlign = 'left';

  // Heater power bar
  ctx.fillStyle = '#1F2937';
  ctx.fillRect(22, 250, w - 44, 24);
  ctx.fillStyle = '#F97316';
  ctx.fillRect(22, 250, ((w - 44) * Math.min(100, state.solder.powerPct)) / 100, 24);
}

export function SpecialtyInstrument3D({ mode, state, onAction }: SpecialtyInstrument3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const [activePreset, setActivePreset] = useState(PRESETS_BY_MODE[mode][0].id);
  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null);
  const [webglLost, setWebglLost] = useState(false);

  const stateRef = useRef(state);
  const onActionRef = useRef(onAction);
  stateRef.current = state;
  onActionRef.current = onAction;

  const apiRef = useRef<{
    setCameraPreset: (preset: CameraPreset) => void;
    syncVisuals: () => void;
  } | null>(null);

  useEffect(() => {
    setActivePreset(PRESETS_BY_MODE[mode][0].id);
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 960;
    const height = container.clientHeight || 360;
    const rig = createBenchStudioRig(container, width, height, [8.2, 5.2]);
    const { scene, renderer, envRT, esdMatTex, shadowTex, maxAniso, isSoftwareGl } = rig;

    const firstPreset = PRESETS_BY_MODE[mode][0];
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 60);
    camera.position.set(...firstPreset.pos);

    const brushedAlum = new THREE.MeshPhysicalMaterial({
      color: '#242A35',
      metalness: 0.84,
      roughness: 0.28,
      clearcoat: 0.14,
    });
    const darkRubber = new THREE.MeshStandardMaterial({
      color: '#11141B',
      roughness: 0.86,
      metalness: 0.06,
    });
    const chrome = new THREE.MeshStandardMaterial({
      color: '#DCE3EE',
      metalness: 0.94,
      roughness: 0.16,
    });
    const brass = new THREE.MeshStandardMaterial({
      color: '#D6A84A',
      metalness: 0.9,
      roughness: 0.22,
    });

    const screenCanvas = document.createElement('canvas');
    screenCanvas.width = 512;
    screenCanvas.height = mode === 'solder' ? 296 : 340;
    drawSpecialtyScreen(screenCanvas, mode, stateRef.current);
    const screenTex = new THREE.CanvasTexture(screenCanvas);
    screenTex.colorSpace = THREE.SRGBColorSpace;
    screenTex.anisotropy = maxAniso;

    const hitboxes: THREE.Mesh[] = [];
    const addHitbox = (
      size: [number, number, number],
      pos: [number, number, number],
      label: string,
      cmd: string,
      parent: THREE.Object3D
    ) => {
      const hb = new THREE.Mesh(
        new THREE.BoxGeometry(...size),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hb.position.set(...pos);
      hb.userData = { label, cmd };
      parent.add(hb);
      hitboxes.push(hb);
    };

    let ironTipMat: THREE.MeshStandardMaterial | null = null;

    if (mode === 'usb') {
      // POWER-Z KM003C STYLE CNC ALUMINUM INLINE USB DOCTOR TESTER
      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(3.2, 2.2),
        new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.55, depthWrite: false })
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.set(0, 0.032, 0);
      scene.add(shadow);

      const usbGroup = new THREE.Group();
      usbGroup.position.set(0, 0.04, 0);
      scene.add(usbGroup);

      const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 1.38), brushedAlum);
      body.position.y = 0.24;
      body.castShadow = true;
      usbGroup.add(body);

      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(1.66, 1.06),
        new THREE.MeshStandardMaterial({
          map: screenTex,
          emissiveMap: screenTex,
          emissive: new THREE.Color('#FFFFFF'),
          emissiveIntensity: 0.88,
          roughness: 0.14,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      );
      screen.rotation.x = -Math.PI / 2;
      screen.position.set(-0.08, 0.456, 0);
      usbGroup.add(screen);

      // Side tactical buttons
      for (let i = 0; i < 4; i++) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.06), chrome);
        b.position.set(-0.55 + i * 0.34, 0.28, 0.72);
        usbGroup.add(b);
      }

      // USB-C Male Plug Left + USB-A Female Port Right + Braided Charger Cable
      const plugL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.32), chrome);
      plugL.position.set(-1.22, 0.24, 0);
      usbGroup.add(plugL);

      const plugR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.48), chrome);
      plugR.position.set(1.18, 0.24, 0);
      usbGroup.add(plugR);

      const cableL = new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(-1.4, 0.24, 0),
            new THREE.Vector3(-2.1, 0.12, 0.2),
            new THREE.Vector3(-3.0, 0.06, 0.65),
          ]),
          24,
          0.055,
          12,
          false
        ),
        darkRubber
      );
      cableL.castShadow = true;
      usbGroup.add(cableL);

      const cableR = new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(1.34, 0.24, 0),
            new THREE.Vector3(2.15, 0.12, -0.15),
            new THREE.Vector3(3.1, 0.06, 0.45),
          ]),
          24,
          0.055,
          12,
          false
        ),
        new THREE.MeshStandardMaterial({ color: '#1D4ED8', roughness: 0.65 })
      );
      cableR.castShadow = true;
      usbGroup.add(cableR);

      addHitbox([2.2, 0.6, 1.5], [0, 0.25, 0], 'Klik USB Doctor: Reset mAh', 'RESET_MAH', usbGroup);
    } else if (mode === 'osc') {
      // RIGOL / SIGLENT BENCHTOP DIGITAL STORAGE OSCILLOSCOPE (DSO)
      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(5.2, 3.0),
        new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.58, depthWrite: false })
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.set(0, 0.032, -0.05);
      scene.add(shadow);

      const oscGroup = new THREE.Group();
      oscGroup.position.set(0, 0.03, -0.1);
      scene.add(oscGroup);

      const body = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.05, 1.65), brushedAlum);
      body.position.set(0, 1.08, 0);
      body.castShadow = true;
      oscGroup.add(body);

      const screenBezel = new THREE.Mesh(new THREE.BoxGeometry(2.45, 1.56, 0.06), darkRubber);
      screenBezel.position.set(-0.62, 1.12, 0.84);
      oscGroup.add(screenBezel);

      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(2.32, 1.44),
        new THREE.MeshStandardMaterial({
          map: screenTex,
          emissiveMap: screenTex,
          emissive: new THREE.Color('#FFFFFF'),
          emissiveIntensity: 0.9,
          roughness: 0.14,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      );
      screen.position.set(-0.62, 1.12, 0.876);
      oscGroup.add(screen);

      // Oscilloscope Vertical / Horizontal / Trigger Rotary Knobs (Right Panel)
      [
        [1.02, 1.62, 0.14, '#22D3EE'],
        [1.56, 1.62, 0.14, '#FBBF24'],
        [1.02, 1.12, 0.18, '#38BDF8'],
        [1.56, 1.12, 0.12, '#94A3B8'],
      ].forEach(([kx, ky, rad, col]) => {
        const knob = new THREE.Mesh(
          new THREE.CylinderGeometry(Number(rad), Number(rad) * 1.08, 0.18, 24),
          darkRubber
        );
        knob.rotation.x = Math.PI / 2;
        knob.position.set(Number(kx), Number(ky), 0.9);
        knob.castShadow = true;
        oscGroup.add(knob);

        const cap = new THREE.Mesh(
          new THREE.CylinderGeometry(Number(rad) * 0.72, Number(rad) * 0.72, 0.03, 20),
          new THREE.MeshStandardMaterial({ color: String(col), roughness: 0.35 })
        );
        cap.rotation.x = Math.PI / 2;
        cap.position.set(Number(kx), Number(ky), 0.995);
        oscGroup.add(cap);
      });

      // CH1 & CH2 Metal BNC Connectors + Coax Probe Cable
      [0.98, 1.52].forEach((bx) => {
        const bnc = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.22, 20), chrome);
        bnc.rotation.x = Math.PI / 2;
        bnc.position.set(bx, 0.44, 0.92);
        oscGroup.add(bnc);
      });

      const coax = new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(0.98, 0.44, 1.03),
            new THREE.Vector3(1.15, 0.16, 1.55),
            new THREE.Vector3(0.55, 0.055, 2.05),
          ]),
          28,
          0.032,
          10,
          false
        ),
        darkRubber
      );
      coax.castShadow = true;
      oscGroup.add(coax);

      addHitbox(
        [2.4, 1.5, 0.25],
        [-0.62, 1.12, 0.9],
        'Klik Layar DSO: Start / Stop Capture',
        stateRef.current.osc.running ? 'OSC_OFF' : 'OSC_ON',
        oscGroup
      );
    } else {
      // SUGON / JBC C210 MICRO-SOLDERING STATION
      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(4.8, 3.0),
        new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.56, depthWrite: false })
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.set(0.2, 0.032, 0.0);
      scene.add(shadow);

      const stationGroup = new THREE.Group();
      stationGroup.position.set(-0.75, 0.03, 0);
      scene.add(stationGroup);

      const stationBody = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.48, 1.85), brushedAlum);
      stationBody.position.set(0, 0.78, 0);
      stationBody.castShadow = true;
      stationGroup.add(stationBody);

      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(1.78, 1.02),
        new THREE.MeshStandardMaterial({
          map: screenTex,
          emissiveMap: screenTex,
          emissive: new THREE.Color('#FFFFFF'),
          emissiveIntensity: 0.92,
          roughness: 0.15,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      );
      screen.position.set(0, 0.92, 0.935);
      stationGroup.add(screen);

      // Clickable CH1 / CH2 / CH3 Temperature Preset Buttons
      [
        { x: -0.58, label: 'CH1 · Set 280°C', cmd: 'SET_SOLDER_TEMP:280' },
        { x: 0.0, label: 'CH2 · Set 320°C', cmd: 'SET_SOLDER_TEMP:320' },
        { x: 0.58, label: 'CH3 · Set 360°C', cmd: 'SET_SOLDER_TEMP:360' },
      ].forEach((b) => {
        const btn = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.16, 0.08),
          new THREE.MeshStandardMaterial({ color: '#EA580C', roughness: 0.4 })
        );
        btn.position.set(b.x, 0.24, 0.95);
        stationGroup.add(btn);
        addHitbox([0.48, 0.26, 0.18], [b.x, 0.24, 0.98], b.label, b.cmd, stationGroup);
      });

      // Right-Side Weighted C210 Iron Cradle + Brass Wool Cup + Glowing C210 Pen
      const cradleGroup = new THREE.Group();
      cradleGroup.position.set(1.45, 0.03, 0.05);
      scene.add(cradleGroup);

      const base = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.18, 1.7), brushedAlum);
      base.position.y = 0.09;
      base.castShadow = true;
      cradleGroup.add(base);

      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.22, 24), brass);
      cup.position.set(0, 0.22, 0.42);
      cup.castShadow = true;
      cradleGroup.add(cup);

      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.9, 20), brushedAlum);
      pillar.position.set(0, 0.56, -0.28);
      pillar.rotation.x = 0.36;
      pillar.castShadow = true;
      cradleGroup.add(pillar);

      const iron = new THREE.Group();
      iron.position.set(0, 0.9, -0.2);
      iron.rotation.x = 0.62;
      cradleGroup.add(iron);

      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 1.15, 20), darkRubber);
      grip.position.y = 0.38;
      grip.castShadow = true;
      iron.add(grip);

      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.105, 0.105, 0.09, 20),
        new THREE.MeshStandardMaterial({ color: '#EA580C', metalness: 0.55, roughness: 0.3 })
      );
      collar.position.y = -0.18;
      iron.add(collar);

      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.06, 0.64, 16), chrome);
      barrel.position.y = -0.54;
      iron.add(barrel);

      ironTipMat = new THREE.MeshStandardMaterial({
        color: '#CBD5E1',
        emissive: '#F97316',
        emissiveIntensity: 0.0,
        metalness: 0.9,
        roughness: 0.2,
      });
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.18, 16), ironTipMat);
      tip.rotation.x = Math.PI;
      tip.position.y = -0.94;
      iron.add(tip);

      // Flexible silicone cord connecting station to C210 handle
      const cord = new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(0.32, 0.35, 0.85),
            new THREE.Vector3(0.85, 0.14, 1.25),
            new THREE.Vector3(1.45, 0.22, 0.95),
          ]),
          28,
          0.034,
          10,
          false
        ),
        darkRubber
      );
      cord.castShadow = true;
      scene.add(cord);
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...firstPreset.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 2.0;
    controls.maxDistance = 10.0;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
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
      if (hit?.userData.cmd && onActionRef.current) {
        if (mode === 'osc') {
          onActionRef.current(stateRef.current.osc.running ? 'OSC_OFF' : 'OSC_ON');
        } else {
          onActionRef.current(String(hit.userData.cmd));
        }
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
      drawSpecialtyScreen(screenCanvas, mode, stateRef.current);
      screenTex.needsUpdate = true;
      if (ironTipMat) {
        const heatRatio = Math.min(1, Math.max(0, (stateRef.current.solder.tempC - 140) / 260));
        ironTipMat.emissiveIntensity = heatRatio * 1.45;
      }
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
      screenTex.dispose();
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      apiRef.current = null;
    };
  }, [mode]);

  useEffect(() => {
    apiRef.current?.syncVisuals();
  }, [state]);

  const presets = PRESETS_BY_MODE[mode];
  const titleMap: Record<Specialty3DMode, string> = {
    usb: '3D USB Doctor · Power-Z Inline Tester',
    osc: '3D Digital Storage Oscilloscope (DSO)',
    solder: '3D Solder Station C210 · PID Micro-Rework',
  };

  return (
    <div className="relative h-[320px] overflow-hidden rounded-xl border border-zinc-800 bg-[#0B1018] sm:h-[370px]">
      <div ref={mountRef} className="h-full w-full" />

      {webglLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0B1018] p-6 text-center">
          <p className="font-mono text-xs text-zinc-400">Memulihkan tampilan 3D alat...</p>
        </div>
      )}

      <div className="pointer-events-none absolute top-3.5 left-3.5 z-10 rounded-lg border border-zinc-800 bg-[#0B1018]/92 px-3 py-1.5">
        <p className="font-mono text-[11px] font-semibold text-zinc-100">{titleMap[mode]}</p>
        <p className="font-mono text-[10px] text-zinc-400">
          {hoveredLabel ?? 'Geser untuk putar 360° · Klik tombol pada alat 3D'}
        </p>
      </div>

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
              <span>Sudut Kamera</span>
            </>
          )}
        </button>

        {dockOpen && (
          <div className="flex max-w-[92vw] items-center gap-1 overflow-x-auto rounded-lg border border-zinc-800 bg-[#0B1018]/95 p-1">
            {presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setActivePreset(preset.id);
                  apiRef.current?.setCameraPreset(preset);
                }}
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
              onClick={() => {
                setActivePreset(presets[0].id);
                apiRef.current?.setCameraPreset(presets[0]);
              }}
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
