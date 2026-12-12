import { useEffect, useState, type WheelEvent } from 'react';
import { Flame, Minus, Plus, Settings, X, Zap } from 'lucide-react';
import type { WaveTelemetryState } from '../lib/waveIdSerial';

interface SolderStationFaceplateProps {
  state: WaveTelemetryState;
  onSetTemp: (tempC: number) => void;
  onToggleBoost: () => void;
  onBypassCooldown: () => void;
  onSetPolicy: (policy: 'PAGE_ONLY' | 'AUTO_RUN') => void;
  onSetProfile: (profile: 'LOW' | 'MID' | 'HIGH') => void;
}

const SOLDER_CHANNELS = [
  { ch: 'CH1', temp: 280, note: 'SMD / FPC' },
  { ch: 'CH2', temp: 320, note: 'PCB HP' },
  { ch: 'CH3', temp: 360, note: 'Kaleng / GND' },
];

const SOLDER_PRESETS = [200, 280, 300, 320, 350, 380];

function buildOledThermalTrace(
  history: WaveTelemetryState['solder']['history'],
  targetTemp: number
): { linePath: string; areaPath: string; targetY: number; lastPt: { x: number; y: number } | null } {
  const w = 440;
  const h = 76;
  const padY = 8;
  const usableH = h - padY * 2;
  const maxTemp = 450;

  const yOf = (tempC: number) => {
    const norm = Math.min(1, Math.max(0, tempC / maxTemp));
    return h - padY - norm * usableH;
  };

  const targetY = yOf(targetTemp);

  if (history.length < 2) {
    const baseY = h - padY;
    return {
      linePath: `M 0 ${baseY} L ${w} ${baseY}`,
      areaPath: '',
      targetY,
      lastPt: null,
    };
  }

  const slice = history.slice(-80);
  const pts = slice.map((pt, i) => ({
    x: (i / Math.max(1, slice.length - 1)) * w,
    y: yOf(pt.temp),
  }));

  const linePath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const last = pts[pts.length - 1];
  const areaPath = `${linePath} L ${last.x.toFixed(1)} ${h} L 0 ${h} Z`;
  return { linePath, areaPath, targetY, lastPt: last };
}

