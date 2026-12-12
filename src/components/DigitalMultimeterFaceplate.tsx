import { Expand, RefreshCw, Volume2, VolumeX } from 'lucide-react';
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
  label: string;
  angleDeg: number;
  cx: number;
  cy: number;
  accent: string;
}[] = [
  { id: 'VOLT', keyHint: '1', symbol: 'V⎓', label: 'DC VOLT', angleDeg: -50, cx: 48, cy: 52, accent: '#34D399' },
  { id: 'DIODE', keyHint: '2', symbol: '→|•', label: 'DIODE', angleDeg: -17, cx: 92, cy: 26, accent: '#FBBF24' },
  { id: 'OHM', keyHint: '3', symbol: 'Ω', label: 'OHM', angleDeg: 17, cx: 148, cy: 26, accent: '#38BDF8' },
  { id: 'TEMP', keyHint: '4', symbol: '°C', label: 'SUHU', angleDeg: 50, cx: 192, cy: 52, accent: '#FB923C' },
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
    /* Iconic Fluke / Uni-T Rugged Yellow Holster Wrapping Charcoal DMM Body */
    <div className="rounded-3xl border-4 border-amber-500/90 bg-gradient-to-b from-[#242A34] via-[#1B2028] to-[#13171F] p-3 text-zinc-100 shadow-lg sm:p-3.5">
      {/* Top Molded Nameplate */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
        <div className="flex items-center gap-2">
          <span className="rounded bg-amber-400 px-2 py-0.5 font-mono text-xs font-extrabold tracking-tight text-zinc-950">
            DELTA DMM-87
          </span>
          <span className="font-mono text-[11px] font-semibold text-zinc-400">
            TRUE RMS · WAVEID PROBE
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenHud}
          title="Layar Mikroskop Angka Besar (B)"
          className="inline-flex min-h-7 items-center gap-1 rounded border border-zinc-700 bg-zinc-800/80 px-2 font-mono text-[11px] font-medium text-zinc-200 transition-colors hover:border-amber-400 hover:text-amber-300"
        >
          <Expand className="h-3 w-3" aria-hidden="true" />
          <span>Layar Mikroskop</span>
        </button>
      </div>

      {/* Recessed Backlit Digital Multimeter LCD Screen */}
      <div
        className={`rounded-xl border-4 border-zinc-900 p-3 shadow-inner transition-colors ${
          isShort
            ? 'bg-gradient-to-b from-[#4B0E12] to-[#2B0709] text-red-100'
            : 'bg-gradient-to-b from-[#A7BCA4] to-[#8FA88D] text-[#0B1711]'
        }`}
      >
        {/* Top LCD Annunciators */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-b pb-1.5 font-mono text-[11px] font-bold ${
            isShort ? 'border-red-400/30 text-red-200' : 'border-black/20 text-[#0B1711]/80'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <span>{activeDial.symbol} {activeDial.label}</span>
            <span>AUTO</span>
            {holdActive && <span className="rounded bg-black/20 px-1.5 py-0.5">HOLD</span>}
            {voiceEnabled && <span className="rounded bg-black/20 px-1.5 py-0.5">SUARA</span>}
            {beepEnabled && mode === 'DIODE' && <span>BEEP</span>}
          </div>
          <span>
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

        {/* Giant Digital LCD Digits + MIN/MAX */}
        <div className="my-2 flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-mono text-4xl font-extrabold tracking-tight tabular-nums sm:text-5xl">
            {shownValue}
          </p>

          <div
            className={`space-y-0.5 text-right font-mono text-xs font-bold tabular-nums ${
              isShort ? 'text-red-200/90' : 'text-[#0B1711]/75'
            }`}
          >
            <div>
              MIN: {state.probe.minVal !== null ? state.probe.minVal.toFixed(2) : '--'}
            </div>
            <div>
              MAX: {state.probe.maxVal !== null ? state.probe.maxVal.toFixed(2) : '--'}
            </div>
            {mode === 'DIODE' && state.probe.diodeOhm !== null && (
              <div>R: {state.probe.diodeOhm.toFixed(1)} Ω</div>
            )}
          </div>
        </div>

        {/* Fast Analog 40-Segment Bargraph inside LCD */}
        <div className="rounded-md bg-black/15 px-2 py-1.5">
          <DmmBargraph
            value={barConfig.val}
            max={barConfig.max}
            unit={barConfig.unit}
            danger={barConfig.danger}
          />
        </div>
      </div>

      {/* Tactile Soft-Rubber Function Pushbuttons (HOLD / MIN-MAX / ZERO / BEEP / SUARA / BACA) */}
      <div className="mt-2.5 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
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

      {/* Iconic Interactive Central Rotary Range Selector Dial + Quick 4-Range Keys */}
      <div className="mt-2.5 grid grid-cols-1 items-center gap-3 rounded-2xl border border-zinc-800 bg-[#141922] p-2.5 sm:grid-cols-12">
        {/* Interactive Rotating Dial Graphic */}
        <div className="flex flex-col items-center justify-center sm:col-span-6">
          <div className="relative w-full max-w-[185px]">
            <svg viewBox="0 0 240 200" className="w-full select-none">
              {/* Outer Printed Scale Ring */}
              <circle
                cx="120"
                cy="118"
                r="64"
                fill="#0D1118"
                stroke="#334155"
                strokeWidth="2.5"
              />
              {/* Accent Range Arc */}
              <path
                d="M 65 76 A 68 68 0 0 1 175 76"
                fill="none"
                stroke="#F59E0B"
                strokeWidth="3"
                strokeOpacity="0.65"
              />

              {/* Clickable Range Markers around Dial */}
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
                      r="20"
                      fill={active ? `${d.accent}28` : 'transparent'}
                      stroke={active ? d.accent : 'transparent'}
                      strokeWidth="1.5"
                    />
                    <text
                      x={d.cx}
                      y={d.cy + 2}
                      textAnchor="middle"
                      fill={active ? d.accent : '#CBD5E1'}
                      fontSize="15"
                      fontWeight="bold"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {d.symbol}
                    </text>
                    <text
                      x={d.cx}
                      y={d.cy + 15}
                      textAnchor="middle"
                      fill={active ? '#F8FAFC' : '#64748B'}
                      fontSize="8.5"
                      fontWeight="bold"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {d.label}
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
                  transformOrigin: '120px 118px',
                  transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              >
                <circle cx="120" cy="118" r="46" fill="#1F2633" stroke="#475569" strokeWidth="2" />
                <rect
                  x="109"
                  y="74"
                  width="22"
                  height="88"
                  rx="8"
                  fill="#0F141D"
                  stroke="#64748B"
                  strokeWidth="1.5"
                />
                {/* Yellow Directional Arrow Pointer */}
                <polygon points="120,78 113,92 127,92" fill="#FACC15" />
                <circle cx="120" cy="118" r="5" fill="#334155" />
              </g>
            </svg>
          </div>
          <p className="font-mono text-[10px] text-zinc-500">
            Klik simbol selektor atau tombol angka 1–4 di keyboard
          </p>
        </div>

        {/* Direct Tactile 4-Range Selection Keys beside Dial */}
        <div className="grid grid-cols-2 gap-2 sm:col-span-6">
          {DIAL_POSITIONS.map((opt) => {
            const active = mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSelectMode(opt.id)}
                className={`flex min-h-11 flex-col items-start justify-center rounded-xl border px-2.5 py-1.5 text-left transition-colors ${
                  active
                    ? 'border-amber-400 bg-amber-400/15 text-white'
                    : 'border-zinc-800 bg-[#0D1118] text-zinc-300 hover:border-zinc-600'
                }`}
              >
                <div className="flex w-full items-center justify-between font-mono">
                  <span className="text-sm font-bold" style={{ color: opt.accent }}>
                    {opt.symbol}
                  </span>
                  <span className="text-[10px] text-zinc-500">[{opt.keyHint}]</span>
                </div>
                <span className="mt-0.5 font-mono text-[10px] font-semibold">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom 3 Shrouded 4mm Banana Probe Input Jacks (10A, COM, VΩ→|•°C) */}
      <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-zinc-800 pt-2.5 text-center font-mono">
        <div className="flex flex-col items-center gap-0.5 opacity-55">
          <div className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-red-600 bg-zinc-950">
            <span className="h-3 w-3 rounded-full border-2 border-amber-400 bg-black" />
          </div>
          <span className="text-[9px] font-bold text-red-400">10A FUSED</span>
        </div>

        <div className="flex flex-col items-center gap-0.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-zinc-400 bg-zinc-950 ring-2 ring-zinc-400/30">
            <span className="h-3 w-3 rounded-full border-2 border-amber-300 bg-black" />
          </div>
          <span className="text-[9px] font-bold text-zinc-100">COM (−) HITAM</span>
        </div>

        <div className="flex flex-col items-center gap-0.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-red-500 bg-zinc-950 ring-2 ring-red-500/40">
            <span className="h-3 w-3 rounded-full border-2 border-amber-300 bg-black" />
          </div>
          <span className="text-[9px] font-bold text-red-400">V Ω →|• °C MERAH</span>
        </div>
      </div>
    </div>
  );
}
