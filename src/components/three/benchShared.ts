import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export interface CameraPreset {
  id: string;
  label: string;
  pos: [number, number, number];
  target: [number, number, number];
}

export function detectSoftwareWebGL(): boolean {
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

export function createEsdMatTexture(maxAniso: number, footerText = 'ESD SAFE WORKBENCH MAT · DELTA CENTER'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#162333';
  ctx.fillRect(0, 0, 1024, 1024);

  // Subtle anti-static silicone grain
  ctx.fillStyle = 'rgba(255, 255, 255, 0.018)';
  for (let i = 0; i < 1500; i++) {
    ctx.fillRect((i * 197) % 1024, (i * 353) % 1024, 2, 2);
  }

  // Calibration grid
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

  // Perimeter raised lip marking
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)';
  ctx.lineWidth = 4;
  ctx.strokeRect(36, 36, 952, 952);

  // Front screw tray slots
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const bx = 76 + i * 110;
    ctx.fillStyle = '#111B28';
    ctx.fillRect(bx, 868, 92, 64);
    ctx.strokeRect(bx, 868, 92, 64);
  }

  ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.font = 'bold 14px "JetBrains Mono", monospace';
  ctx.fillText(footerText, 76, 956);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 22, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.68)');
  grad.addColorStop(0.65, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(canvas);
}

export interface StudioRig {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  envRT: THREE.WebGLRenderTarget;
  esdMatTex: THREE.CanvasTexture;
  shadowTex: THREE.CanvasTexture;
  maxAniso: number;
  isSoftwareGl: boolean;
}

export function createBenchStudioRig(
  container: HTMLDivElement,
  width: number,
  height: number,
  matSize: [number, number] = [8.2, 5.2]
): StudioRig {
  const isSoftwareGl = detectSoftwareWebGL();

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0B1018');
  scene.fog = new THREE.FogExp2('#0B1018', 0.04);

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.setSize(width, height);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // Mandatory Studio RoomEnvironment IBL
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  pmremGenerator.dispose();

  // Balanced 3-Point Warm/Cool Studio Lighting
  const hemiLight = new THREE.HemisphereLight('#C2DCFF', '#181E2B', 0.72);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight('#FFF3E0', 2.25);
  keyLight.position.set(4.5, 7.2, 5.8);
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

  const rimLight = new THREE.DirectionalLight('#60A5FA', 1.1);
  rimLight.position.set(-5.0, 4.2, -4.5);
  scene.add(rimLight);

  // Workbench tabletop + ESD silicone mat
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 36),
    new THREE.MeshStandardMaterial({ color: '#0C111A', roughness: 0.9, metalness: 0.05 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.03;
  floor.receiveShadow = true;
  scene.add(floor);

  const esdMatTex = createEsdMatTexture(maxAniso);
  const esdMat = new THREE.Mesh(
    new THREE.BoxGeometry(matSize[0], 0.05, matSize[1]),
    new THREE.MeshStandardMaterial({
      map: esdMatTex,
      roughness: 0.78,
      metalness: 0.04,
    })
  );
  esdMat.position.set(0, 0, 0.25);
  esdMat.receiveShadow = true;
  scene.add(esdMat);

  const shadowTex = createContactShadowTexture();

  return {
    scene,
    renderer,
    envRT,
    esdMatTex,
    shadowTex,
    maxAniso,
    isSoftwareGl,
  };
}

export function disposeSceneObjects(scene: THREE.Scene) {
  scene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose();
      const mat = mesh.material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat?.dispose();
    }
  });
}
