import { useEffect, useState, type WheelEvent } from 'react';
import { Expand, Minus, Plus, Power, RotateCcw, Settings, X, Zap } from 'lucide-react';
import type { WaveTelemetryState } from '../lib/waveIdSerial';
import { classifyBootCurrent } from './HpBenchCharts';

interface BenchPsuFaceplateProps {
  state: WaveTelemetryState;
  compact?: boolean;
  onToggleOutput: () => void;
  onSwitchMode: (mode: 'PSU' | 'MBR') => void;
  onSetVoltage: (volts: number) => void;
  onSetOcp: (amps: number) => void;
  onResetOcp: () => void;
  onOpenHud: () => void;
  onSetPwmEnabled?: (enabled: boolean) => void;
  onSetPwmDur?: (ms: number) => void;
  onSetFastCurve?: () => void;
  onResetCurve?: () => void;
  onCalDac?: () => void;
}

const MEMORY_KEYS = [
  { id: 'M1', volts: 1.8, rail: 'VIO' },
  { id: 'M2', volts: 4.2, rail: 'VBAT' },
  { id: 'M3', volts: 5.0, rail: 'VBUS' },
  { id: 'M4', volts: 12.0, rail: '12V' },
];

const PSU_RAIL_PRESETS = [
  { v: 1.8, tag: 'VIO / 1V8' },
  { v: 3.0, tag: 'VREG 3V0' },
  { v: 4.0, tag: 'VPH_PWR' },
  { v: 4.2, tag: 'VBAT HP' },
  { v: 5.0, tag: 'VBUS 5V' },
  { v: 7.0, tag: '7.0 V' },
  { v: 12.0, tag: '12V / C210' },
  { v: 18.0, tag: '18V / QC' },
];

const MBR_RAIL_PRESETS = [
  { v: 1.0, tag: 'CPU / VDD' },
  { v: 1.8, tag: 'VIO 1.8V' },
  { v: 3.0, tag: 'VREG 3.0V' },
  { v: 4.0, tag: 'VPH_PWR' },
  { v: 4.2, tag: 'VBAT 4.2V' },
  { v: 5.0, tag: 'VBUS 5.0V' },
];

const PWM_DURATIONS = [50, 100, 250, 500, 1000, 2000, 3000, 5000];

function buildOledCurrentTrace(
  history: WaveTelemetryState['psu']['history'],
  maxScaleA: number
): { linePath: string; areaPath: string; lastPt: { x: number; y: number } | null } {
  const w = 480;
  const h = 92;
  const padY = 8;
  const usableH = h - padY * 2;

  if (history.length < 2) {
    const baseY = h - padY;
    return {
      linePath: `M 0 ${baseY} L ${w} ${baseY}`,
      areaPath: '',
      lastPt: null,
    };
  }

  const slice = history.slice(-80);
  const pts = slice.map((pt, i) => {
    const x = (i / Math.max(1, slice.length - 1)) * w;
    const norm = Math.min(1, Math.max(0, pt.a / Math.max(0.5, maxScaleA)));
    const y = h - padY - norm * usableH;
    return { x, y };
  });

  const linePath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const last = pts[pts.length - 1];
  const areaPath = `${linePath} L ${last.x.toFixed(1)} ${h} L 0 ${h} Z`;
  return { linePath, areaPath, lastPt: last };
}

