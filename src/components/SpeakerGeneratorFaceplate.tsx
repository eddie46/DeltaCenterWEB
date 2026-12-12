import type { WheelEvent } from 'react';
import { Minus, Plus, Volume2 } from 'lucide-react';

interface SpeakerGeneratorFaceplateProps {
  toneFreq: number;
  toneDur: string;
  onChangeFreq: (freq: number) => void;
  onChangeDur: (dur: string) => void;
  onActivateMode: () => void;
  onPlayTone: (freq: number, durMs: number) => void;
}

const SPEAKER_PRESETS = [
  { label: '250 Hz', desc: 'Membran', freq: 250, dur: 450 },
  { label: '500 Hz', desc: 'Earpiece', freq: 500, dur: 400 },
  { label: '1 kHz', desc: 'Standar', freq: 1000, dur: 450 },
  { label: '2 kHz', desc: 'Buzzer', freq: 2000, dur: 400 },
  { label: '3 kHz', desc: 'Sember', freq: 3000, dur: 400 },
];

function buildSineWavePath(freqHz: number): string {
  // Visual wave cycles scale logarithmically from 1.5 cycles (100Hz) to 12 cycles (5000Hz)
  const ratio = (Math.min(5000, Math.max(100, freqHz)) - 100) / 4900;
  const cycles = 1.5 + Math.pow(ratio, 0.65) * 10.5;
  const width = 320;
  const midY = 34;
  const amp = 22;
  const steps = 96;
  const parts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * width;
    const y = midY - Math.sin((i / steps) * cycles * Math.PI * 2) * amp;
    parts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return parts.join(' ');
}

