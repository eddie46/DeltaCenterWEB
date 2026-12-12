import { useState } from 'react';
import { Expand, RefreshCw, Settings, Volume2, VolumeX, X } from 'lucide-react';
import type { WaveTelemetryState } from '../lib/waveIdSerial';
import { DmmBargraph } from './HpBenchCharts';

export type DmmModeId = 'VOLT' | 'DIODE' | 'OHM' | 'TEMP';

interface DigitalMultimeterFaceplateProps {
  state: WaveTelemetryState;
  holdActive: boolean;
  heldValue: string | null;
  beepEnabled: boolean;
  voiceEnabled: boolean;
  onSelectMode: (mode: DmmModeId) => void;
  onToggleHold: () => void;
  onResetMinMax: () => void;
  onPollRead: () => void;
  onZeroProbe: () => void;
  onToggleBeep: () => void;
  onToggleVoice: () => void;
  onOpenHud: () => void;
}

const DIAL_POSITIONS: {
  id: DmmModeId;
  keyHint: string;
  symbol: string;
  shortLabel: string;
  label: string;
  angleDeg: number;
  cx: number;
  cy: number;
  accent: string;
}[] = [
  {
    id: 'VOLT',
    keyHint: '1',
    symbol: 'V⎓',
    shortLabel: 'VOLT',
    label: 'DC VOLT',
    angleDeg: -52,
    cx: 46,
    cy: 48,
    accent: '#34D399',
  },
  {
    id: 'DIODE',
    keyHint: '2',
    symbol: '→|•',
    shortLabel: 'DIODA',
    label: 'DIODE',
    angleDeg: -18,
    cx: 93,
    cy: 22,
    accent: '#FBBF24',
  },
  {
    id: 'OHM',
    keyHint: '3',
    symbol: 'Ω',
    shortLabel: 'OHM',
    label: 'OHM',
    angleDeg: 18,
    cx: 147,
    cy: 22,
    accent: '#38BDF8',
  },
  {
    id: 'TEMP',
    keyHint: '4',
    symbol: '°C',
    shortLabel: 'SUHU',
    label: 'SUHU',
    angleDeg: 52,
    cx: 194,
    cy: 48,
    accent: '#FB923C',
  },
];

const QUICK_DIODE_REFS = [
  { rail: 'VBAT / VPH', val: '0.35–0.45V' },
  { rail: 'USB D+ / D−', val: '0.45–0.68V' },
  { rail: 'I2C SDA/SCL', val: '0.42–0.56V' },
  { rail: 'MIPI LCD/CAM', val: '0.35–0.52V' },
  { rail: 'Buck CPU/GPU', val: '0.02–0.12V' },
];