export function SolderStationFaceplate({
  state,
  onSetTemp,
  onToggleBoost,
  onBypassCooldown,
  onSetPolicy,
  onSetProfile,
}: SolderStationFaceplateProps) {
  const [showSettings, setShowSettings] = useState(false);
  const [customTempInput, setCustomTempInput] = useState(String(state.solder.setTempC));

  useEffect(() => {
    setCustomTempInput(String(state.solder.setTempC));
  }, [state.solder.setTempC]);

  const tempTone =
    state.solder.tempC < 80
      ? 'text-cyan-400'
      : Math.abs(state.solder.tempC - state.solder.setTempC) <= 10
        ? 'text-emerald-400'
        : 'text-orange-400';

  const knobDeg = -135 + ((Math.min(450, Math.max(150, state.solder.setTempC)) - 150) / 300) * 270;
  const pwmSegments = 18;
  const activeSegments = Math.round(
    (Math.min(100, Math.max(0, state.solder.powerPct)) / 100) * pwmSegments
  );

  // Tip heat glow color interpolation based on live temperature
  const heatRatio = Math.min(1, Math.max(0, (state.solder.tempC - 60) / 320));
  const tipGlowColor =
    heatRatio > 0.7 ? '#fb923c' : heatRatio > 0.35 ? '#f59e0b' : '#94a3b8';

  const { linePath, areaPath, targetY, lastPt } = buildOledThermalTrace(
    state.solder.history,
    state.solder.setTempC
  );

  const stepTemp = (delta: number) => {
    const next = Math.min(450, Math.max(150, state.solder.setTempC + delta));
    onSetTemp(next);
  };

  const handleTempWheel = (e: WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    stepTemp(e.deltaY < 0 ? 5 : -5);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border-2 border-zinc-700 bg-gradient-to-b from-[#232934] via-[#1B2029] to-[#13171F] text-zinc-100 shadow-lg">
      {/* Top Engraved Nameplate Bar with Integrated Gear Settings Button */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-700/80 bg-[#161B23] px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <span
            className="h-2.5 w-2.5 rounded-full border border-zinc-500 bg-zinc-700"
            aria-hidden="true"
          />
          <Flame className="h-4 w-4 text-orange-400" aria-hidden="true" />
          <span className="font-mono text-xs font-bold tracking-wider text-zinc-100">
            DELTA T210 · MICRO-SOLDERING STATION
          </span>
          <span className="font-mono text-[11px] text-orange-400">
            · {state.solder.tipName} ({state.solder.state})
          </span>
        </div>

        <div className="flex items-center gap-2.5 font-mono text-[11px] text-zinc-400">
          <span className={state.solder.tipPresent ? 'text-emerald-400' : 'text-red-400'}>
            {state.solder.tipPresent ? '● TIP OK' : '○ NO TIP'}
          </span>
          <span className="hidden sm:inline">
            {state.solder.standResting ? 'DUDUKAN' : 'DIANGKAT'}
          </span>

          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            title="Preset Suhu & Profil PID Station"
            aria-label="Preset Suhu & Profil PID Station"
            aria-expanded={showSettings}
            className={`inline-flex min-h-7 items-center gap-1 rounded border px-2 text-[11px] font-semibold transition-colors ${
              showSettings
                ? 'border-orange-400 bg-orange-500/20 text-orange-200'
                : 'border-zinc-700 bg-zinc-800/90 text-zinc-200 hover:border-orange-400 hover:text-orange-300'
            }`}
          >
            <Settings
              className={`h-3.5 w-3.5 transition-transform ${showSettings ? 'rotate-45' : ''}`}
              aria-hidden="true"
            />
            <span>Preset</span>
          </button>
        </div>
      </div>

      {/* Inline Recessed Preset & PID Settings Drawer Inside 2D Solder Station */}
      {showSettings && (
        <div className="border-b border-zinc-800 bg-[#0B0F17] p-3.5 text-zinc-200">
          <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-zinc-800/90 pb-1.5 font-mono text-[11px]">
            <span className="font-bold text-orange-400">
              PRESET SUHU &amp; PENGATURAN PROFIL PID C210
            </span>
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-700 bg-zinc-900 text-zinc-400 hover:text-white"
              aria-label="Tutup pengaturan solder"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            {/* 6 Preset Temperatures + Custom °C */}
            <div className="space-y-2 lg:col-span-7">
              <p className="font-mono text-[10px] font-bold tracking-wider text-zinc-400">
                PRESET SUHU CEPAT (°C)
              </p>
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                {SOLDER_PRESETS.map((temp) => {
                  const active = state.solder.setTempC === temp;
                  return (
                    <button
                      key={temp}
                      type="button"
                      onClick={() => {
                        setCustomTempInput(String(temp));
                        onSetTemp(temp);
                      }}
                      className={`min-h-8 rounded-lg border font-mono text-xs font-bold tabular-nums transition-colors ${
                        active
                          ? 'border-orange-400 bg-orange-500/20 text-orange-200'
                          : 'border-zinc-800 bg-[#121722] text-zinc-300 hover:border-orange-400'
                      }`}
                    >
                      {temp}°C
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 pt-0.5">
                <label className="shrink-0 font-mono text-[10px] font-bold text-zinc-400">
                  CUSTOM (150–450°C):
                </label>
                <input
                  type="number"
                  min="150"
                  max="450"
                  value={customTempInput}
                  onChange={(e) => setCustomTempInput(e.target.value)}
                  className="w-24 rounded-md border border-zinc-700 bg-[#05080E] px-2 py-1 font-mono text-xs text-zinc-100 tabular-nums focus:border-orange-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    const val = Math.min(450, Math.max(150, Number(customTempInput) || 300));
                    onSetTemp(val);
                  }}
                  className="min-h-7 rounded-md bg-orange-600 px-3 font-mono text-[11px] font-bold text-white hover:bg-orange-700"
                >
                  Set °C
                </button>
              </div>
            </div>

            {/* Policy & PID Profile */}
            <div className="space-y-2 lg:col-span-5">
              <div>
                <p className="font-mono text-[10px] font-bold tracking-wider text-zinc-400">
                  KEBIJAKAN PEMANAS
                </p>
                <div className="mt-1 grid grid-cols-2 gap-1.5">
                  {(['PAGE_ONLY', 'AUTO_RUN'] as const).map((policy) => (
                    <button
                      key={policy}
                      type="button"
                      onClick={() => onSetPolicy(policy)}
                      className={`min-h-8 rounded-lg border font-mono text-[11px] font-semibold ${
                        state.solder.policyName === policy
                          ? 'border-orange-400 bg-orange-500/20 text-orange-200'
                          : 'border-zinc-800 bg-[#121722] text-zinc-400 hover:border-zinc-600'
                      }`}
                    >
                      {policy === 'PAGE_ONLY' ? 'Hanya Halaman' : 'Auto Run'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="font-mono text-[10px] font-bold tracking-wider text-zinc-400">
                  PROFIL PID POWER
                </p>
                <div className="mt-1 grid grid-cols-3 gap-1.5">
                  {(['LOW', 'MID', 'HIGH'] as const).map((prof) => (
                    <button
                      key={prof}
                      type="button"
                      onClick={() => onSetProfile(prof)}
                      className={`min-h-8 rounded-lg border font-mono text-xs font-bold ${
                        state.solder.profileName === prof
                          ? 'border-orange-400 bg-orange-500 text-white'
                          : 'border-zinc-800 bg-[#121722] text-zinc-300 hover:border-orange-400'
                      }`}
                    >
                      {prof}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Front Faceplate Grid */}
      <div className="grid flex-1 grid-cols-1 items-stretch gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Left: Recessed OLED Readout + Live C210 Handle + Integrated Thermal Trace */}
        <div className="flex min-w-0 flex-col justify-between gap-3">
          <div className="flex flex-1 flex-col justify-between overflow-hidden rounded-xl border-2 border-zinc-900 bg-[#05080D] p-3.5 shadow-inner sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/90 pb-2 font-mono text-[11px]">
              <span className="font-bold text-orange-400">
                PID PROFILE: {state.solder.profileName} · {state.solder.policyName}
              </span>
              <span className="text-zinc-400 tabular-nums">
                VIN <strong className="text-zinc-100">{state.solder.vinV.toFixed(1)}V</strong> · SLEEP{' '}
                <strong className="text-cyan-400">{state.solder.sleepTempC}°C</strong>
              </span>
            </div>

            <div className="mt-3 grid grid-cols-1 items-center gap-3 sm:grid-cols-12">
              {/* Giant 7-Segment Style Tip Temperature Readout */}
              <div className="sm:col-span-6">
                <p className="font-mono text-[10px] text-zinc-500">ACTUAL TIP TEMPERATURE</p>
                <div className="mt-0.5 flex items-baseline gap-1.5">
                  <span
                    className={`font-mono text-5xl font-bold tracking-tight tabular-nums sm:text-6xl ${tempTone}`}
                  >
                    {state.solder.tempC}
                  </span>
                  <span className="font-mono text-xl font-normal text-zinc-500">°C</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums">
                  <span className="text-zinc-400">
                    TARGET: <strong className="text-zinc-100">{state.solder.setTempC}°C</strong>
                  </span>
                  {state.solder.boost && (
                    <span className="font-bold text-orange-400">BOOST +50°C AKTIF</span>
                  )}
                </div>
              </div>

              {/* Live 2D C210 Handpiece & Heated Tip SVG */}
              <div className="flex flex-col items-center justify-center rounded-lg border border-zinc-800/90 bg-[#0A0F18] p-3 sm:col-span-6">
                <svg
                  viewBox="0 0 220 76"
                  className="h-24 w-full max-w-[260px]"
                  aria-label="Visualisasi Handle Solder C210"
                >
                  <defs>
                    <radialGradient id="tipHeatGlow" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor={tipGlowColor} stopOpacity={heatRatio * 0.85} />
                      <stop offset="100%" stopColor={tipGlowColor} stopOpacity="0" />
                    </radialGradient>
                  </defs>
                  {/* Heat aura around tip */}
                  <circle cx="194" cy="36" r="22" fill="url(#tipHeatGlow)" />
                  {/* Flexible silicone cord */}
                  <path
                    d="M 4 36 Q 16 36 24 36"
                    stroke="#334155"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                  {/* Ergonomic dark handle */}
                  <rect
                    x="24"
                    y="25"
                    width="84"
                    height="22"
                    rx="6"
                    fill="#1E293B"
                    stroke="#475569"
                    strokeWidth="1.5"
                  />
                  {/* Blue silicone grip band */}
                  <rect
                    x="68"
                    y="24"
                    width="32"
                    height="24"
                    rx="4"
                    fill="#1D4ED8"
                    stroke="#60A5FA"
                    strokeWidth="1"
                  />
                  {/* Brass collar */}
                  <rect
                    x="108"
                    y="28"
                    width="14"
                    height="16"
                    rx="2"
                    fill="#B45309"
                    stroke="#F59E0B"
                    strokeWidth="1"
                  />
                  {/* C210 stainless cartridge shaft */}
                  <rect x="122" y="32" width="52" height="8" rx="2" fill="#CBD5E1" />
                  {/* Heater zone ring */}
                  <rect x="166" y="32" width="12" height="8" fill={tipGlowColor} />
                  {/* Precision J/K-type micro tip */}
                  <polygon points="178,32 204,35 204,37 178,40" fill={tipGlowColor} />
                  {/* Cradle indicator line */}
                  <line
                    x1="28"
                    y1="62"
                    x2="192"
                    y2="62"
                    stroke={state.solder.standResting ? '#22D3EE' : '#334155'}
                    strokeWidth="2"
                    strokeDasharray={state.solder.standResting ? 'none' : '4 4'}
                  />
                </svg>
                <span className="font-mono text-[10px] text-zinc-400">
                  {state.solder.standResting
                    ? 'HANDLE DI DUDUKAN (SLEEP READY)'
                    : 'HANDLE DIANGKAT (HEATING ACTIVE)'}
                </span>
              </div>
            </div>

            {/* Integrated OLED Thermal Stability Trace inside Screen */}
            <div className="mt-3 overflow-hidden rounded-lg border border-zinc-800/90 bg-[#04070C] p-2">
              <div className="mb-1 flex items-center justify-between font-mono text-[9px] text-zinc-500 tabular-nums">
                <span>STABILITAS SUHU PID (OLED LIVE)</span>
                <span>TARGET {state.solder.setTempC}°C · SKALA 0–450°C</span>
              </div>
              <svg
                viewBox="0 0 440 76"
                className="h-28 w-full"
                preserveAspectRatio="none"
                aria-label="Kurva stabilitas suhu solder live"
              >
                <defs>
                  <linearGradient id="solderTempFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#FB923C" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#FB923C" stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                <line x1="0" y1="19" x2="440" y2="19" stroke="#151E2E" strokeWidth="1" />
                <line x1="0" y1="38" x2="440" y2="38" stroke="#151E2E" strokeWidth="1" />
                <line x1="0" y1="57" x2="440" y2="57" stroke="#151E2E" strokeWidth="1" />
                <line x1="110" y1="0" x2="110" y2="76" stroke="#151E2E" strokeWidth="1" />
                <line x1="220" y1="0" x2="220" y2="76" stroke="#151E2E" strokeWidth="1" />
                <line x1="330" y1="0" x2="330" y2="76" stroke="#151E2E" strokeWidth="1" />
                {/* Dashed Target Temp Line */}
                <line
                  x1="0"
                  y1={targetY}
                  x2="440"
                  y2={targetY}
                  stroke="#38BDF8"
                  strokeWidth="1.2"
                  strokeDasharray="4 4"
                />
                {areaPath && <path d={areaPath} fill="url(#solderTempFill)" />}
                <path
                  d={linePath}
                  fill="none"
                  stroke="#FB923C"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
                {lastPt && <circle cx={lastPt.x} cy={lastPt.y} r="3.5" fill="#FB923C" />}
              </svg>
            </div>

            {/* 18-Segment LED Heater PWM Bargraph */}
            <div className="mt-3 border-t border-zinc-800/90 pt-2.5">
              <div className="flex items-center justify-between font-mono text-[10px] tabular-nums">
                <span className="text-zinc-400">HEATER POWER PWM</span>
                <strong className="text-orange-400">{state.solder.powerPct}%</strong>
              </div>
              <div className="mt-1.5 grid grid-cols-[repeat(18,minmax(0,1fr))] gap-1">
                {Array.from({ length: pwmSegments }).map((_, idx) => {
                  const lit = idx < activeSegments;
                  const segColor =
                    idx >= 14
                      ? 'bg-red-500'
                      : idx >= 9
                        ? 'bg-orange-400'
                        : 'bg-emerald-400';
                  return (
                    <span
                      key={idx}
                      className={`h-2.5 rounded-xs ${lit ? segColor : 'bg-zinc-800'}`}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          {/* Physical CH1 / CH2 / CH3 Illuminated Memory Keys */}
          <div className="grid grid-cols-3 gap-2">
            {SOLDER_CHANNELS.map((c) => {
              const active = state.solder.setTempC === c.temp;
              return (
                <button
                  key={c.ch}
                  type="button"
                  onClick={() => onSetTemp(c.temp)}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left transition-colors ${
                    active
                      ? 'border-orange-500 bg-orange-500/20 text-orange-300'
                      : 'border-zinc-700 bg-[#161B23] text-zinc-300 hover:border-orange-400'
                  }`}
                >
                  <div>
                    <span className="block font-mono text-[10px] font-bold text-zinc-400">
                      {c.ch}
                    </span>
                    <span className="font-mono text-sm font-bold tabular-nums">{c.temp}°C</span>
                  </div>
                  <span className="font-mono text-[10px] text-zinc-400">{c.note}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Rotary Temperature Encoder Knob + Boost + Aviation GX12 Socket */}
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-800 bg-[#171C25] p-3.5">
          {/* Scrollable Rotary Temperature Knob */}
          <div
            onWheel={handleTempWheel}
            className="flex flex-col items-center rounded-xl border border-zinc-800 bg-[#10141C] p-3.5"
            title="Scroll mouse untuk ubah suhu ±5°C"
          >
            <span className="font-mono text-[9px] font-bold tracking-wider text-zinc-400">
              TEMP ADJUST (SCROLL ±5°C)
            </span>

            <div className="mt-3 flex items-center gap-3.5">
              <button
                type="button"
                onClick={() => stepTemp(-5)}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-800 text-zinc-200 hover:border-orange-400"
                aria-label="Kurangi suhu 5 derajat"
              >
                <Minus className="h-4 w-4" />
              </button>

              <div className="relative flex h-20 w-20 items-center justify-center rounded-full border-2 border-zinc-600 bg-gradient-to-b from-zinc-700 via-zinc-800 to-zinc-900 shadow-lg">
                <span
                  className="absolute inset-1.5 rounded-full border border-zinc-600/70"
                  style={{ transform: `rotate(${knobDeg}deg)` }}
                >
                  <span className="mx-auto mt-0.5 block h-3.5 w-1 rounded-full bg-orange-400" />
                </span>
                <span className="font-mono text-xs font-bold text-zinc-200 tabular-nums">
                  {state.solder.setTempC}°
                </span>
              </div>

              <button
                type="button"
                onClick={() => stepTemp(5)}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-800 text-zinc-200 hover:border-orange-400"
                aria-label="Tambah suhu 5 derajat"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Physical Boost & Cooldown Tactile Switches */}
          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={onToggleBoost}
              className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border font-mono text-xs font-bold transition-colors ${
                state.solder.boost
                  ? 'border-orange-400 bg-orange-500 text-white'
                  : 'border-zinc-700 bg-[#0D1118] text-orange-300 hover:border-orange-400'
              }`}
            >
              <Zap className="h-4 w-4" aria-hidden="true" />
              <span>{state.solder.boost ? 'BOOST +50°C AKTIF' : 'BOOST +50°C'}</span>
            </button>
            <button
              type="button"
              onClick={onBypassCooldown}
              className="min-h-10 rounded-lg border border-zinc-700 bg-[#0D1118] font-mono text-[11px] font-semibold text-zinc-300 hover:border-blue-400"
            >
              BYPASS COOLDOWN
            </button>
          </div>

          {/* 5-Pin GX12 Aviation Handle Socket Graphic */}
          <div className="flex items-center justify-between border-t border-zinc-800 pt-3">
            <div className="flex items-center gap-2.5">
              <span
                className="relative flex h-12 w-12 items-center justify-center rounded-full border-2 border-zinc-400 bg-gradient-to-b from-zinc-600 to-zinc-800 shadow-inner"
                aria-hidden="true"
              >
                <span className="grid h-7 w-7 grid-cols-3 place-items-center rounded-full bg-[#090C12] p-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />
                  <span className="h-1.5 w-1.5 rounded-full bg-zinc-700" />
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />
                </span>
              </span>
              <div className="font-mono text-[10px] leading-tight">
                <p className="font-bold text-zinc-200">GX12 · C210 PORT</p>
                <p className="text-zinc-500">12V HEATER + TC</p>
              </div>
            </div>
            <span className="font-mono text-[10px] text-zinc-500 tabular-nums">
              STB {state.solder.standbySec}s
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
