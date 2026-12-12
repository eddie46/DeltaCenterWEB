import { Cpu, RefreshCw, Volume2, Wifi } from 'lucide-react';
import type { WaveTelemetryState } from '../lib/waveIdSerial';

interface HardwareSettingFaceplateProps {
  state: WaveTelemetryState;
  ledBright: number;
  ledCount: number;
  onSyncAll: () => void;
}

export function HardwareSettingFaceplate({
  state,
  ledBright,
  ledCount,
  onSyncAll,
}: HardwareSettingFaceplateProps) {
  const fanSpinning = state.settings.fanMode !== 'OFF';
  const visibleLeds = Math.min(12, Math.max(1, ledCount || 1));
  const ledOpacity = Math.max(0.25, Math.min(1, ledBright / 100));

  const chips = [
    { name: 'INA3221', role: '3-CH V/A', ok: state.sensors.ina3221 },
    { name: 'ADS1115', role: '16-BIT ADC', ok: state.sensors.ads1115 },
    { name: 'PCF8574', role: 'I2C RELAY', ok: state.sensors.pcf8574 },
  ];

  return (
    <div className="overflow-hidden rounded-2xl border-2 border-zinc-700 bg-gradient-to-b from-[#1E242E] via-[#151A22] to-[#0E1218] text-zinc-100 shadow-lg">
      {/* Top Engraved Enclosure Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-700/80 bg-[#141921] px-3.5 py-2">
        <div className="flex items-center gap-2.5">
          <span
            className="h-2.5 w-2.5 rounded-full border border-amber-400/70 bg-amber-500/40"
            aria-hidden="true"
          />
          <Cpu className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          <span className="font-mono text-xs font-bold tracking-wider text-zinc-100">
            WAVEID V3 · ESP32 MAINBOARD DIAGNOSTIC PANEL
          </span>
          <span className="font-mono text-[11px] text-zinc-400">
            · FW {state.fwVersion !== '-' ? state.fwVersion : 'OFFLINE'}
          </span>
        </div>

        <button
          type="button"
          onClick={onSyncAll}
          className="inline-flex min-h-7 items-center gap-1.5 rounded border border-cyan-500/50 bg-cyan-500/15 px-2.5 font-mono text-[11px] font-bold text-cyan-300 transition-colors hover:bg-cyan-500/25"
        >
          <RefreshCw className="h-3 w-3" aria-hidden="true" />
          <span>SINKRONKAN ALAT</span>
        </button>
      </div>

      {/* 2D Matte-Black Gold-ENIG PCB Top-Down Diagnostic Board */}
      <div className="p-3">
        <div className="relative rounded-xl border-2 border-emerald-950/90 bg-[#08100E] p-3 shadow-inner">
          {/* Corner Gold ENIG Mounting Holes */}
          <span className="pointer-events-none absolute top-2 left-2 h-2.5 w-2.5 rounded-full border-2 border-amber-400/80 bg-[#05080D]" />
          <span className="pointer-events-none absolute top-2 right-2 h-2.5 w-2.5 rounded-full border-2 border-amber-400/80 bg-[#05080D]" />
          <span className="pointer-events-none absolute bottom-2 left-2 h-2.5 w-2.5 rounded-full border-2 border-amber-400/80 bg-[#05080D]" />
          <span className="pointer-events-none absolute bottom-2 right-2 h-2.5 w-2.5 rounded-full border-2 border-amber-400/80 bg-[#05080D]" />

          <div className="grid grid-cols-1 gap-3 px-2 py-0.5 lg:grid-cols-12">
            {/* ESP32 Metallic RF Shield Module */}
            <div className="flex flex-col justify-between rounded-xl border-2 border-zinc-500/80 bg-gradient-to-br from-zinc-300 via-zinc-400 to-zinc-500 p-3.5 text-zinc-900 shadow-md lg:col-span-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-[10px] font-bold tracking-wider text-zinc-700">
                    ESPRESSIF · WIRELESS MCU
                  </p>
                  <p className="mt-0.5 font-mono text-sm font-black tracking-tight text-zinc-950">
                    ESP32-WROOM / S3
                  </p>
                </div>
                <Wifi
                  className={`h-4 w-4 ${state.settings.wifiSsid ? 'text-emerald-800' : 'text-zinc-600'}`}
                  aria-hidden="true"
                />
              </div>

              <div className="mt-3 space-y-1 border-t border-zinc-600/40 pt-2 font-mono text-[10px] font-semibold">
                <div className="flex justify-between">
                  <span className="text-zinc-700">STATUS USB</span>
                  <span className={state.connected ? 'text-emerald-900' : 'text-zinc-700'}>
                    {state.connected ? 'CONNECTED' : 'PREVIEW'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-700">WIFI / NTP</span>
                  <span className="truncate max-w-[130px] text-zinc-950">
                    {state.settings.wifiSsid || 'BELUM DISET'} · {state.settings.timeStr}
                  </span>
                </div>
              </div>
            </div>

            {/* I2C Chipset Matrix (INA3221, ADS1115, PCF8574) */}
            <div className="flex flex-col justify-between gap-3 lg:col-span-5">
              <div className="grid grid-cols-3 gap-2.5">
                {chips.map((chip) => {
                  const statusTone =
                    chip.ok === true
                      ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-300'
                      : chip.ok === false
                        ? 'border-red-500/70 bg-red-500/15 text-red-300'
                        : 'border-zinc-700 bg-[#0D131C] text-zinc-400';
                  const dotTone =
                    chip.ok === true
                      ? 'bg-emerald-400'
                      : chip.ok === false
                        ? 'bg-red-500'
                        : 'bg-zinc-600';

                  return (
                    <div
                      key={chip.name}
                      className={`relative rounded-lg border px-2.5 py-2.5 font-mono ${statusTone}`}
                    >
                      {/* Top SMD IC Pin Strip */}
                      <div className="mb-1.5 flex justify-between px-1" aria-hidden="true">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <span key={i} className="h-1 w-1 rounded-xs bg-amber-300/70" />
                        ))}
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-bold text-zinc-100">{chip.name}</span>
                        <span className={`h-2 w-2 rounded-full ${dotTone}`} aria-hidden="true" />
                      </div>
                      <p className="mt-0.5 text-[9px] text-zinc-400">{chip.role}</p>
                      <p className="mt-1 text-[10px] font-bold">
                        {chip.ok === true ? 'I2C OK' : chip.ok === false ? 'I2C ERR' : 'PENDING'}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* WS2812B LED Strip + Audio & Display Hardware Strip */}
              <div className="rounded-lg border border-zinc-800 bg-[#0B1214] px-3 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
                  <span className="text-zinc-400">
                    LED {state.settings.ledType} ({ledCount}px · {ledBright}%)
                  </span>
                  <span className="flex items-center gap-2 text-zinc-300">
                    <Volume2 className="h-3 w-3 text-cyan-400" aria-hidden="true" />
                    <span>
                      {state.settings.soundProfile} {state.settings.soundVolume}%
                    </span>
                    <span className="text-zinc-600">|</span>
                    <span className="text-cyan-400">DISP: {state.settings.dispMode}</span>
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-1.5" aria-hidden="true">
                  {Array.from({ length: visibleLeds }).map((_, idx) => {
                    const colors = [
                      '#22d3ee',
                      '#34d399',
                      '#60a5fa',
                      '#fbbf24',
                      '#fb923c',
                      '#38bdf8',
                    ];
                    const color = colors[idx % colors.length];
                    return (
                      <span
                        key={idx}
                        className="h-2.5 flex-1 rounded-xs border border-zinc-700"
                        style={{
                          backgroundColor: color,
                          opacity: ledOpacity,
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Smart Cooling Fan 2D SVG Module */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-[#0B1214] p-3.5 lg:col-span-3">
              <div className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border-2 border-zinc-700 bg-[#05080D]">
                <svg
                  viewBox="0 0 64 64"
                  className={`h-13 w-13 ${fanSpinning ? 'animate-spin' : ''}`}
                  style={fanSpinning ? { animationDuration: '2.2s' } : undefined}
                  aria-hidden="true"
                >
                  <circle cx="32" cy="32" r="28" fill="none" stroke="#334155" strokeWidth="2" />
                  {[0, 60, 120, 180, 240, 300].map((deg) => (
                    <path
                      key={deg}
                      d="M32 32 C34 18, 46 12, 50 20 C52 26, 42 30, 32 32 Z"
                      fill={fanSpinning ? '#38BDF8' : '#475569'}
                      transform={`rotate(${deg} 32 32)`}
                    />
                  ))}
                  <circle cx="32" cy="32" r="7" fill="#0F172A" stroke="#64748B" strokeWidth="2" />
                </svg>
              </div>

              <div className="min-w-0 font-mono">
                <p className="text-[10px] font-bold text-zinc-400">SMART FAN</p>
                <p
                  className={`mt-0.5 text-sm font-bold ${
                    fanSpinning ? 'text-cyan-400' : 'text-zinc-500'
                  }`}
                >
                  {state.settings.fanMode}
                </p>
                <p className="mt-1 text-[11px] text-zinc-400 tabular-nums">
                  Box:{' '}
                  <strong className="text-zinc-200">
                    {state.settings.boxTempC !== null
                      ? `${state.settings.boxTempC.toFixed(1)}°C`
                      : '--°C'}
                  </strong>
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