export function BenchPsuFaceplate({
  state,
  compact = false,
  onToggleOutput,
  onSwitchMode,
  onSetVoltage,
  onSetOcp,
  onResetOcp,
  onOpenHud,
  onSetPwmEnabled,
  onSetPwmDur,
  onSetFastCurve,
  onResetCurve,
  onCalDac,
}: BenchPsuFaceplateProps) {
  const [showSettings, setShowSettings] = useState(false);
  const [customVoltInput, setCustomVoltInput] = useState(state.psu.setVolt.toFixed(2));
  const [ocpInput, setOcpInput] = useState(state.psu.ocpThreshold.toFixed(1));

  useEffect(() => {
    setCustomVoltInput(state.psu.setVolt.toFixed(2));
  }, [state.psu.setVolt]);

  useEffect(() => {
    setOcpInput(state.psu.ocpThreshold.toFixed(1));
  }, [state.psu.ocpThreshold]);

  const isMbr = !state.psu.ocpEnabled;
  const outputActive = isMbr ? state.psu.mbrOutput : state.psu.psuOutput;
  const watt = state.psu.volt * state.psu.curr;
  const ma = Math.round(state.psu.curr * 1000);
  const bootDiag = classifyBootCurrent(state.psu.curr, state.psu.ocpTripped);
  const activePresets = isMbr ? MBR_RAIL_PRESETS : PSU_RAIL_PRESETS;

  // Digital segmented current load bargraph (24 crisp segments)
  const maxScaleA = isMbr ? 5.0 : Math.max(2.0, state.psu.ocpThreshold);
  const loadRatio = Math.min(1, Math.max(0, state.psu.curr / maxScaleA));
  const totalSegments = 24;
  const litSegments = Math.round(loadRatio * totalSegments);
  const { linePath, areaPath, lastPt } = buildOledCurrentTrace(state.psu.history, maxScaleA);

  // Rotary knob indicator rotation (-135deg to +135deg)
  const voltKnobDeg = -135 + ((state.psu.setVolt - 1.25) / 28.75) * 270;
  const ocpKnobDeg = -135 + ((state.psu.ocpThreshold - 0.5) / 9.5) * 270;

  const stepVoltage = (delta: number) => {
    const next = Math.min(30, Math.max(1.25, Math.round((state.psu.setVolt + delta) * 100) / 100));
    onSetVoltage(next);
  };

  const stepOcp = (delta: number) => {
    const next = Math.min(10, Math.max(0.5, Math.round((state.psu.ocpThreshold + delta) * 10) / 10));
    onSetOcp(next);
  };

  const handleVoltWheel = (e: WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    stepVoltage(e.deltaY < 0 ? 0.1 : -0.1);
  };

  const handleOcpWheel = (e: WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    stepOcp(e.deltaY < 0 ? 0.1 : -0.1);
  };

  const traceStroke = isMbr || state.psu.ocpTripped ? '#F87171' : '#FBBF24';

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border-2 border-zinc-700 bg-gradient-to-b from-[#232934] via-[#1A1F28] to-[#12161D] text-zinc-100 shadow-lg">
      {/* Top Engraved Instrument Bezel */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-700/80 bg-[#151A22] px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <span
            className="h-2.5 w-2.5 rounded-full border border-zinc-500 bg-zinc-700"
            aria-hidden="true"
          />
          <span className="font-mono text-xs font-bold tracking-wider text-zinc-100">
            DELTA PSU-3005D
          </span>
          <span className="font-mono text-[11px] text-cyan-400">
            · {isMbr ? 'MBR SHORT KILLER' : 'PROGRAMMABLE DC POWER SUPPLY'}
          </span>
        </div>

        <div className="flex items-center gap-2 font-mono text-[11px]">
          <span className="hidden text-zinc-400 sm:inline">
            DAC: <strong className="text-zinc-200">{state.psu.dacOk ? 'OK' : 'ERR'}</strong>
          </span>

          <button
            type="button"
            onClick={onOpenHud}
            title="Mode Layar Mikroskop (B)"
            className="inline-flex min-h-7 items-center gap-1 rounded border border-zinc-700 bg-zinc-800/80 px-2 text-[11px] font-medium text-zinc-200 transition-colors hover:border-cyan-400 hover:text-cyan-300"
          >
            <Expand className="h-3 w-3" aria-hidden="true" />
            <span>Layar Besar</span>
          </button>

          {/* Integrated Gear / Settings Button Inside 2D Panel */}
          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            title="Preset Jalur & Pengaturan PSU/MBR"
            aria-label="Preset Jalur & Pengaturan PSU/MBR"
            aria-expanded={showSettings}
            className={`inline-flex min-h-7 items-center gap-1 rounded border px-2 text-[11px] font-semibold transition-colors ${
              showSettings
                ? isMbr
                  ? 'border-red-400 bg-red-500/20 text-red-200'
                  : 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                : 'border-zinc-700 bg-zinc-800/90 text-zinc-200 hover:border-cyan-400 hover:text-cyan-300'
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

      {/* Inline Recessed Settings & Rail Presets Drawer Inside 2D Chassis */}
      {showSettings && (
        <div className="border-b border-zinc-800 bg-[#0B0F17] p-3.5 text-zinc-200">
          <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-zinc-800/90 pb-1.5 font-mono text-[11px]">
            <span className={isMbr ? 'font-bold text-red-400' : 'font-bold text-cyan-400'}>
              {isMbr
                ? 'PENGATURAN & PRESET JALUR SHORT MBR'
                : 'PENGATURAN & PRESET JALUR TEGANGAN PSU'}
            </span>
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-700 bg-zinc-900 text-zinc-400 hover:border-zinc-500 hover:text-white"
              aria-label="Tutup pengaturan PSU"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            {/* Rail Presets Grid */}
            <div className="lg:col-span-7">
              <p className="font-mono text-[10px] font-bold tracking-wider text-zinc-400">
                PRESET JALUR TEGANGAN HP
              </p>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {activePresets.map((preset) => {
                  const active = Math.abs(state.psu.setVolt - preset.v) < 0.05;
                  return (
                    <button
                      key={preset.v}
                      type="button"
                      onClick={() => {
                        setCustomVoltInput(preset.v.toFixed(2));
                        onSetVoltage(preset.v);
                      }}
                      className={`flex min-h-9 flex-col items-start justify-center rounded-lg border px-2 py-1 text-left font-mono transition-colors ${
                        active
                          ? isMbr
                            ? 'border-red-400 bg-red-600/25 text-red-100'
                            : 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                          : 'border-zinc-800 bg-[#121722] text-zinc-200 hover:border-zinc-600'
                      }`}
                    >
                      <span className="text-xs font-bold tabular-nums">{preset.v.toFixed(1)} V</span>
                      <span className="text-[9px] text-zinc-400">{preset.tag}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Voltage + OCP / MBR PWM Settings */}
            <div className="space-y-2 lg:col-span-5">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-mono text-[10px] font-bold text-zinc-400">
                    CUSTOM VOLT (V)
                  </label>
                  <div className="mt-1 flex gap-1">
                    <input
                      type="number"
                      step="0.1"
                      min="1.25"
                      max="30"
                      value={customVoltInput}
                      onChange={(e) => setCustomVoltInput(e.target.value)}
                      className="w-full min-w-0 rounded-md border border-zinc-700 bg-[#05080E] px-2 py-1 font-mono text-xs text-zinc-100 tabular-nums focus:border-cyan-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const val = Math.min(30, Math.max(1.25, Number(customVoltInput) || 4.2));
                        onSetVoltage(val);
                      }}
                      className="shrink-0 rounded-md bg-cyan-600 px-2.5 font-mono text-[11px] font-bold text-white hover:bg-cyan-700"
                    >
                      Set
                    </button>
                  </div>
                </div>

                {!isMbr ? (
                  <div>
                    <label className="block font-mono text-[10px] font-bold text-zinc-400">
                      BATAS OCP (A)
                    </label>
                    <div className="mt-1 flex gap-1">
                      <input
                        type="number"
                        step="0.1"
                        min="0.5"
                        max="10"
                        value={ocpInput}
                        onChange={(e) => setOcpInput(e.target.value)}
                        className="w-full min-w-0 rounded-md border border-zinc-700 bg-[#05080E] px-2 py-1 font-mono text-xs text-zinc-100 tabular-nums focus:border-amber-400 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const val = Math.min(10, Math.max(0.5, Number(ocpInput) || 3.0));
                          onSetOcp(val);
                        }}
                        className="shrink-0 rounded-md border border-amber-500/60 bg-amber-500/15 px-2.5 font-mono text-[11px] font-bold text-amber-300 hover:bg-amber-500/25"
                      >
                        Set
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <p className="font-mono text-[10px] font-bold text-zinc-400">POLA INJEKSI</p>
                    <div className="mt-1 grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => onSetPwmEnabled?.(false)}
                        className={`min-h-7 rounded-md border font-mono text-[10px] font-bold ${
                          !state.psu.pwmEnabled
                            ? 'border-red-400 bg-red-600 text-white'
                            : 'border-zinc-700 bg-[#121722] text-zinc-300'
                        }`}
                      >
                        DC
                      </button>
                      <button
                        type="button"
                        onClick={() => onSetPwmEnabled?.(true)}
                        className={`min-h-7 rounded-md border font-mono text-[10px] font-bold ${
                          state.psu.pwmEnabled
                            ? 'border-amber-400 bg-amber-500 text-zinc-950'
                            : 'border-zinc-700 bg-[#121722] text-zinc-300'
                        }`}
                      >
                        PULSE
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {isMbr && (
                <div>
                  <p className="font-mono text-[10px] font-bold text-zinc-400">DURASI PWM (ms)</p>
                  <div className="mt-1 grid grid-cols-4 gap-1">
                    {PWM_DURATIONS.map((ms) => (
                      <button
                        key={ms}
                        type="button"
                        onClick={() => onSetPwmDur?.(ms)}
                        className={`min-h-6 rounded border font-mono text-[10px] tabular-nums ${
                          state.psu.pwmDur === ms
                            ? 'border-amber-400 bg-amber-400/20 font-bold text-amber-300'
                            : 'border-zinc-800 bg-[#121722] text-zinc-400 hover:border-zinc-600'
                        }`}
                      >
                        {ms}ms
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Instrument Utility Row */}
              <div className="grid grid-cols-3 gap-1.5 pt-1">
                {onSetFastCurve && (
                  <button
                    type="button"
                    onClick={onSetFastCurve}
                    className="min-h-7 rounded-md border border-zinc-700 bg-[#121722] font-mono text-[10px] font-semibold text-zinc-200 hover:border-cyan-400"
                  >
                    Trace 10Hz
                  </button>
                )}
                {onResetCurve && (
                  <button
                    type="button"
                    onClick={onResetCurve}
                    className="min-h-7 rounded-md border border-zinc-700 bg-[#121722] font-mono text-[10px] font-semibold text-zinc-200 hover:border-zinc-500"
                  >
                    Reset Trace
                  </button>
                )}
                {onCalDac && (
                  <button
                    type="button"
                    onClick={onCalDac}
                    className="min-h-7 rounded-md border border-zinc-700 bg-[#121722] font-mono text-[10px] font-semibold text-zinc-200 hover:border-cyan-400"
                  >
                    Cal DAC
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Front Panel: Left Wide Clean Digital OLED Screen + Right Fixed-Width Tactile Control Deck */}
      <div
        className={`grid flex-1 grid-cols-1 items-stretch gap-4 p-4 ${
          compact ? 'xl:grid-cols-[minmax(0,1fr)_316px]' : 'lg:grid-cols-[minmax(0,1fr)_360px]'
        }`}
      >
        {/* LEFT: Recessed Clean Oscilloscope-Style OLED Telemetry Display */}
        <div className="flex min-w-0 flex-col justify-between gap-3">
          <div className="flex flex-1 flex-col justify-between overflow-hidden rounded-xl border-2 border-zinc-900 bg-[#05080E] shadow-inner">
            {/* Screen Top Annunciator Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/90 bg-[#0A0F18] px-4 py-2 font-mono text-[11px]">
              <div className="flex flex-wrap items-center gap-3">
                <span className={isMbr ? 'font-bold text-red-400' : 'font-bold text-cyan-400'}>
                  {isMbr ? '● CH2 · MBR INJECT' : '● CH2 · PSU CV'}
                </span>
                <span
                  className={
                    state.psu.ocpTripped
                      ? 'font-bold text-red-400'
                      : state.psu.ocpEnabled
                        ? 'text-emerald-400'
                        : 'text-zinc-500'
                  }
                >
                  OCP{' '}
                  {state.psu.ocpTripped
                    ? 'TRIP!'
                    : state.psu.ocpEnabled
                      ? `${state.psu.ocpThreshold.toFixed(1)}A`
                      : 'OFF'}
                </span>
                {isMbr && (
                  <span className="text-amber-400">
                    {state.psu.pwmEnabled ? `PULSE ${state.psu.pwmDur}ms` : 'DC KONTINU'}
                  </span>
                )}
              </div>

              <span
                className={`font-bold ${
                  outputActive
                    ? isMbr
                      ? 'text-red-400'
                      : 'text-emerald-400'
                    : 'text-zinc-500'
                }`}
              >
                {outputActive ? '● OUTPUT ON' : '○ STANDBY OFF'}
              </span>
            </div>

            {/* Clean Dual Primary Readout (Voltage & Current) */}
            <div className="grid grid-cols-1 divide-y divide-zinc-800/80 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
              {/* Voltage Column */}
              <div className="p-3.5 sm:p-4">
                <div className="flex items-center justify-between font-mono text-[10px] text-zinc-400">
                  <span>OUTPUT VOLTAGE</span>
                  <span className="text-cyan-400/90 tabular-nums">
                    SET {state.psu.setVolt.toFixed(2)} V
                  </span>
                </div>
                <p
                  className={`mt-1 font-mono text-4xl font-bold tracking-tight tabular-nums sm:text-5xl ${
                    outputActive ? 'text-cyan-400' : 'text-cyan-500/55'
                  }`}
                >
                  {state.psu.volt.toFixed(2)}
                  <span className="ml-1.5 text-lg font-normal text-cyan-400/65">V</span>
                </p>
              </div>

              {/* Current Column */}
              <div className="p-3.5 sm:p-4">
                <div className="flex items-center justify-between font-mono text-[10px] text-zinc-400">
                  <span>OUTPUT CURRENT</span>
                  <span className="text-amber-400/90 tabular-nums">
                    PEAK {state.psu.peakCurr.toFixed(3)} A
                  </span>
                </div>
                <p
                  className={`mt-1 font-mono text-4xl font-bold tracking-tight tabular-nums sm:text-5xl ${
                    state.psu.ocpTripped || isMbr
                      ? 'text-red-400'
                      : outputActive
                        ? 'text-amber-400'
                        : 'text-amber-500/55'
                  }`}
                >
                  {state.psu.curr.toFixed(3)}
                  <span
                    className={`ml-1.5 text-lg font-normal ${
                      isMbr ? 'text-red-400/65' : 'text-amber-400/65'
                    }`}
                  >
                    A
                  </span>
                </p>
              </div>
            </div>

            {/* Integrated Precision Digital Load Bargraph + Built-In OLED Oscilloscope Current Trace */}
            <div className="flex flex-1 flex-col justify-between gap-2.5 border-t border-zinc-800/90 bg-[#070B12] px-4 py-3">
              {/* Segmented Current Load Bar */}
              <div>
                <div className="flex items-center justify-between font-mono text-[10px] tabular-nums text-zinc-400">
                  <span>BEBAN ARUS LIVE (0 – {maxScaleA.toFixed(1)} A)</span>
                  <span className="font-bold text-amber-400">
                    {ma} mA ({Math.round(loadRatio * 100)}%)
                  </span>
                </div>
                <div className="mt-1.5 grid grid-cols-[repeat(24,minmax(0,1fr))] gap-1" aria-hidden="true">
                  {Array.from({ length: totalSegments }).map((_, idx) => {
                    const active = idx < litSegments;
                    const color =
                      idx >= 19
                        ? 'bg-red-500'
                        : idx >= 13
                          ? 'bg-amber-400'
                          : 'bg-emerald-400';
                    return (
                      <span
                        key={idx}
                        className={`h-2.5 rounded-xs transition-colors ${
                          active ? color : 'bg-zinc-800/90'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Integrated OLED Boot Current Trace (clean oscilloscope graticule inside screen) */}
              <div className="overflow-hidden rounded-lg border border-zinc-800/90 bg-[#04070C] p-2">
                <div className="mb-1 flex items-center justify-between font-mono text-[9px] text-zinc-500 tabular-nums">
                  <span>KURVA ARUS BOOT (OLED LIVE)</span>
                  <span>
                    0A — {(maxScaleA * 0.5).toFixed(1)}A — {maxScaleA.toFixed(1)}A
                  </span>
                </div>
                <svg
                  viewBox="0 0 480 92"
                  className="h-32 w-full"
                  preserveAspectRatio="none"
                  aria-label="Trace kurva arus boot live"
                >
                  <defs>
                    <linearGradient id="psuTraceFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={traceStroke} stopOpacity="0.28" />
                      <stop offset="100%" stopColor={traceStroke} stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  {/* Clean DSO graticule gridlines */}
                  <line x1="0" y1="23" x2="480" y2="23" stroke="#151E2E" strokeWidth="1" />
                  <line x1="0" y1="46" x2="480" y2="46" stroke="#151E2E" strokeWidth="1" />
                  <line x1="0" y1="69" x2="480" y2="69" stroke="#151E2E" strokeWidth="1" />
                  <line x1="120" y1="0" x2="120" y2="92" stroke="#151E2E" strokeWidth="1" />
                  <line x1="240" y1="0" x2="240" y2="92" stroke="#151E2E" strokeWidth="1" />
                  <line x1="360" y1="0" x2="360" y2="92" stroke="#151E2E" strokeWidth="1" />
                  {areaPath && <path d={areaPath} fill="url(#psuTraceFill)" />}
                  <path
                    d={linePath}
                    fill="none"
                    stroke={traceStroke}
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                  />
                  {lastPt && (
                    <circle cx={lastPt.x} cy={lastPt.y} r="3.5" fill={traceStroke} />
                  )}
                </svg>
              </div>
            </div>

            {/* Clean Bottom OLED Metrics Strip */}
            <div className="grid grid-cols-3 divide-x divide-zinc-800/80 border-t border-zinc-800/90 bg-[#0A0F18] px-4 py-2.5 font-mono text-xs tabular-nums">
              <div>
                <p className="text-[10px] text-zinc-500">DAYA</p>
                <p className="mt-0.5 font-bold text-emerald-400">{watt.toFixed(2)} W</p>
              </div>
              <div className="pl-4">
                <p className="text-[10px] text-zinc-500">ARUS BOOT</p>
                <p className="mt-0.5 font-bold text-zinc-100">{ma} mA</p>
              </div>
              <div className="pl-4">
                <p className="text-[10px] text-zinc-500">DIAGNOSA</p>
                <p
                  className={`mt-0.5 truncate font-bold ${
                    bootDiag.tone === 'danger'
                      ? 'text-red-400'
                      : bootDiag.tone === 'warn'
                        ? 'text-amber-400'
                        : bootDiag.tone === 'ok'
                          ? 'text-emerald-400'
                          : 'text-zinc-400'
                  }`}
                >
                  {bootDiag.label}
                </p>
              </div>
            </div>
          </div>

          {/* Physical Memory Keys (M1–M4) Row */}
          <div className="grid grid-cols-4 gap-2">
            {MEMORY_KEYS.map((mk) => {
              const active = Math.abs(state.psu.setVolt - mk.volts) < 0.05;
              return (
                <button
                  key={mk.id}
                  type="button"
                  onClick={() => onSetVoltage(mk.volts)}
                  className={`flex min-h-10 flex-col items-center justify-center rounded-lg border px-2 py-1.5 font-mono transition-colors ${
                    active
                      ? isMbr
                        ? 'border-red-400 bg-red-600/25 text-red-200'
                        : 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                      : 'border-zinc-700 bg-[#151A22] text-zinc-300 hover:border-zinc-500 hover:text-white'
                  }`}
                >
                  <span className="text-[10px] font-bold opacity-80">
                    {mk.id} · {mk.rail}
                  </span>
                  <span className="text-xs font-bold tabular-nums">{mk.volts.toFixed(1)} V</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* RIGHT: Clean Physical Control Deck (fixed 310px hardware column) */}
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-800 bg-[#171C25] p-3.5">
          {/* Mode Selector (PSU vs MBR) */}
          <div>
            <p className="font-mono text-[10px] font-bold tracking-wider text-zinc-400">
              MODE OPERASI CH2
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onSwitchMode('PSU')}
                className={`min-h-10 rounded-lg border font-mono text-xs font-bold transition-colors ${
                  !isMbr
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
                    : 'border-zinc-700 bg-[#0E1219] text-zinc-400 hover:border-zinc-500 hover:text-zinc-200'
                }`}
              >
                PSU (OCP ON)
              </button>
              <button
                type="button"
                onClick={() => onSwitchMode('MBR')}
                className={`inline-flex min-h-10 items-center justify-center gap-1 rounded-lg border font-mono text-xs font-bold transition-colors ${
                  isMbr
                    ? 'border-red-400 bg-red-500/20 text-red-300'
                    : 'border-zinc-700 bg-[#0E1219] text-zinc-400 hover:border-zinc-500 hover:text-zinc-200'
                }`}
              >
                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                <span>MBR SHORT</span>
              </button>
            </div>
          </div>

          {/* Dual Clean Rotary Encoder Knobs (Voltage + OCP Limit) */}
          <div className="grid grid-cols-2 gap-2.5">
            {/* VOLTAGE KNOB */}
            <div
              onWheel={handleVoltWheel}
              title="Scroll mouse untuk ubah tegangan ±0.1V"
              className="flex flex-col items-center rounded-lg border border-zinc-800 bg-[#10141C] p-2.5"
            >
              <span className="font-mono text-[9px] font-bold text-cyan-400">VOLTAGE (V)</span>
              <div className="relative my-2 flex h-14 w-14 items-center justify-center rounded-full border-2 border-zinc-600 bg-gradient-to-b from-zinc-700 to-zinc-900 shadow-md">
                <span
                  className="absolute inset-1.5 rounded-full border border-zinc-600/60"
                  style={{
                    transform: `rotate(${voltKnobDeg}deg)`,
                    transition: 'transform 120ms ease-out',
                  }}
                >
                  <span className="mx-auto mt-0.5 block h-3 w-1 rounded-full bg-cyan-400" />
                </span>
              </div>
              <div className="flex w-full items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() => stepVoltage(-0.1)}
                  aria-label="Kurangi Tegangan 0.1V"
                  className="flex h-6 w-6 items-center justify-center rounded border border-zinc-700 bg-zinc-800 text-zinc-200 hover:border-cyan-400"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="font-mono text-[11px] font-bold text-cyan-300 tabular-nums">
                  {state.psu.setVolt.toFixed(1)}V
                </span>
                <button
                  type="button"
                  onClick={() => stepVoltage(0.1)}
                  aria-label="Tambah Tegangan 0.1V"
                  className="flex h-6 w-6 items-center justify-center rounded border border-zinc-700 bg-zinc-800 text-zinc-200 hover:border-cyan-400"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>

            {/* OCP LIMIT KNOB */}
            <div
              onWheel={handleOcpWheel}
              title="Scroll mouse untuk ubah OCP ±0.1A"
              className="flex flex-col items-center rounded-lg border border-zinc-800 bg-[#10141C] p-2.5"
            >
              <span className="font-mono text-[9px] font-bold text-amber-400">
                {isMbr ? 'MBR MODE' : 'OCP LIMIT (A)'}
              </span>
              <div className="relative my-2 flex h-14 w-14 items-center justify-center rounded-full border-2 border-zinc-600 bg-gradient-to-b from-zinc-700 to-zinc-900 shadow-md">
                <span
                  className="absolute inset-1.5 rounded-full border border-zinc-600/60"
                  style={{
                    transform: `rotate(${ocpKnobDeg}deg)`,
                    transition: 'transform 120ms ease-out',
                  }}
                >
                  <span className="mx-auto mt-0.5 block h-3 w-1 rounded-full bg-amber-400" />
                </span>
              </div>
              <div className="flex w-full items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() => stepOcp(-0.1)}
                  disabled={isMbr}
                  aria-label="Kurangi OCP 0.1A"
                  className="flex h-6 w-6 items-center justify-center rounded border border-zinc-700 bg-zinc-800 text-zinc-200 hover:border-amber-400 disabled:opacity-40"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="font-mono text-[11px] font-bold text-amber-300 tabular-nums">
                  {isMbr ? 'OFF' : `${state.psu.ocpThreshold.toFixed(1)}A`}
                </span>
                <button
                  type="button"
                  onClick={() => stepOcp(0.1)}
                  disabled={isMbr}
                  aria-label="Tambah OCP 0.1A"
                  className="flex h-6 w-6 items-center justify-center rounded border border-zinc-700 bg-zinc-800 text-zinc-200 hover:border-amber-400 disabled:opacity-40"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>

          {/* Primary Illuminated OUTPUT / RESET Pushbutton */}
          <div>
            {state.psu.ocpTripped && !isMbr ? (
              <button
                type="button"
                onClick={onResetOcp}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-red-400 bg-red-600 font-mono text-xs font-bold text-white hover:bg-red-700"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>OCP TRIP — RESET (R)</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onToggleOutput}
                className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border font-mono text-xs font-bold tracking-wide transition-colors ${
                  outputActive
                    ? isMbr
                      ? 'border-red-400 bg-red-600 text-white hover:bg-red-700'
                      : 'border-emerald-400 bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'border-zinc-700 bg-[#0D1118] text-zinc-200 hover:border-emerald-500'
                }`}
              >
                <Power className="h-4 w-4" aria-hidden="true" />
                <span>
                  {isMbr
                    ? outputActive
                      ? 'STOP MBR (O)'
                      : 'MULAI MBR (O)'
                    : outputActive
                      ? 'OUTPUT ON (O)'
                      : 'OUTPUT OFF (O)'}
                </span>
              </button>
            )}
          </div>

          {/* Bottom Precision 4mm Banana Binding Posts */}
          <div className="grid grid-cols-3 gap-2 border-t border-zinc-800 pt-3 text-center font-mono text-[10px]">
            <div className="flex flex-col items-center gap-1">
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full border-2 border-red-500 bg-red-600/20 ${
                  outputActive ? 'ring-2 ring-red-500/40' : ''
                }`}
                aria-hidden="true"
              >
                <span className="h-3 w-3 rounded-full bg-amber-300" />
              </span>
              <span className="font-bold text-red-400">OUT +</span>
            </div>

            <div className="flex flex-col items-center gap-1">
              <span
                className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-emerald-500 bg-emerald-600/20"
                aria-hidden="true"
              >
                <span className="h-3 w-3 rounded-full bg-amber-300" />
              </span>
              <span className="font-bold text-emerald-400">GND</span>
            </div>

            <div className="flex flex-col items-center gap-1">
              <span
                className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-zinc-500 bg-zinc-800"
                aria-hidden="true"
              >
                <span className="h-3 w-3 rounded-full bg-amber-300" />
              </span>
              <span className="font-bold text-zinc-300">OUT −</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
