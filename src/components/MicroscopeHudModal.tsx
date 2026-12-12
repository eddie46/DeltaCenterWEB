import { Power, Volume2, VolumeX, X } from 'lucide-react';
import type { WaveTelemetryState } from '../lib/waveIdSerial';
import { classifyBootCurrent } from './HpBenchCharts';
import type { DmmModeId } from './DigitalMultimeterFaceplate';

interface MicroscopeHudModalProps {
  mode: 'psu' | 'multimeter';
  state: WaveTelemetryState;
  holdActive: boolean;
  heldValue: string | null;
  beepEnabled: boolean;
  voiceEnabled: boolean;
  onClose: () => void;
  onToggleOutput: () => void;
  onSetVoltage: (v: number) => void;
  onSelectDmmMode: (m: DmmModeId) => void;
  onToggleHold: () => void;
  onToggleBeep: () => void;
  onToggleVoice: () => void;
}

export function MicroscopeHudModal({
  mode,
  state,
  holdActive,
  heldValue,
  beepEnabled,
  voiceEnabled,
  onClose,
  onToggleOutput,
  onSetVoltage,
  onSelectDmmMode,
  onToggleHold,
  onToggleBeep,
  onToggleVoice,
}: MicroscopeHudModalProps) {
  const isMbr = !state.psu.ocpEnabled;
  const outputOn = isMbr ? state.psu.mbrOutput : state.psu.psuOutput;
  const bootDiag = classifyBootCurrent(state.psu.curr, state.psu.ocpTripped);

  const dmmMode = state.probe.activeMode;
  const isShort = dmmMode === 'DIODE' && state.probe.diodeState === 'SHORT';
  const liveDmmVal =
    dmmMode === 'VOLT'
      ? state.probe.voltDisplay
      : dmmMode === 'DIODE'
        ? isShort
          ? 'SHORT 0.000V'
          : state.probe.diodeDisplay
        : dmmMode === 'OHM'
          ? state.probe.ohmDisplay
          : state.probe.tempDisplay;
  const shownDmm = holdActive && heldValue ? heldValue : liveDmmVal;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mode Layar Mikroskop Angka Besar"
      className={`fixed inset-0 z-50 flex flex-col justify-between p-6 sm:p-10 ${
        mode === 'multimeter' && isShort
          ? 'bg-[#2A0608] text-red-100'
          : 'bg-[#05080D] text-zinc-100'
      }`}
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
        <div className="font-mono">
          <p className="text-xs font-bold tracking-wider text-cyan-400">
            MODE LAYAR MIKROSKOP · BACA JARAK JAUH
          </p>
          <p className="mt-0.5 text-sm text-zinc-400">
            {mode === 'psu'
              ? isMbr
                ? 'MBR SHORT KILLER — INJEKSI JALUR SHORT'
                : `DC POWER SUPPLY — OCP ${state.psu.ocpThreshold.toFixed(1)}A`
              : `MULTITESTER PROBE — MODE ${dmmMode}`}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 font-mono text-xs font-semibold text-zinc-200 hover:border-blue-500"
        >
          <X className="h-4 w-4" aria-hidden="true" />
          <span>Tutup (Esc / B)</span>
        </button>
      </div>

      {/* Giant High-Contrast Telemetry Center */}
      {mode === 'psu' ? (
        <div className="my-auto grid grid-cols-1 gap-8 py-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-zinc-800 bg-[#0A0F18] p-8">
            <p className="font-mono text-sm text-zinc-400">
              TEGANGAN OUTPUT · SET {state.psu.setVolt.toFixed(2)} V
            </p>
            <p className="mt-3 font-mono text-7xl font-extrabold tracking-tight text-cyan-400 tabular-nums sm:text-9xl">
              {state.psu.volt.toFixed(2)}
              <span className="ml-2 text-3xl text-cyan-500 sm:text-5xl">V</span>
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-[#0A0F18] p-8">
            <p className="font-mono text-sm text-zinc-400">
              ARUS BEBAN · {Math.round(state.psu.curr * 1000)} mA · {bootDiag.label}
            </p>
            <p
              className={`mt-3 font-mono text-7xl font-extrabold tracking-tight tabular-nums sm:text-9xl ${
                state.psu.ocpTripped || isMbr ? 'text-red-400' : 'text-amber-400'
              }`}
            >
              {state.psu.curr.toFixed(3)}
              <span className="ml-2 text-3xl opacity-75 sm:text-5xl">A</span>
            </p>
          </div>
        </div>
      ) : (
        <div className="my-auto flex flex-col items-center justify-center py-6 text-center">
          <div className="flex items-center gap-4 font-mono text-sm font-bold text-zinc-400">
            <span>MODE: {dmmMode}</span>
            {holdActive && <span className="text-amber-400">· HOLD AKTIF</span>}
            {voiceEnabled && <span className="text-cyan-400">· SUARA AKTIF</span>}
          </div>

          <p
            className={`mt-4 font-mono text-7xl font-extrabold tracking-tight tabular-nums sm:text-[10rem] sm:leading-none ${
              isShort
                ? 'text-red-300'
                : dmmMode === 'VOLT'
                  ? 'text-emerald-400'
                  : dmmMode === 'DIODE'
                    ? 'text-amber-400'
                    : dmmMode === 'OHM'
                      ? 'text-cyan-400'
                      : 'text-orange-400'
            }`}
          >
            {shownDmm}
          </p>

          <p className="mt-6 font-mono text-lg text-zinc-400 tabular-nums">
            MIN: {state.probe.minVal !== null ? state.probe.minVal.toFixed(3) : '--'} · MAX:{' '}
            {state.probe.maxVal !== null ? state.probe.maxVal.toFixed(3) : '--'}
          </p>
        </div>
      )}

      {/* Bottom Quick Bench Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 pt-4">
        {mode === 'psu' ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {[1.8, 3.0, 4.2, 5.0, 12.0].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => onSetVoltage(v)}
                  className={`min-h-11 rounded-xl border px-4 font-mono text-sm font-bold tabular-nums ${
                    Math.abs(state.psu.setVolt - v) < 0.05
                      ? 'border-blue-500 bg-blue-600 text-white'
                      : 'border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-blue-500'
                  }`}
                >
                  {v.toFixed(1)} V
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onToggleOutput}
              className={`inline-flex min-h-12 items-center gap-2 rounded-xl px-6 font-mono text-sm font-bold ${
                outputOn
                  ? isMbr
                    ? 'bg-red-600 text-white hover:bg-red-700'
                    : 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'border border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-emerald-500'
              }`}
            >
              <Power className="h-4 w-4" aria-hidden="true" />
              <span>{outputOn ? 'MATIKAN OUTPUT (O)' : 'NYALAKAN OUTPUT (O)'}</span>
            </button>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {(['VOLT', 'DIODE', 'OHM', 'TEMP'] as const).map((m, idx) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onSelectDmmMode(m)}
                  className={`min-h-11 rounded-xl border px-4 font-mono text-sm font-bold ${
                    dmmMode === m
                      ? 'border-amber-400 bg-amber-400 text-zinc-950'
                      : 'border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-amber-400'
                  }`}
                >
                  [{idx + 1}] {m}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onToggleHold}
                className={`min-h-11 rounded-xl border px-4 font-mono text-sm font-bold ${
                  holdActive
                    ? 'border-amber-400 bg-amber-400 text-zinc-950'
                    : 'border-zinc-700 bg-zinc-900 text-zinc-200'
                }`}
              >
                HOLD (Spasi)
              </button>
              <button
                type="button"
                onClick={onToggleBeep}
                className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 font-mono text-sm font-bold ${
                  beepEnabled
                    ? 'border-emerald-400 bg-emerald-600 text-white'
                    : 'border-zinc-700 bg-zinc-900 text-zinc-300'
                }`}
              >
                {beepEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                <span>BEEP</span>
              </button>
              <button
                type="button"
                onClick={onToggleVoice}
                className={`min-h-11 rounded-xl border px-4 font-mono text-sm font-bold ${
                  voiceEnabled
                    ? 'border-cyan-400 bg-cyan-600 text-white'
                    : 'border-zinc-700 bg-zinc-900 text-zinc-300'
                }`}
              >
                SUARA OTOMATIS (V)
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
