import { useState } from 'react';
import { RefreshCw, RotateCcw, Settings, Trash2, Usb, X } from 'lucide-react';
import type { WaveTelemetryState } from '../lib/waveIdSerial';

interface UsbDoctorFaceplateProps {
  state: WaveTelemetryState;
  usbViewCap: boolean;
  onActivateUsb: () => void;
  onToggleView: () => void;
  onSetFastRate: (fast: boolean) => void;
  onResetMah: () => void;
  onResetCurve: () => void;
}

export function UsbDoctorFaceplate({
  state,
  usbViewCap,
  onActivateUsb,
  onToggleView,
  onSetFastRate,
  onResetMah,
  onResetCurve,
}: UsbDoctorFaceplateProps) {
  const [showSettings, setShowSettings] = useState(false);
  const [fastMode, setFastMode] = useState(false);

  const watt = state.usb.volt * state.usb.curr;
  const dpDiff = Math.abs(state.usb.dp - state.usb.dm);
  const dpPct = Math.min(100, Math.max(0, (state.usb.dp / 3.6) * 100));
  const dmPct = Math.min(100, Math.max(0, (state.usb.dm / 3.6) * 100));
  const isFastCharge = state.usb.volt >= 7.5 || watt >= 15;
  const isCharging = state.usb.curr >= 0.05;

  const handleSetRate = (fast: boolean) => {
    setFastMode(fast);
    onSetFastRate(fast);
  };

  return (
    <div className="relative mx-auto flex w-full flex-col items-stretch sm:flex-row sm:items-center">
      {/* Left Physical Male USB-C Plug (Adapter Input) */}
      <div
        className="hidden shrink-0 flex-col items-end justify-center sm:flex"
        aria-hidden="true"
      >
        <div className="flex items-center">
          {/* Brushed stainless USB-C shell */}
          <div className="flex h-16 w-12 flex-col justify-center gap-1 rounded-l-md border-y-2 border-l-2 border-zinc-400 bg-gradient-to-b from-zinc-200 via-zinc-300 to-zinc-400 px-1.5 shadow-inner">
            <span className="h-1 w-full rounded-full bg-zinc-500/70" />
            <span className="h-2.5 w-full rounded-sm border border-zinc-500/70 bg-zinc-700/80" />
            <span className="h-1 w-full rounded-full bg-zinc-500/70" />
          </div>
          {/* Black strain collar */}
          <div className="h-20 w-3 border-y border-zinc-700 bg-[#11151D]" />
        </div>
        <span className="mt-1.5 pr-3 font-mono text-[9px] font-bold tracking-wider text-zinc-500">
          IN · ADAPTER
        </span>
      </div>

      {/* Main CNC Anodized Aluminum POWER-Z / KM003C Meter Body */}
      <div className="relative flex-1 overflow-hidden rounded-2xl border-2 border-zinc-600 bg-gradient-to-b from-[#2A313E] via-[#1C212B] to-[#13171F] text-zinc-100 shadow-lg">
        {/* Engraved Top Bezel Header with Integrated Gear Settings Button */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-700/80 bg-[#171C25] px-3.5 py-2">
          <div className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 rounded-full border border-zinc-500 bg-zinc-700"
              aria-hidden="true"
            />
            <Usb className="h-4 w-4 text-cyan-400" aria-hidden="true" />
            <span className="font-mono text-xs font-bold tracking-wider text-zinc-100">
              DELTA POWER-Z · USB-C METER
            </span>
          </div>

          <div className="flex items-center gap-2 font-mono text-[11px]">
            <span className={isFastCharge ? 'font-bold text-amber-400' : 'text-emerald-400'}>
              {state.usb.charge}
            </span>
            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              title="Pengaturan & Panduan USB Doctor"
              aria-label="Pengaturan & Panduan USB Doctor"
              aria-expanded={showSettings}
              className={`inline-flex min-h-7 items-center gap-1 rounded border px-2 text-[10px] font-semibold transition-colors ${
                showSettings
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                  : 'border-zinc-700 bg-zinc-800/90 text-zinc-200 hover:border-cyan-400 hover:text-cyan-300'
              }`}
            >
              <Settings
                className={`h-3.5 w-3.5 transition-transform ${showSettings ? 'rotate-45' : ''}`}
                aria-hidden="true"
              />
              <span>Set</span>
            </button>
          </div>
        </div>

        {/* Inline Recessed Settings & Quick Charging Guide Inside 2D Dongle */}
        {showSettings && (
          <div className="border-b border-zinc-800 bg-[#0B0F17] p-3 text-zinc-200 space-y-2.5">
            <div className="flex items-center justify-between border-b border-zinc-800/90 pb-1.5 font-mono text-[10px]">
              <span className="font-bold text-cyan-400">PENGATURAN USB METER &amp; PANDUAN CAS</span>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-700 bg-zinc-900 text-zinc-400 hover:text-white"
                aria-label="Tutup pengaturan USB"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Sampling Rate & Display Settings */}
            <div className="grid grid-cols-2 gap-2 font-mono text-[10px] sm:grid-cols-4">
              <button
                type="button"
                onClick={onToggleView}
                className="min-h-8 rounded-lg border border-zinc-700 bg-[#121722] px-2 font-semibold text-zinc-200 hover:border-cyan-400"
              >
                Layar: {usbViewCap ? 'mAh' : 'D+/D−'}
              </button>
              <button
                type="button"
                onClick={() => handleSetRate(false)}
                className={`min-h-8 rounded-lg border px-2 font-semibold ${
                  !fastMode
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                    : 'border-zinc-700 bg-[#121722] text-zinc-300 hover:border-zinc-500'
                }`}
              >
                Rate 1Hz
              </button>
              <button
                type="button"
                onClick={() => handleSetRate(true)}
                className={`min-h-8 rounded-lg border px-2 font-semibold ${
                  fastMode
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                    : 'border-zinc-700 bg-[#121722] text-zinc-300 hover:border-zinc-500'
                }`}
              >
                Fast 10Hz
              </button>
              <button
                type="button"
                onClick={onActivateUsb}
                className="min-h-8 rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-2 font-semibold text-emerald-300 hover:bg-emerald-500/25"
              >
                Sync USB
              </button>
            </div>

            {/* Compact Charging Diagnostic Reference */}
            <div className="grid grid-cols-1 gap-2 border-t border-zinc-800/80 pt-2 text-[11px] sm:grid-cols-3">
              <div className="rounded-lg border border-zinc-800 bg-[#070B12] p-2">
                <p className="font-mono font-bold text-zinc-200">5.0V · 0.00A</p>
                <p className="mt-0.5 text-[10px] text-zinc-400">
                  Konektor cas putus, fleksibel board bawah, atau jalur VBUS open.
                </p>
              </div>
              <div className="rounded-lg border border-zinc-800 bg-[#070B12] p-2">
                <p className="font-mono font-bold text-amber-300">5.0V · 0.45A Mentok</p>
                <p className="mt-0.5 text-[10px] text-zinc-400">
                  Cek jalur D+/D− (fake charging) atau IC Charger / Tristar.
                </p>
              </div>
              <div className="rounded-lg border border-zinc-800 bg-[#070B12] p-2">
                <p className="font-mono font-bold text-emerald-400">9V / 12V · 1.5A+</p>
                <p className="mt-0.5 text-[10px] text-zinc-400">
                  Negosiasi Quick Charge / PD aktif, IC cas &amp; baterai sehat.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Recessed Tempered-Glass IPS Display Window */}
        <div className="p-3 sm:p-3.5">
          <div className="overflow-hidden rounded-xl border-2 border-zinc-900 bg-[#05080D] shadow-inner">
            {/* IPS Top Status Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/90 bg-[#0A0F18] px-3.5 py-1.5 font-mono text-[11px]">
              <div className="flex items-center gap-3">
                <span className={isCharging ? 'font-bold text-emerald-400' : 'text-zinc-500'}>
                  {isCharging ? '● FLOW IN → OUT' : '○ IDLE / NO LOAD'}
                </span>
                <span className="text-zinc-500">|</span>
                <span className="text-cyan-400">
                  VIEW: {usbViewCap ? 'CAPACITY mAh' : 'DATA D+/D−'}
                </span>
              </div>
              <span className="text-zinc-400 tabular-nums">
                PEAK: <strong className="text-amber-400">{state.usb.peakCurr.toFixed(3)} A</strong>
              </span>
            </div>

            {/* Giant 3-Channel Primary Telemetry */}
            <div className="grid grid-cols-1 divide-y divide-zinc-800/80 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              <div className="p-3">
                <div className="flex items-center justify-between font-mono text-[10px] text-zinc-400">
                  <span>VBUS VOLTAGE</span>
                  <span className="text-cyan-400">DC V</span>
                </div>
                <p className="mt-1 font-mono text-3xl font-bold tracking-tight text-cyan-400 tabular-nums">
                  {state.usb.volt.toFixed(3)}
                  <span className="ml-1 text-sm font-normal text-cyan-400/70">V</span>
                </p>
                <p className="mt-0.5 font-mono text-[10px] text-zinc-500">
                  {state.usb.volt >= 8.5
                    ? 'Quick Charge / PD High-V'
                    : state.usb.volt >= 4.5
                      ? 'Standar 5V VBUS'
                      : 'Tegangan Drop / Open'}
                </p>
              </div>

              <div className="p-3">
                <div className="flex items-center justify-between font-mono text-[10px] text-zinc-400">
                  <span>CHARGE CURRENT</span>
                  <span className="text-amber-400">DC A</span>
                </div>
                <p className="mt-1 font-mono text-3xl font-bold tracking-tight text-amber-400 tabular-nums">
                  {state.usb.curr.toFixed(3)}
                  <span className="ml-1 text-sm font-normal text-amber-400/70">A</span>
                </p>
                <p className="mt-0.5 font-mono text-[10px] text-zinc-500 tabular-nums">
                  {Math.round(state.usb.curr * 1000)} mA · Peak {Math.round(state.usb.peakCurr * 1000)} mA
                </p>
              </div>

              <div className="p-3">
                <div className="flex items-center justify-between font-mono text-[10px] text-zinc-400">
                  <span>POWER &amp; ENERGY</span>
                  <span className="text-emerald-400">WATT</span>
                </div>
                <p className="mt-1 font-mono text-3xl font-bold tracking-tight text-emerald-400 tabular-nums">
                  {watt.toFixed(2)}
                  <span className="ml-1 text-sm font-normal text-emerald-400/70">W</span>
                </p>
                <p className="mt-0.5 font-mono text-[10px] text-zinc-500 tabular-nums">
                  {state.usb.mah.toFixed(1)} mAh · {state.usb.mwh.toFixed(1)} mWh
                </p>
              </div>
            </div>

            {/* Bottom IPS Data-Line D+ / D- Bar Visualizer */}
            <div className="grid grid-cols-1 gap-2.5 border-t border-zinc-800/90 bg-[#0A0F18] px-3.5 py-2 sm:grid-cols-3">
              <div>
                <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                  <span className="text-zinc-400">D+ LINE</span>
                  <strong className="text-emerald-400">{state.usb.dp.toFixed(2)} V</strong>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full bg-emerald-400 transition-all"
                    style={{ width: `${dpPct}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                  <span className="text-zinc-400">D− LINE</span>
                  <strong className="text-sky-400">{state.usb.dm.toFixed(2)} V</strong>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full bg-sky-400 transition-all"
                    style={{ width: `${dmPct}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-zinc-800 bg-[#05080D] px-3 py-1.5 font-mono text-[11px] tabular-nums">
                <span className="text-zinc-400">Δ(D+/D−)</span>
                <strong className={dpDiff > 1.5 ? 'text-amber-400' : 'text-emerald-400'}>
                  {dpDiff.toFixed(2)} V · {dpDiff > 1.5 ? 'QC NEGOT' : 'BALANCED'}
                </strong>
              </div>
            </div>
          </div>

          {/* Bottom Tactile Physical Meter Buttons (CNC Micro-Switches) */}
          <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-5">
            <button
              type="button"
              onClick={onActivateUsb}
              className="inline-flex min-h-8 items-center justify-center gap-1.5 rounded-lg border border-cyan-500/60 bg-cyan-500/15 px-2 font-mono text-[11px] font-bold text-cyan-300 transition-colors hover:bg-cyan-500/25"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              <span>USB MODE</span>
            </button>
            <button
              type="button"
              onClick={onToggleView}
              className="min-h-8 rounded-lg border border-zinc-700 bg-zinc-800/90 px-2 font-mono text-[11px] font-semibold text-zinc-200 transition-colors hover:border-cyan-400"
            >
              {usbViewCap ? 'VIEW: mAh' : 'VIEW: D+/D−'}
            </button>
            <button
              type="button"
              onClick={() => handleSetRate(!fastMode)}
              className={`min-h-8 rounded-lg border px-2 font-mono text-[11px] font-semibold transition-colors ${
                fastMode
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                  : 'border-zinc-700 bg-zinc-800/90 text-zinc-200 hover:border-cyan-400'
              }`}
            >
              {fastMode ? '10Hz ON' : 'FAST 10Hz'}
            </button>
            <button
              type="button"
              onClick={onResetMah}
              className="inline-flex min-h-8 items-center justify-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800/90 px-2 font-mono text-[11px] font-semibold text-zinc-200 transition-colors hover:border-red-400 hover:text-red-300"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>RST mAh</span>
            </button>
            <button
              type="button"
              onClick={onResetCurve}
              className="col-span-2 inline-flex min-h-8 items-center justify-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800/90 px-2 font-mono text-[11px] font-semibold text-zinc-200 transition-colors hover:border-zinc-500 sm:col-span-1"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
              <span>CLR PLOT</span>
            </button>
          </div>
        </div>
      </div>

      {/* Right Physical Female USB-C Port (Output to Phone) */}
      <div
        className="hidden shrink-0 flex-col items-start justify-center sm:flex"
        aria-hidden="true"
      >
        <div className="flex items-center">
          <div className="h-20 w-3 border-y border-zinc-700 bg-[#11151D]" />
          <div className="flex h-16 w-8 flex-col items-center justify-center rounded-r-md border-y-2 border-r-2 border-zinc-500 bg-gradient-to-b from-zinc-700 via-zinc-800 to-zinc-900">
            <span className="h-8 w-2 rounded-full border border-amber-400/50 bg-[#05080D]" />
          </div>
        </div>
        <span className="mt-1.5 pl-2 font-mono text-[9px] font-bold tracking-wider text-zinc-500">
          OUT · HP
        </span>
      </div>
    </div>
  );
}
