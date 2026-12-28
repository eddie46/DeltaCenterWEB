import { useEffect, useRef } from 'react';

interface SplashWaveCanvasProps {
  className?: string;
  density?: number;
  paused?: boolean;
  variant?: 'light' | 'dark';
  subtle?: boolean;
}

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

interface TracePath {
  xs: number[];
  ys: number[];
  segLen: number[];
  totalLen: number;
  speedPxPerSec: number;
  colorFrac: number;
  pulseCount: number;
}

// Palet monokrom bersih tanpa gradasi cyan/ungu/magenta
const DARK_PALETTE = {
  trace: { r: 0xff, g: 0xff, b: 0xff }, // #FFFFFF
  start: { r: 0xe4, g: 0xe4, b: 0xe7 }, // #E4E4E7
  mid: { r: 0xf4, g: 0xf4, b: 0xf5 }, // #F4F4F5
  end: { r: 0xff, g: 0xff, b: 0xff }, // #FFFFFF
};

const LIGHT_PALETTE = {
  trace: { r: 0x52, g: 0x52, b: 0x5b }, // #52525B
  start: { r: 0x71, g: 0x71, b: 0x7a }, // #71717A
  mid: { r: 0x3f, g: 0x3f, b: 0x46 }, // #3F3F46
  end: { r: 0x18, g: 0x18, b: 0x1b }, // #18181B
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function lerpColor(a: RgbColor, b: RgbColor, t: number): RgbColor {
  const tt = clamp(t, 0, 1);
  return {
    r: Math.round(a.r + (b.r - a.r) * tt),
    g: Math.round(a.g + (b.g - a.g) * tt),
    b: Math.round(a.b + (b.b - a.b) * tt),
  };
}

function colorAt(fraction: number, palette: typeof DARK_PALETTE): RgbColor {
  const f = clamp(fraction, 0, 1);
  return f < 0.5
    ? lerpColor(palette.start, palette.mid, f / 0.5)
    : lerpColor(palette.mid, palette.end, (f - 0.5) / 0.5);
}

function rgba(c: RgbColor, alpha: number): string {
  return `rgba(${c.r}, ${c.g}, ${c.b}, ${alpha.toFixed(4)})`;
}

/**
 * Port dari `SplashWaveCanvas.kt` (Manhattan-routing PCB trace + pad/via
 * di belokan + footprint di ujung + data pulse berekor komet monokrom putih/abu).
 */
function generateTraces(
  w: number,
  h: number,
  density: number,
  traceCount: number
): TracePath[] {
  const grid = 34 * density;
  const cols = Math.max(1, Math.floor(w / grid));
  const rows = Math.max(1, Math.floor(h / grid));
  const traces: TracePath[] = [];

  for (let t = 0; t < traceCount; t++) {
    let x = Math.floor(Math.random() * cols) * grid;
    let y = Math.floor(Math.random() * rows) * grid;
    const xs = [x];
    const ys = [y];
    let lastDir = -1;
    const steps = 3 + Math.floor(Math.random() * 4);

    for (let s = 0; s < steps; s++) {
      let dir = Math.floor(Math.random() * 4); // 0=kanan 1=kiri 2=bawah 3=atas
      const isReverse =
        lastDir !== -1 &&
        (dir ^ lastDir) === 1 &&
        Math.min(dir, lastDir) % 2 === 0;
      if (isReverse) dir = (dir + 1) % 4;
      const hop = (1 + Math.floor(Math.random() * 3)) * grid;
      if (dir === 0) x = Math.min(w, x + hop);
      else if (dir === 1) x = Math.max(0, x - hop);
      else if (dir === 2) y = Math.min(h, y + hop);
      else y = Math.max(0, y - hop);

      xs.push(x);
      ys.push(y);
      lastDir = dir;
    }

    const segLen: number[] = [];
    let total = 0;
    for (let i = 0; i < xs.length - 1; i++) {
      const l = Math.hypot(xs[i + 1] - xs[i], ys[i + 1] - ys[i]);
      segLen.push(l);
      total += l;
    }

    traces.push({
      xs,
      ys,
      segLen,
      totalLen: Math.max(1, total),
      speedPxPerSec: (36 + Math.random() * 40) * density,
      colorFrac: Math.random(),
      pulseCount: 1 + Math.floor(Math.random() * 2),
    });
  }

  return traces;
}

/** Titik (x, y) pada jarak `dist` di sepanjang jalur, wrap otomatis. */
function pointAt(path: TracePath, dist: number): { x: number; y: number } {
  let d = dist % path.totalLen;
  if (d < 0) d += path.totalLen;
  let acc = 0;

  for (let i = 0; i < path.segLen.length; i++) {
    const segLen = path.segLen[i];
    if (d <= acc + segLen || i === path.segLen.length - 1) {
      const t = segLen > 0 ? clamp((d - acc) / segLen, 0, 1) : 0;
      return {
        x: path.xs[i] + (path.xs[i + 1] - path.xs[i]) * t,
        y: path.ys[i] + (path.ys[i + 1] - path.ys[i]) * t,
      };
    }
    acc += segLen;
  }

  return {
    x: path.xs[path.xs.length - 1],
    y: path.ys[path.ys.length - 1],
  };
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  traces: TracePath[],
  timeSec: number,
  dp: number,
  variant: 'light' | 'dark',
  subtle: boolean
) {
  ctx.clearRect(0, 0, w, h);

  const palette = variant === 'light' ? LIGHT_PALETTE : DARK_PALETTE;
  const scale = subtle ? 0.65 : 1;

  // 1) Jalur PCB statis, monokrom halus
  const lineAlpha = (variant === 'light' ? 0.18 : 0.16) * scale;
  ctx.strokeStyle = rgba(palette.trace, lineAlpha);
  ctx.lineWidth = (variant === 'light' ? 1.25 : 1.3) * dp;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const path of traces) {
    if (path.xs.length < 2) continue;
    ctx.moveTo(path.xs[0], path.ys[0]);
    for (let i = 1; i < path.xs.length; i++) {
      ctx.lineTo(path.xs[i], path.ys[i]);
    }
  }
  ctx.stroke();

  // 2) Pad/via di tiap belokan + footprint kotak di ujung jalur
  const endHalf = 5 * dp;
  const endDotR = 2 * dp;
  const viaR = 3 * dp;
  const viaDotR = 1.3 * dp;
  const endStrokeAlpha = (variant === 'light' ? 0.28 : 0.30) * scale;
  const endFillAlpha = (variant === 'light' ? 0.20 : 0.22) * scale;
  const viaStrokeAlpha = (variant === 'light' ? 0.20 : 0.20) * scale;
  const viaFillAlpha = (variant === 'light' ? 0.12 : 0.12) * scale;

  for (const path of traces) {
    for (let i = 0; i < path.xs.length; i++) {
      const isEnd = i === 0 || i === path.xs.length - 1;
      const x = path.xs[i];
      const y = path.ys[i];

      if (isEnd) {
        ctx.strokeStyle = rgba(palette.trace, endStrokeAlpha);
        ctx.lineWidth = 1.1 * dp;
        ctx.strokeRect(x - endHalf, y - endHalf, endHalf * 2, endHalf * 2);

        ctx.fillStyle = rgba(palette.trace, endFillAlpha);
        ctx.beginPath();
        ctx.arc(x, y, endDotR, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = rgba(palette.trace, viaStrokeAlpha);
        ctx.lineWidth = 1 * dp;
        ctx.beginPath();
        ctx.arc(x, y, viaR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = rgba(palette.trace, viaFillAlpha);
        ctx.beginPath();
        ctx.arc(x, y, viaDotR, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 3) Data pulse mengalir sepanjang jalur dengan ekor komet monokrom
  const glowBase = (variant === 'light' ? 0.16 : 0.26) * scale;

  for (const path of traces) {
    const col = colorAt(path.colorFrac, palette);
    const spacing = path.totalLen / path.pulseCount;

    for (let k = 0; k < path.pulseCount; k++) {
      const headDist = timeSec * path.speedPxPerSec + k * spacing;

      for (let tail = 4; tail >= 0; tail--) {
        const tailDist = headDist - tail * (6 * dp);
        const p = pointAt(path, tailDist);
        const tailAlpha =
          ((tail === 0 ? 225 : Math.max(0, 165 - tail * 38)) / 255) * scale;
        const radius =
          tail === 0 ? 2.4 * dp : Math.max(0.6, 2.4 - tail * 0.35) * dp;

        if (tail === 0) {
          ctx.fillStyle = rgba(col, glowBase);
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius * 3, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = rgba(col, tailAlpha);
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

export function SplashWaveCanvas({
  className = '',
  density = 1,
  paused = false,
  variant = 'light',
  subtle = false,
}: SplashWaveCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const styleRef = useRef({ variant, subtle });
  styleRef.current = { variant, subtle };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let traces: TracePath[] = [];
    let rafId = 0;
    let elapsedSec = 0;
    let lastTs = performance.now();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const nextW = Math.max(0, rect.width);
      const nextH = Math.max(0, rect.height);
      if (nextW === 0 || nextH === 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(nextW * dpr);
      canvas.height = Math.round(nextH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (
        Math.abs(nextW - width) > 2 ||
        Math.abs(nextH - height) > 2 ||
        traces.length === 0
      ) {
        width = nextW;
        height = nextH;
        const areaFactor = (width * height) / (412 * 915);
        const traceCount = Math.round(
          clamp(12 * Math.sqrt(Math.max(1, areaFactor)), 12, 28)
        );
        traces = generateTraces(width, height, density, traceCount);
      }

      drawFrame(
        ctx,
        width,
        height,
        traces,
        elapsedSec,
        density,
        styleRef.current.variant,
        styleRef.current.subtle
      );
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    if (paused) {
      return () => {
        observer.disconnect();
      };
    }

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      elapsedSec += dt;

      if (width > 0 && height > 0 && traces.length > 0) {
        drawFrame(
          ctx,
          width,
          height,
          traces,
          elapsedSec,
          density,
          styleRef.current.variant,
          styleRef.current.subtle
        );
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [density, paused, variant, subtle]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`block h-full w-full ${className}`}
    />
  );
}
