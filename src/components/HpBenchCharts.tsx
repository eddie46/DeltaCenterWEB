import { useEffect, useRef, useState } from 'react';
import type { PowerSamplePoint, SolderSamplePoint } from '../lib/waveIdSerial';

/**
 * Classifies real HP motherboard boot current behavior for repair technicians.
 */
export function classifyBootCurrent(currA: number, ocpTripped = false): {
  label: string;
  detail: string;
  tone: 'idle' | 'warn' | 'ok' | 'danger';
} {
  const ma = Math.round(currA * 1000);
  if (ocpTripped || ma >= 1800) {
    return {
      label: 'Arus Tinggi / Short Berat',
      detail: 'Indikasi short VBAT / VPH_PWR atau kapasitor filter bocor',
      tone: 'danger',
    };
  }
  if (ma === 0) {
    return {
      label: 'Standby 0 mA',
      detail: 'Belum ada tarikan beban — tekan power HP atau cek jalur tombol ON/OFF',
      tone: 'idle',
    };
  }
  if (ma > 0 && ma < 35) {
    return {
      label: `Bocoran Halus (${ma} mA)`,
      detail: 'Tarikan sebelum power ditekan menandakan kebocoran jalur sekunder/IC',
      tone: 'warn',
    };
  }
  if (ma >= 35 && ma <= 140) {
    return {
      label: `Arus Gantung (${ma} mA)`,
      detail: 'Rentang tipikal PMIC aktif, cek komunikasi CPU / RAM / eMMC-NAND',
      tone: 'warn',
    };
  }
  return {
    label: `Booting / Beban Aktif (${ma} mA)`,
    detail: 'Arus dinamis naik-turun menandakan prosesor & sistem mulai berjalan',
    tone: 'ok',
  };
}

/**
 * Dual-trace Power-Z / QianLi style Voltage (Cyan) & Current (Amber) live curve canvas.
 */