export function DigitalMultimeterFaceplate({
  state,
  holdActive,
  heldValue,
  beepEnabled,
  voiceEnabled,
  onSelectMode,
  onToggleHold,
  onResetMinMax,
  onPollRead,
  onZeroProbe,
  onToggleBeep,
  onToggleVoice,
  onOpenHud,
}: DigitalMultimeterFaceplateProps) {
  const [showSettings, setShowSettings] = useState(false);

  const mode = state.probe.activeMode;
  const isShort = mode === 'DIODE' && state.probe.diodeState === 'SHORT';

  const liveValue =
    mode === 'VOLT'
      ? state.probe.voltDisplay
      : mode === 'DIODE'
        ? isShort
          ? 'SHORT 0.000V'
          : state.probe.diodeDisplay
        : mode === 'OHM'
          ? state.probe.ohmDisplay
          : state.probe.tempDisplay;

  const shownValue = holdActive && heldValue ? heldValue : liveValue;

  const barConfig =
    mode === 'VOLT'
      ? { val: Math.abs(state.probe.volt), max: 20, unit: 'V', danger: false }
      : mode === 'DIODE'
        ? {
            val: state.probe.diodeState === 'OPEN' ? 0 : state.probe.diodeVdrop,
            max: 2.0,
            unit: 'V',
            danger: isShort,
          }
        : mode === 'OHM'
          ? {
              val: state.probe.ohmOpen ? 0 : Math.min(10000, state.probe.ohmValue),
              max: 10000,
              unit: 'Ω',
              danger: false,
            }
          : {
              val: state.probe.tempValid ? Math.max(0, state.probe.tempC) : 0,
              max: 150,
              unit: '°C',
              danger: state.probe.tempValid && state.probe.tempC > 75,
            };

  const activeDial = DIAL_POSITIONS.find((d) => d.id === mode) ?? DIAL_POSITIONS[0];

  const cycleMode = () => {
    const idx = DIAL_POSITIONS.findIndex((d) => d.id === mode);
    onSelectMode(DIAL_POSITIONS[(idx + 1) % DIAL_POSITIONS.length].id);
  };

  return (
    /* Authentic Vertical Handheld Multimeter Silhouette (Fluke 87V / Uni-T UT61E ~1:1.55) */
    <div className="mx-auto flex h-full w-full max-w-[352px] flex-col justify-between rounded-[28px] border-[5px] border-amber-500/95 bg-gradient-to-b from-[#252B36] via-[#1B2029] to-[#12161E] p-3 text-zinc-100 shadow-lg">
      {/* Top Molded Nameplate with Integrated Gear Settings Button */}
      <div className="flex items-center justify-between gap-2 pb-2">
        <div className="flex items-center gap-1.5">
          <span className="rounded bg-amber-400 px-1.5 py-0.5 font-mono text-[11px] font-extrabold tracking-tight text-zinc-950">
            DELTA 87V
          </span>
          <span className="font-mono text-[10px] font-semibold text-zinc-400">TRUE RMS</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenHud}
            title="Layar Mikroskop Angka Besar (B)"
            className="inline-flex min-h-7 items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800/80 px-2 font-mono text-[10px] font-semibold text-zinc-200 transition-colors hover:border-amber-400 hover:text-amber-300"
          >
            <Expand className="h-3 w-3" aria-hidden="true" />
            <span>HUD</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            title="Pengaturan Probe & Referensi Dioda"
            aria-label="Pengaturan Probe & Referensi Dioda"
            aria-expanded={showSettings}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors ${
              showSettings
                ? 'border-amber-400 bg-amber-400/20 text-amber-300'
                : 'border-zinc-700 bg-zinc-800/90 text-zinc-200 hover:border-amber-400 hover:text-amber-300'
            }`}
          >
            <Settings
              className={`h-3.5 w-3.5 transition-transform ${showSettings ? 'rotate-45' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      {/* Recessed Backlit Handheld LCD Window */}
      <div
        className={`rounded-xl border-[3px] border-zinc-900 p-2.5 shadow-inner transition-colors ${
          isShort
            ? 'bg-gradient-to-b from-[#4B0E12] to-[#2B0709] text-red-100'
            : 'bg-gradient-to-b from-[#A7BCA4] to-[#8FA88D] text-[#0B1711]'
        }`}
      >
        {/* Top LCD Annunciators */}
        <div
          className={`flex items-center justify-between gap-1.5 border-b pb-1 font-mono text-[10px] font-bold ${
            isShort ? 'border-red-400/30 text-red-200' : 'border-black/20 text-[#0B1711]/80'
          }`}
        >
          <div className="flex items-center gap-1.5 truncate">
            <span>
              {activeDial.symbol} {activeDial.label}
            </span>
            {holdActive && <span className="rounded bg-black/20 px-1">HOLD</span>}
            {voiceEnabled && <span className="rounded bg-black/20 px-1">SUARA</span>}
          </div>
          <span className="shrink-0">
            {mode === 'DIODE'
              ? state.probe.diodeState
              : mode === 'OHM'
                ? state.probe.ohmOpen
                  ? 'OPEN / OL'
                  : 'TERUKUR'
                : mode === 'TEMP'
                  ? state.probe.tempValid
                    ? 'NTC OK'
                    : 'OPEN'
                  : state.probe.voltStable
                    ? 'STABIL'
                    : 'LIVE'}
          </span>
        </div>

        {/* Digital LCD Primary Reading */}
        <div className="my-2 flex items-baseline justify-between gap-2">
          <p className="truncate font-mono text-[32px] leading-none font-extrabold tracking-tight tabular-nums">
            {shownValue}
          </p>

          <div
            className={`shrink-0 space-y-0.5 text-right font-mono text-[10px] font-bold tabular-nums ${
              isShort ? 'text-red-200/90' : 'text-[#0B1711]/75'
            }`}
          >
            <div>MIN {state.probe.minVal !== null ? state.probe.minVal.toFixed(2) : '--'}</div>
            <div>MAX {state.probe.maxVal !== null ? state.probe.maxVal.toFixed(2) : '--'}</div>
            {mode === 'DIODE' && state.probe.diodeOhm !== null && (
              <div>{state.probe.diodeOhm.toFixed(1)} Ω</div>
            )}
          </div>
        </div>

        {/* Fast Analog 40-Segment Bargraph inside LCD */}
        <div className="rounded bg-black/15 px-1.5 py-1">
          <DmmBargraph
            value={barConfig.val}
            max={barConfig.max}
            unit={barConfig.unit}
            danger={barConfig.danger}
          />
        </div>
      </div>

      {/* Inline Recessed Settings & Quick Diode Reference Drawer Inside 2D Multimeter */}
      {showSettings && (
        <div className="mt-2.5 rounded-xl border border-amber-500/40 bg-[#0D1119] p-2.5 text-zinc-200 space-y-2">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-1 font-mono text-[10px]">
            <span className="font-bold text-amber-400">SETUP PROBE &amp; REF DIODA</span>
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className="inline-flex h-5 w-5 items-center justify-center rounded border border-zinc-700 bg-zinc-900 text-zinc-400 hover:text-white"
              aria-label="Tutup pengaturan multimeter"
            >
              <X className="h-3 w-3" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
            <button
              type="button"
              onClick={onToggleBeep}
              className={`min-h-7 rounded-md border px-2 font-bold ${
                beepEnabled
                  ? 'border-emerald-400 bg-emerald-600/25 text-emerald-300'
                  : 'border-zinc-700 bg-[#141923] text-zinc-400'
              }`}
            >
              BEEP SHORT: {beepEnabled ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={onToggleVoice}
              className={`min-h-7 rounded-md border px-2 font-bold ${
                voiceEnabled
                  ? 'border-cyan-400 bg-cyan-600/25 text-cyan-300'
                  : 'border-zinc-700 bg-[#141923] text-zinc-400'
              }`}
            >
              SUARA (V): {voiceEnabled ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={onZeroProbe}
              className="min-h-7 rounded-md border border-zinc-700 bg-[#141923] px-2 font-semibold text-zinc-200 hover:border-amber-400"
            >
              KALIBRASI ZERO
            </button>
            <button
              type="button"
              onClick={onResetMinMax}
              className="min-h-7 rounded-md border border-zinc-700 bg-[#141923] px-2 font-semibold text-zinc-200 hover:border-amber-400"
            >
              RESET MIN/MAX
            </button>
          </div>

          <div className="border-t border-zinc-800 pt-1.5 font-mono text-[10px]">
            <p className="mb-1 text-[9px] font-bold text-zinc-500">REFERENSI DIODA JALUR HP</p>
            <div className="space-y-0.5">
              {QUICK_DIODE_REFS.map((r) => (
                <div key={r.rail} className="flex items-center justify-between text-zinc-300">
                  <span>{r.rail}</span>
                  <span className="font-bold text-emerald-400 tabular-nums">{r.val}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tactile Soft-Rubber Function Keypad (2 rows x 3 columns, classic handheld layout) */}
      <div className="mt-2.5 grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={onToggleHold}
          className={`min-h-8 rounded-lg border font-mono text-[10px] font-bold transition-colors ${
            holdActive
              ? 'border-amber-300 bg-amber-400 text-zinc-950'
              : 'border-zinc-700 bg-[#12161E] text-amber-300 hover:border-amber-400'
          }`}
        >
          HOLD
        </button>
        <button
          type="button"
          onClick={onResetMinMax}
          className="min-h-8 rounded-lg border border-zinc-700 bg-[#12161E] font-mono text-[10px] font-bold text-zinc-200 hover:border-zinc-500"
        >
          MIN/MAX
        </button>
        <button
          type="button"
          onClick={onZeroProbe}
          className="min-h-8 rounded-lg border border-zinc-700 bg-[#12161E] font-mono text-[10px] font-bold text-zinc-200 hover:border-zinc-500"
        >
          ZERO
        </button>
        <button
          type="button"
          onClick={onToggleBeep}
          className={`inline-flex min-h-8 items-center justify-center gap-1 rounded-lg border font-mono text-[10px] font-bold transition-colors ${
            beepEnabled
              ? 'border-emerald-400 bg-emerald-600 text-white'
              : 'border-zinc-700 bg-[#12161E] text-zinc-400 hover:text-zinc-200'
          }`}
        >
          {beepEnabled ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
          <span>BEEP</span>
        </button>
        <button
          type="button"
          onClick={onToggleVoice}
          title="Bacakan nilai ukur otomatis dengan suara (V)"
          className={`min-h-8 rounded-lg border font-mono text-[10px] font-bold transition-colors ${
            voiceEnabled
              ? 'border-cyan-400 bg-cyan-600 text-white'
              : 'border-zinc-700 bg-[#12161E] text-zinc-300 hover:border-cyan-400'
          }`}
        >
          SUARA
        </button>
        <button
          type="button"
          onClick={onPollRead}
          className="inline-flex min-h-8 items-center justify-center gap-1 rounded-lg bg-blue-600 font-mono text-[10px] font-bold text-white hover:bg-blue-700"
        >
          <RefreshCw className="h-3 w-3" aria-hidden="true" />
          <span>BACA</span>
        </button>
      </div>

      {/* Centered Iconic Rotary Range Selector Dial (Full Portrait Width) */}
      <div className="mt-2.5 rounded-2xl border border-zinc-800 bg-[#131821] px-2.5 pt-2 pb-2.5">
        <div className="mx-auto w-full max-w-[238px]">
          <svg viewBox="0 0 240 176" className="w-full select-none">
            {/* Outer Printed Scale Ring */}
            <circle
              cx="120"
              cy="108"
              r="58"
              fill="#0D1118"
              stroke="#334155"
              strokeWidth="2.5"
            />
            {/* Amber Range Arc */}
            <path
              d="M 67 68 A 65 65 0 0 1 173 68"
              fill="none"
              stroke="#F59E0B"
              strokeWidth="2.5"
              strokeOpacity="0.7"
            />

            {/* Clickable Range Positions along Upper Arc */}
            {DIAL_POSITIONS.map((d) => {
              const active = d.id === mode;
              return (
                <g
                  key={d.id}
                  onClick={() => onSelectMode(d.id)}
                  className="cursor-pointer"
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectMode(d.id);
                    }
                  }}
                >
                  <circle
                    cx={d.cx}
                    cy={d.cy}
                    r="19"
                    fill={active ? `${d.accent}28` : 'transparent'}
                    stroke={active ? d.accent : 'transparent'}
                    strokeWidth="1.5"
                  />
                  <text
                    x={d.cx}
                    y={d.cy + 2}
                    textAnchor="middle"
                    fill={active ? d.accent : '#CBD5E1'}
                    fontSize="14"
                    fontWeight="bold"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {d.symbol}
                  </text>
                  <text
                    x={d.cx}
                    y={d.cy + 14}
                    textAnchor="middle"
                    fill={active ? '#F8FAFC' : '#64748B'}
                    fontSize="8"
                    fontWeight="bold"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {d.shortLabel}
                  </text>
                </g>
              );
            })}

            {/* Rotating Physical Thumb Bar Switch (click center to cycle) */}
            <g
              onClick={cycleMode}
              className="cursor-pointer"
              style={{
                transform: `rotate(${activeDial.angleDeg}deg)`,
                transformOrigin: '120px 108px',
                transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              <circle cx="120" cy="108" r="43" fill="#1F2633" stroke="#475569" strokeWidth="2" />
              <rect
                x="110"
                y="67"
                width="20"
                height="82"
                rx="7"
                fill="#0F141D"
                stroke="#64748B"
                strokeWidth="1.5"
              />
              {/* Yellow Directional Arrow Pointer */}
              <polygon points="120,71 113.5,84 126.5,84" fill="#FACC15" />
              <circle cx="120" cy="108" r="4.5" fill="#334155" />
            </g>
          </svg>
        </div>

        {/* Compact Single-Row Quick Range Keys ([1]–[4]) */}
        <div className="mt-1 grid grid-cols-4 gap-1">
          {DIAL_POSITIONS.map((opt) => {
            const active = mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSelectMode(opt.id)}
                className={`flex min-h-8 flex-col items-center justify-center rounded-lg border px-1 py-1 font-mono transition-colors ${
                  active
                    ? 'border-amber-400 bg-amber-400/15 text-white'
                    : 'border-zinc-800 bg-[#0D1118] text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'
                }`}
              >
                <span className="text-[11px] font-bold leading-none" style={{ color: opt.accent }}>
                  {opt.symbol}
                </span>
                <span className="mt-0.5 text-[9px] font-semibold leading-none">
                  [{opt.keyHint}] {opt.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom 3 Shrouded 4mm Banana Probe Input Jacks (10A, COM, VΩ→|•°C) */}
      <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-zinc-800 pt-2.5 text-center font-mono">
        <div className="flex flex-col items-center gap-1 opacity-55">
          <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-red-600 bg-zinc-950 shadow-inner">
            <span className="h-3.5 w-3.5 rounded-full border-2 border-amber-400 bg-black" />
          </div>
          <span className="text-[9px] font-bold text-red-400">10A</span>
        </div>

        <div className="flex flex-col items-center gap-1">
          <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-zinc-400 bg-zinc-950 shadow-inner ring-2 ring-zinc-400/30">
            <span className="h-3.5 w-3.5 rounded-full border-2 border-amber-300 bg-black" />
          </div>
          <span className="text-[9px] font-bold text-zinc-100">COM (−)</span>
        </div>

        <div className="flex flex-col items-center gap-1">
          <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-red-500 bg-zinc-950 shadow-inner ring-2 ring-red-500/40">
            <span className="h-3.5 w-3.5 rounded-full border-2 border-amber-300 bg-black" />
          </div>
          <span className="text-[9px] font-bold text-red-400">V Ω →|• °C</span>
        </div>
      </div>
    </div>
  );
}