export function SpeakerGeneratorFaceplate({
  toneFreq,
  toneDur,
  onChangeFreq,
  onChangeDur,
  onActivateMode,
  onPlayTone,
}: SpeakerGeneratorFaceplateProps) {
  const safeDur = Math.min(3000, Math.max(50, Number(toneDur) || 400));
  const dialDeg = -135 + ((Math.min(5000, Math.max(100, toneFreq)) - 100) / 4900) * 270;
  const wavePath = buildSineWavePath(toneFreq);

  const stepFreq = (delta: number) => {
    const next = Math.min(5000, Math.max(100, toneFreq + delta));
    onChangeFreq(next);
  };

  const handleDialWheel = (e: WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    stepFreq(e.deltaY < 0 ? 50 : -50);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border-2 border-zinc-700 bg-gradient-to-b from-[#232934] via-[#1B2029] to-[#13171F] text-zinc-100 shadow-lg">
      {/* Top Engraved Nameplate Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-700/80 bg-[#161B23] px-3.5 py-2">
        <div className="flex items-center gap-2.5">
          <span
            className="h-2.5 w-2.5 rounded-full border border-zinc-500 bg-zinc-700"
            aria-hidden="true"
          />
          <Volume2 className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          <span className="font-mono text-xs font-bold tracking-wider text-zinc-100">
            DELTA AFG-5K · AUDIO FUNCTION GENERATOR
          </span>
          <span className="font-mono text-[11px] text-zinc-400">· SPEAKER &amp; EARPIECE TEST</span>
        </div>

        <button
          type="button"
          onClick={onActivateMode}
          className="min-h-7 rounded border border-cyan-500/50 bg-cyan-500/15 px-2.5 font-mono text-[11px] font-bold text-cyan-300 transition-colors hover:bg-cyan-500/25"
        >
          AKTIFKAN DI ALAT
        </button>
      </div>

      {/* Main Front Faceplate Grid */}
      <div className="grid flex-1 grid-cols-1 items-stretch gap-3.5 p-3 sm:p-3.5 lg:grid-cols-[minmax(0,1fr)_300px]">
        {/* Left: Recessed OLED Sine-Wave Window + Frequency Presets */}
        <div className="flex min-w-0 flex-col justify-between gap-3">
          <div className="flex flex-1 flex-col justify-between overflow-hidden rounded-xl border-2 border-zinc-900 bg-[#05080D] p-3.5 shadow-inner">
            <div className="flex items-center justify-between border-b border-zinc-800/90 pb-2 font-mono text-[10px] text-zinc-400">
              <span className="font-bold text-cyan-400">SINE WAVE · AF OUT</span>
              <span className="tabular-nums">
                PULSE: <strong className="text-zinc-200">{safeDur} ms</strong> · RANGE 100–5000 Hz
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="font-mono text-[10px] text-zinc-500">OUTPUT FREQUENCY</p>
                <p className="mt-0.5 font-mono text-5xl font-bold tracking-tight text-cyan-400 tabular-nums">
                  {toneFreq}
                  <span className="ml-1.5 text-lg font-normal text-cyan-400/70">Hz</span>
                </p>
              </div>
              <div className="text-right font-mono text-xs text-zinc-400">
                <p>
                  Band:{' '}
                  <strong className="text-emerald-400">
                    {toneFreq <= 350
                      ? 'LOW / MEMBRAN'
                      : toneFreq <= 1200
                        ? 'MID / EARPIECE'
                        : 'HIGH / BUZZER'}
                  </strong>
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  Periode {(1000 / toneFreq).toFixed(2)} ms
                </p>
              </div>
            </div>

            {/* Live Dynamic SVG Sine-Wave Preview */}
            <div className="mt-3 overflow-hidden rounded-lg border border-zinc-800 bg-[#080D15] p-2">
              <svg viewBox="0 0 320 68" className="h-16 w-full" aria-hidden="true">
                <line x1="0" y1="34" x2="320" y2="34" stroke="#1E293B" strokeDasharray="3 3" />
                <line x1="80" y1="0" x2="80" y2="68" stroke="#1E293B" strokeDasharray="3 3" />
                <line x1="160" y1="0" x2="160" y2="68" stroke="#1E293B" strokeDasharray="3 3" />
                <line x1="240" y1="0" x2="240" y2="68" stroke="#1E293B" strokeDasharray="3 3" />
                <path
                  d={wavePath}
                  fill="none"
                  stroke="#22D3EE"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>

          {/* Physical Quick Frequency Keys */}
          <div>
            <p className="font-mono text-[10px] font-bold tracking-wider text-zinc-400">
              PRESET UJI SPEAKER &amp; EARPIECE HP
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
              {SPEAKER_PRESETS.map((p) => {
                const active = toneFreq === p.freq;
                return (
                  <button
                    key={p.freq}
                    type="button"
                    onClick={() => {
                      onChangeFreq(p.freq);
                      onChangeDur(String(p.dur));
                      onPlayTone(p.freq, p.dur);
                    }}
                    className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition-colors ${
                      active
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
                        : 'border-zinc-700 bg-[#151A22] text-zinc-200 hover:border-cyan-400'
                    }`}
                  >
                    <span className="font-mono text-xs font-bold tabular-nums">{p.label}</span>
                    <span className="text-[10px] text-zinc-400">{p.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Scrollable Tuning Dial + Play Trigger + Terminals & Speaker Grille */}
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-800 bg-[#171C25] p-3">
          {/* Scrollable Frequency Tuning Dial */}
          <div
            onWheel={handleDialWheel}
            className="flex flex-col items-center rounded-xl border border-zinc-800 bg-[#10141C] p-3"
            title="Scroll mouse untuk putar frekuensi ±50 Hz"
          >
            <span className="font-mono text-[9px] font-bold tracking-wider text-zinc-400">
              FREQUENCY TUNING (SCROLL ±50Hz)
            </span>

            <div className="mt-2.5 flex items-center gap-3.5">
              <button
                type="button"
                onClick={() => stepFreq(-50)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-800 text-zinc-200 hover:border-cyan-400"
                aria-label="Kurangi frekuensi 50 Hz"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>

              <div className="relative flex h-20 w-20 items-center justify-center rounded-full border-2 border-zinc-600 bg-gradient-to-b from-zinc-700 via-zinc-800 to-zinc-900 shadow-lg">
                <span
                  className="absolute inset-1.5 rounded-full border border-zinc-600/70"
                  style={{ transform: `rotate(${dialDeg}deg)` }}
                >
                  <span className="mx-auto mt-1 block h-3.5 w-1 rounded-full bg-cyan-400" />
                </span>
                <span className="font-mono text-xs font-bold text-cyan-300 tabular-nums">
                  {toneFreq}
                </span>
              </div>

              <button
                type="button"
                onClick={() => stepFreq(50)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-800 text-zinc-200 hover:border-cyan-400"
                aria-label="Tambah frekuensi 50 Hz"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <input
              type="range"
              min="100"
              max="5000"
              step="50"
              value={toneFreq}
              onChange={(e) => onChangeFreq(Number(e.target.value))}
              className="mt-3 w-full accent-cyan-400"
              aria-label="Slider Frekuensi"
            />
          </div>

          {/* Duration Input + Illuminated Play Button */}
          <div className="flex items-end gap-2.5">
            <div className="w-28 shrink-0">
              <label className="block font-mono text-[10px] font-bold text-zinc-400">
                DURASI (ms)
              </label>
              <input
                type="number"
                min="50"
                max="3000"
                value={toneDur}
                onChange={(e) => onChangeDur(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-700 bg-[#090C12] px-2.5 py-2 font-mono text-xs text-zinc-100 tabular-nums focus:border-cyan-400 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => onPlayTone(toneFreq, safeDur)}
              className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-cyan-400 bg-blue-600 px-4 font-mono text-xs font-bold text-white transition-colors hover:bg-blue-700"
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              <span>BUNYIKAN ({toneFreq} Hz)</span>
            </button>
          </div>

          {/* Bottom Physical Banana Terminals (SPK+ / SPK-) & Monitor Speaker Grille */}
          <div className="flex items-center justify-between gap-3 border-t border-zinc-800 pt-3">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span
                  className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-red-400 bg-red-600 shadow-inner"
                  aria-hidden="true"
                >
                  <span className="h-3 w-3 rounded-full bg-[#090C12]" />
                </span>
                <span className="font-mono text-[10px] font-bold text-red-400">SPK +</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span
                  className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-zinc-500 bg-zinc-900 shadow-inner"
                  aria-hidden="true"
                >
                  <span className="h-3 w-3 rounded-full bg-zinc-700" />
                </span>
                <span className="font-mono text-[10px] font-bold text-zinc-400">SPK −</span>
              </div>
            </div>

            {/* Perforated Acoustic Grille */}
            <div
              className="grid grid-cols-6 gap-1 rounded-md border border-zinc-800 bg-[#0B0E14] px-2.5 py-1.5"
              aria-hidden="true"
            >
              {Array.from({ length: 18 }).map((_, i) => (
                <span key={i} className="h-1 w-1 rounded-full bg-zinc-600" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