export function PowerCurveCanvas({
  history,
  maxCurrentScale = 3.0,
  maxVoltScale = 6.0,
  emptyHint = 'Hubungkan USB WaveID untuk merekam kurva arus & tegangan real-time.',
  compact = false,
}: {
  history: PowerSamplePoint[];
  maxCurrentScale?: number;
  maxVoltScale?: number;
  emptyHint?: string;
  compact?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const padL = 44;
    const padR = 44;
    const padT = 18;
    const padB = 22;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    // Deep instrument obsidian background
    ctx.fillStyle = '#07090E';
    ctx.fillRect(0, 0, w, h);

    // Calibrated graticule
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    const rows = 4;
    const cols = 8;

    for (let r = 0; r <= rows; r++) {
      const y = padT + (plotH / rows) * r;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
    }
    for (let c = 0; c <= cols; c++) {
      const x = padL + (plotW / cols) * c;
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, h - padB);
      ctx.stroke();
    }

    const peakA = history.length ? Math.max(...history.map((p) => p.a), 0.25) : 0.25;
    const peakV = history.length ? Math.max(...history.map((p) => p.v), 1.0) : 1.0;
    const aScale = Math.max(maxCurrentScale, Math.ceil(peakA * 1.2 * 2) / 2);
    const vScale = Math.max(maxVoltScale, Math.ceil(peakV * 1.15));

    // Left axis (Current - Amber) & Right axis (Volt - Cyan)
    ctx.font = '10px "JetBrains Mono", monospace';
    for (let r = 0; r <= rows; r++) {
      const y = padT + (plotH / rows) * r + 3;
      const frac = 1 - r / rows;
      ctx.fillStyle = '#F59E0B';
      ctx.textAlign = 'right';
      ctx.fillText(`${(aScale * frac).toFixed(1)}A`, padL - 6, y);

      ctx.fillStyle = '#22D3EE';
      ctx.textAlign = 'left';
      ctx.fillText(`${(vScale * frac).toFixed(1)}V`, w - padR + 6, y);
    }

    if (history.length < 2) {
      ctx.fillStyle = '#64748B';
      ctx.textAlign = 'center';
      ctx.font = '12px "JetBrains Mono", monospace';
      ctx.fillText(emptyHint, w / 2, h / 2);
      return;
    }

    const getX = (idx: number) => padL + (idx / Math.max(history.length - 1, 1)) * plotW;
    const getYA = (a: number) => padT + plotH - Math.min(1, Math.max(0, a / aScale)) * plotH;
    const getYV = (v: number) => padT + plotH - Math.min(1, Math.max(0, v / vScale)) * plotH;

    // Area fill under Current trace
    ctx.beginPath();
    history.forEach((pt, idx) => {
      const x = getX(idx);
      const y = getYA(pt.a);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.lineTo(getX(history.length - 1), padT + plotH);
    ctx.lineTo(getX(0), padT + plotH);
    ctx.closePath();
    ctx.fillStyle = 'rgba(245, 158, 11, 0.12)';
    ctx.fill();

    // Voltage trace (Cyan)
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    history.forEach((pt, idx) => {
      const x = getX(idx);
      const y = getYV(pt.v);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Current trace (Amber - primary for HP boot analysis)
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    history.forEach((pt, idx) => {
      const x = getX(idx);
      const y = getYA(pt.a);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Interactive hover crosshair
    if (hoverIdx !== null && history[hoverIdx]) {
      const pt = history[hoverIdx];
      const hx = getX(hoverIdx);
      const hya = getYA(pt.a);

      ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hx, padT);
      ctx.lineTo(hx, padT + plotH);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(hx, hya, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [history, maxCurrentScale, maxVoltScale, emptyHint, hoverIdx]);

  const hoveredPoint = hoverIdx !== null ? history[hoverIdx] : null;

  return (
    <div className="relative overflow-hidden rounded-xl border border-zinc-800 bg-[#07090E]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 bg-[#0B0E17] px-3 py-1.5 font-mono text-[11px]">
        <div className="flex items-center gap-4">
          <span className="text-amber-400">━ Arus (A)</span>
          <span className="text-cyan-400">━ Tegangan (V)</span>
        </div>
        <span className="text-zinc-400 tabular-nums">
          {hoveredPoint
            ? `Cursor: ${hoveredPoint.v.toFixed(2)}V · ${hoveredPoint.a.toFixed(3)}A · ${(hoveredPoint.v * hoveredPoint.a).toFixed(2)}W`
            : `${history.length} sampel terekam`}
        </span>
      </div>
      <canvas
        ref={canvasRef}
        width={880}
        height={compact ? 155 : 220}
        onMouseMove={(e) => {
          if (history.length < 2) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = (e.clientX - rect.left) / rect.width;
          const idx = Math.round(relX * (history.length - 1));
          setHoverIdx(Math.min(history.length - 1, Math.max(0, idx)));
        }}
        onMouseLeave={() => setHoverIdx(null)}
        className={`block w-full cursor-crosshair ${
          compact ? 'h-[132px] sm:h-[146px]' : 'h-[190px] sm:h-[210px]'
        }`}
      />
    </div>
  );
}

/**
 * 40-segment real Fluke / Uni-T style fast analog bargraph meter.
 */
export function DmmBargraph({
  value,
  max,
  unit,
  danger = false,
}: {
  value: number;
  max: number;
  unit: string;
  danger?: boolean;
}) {
  const segments = 40;
  const ratio = Math.min(1, Math.max(0, max > 0 ? value / max : 0));
  const activeCount = Math.round(ratio * segments);

  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-[repeat(40,minmax(0,1fr))] gap-[2px]" aria-hidden="true">
        {Array.from({ length: segments }, (_, i) => {
          const isLit = i < activeCount;
          const isHigh = i >= 32;
          const isMid = i >= 22 && i < 32;
          let colorClass = 'bg-zinc-800/80';
          if (isLit) {
            if (danger || isHigh) colorClass = 'bg-red-500';
            else if (isMid) colorClass = 'bg-amber-400';
            else colorClass = 'bg-emerald-400';
          }
          return (
            <div
              key={i}
              className={`h-3.5 rounded-[1px] transition-colors ${colorClass} ${
                i % 10 === 0 ? 'h-4' : ''
              }`}
            />
          );
        })}
      </div>
      <div className="flex justify-between font-mono text-[10px] text-zinc-500 tabular-nums">
        <span>0</span>
        <span>{(max * 0.25).toFixed(1)}</span>
        <span>{(max * 0.5).toFixed(1)}</span>
        <span>{(max * 0.75).toFixed(1)}</span>
        <span>
          {max} {unit}
        </span>
      </div>
    </div>
  );
}

/**
 * Real Aixun / Sugon C210 live PID Thermal Curve Canvas.
 */
export function SolderThermalCanvas({
  history,
  targetTemp,
  compact = false,
}: {
  history: SolderSamplePoint[];
  targetTemp: number;
  compact?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const padL = 42;
    const padR = 16;
    const padT = 16;
    const padB = 20;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxT = 480;

    ctx.fillStyle = '#07090E';
    ctx.fillRect(0, 0, w, h);

    // Grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    for (let t = 0; t <= 4; t++) {
      const y = padT + (plotH / 4) * t;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();

      ctx.fillStyle = '#71717A';
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`${Math.round(maxT * (1 - t / 4))}°`, padL - 6, y + 3);
    }

    // Target dashed line
    const targetY = padT + plotH - Math.min(1, targetTemp / maxT) * plotH;
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.7)';
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(padL, targetY);
    ctx.lineTo(w - padR, targetY);
    ctx.stroke();
    ctx.setLineDash([]);

    if (history.length < 2) {
      ctx.fillStyle = '#64748B';
      ctx.textAlign = 'center';
      ctx.font = '12px "JetBrains Mono", monospace';
      ctx.fillText('Kurva PID suhu tip & daya PWM akan tampil saat terhubung ke C210.', w / 2, h / 2);
      return;
    }

    const getX = (i: number) => padL + (i / Math.max(history.length - 1, 1)) * plotW;

    // PWM bars subtle fill
    ctx.fillStyle = 'rgba(249, 115, 22, 0.16)';
    history.forEach((pt, i) => {
      const x = getX(i);
      const barH = (Math.min(100, Math.max(0, pt.pwm)) / 100) * (plotH * 0.35);
      ctx.fillRect(x - 1, padT + plotH - barH, 3, barH);
    });

    // Tip Temp curve
    ctx.strokeStyle = '#FB923C';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    history.forEach((pt, i) => {
      const x = getX(i);
      const y = padT + plotH - Math.min(1, Math.max(0, pt.temp / maxT)) * plotH;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }, [history, targetTemp]);

  return (
    <div className="overflow-hidden rounded-xl border border-zinc-800 bg-[#07090E]">
      <div className="flex items-center justify-between border-b border-zinc-800/80 bg-[#0B0E17] px-3 py-1.5 font-mono text-[11px]">
        <div className="flex items-center gap-4">
          <span className="text-orange-400">━ Suhu Tip (°C)</span>
          <span className="text-blue-400">┄ Target ({targetTemp}°C)</span>
        </div>
        <span className="text-zinc-400">PID Thermal Monitor</span>
      </div>
      <canvas
        ref={canvasRef}
        width={800}
        height={compact ? 145 : 190}
        className={`block w-full ${compact ? 'h-[132px]' : 'h-[175px]'}`}
      />
    </div>
  );
}

/**
 * Calibrated Digital Storage Oscilloscope (DSO) canvas for INA3221 CH3.
 */
export function DsoScopeCanvas({
  samples,
  sampleUs,
  triggerV,
  compact = false,
}: {
  samples: number[];
  sampleUs: number;
  triggerV: number;
  compact?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const padL = 46;
    const padR = 14;
    const padT = 16;
    const padB = 22;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    ctx.fillStyle = '#07090E';
    ctx.fillRect(0, 0, w, h);

    // 10x8 DSO graticule
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    for (let c = 0; c <= 10; c++) {
      const x = padL + (plotW / 10) * c;
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, padT + plotH);
      ctx.stroke();
    }
    for (let r = 0; r <= 8; r++) {
      const y = padT + (plotH / 8) * r;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
    }

    // Center crosshair axes with ticks
    const midY = padT + plotH / 2;
    const midX = padL + plotW / 2;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.beginPath();
    ctx.moveTo(padL, midY);
    ctx.lineTo(padL + plotW, midY);
    ctx.moveTo(midX, padT);
    ctx.lineTo(midX, padT + plotH);
    ctx.stroke();

    const maxSample = samples.length ? Math.max(...samples, triggerV, 5) : 5;
    const minSample = samples.length ? Math.min(...samples, 0) : 0;
    const span = Math.max(maxSample - minSample, 0.5);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    for (let r = 0; r <= 4; r++) {
      const y = padT + (plotH / 4) * r;
      const val = maxSample - (span * r) / 4;
      ctx.fillText(`${val.toFixed(1)}V`, padL - 6, y + 3);
    }

    // Trigger dashed line
    const trigNorm = (triggerV - minSample) / span;
    if (trigNorm >= 0 && trigNorm <= 1) {
      const ty = padT + plotH - trigNorm * plotH;
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.65)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(padL, ty);
      ctx.lineTo(padL + plotW, ty);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (samples.length < 2) {
      ctx.fillStyle = '#64748B';
      ctx.textAlign = 'center';
      ctx.font = '12px "JetBrains Mono", monospace';
      ctx.fillText('Menunggu stream gelombang INA3221 CH3 (klik Mulai Stream)...', w / 2, h / 2);
      return;
    }

    // Phosphor cyan trace
    ctx.strokeStyle = '#06B6D4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    samples.forEach((v, idx) => {
      const x = padL + (idx / (samples.length - 1)) * plotW;
      const y = padT + plotH - ((v - minSample) / span) * plotH;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    if (hoverIdx !== null && samples[hoverIdx] !== undefined) {
      const hx = padL + (hoverIdx / (samples.length - 1)) * plotW;
      const hy = padT + plotH - ((samples[hoverIdx] - minSample) / span) * plotH;
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.4)';
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.moveTo(hx, padT);
      ctx.lineTo(hx, padT + plotH);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#22D3EE';
      ctx.beginPath();
      ctx.arc(hx, hy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [samples, triggerV, hoverIdx]);

  const hoverVal = hoverIdx !== null ? samples[hoverIdx] : undefined;

  return (
    <div className="overflow-hidden rounded-xl border border-zinc-800 bg-[#07090E]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 bg-[#0B0E17] px-3 py-1.5 font-mono text-[11px]">
        <div className="flex items-center gap-4">
          <span className="text-cyan-400">CH3 · INA3221</span>
          <span className="text-amber-400">TRIG {triggerV.toFixed(1)}V</span>
          <span className="text-zinc-400">{(sampleUs / 1000).toFixed(0)} ms/sampel</span>
        </div>
        <span className="text-zinc-300 tabular-nums">
          {hoverVal !== undefined && hoverIdx !== null
            ? `T+${((hoverIdx * sampleUs) / 1000).toFixed(0)}ms · ${hoverVal.toFixed(3)} V`
            : 'Arahkan kursor untuk ukur titik'}
        </span>
      </div>
      <canvas
        ref={canvasRef}
        width={920}
        height={compact ? 225 : 290}
        onMouseMove={(e) => {
          if (samples.length < 2) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = (e.clientX - rect.left) / rect.width;
          const idx = Math.round(relX * (samples.length - 1));
          setHoverIdx(Math.min(samples.length - 1, Math.max(0, idx)));
        }}
        onMouseLeave={() => setHoverIdx(null)}
        className={`block w-full cursor-crosshair ${
          compact ? 'h-[200px] sm:h-[225px]' : 'h-[240px] sm:h-[290px]'
        }`}
      />
    </div>
  );
}
