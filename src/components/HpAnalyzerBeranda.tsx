import {
  Activity,
  ArrowLeft,
  CircuitBoard,
  Flame,
  Gauge,
  Plug,
  PlugZap,
  Radar,
  Radio,
  Settings,
  SlidersHorizontal,
  Terminal,
  Thermometer,
  Usb,
  Volume2,
  Waves,
  Zap,
} from 'lucide-react';
import type { WaveMenuId, WaveTelemetryState } from '../lib/waveIdSerial';
import { classifyBootCurrent } from './HpBenchCharts';

interface HpAnalyzerBerandaProps {
  state: WaveTelemetryState;
  serialSupported: boolean;
  connectionError: string | null;
  isConnecting: boolean;
  onConnect: () => Promise<void>;
  onDisconnect: () => Promise<void>;
  onSelectMenu: (menu: Exclude<WaveMenuId, 'beranda'>) => void;
  onBackHome: () => void;
}

export interface WaveMenuDefinition {
  id: Exclude<WaveMenuId, 'beranda'>;
  label: string;
  shortLabel: string;
  channelCode: string;
  rack: 'power' | 'meter' | 'rework';
  subtitle: string;
  icon: typeof Usb;
  command: string;
  accentText: string;
}

export const WAVE_MENUS: WaveMenuDefinition[] = [
  {
    id: 'usb',
    label: 'USB Doctor',
    shortLabel: 'USB',
    channelCode: 'CH1 · VBUS',
    rack: 'power',
    subtitle: 'Monitor VBUS, kurva arus, D+/D-, QC/PD & mAh',
    icon: Usb,
    command: 'SET_MODE_USB',
    accentText: 'text-cyan-600 dark:text-cyan-400',
  },
  {
    id: 'psu',
    label: 'PSU Monitor',
    shortLabel: 'PSU',
    channelCode: 'CH2 · DC OUT',
    rack: 'power',
    subtitle: 'Power supply 1.25–30V, kurva boot & OCP',
    icon: Gauge,
    command: 'SET_MODE_PSU',
    accentText: 'text-amber-600 dark:text-amber-400',
  },
  {
    id: 'mbr',
    label: 'MBR Inject',
    shortLabel: 'MBR',
    channelCode: 'CH2 · SHORT',
    rack: 'power',
    subtitle: 'Short killer DC kontinu & denyut PWM',
    icon: Zap,
    command: 'OCP_OFF',
    accentText: 'text-red-600 dark:text-red-400',
  },
  {
    id: 'volt',
    label: 'Voltmeter',
    shortLabel: 'Volt',
    channelCode: 'DMM · VDC',
    rack: 'meter',
    subtitle: 'Ukur tegangan kerja jalur PCB presisi',
    icon: Activity,
    command: 'SET_PROBE_VOLT',
    accentText: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    id: 'diode',
    label: 'Diode & Beep',
    shortLabel: 'Diode',
    channelCode: 'DMM · mV/Ω',
    rack: 'meter',
    subtitle: 'Nilai dioda pin IC, continuity short & beep',
    icon: Radio,
    command: 'SET_PROBE_DIODE',
    accentText: 'text-amber-600 dark:text-amber-400',
  },
  {
    id: 'ohm',
    label: 'Ohmmeter',
    shortLabel: 'Ohm',
    channelCode: 'DMM · RES',
    rack: 'meter',
    subtitle: 'Ukur resistor SMD 0 Ω – 2.1 MΩ',
    icon: SlidersHorizontal,
    command: 'SET_PROBE_OHM',
    accentText: 'text-cyan-600 dark:text-cyan-400',
  },
  {
    id: 'temp',
    label: 'NTC Temp',
    shortLabel: 'Suhu',
    channelCode: 'NTC · 10K',
    rack: 'meter',
    subtitle: 'Probe suhu permukaan IC & board (-40–500°C)',
    icon: Thermometer,
    command: 'SET_PROBE_TEMP',
    accentText: 'text-orange-600 dark:text-orange-400',
  },
  {
    id: 'osc',
    label: 'Oscilloscope',
    shortLabel: 'OSC',
    channelCode: 'DSO · CH3',
    rack: 'meter',
    subtitle: 'Sinyal & ripple tegangan INA3221 CH3',
    icon: Waves,
    command: 'OSC_ON',
    accentText: 'text-cyan-600 dark:text-cyan-400',
  },
  {
    id: 'solder',
    label: 'Solder C210',
    shortLabel: 'Solder',
    channelCode: 'PID · 12V',
    rack: 'rework',
    subtitle: 'Kontrol suhu mikro-solder, boost & standby',
    icon: Flame,
    command: 'SET_MODE_SOLDER',
    accentText: 'text-orange-600 dark:text-orange-400',
  },
  {
    id: 'rffe',
    label: 'RFFE Scanner',
    shortLabel: 'RFFE',
    channelCode: 'MIPI · 0x1-F',
    rack: 'rework',
    subtitle: 'Pindai IC sinyal RF & baseband iPhone',
    icon: Radar,
    command: 'SET_MODE_RFFE',
    accentText: 'text-blue-600 dark:text-blue-400',
  },
  {
    id: 'uart',
    label: 'UART2 Log',
    shortLabel: 'UART2',
    channelCode: 'TX/RX · LOG',
    rack: 'rework',
    subtitle: 'Boot log serial Qualcomm & MediaTek',
    icon: Terminal,
    command: 'UART2_ON',
    accentText: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    id: 'speaker',
    label: 'Speaker Tester',
    shortLabel: 'Speaker',
    channelCode: 'AF · TONE',
    rack: 'rework',
    subtitle: 'Generator nada uji buzzer & earpiece HP',
    icon: Volume2,
    command: 'SET_MODE_SPK_TESTER',
    accentText: 'text-blue-600 dark:text-blue-400',
  },
  {
    id: 'setting',
    label: 'Pengaturan Alat',
    shortLabel: 'Setting',
    channelCode: 'SYS · NVS',
    rack: 'rework',
    subtitle: 'Sensor I2C, Fan, Audio, WiFi & Kalibrasi',
    icon: Settings,
    command: 'GET_ALL_SETTINGS',
    accentText: 'text-zinc-600 dark:text-zinc-400',
  },
];

const BENCH_RACKS = [
  {
    id: 'power' as const,
    title: '01. Daya, Pengisian & Injeksi Short',
    gridClass: 'grid-cols-1 sm:grid-cols-3',
  },
  {
    id: 'meter' as const,
    title: '02. Multimeter Probe & Oscilloscope',
    gridClass: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5',
  },
  {
    id: 'rework' as const,
    title: '03. Rework C210, Bus RF/UART & Sistem',
    gridClass: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5',
  },
];

function getMenuLiveMeta(id: Exclude<WaveMenuId, 'beranda'>, s: WaveTelemetryState): string {
  switch (id) {
    case 'usb':
      return `${s.usb.volt.toFixed(2)}V · ${s.usb.curr.toFixed(3)}A`;
    case 'psu':
      return s.psu.ocpTripped
        ? 'OCP TRIPPED'
        : `${s.psu.volt.toFixed(2)}V · ${s.psu.curr.toFixed(3)}A`;
    case 'mbr':
      return s.psu.pwmEnabled
        ? `Pulse ${s.psu.pwmDur}ms`
        : s.psu.mbrOutput
          ? `Inject ${s.psu.curr.toFixed(2)}A`
          : `Set ${s.psu.setVolt.toFixed(1)}V`;
    case 'volt':
      return s.probe.voltDisplay;
    case 'diode':
      return s.probe.diodeState === 'SHORT' ? 'SHORT 0mV' : s.probe.diodeDisplay;
    case 'ohm':
      return s.probe.ohmDisplay;
    case 'temp':
      return s.probe.tempDisplay;
    case 'osc':
      return s.osc.running ? `${s.osc.lastVolt.toFixed(2)}V Live` : 'CH3 Standby';
    case 'solder':
      return `${s.solder.tempC}°C / ${s.solder.setTempC}°C`;
    case 'rffe': {
      const alive = s.rffe.results.filter((r) => r.alive).length;
      return s.rffe.lastScanAt ? `${alive}/15 IC Alive` : 'USID 0x1–0xF';
    }
    case 'uart':
      return s.uart.enabled ? `${s.uart.baud} bps` : '115200 / 921600';
    case 'speaker':
      return '440Hz – 3kHz';
    case 'setting':
      return s.fwVersion !== '-' ? `FW ${s.fwVersion}` : 'WaveID V3';
  }
}

export function HpAnalyzerBeranda({
  state,
  serialSupported,
  connectionError,
  isConnecting,
  onConnect,
  onDisconnect,
  onSelectMenu,
  onBackHome,
}: HpAnalyzerBerandaProps) {
  const psuBootStatus = classifyBootCurrent(state.psu.curr, state.psu.ocpTripped);

  return (
    <div className="space-y-7">
      {/* Compact Header & Hardware USB Controls */}
      <div className="flex flex-col gap-3 border-b border-zinc-200 pb-4 sm:flex-row sm:items-end sm:justify-between dark:border-zinc-800">
        <div>
          <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1 font-medium transition-colors hover:text-blue-600 dark:hover:text-blue-400"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Beranda</span>
            </button>
            <span aria-hidden="true">/</span>
            <span>Meja Kerja Teknisi HP · WaveID / R-Phone V3</span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl dark:text-zinc-50">
            Konsol Analisa &amp; Diagnosa HP
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {state.connected ? (
            <>
              <span className="inline-flex items-center gap-2 font-mono text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <CircuitBoard className="h-4 w-4" aria-hidden="true" />
                <span>
                  {state.portLabel}
                  {state.fwVersion !== '-' ? ` · FW ${state.fwVersion}` : ''}
                </span>
              </span>
              <button
                type="button"
                onClick={onDisconnect}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:border-red-500 hover:text-red-600 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-200 dark:hover:text-red-400"
              >
                <Plug className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Putuskan USB</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onConnect}
              disabled={isConnecting || !serialSupported}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
            >
              <PlugZap className="h-4 w-4" aria-hidden="true" />
              <span>
                {!serialSupported
                  ? 'Gunakan Chrome / Edge Desktop'
                  : isConnecting
                    ? 'Menghubungkan ESP32...'
                    : 'Hubungkan ESP32 USB'}
              </span>
            </button>
          )}
        </div>
      </div>

      {connectionError && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {connectionError}
        </p>
      )}

      {/* Recessed Obsidian Bench Instrument LCD Display Panel */}
      <div className="overflow-hidden rounded-xl border border-zinc-800 bg-[#07090E] text-zinc-100">
        <div className="grid grid-cols-1 divide-y divide-zinc-800/90 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
          {/* CH1 USB */}
          <button
            type="button"
            onClick={() => onSelectMenu('usb')}
            className="flex flex-col justify-between p-4 text-left transition-colors hover:bg-zinc-900/70"
          >
            <div className="flex items-center justify-between font-mono text-[11px] text-zinc-400">
              <span>CH1 · USB VBUS</span>
              <span className="text-cyan-400">{state.usb.charge}</span>
            </div>
            <div className="mt-2 flex items-baseline gap-3 font-mono tabular-nums">
              <span className="text-2xl font-bold text-cyan-400">
                {state.usb.volt.toFixed(2)}
                <span className="ml-0.5 text-xs font-normal text-cyan-400/70">V</span>
              </span>
              <span className="text-xl font-semibold text-amber-400">
                {state.usb.curr.toFixed(3)}
                <span className="ml-0.5 text-xs font-normal text-amber-400/70">A</span>
              </span>
            </div>
            <p className="mt-2 font-mono text-[11px] text-zinc-500 tabular-nums">
              D+ {state.usb.dp.toFixed(2)}V · D- {state.usb.dm.toFixed(2)}V · {state.usb.mah.toFixed(0)} mAh
            </p>
          </button>

          {/* CH2 DC PSU */}
          <button
            type="button"
            onClick={() => onSelectMenu('psu')}
            className="flex flex-col justify-between p-4 text-left transition-colors hover:bg-zinc-900/70"
          >
            <div className="flex items-center justify-between font-mono text-[11px] text-zinc-400">
              <span>CH2 · DC PSU</span>
              <span
                className={
                  state.psu.ocpTripped
                    ? 'font-semibold text-red-400'
                    : state.psu.psuOutput
                      ? 'font-semibold text-emerald-400'
                      : 'text-zinc-500'
                }
              >
                {state.psu.ocpTripped ? 'OCP TRIP' : state.psu.psuOutput ? 'OUT ON' : 'OUT OFF'}
              </span>
            </div>
            <div className="mt-2 flex items-baseline gap-3 font-mono tabular-nums">
              <span className="text-2xl font-bold text-zinc-100">
                {state.psu.volt.toFixed(2)}
                <span className="ml-0.5 text-xs font-normal text-zinc-400">V</span>
              </span>
              <span className="text-xl font-semibold text-amber-400">
                {state.psu.curr.toFixed(3)}
                <span className="ml-0.5 text-xs font-normal text-amber-400/70">A</span>
              </span>
            </div>
            <p className="mt-2 truncate font-mono text-[11px] text-zinc-500">
              {psuBootStatus.label}
            </p>
          </button>

          {/* CH3 PROBE DMM */}
          <button
            type="button"
            onClick={() =>
              onSelectMenu(
                state.probe.activeMode === 'VOLT'
                  ? 'volt'
                  : state.probe.activeMode === 'DIODE'
                    ? 'diode'
                    : state.probe.activeMode === 'OHM'
                      ? 'ohm'
                      : 'temp'
              )
            }
            className="flex flex-col justify-between p-4 text-left transition-colors hover:bg-zinc-900/70"
          >
            <div className="flex items-center justify-between font-mono text-[11px] text-zinc-400">
              <span>DMM · PROBE</span>
              <span className="text-emerald-400">{state.probe.activeMode}</span>
            </div>
            <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-emerald-400">
              {state.probe.activeMode === 'VOLT'
                ? state.probe.voltDisplay
                : state.probe.activeMode === 'DIODE'
                  ? state.probe.diodeState === 'SHORT'
                    ? 'SHORT 0mV'
                    : state.probe.diodeDisplay
                  : state.probe.activeMode === 'OHM'
                    ? state.probe.ohmDisplay
                    : state.probe.tempDisplay}
            </div>
            <p className="mt-2 font-mono text-[11px] text-zinc-500">
              Volt · Diode · Ohm · NTC 10K
            </p>
          </button>

          {/* CH4 SOLDER C210 */}
          <button
            type="button"
            onClick={() => onSelectMenu('solder')}
            className="flex flex-col justify-between p-4 text-left transition-colors hover:bg-zinc-900/70"
          >
            <div className="flex items-center justify-between font-mono text-[11px] text-zinc-400">
              <span>REWORK · {state.solder.tipName}</span>
              <span className="text-orange-400">{state.solder.state}</span>
            </div>
            <div className="mt-2 flex items-baseline gap-3 font-mono tabular-nums">
              <span className="text-2xl font-bold text-orange-400">{state.solder.tempC}°C</span>
              <span className="text-xs text-zinc-400">SET {state.solder.setTempC}°C</span>
            </div>
            <div className="mt-2 flex items-center gap-2 font-mono text-[11px] text-zinc-500">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full bg-orange-500"
                  style={{ width: `${Math.min(100, Math.max(0, state.solder.powerPct))}%` }}
                />
              </div>
              <span className="tabular-nums">PWM {state.solder.powerPct}%</span>
            </div>
          </button>
        </div>

        {/* Hardware Bus Handshake Strip (quiet text, zero decorative dots) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/90 bg-[#0B0E17] px-4 py-2 font-mono text-[11px] text-zinc-400">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>
              INA3221:{' '}
              <strong
                className={
                  state.sensors.ina3221 === true
                    ? 'text-emerald-400'
                    : state.sensors.ina3221 === false
                      ? 'text-red-400'
                      : 'text-zinc-500'
                }
              >
                {state.sensors.ina3221 === true
                  ? 'OK'
                  : state.sensors.ina3221 === false
                    ? 'ERR'
                    : '--'}
              </strong>
            </span>
            <span>
              ADS1115:{' '}
              <strong
                className={
                  state.sensors.ads1115 === true
                    ? 'text-emerald-400'
                    : state.sensors.ads1115 === false
                      ? 'text-red-400'
                      : 'text-zinc-500'
                }
              >
                {state.sensors.ads1115 === true
                  ? 'OK'
                  : state.sensors.ads1115 === false
                    ? 'ERR'
                    : '--'}
              </strong>
            </span>
            <span>
              PCF8574:{' '}
              <strong
                className={
                  state.sensors.pcf8574 === true
                    ? 'text-emerald-400'
                    : state.sensors.pcf8574 === false
                      ? 'text-red-400'
                      : 'text-zinc-500'
                }
              >
                {state.sensors.pcf8574 === true
                  ? 'OK'
                  : state.sensors.pcf8574 === false
                    ? 'ERR'
                    : '--'}
              </strong>
            </span>
          </div>
          <span className="text-zinc-500">
            {state.connected
              ? `115200 bps · FW ${state.fwVersion}`
              : 'Mode Stand-by · Klik menu instrumen di bawah'}
          </span>
        </div>
      </div>

      {/* 3 Grouped Hardware Bench Racks (13 Menus Total) */}
      <div className="space-y-6">
        {BENCH_RACKS.map((rack) => {
          const items = WAVE_MENUS.filter((m) => m.rack === rack.id);
          return (
            <section key={rack.id} className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                {rack.title}
              </h2>

              <div className={`grid gap-3 ${rack.gridClass}`}>
                {items.map((menu) => {
                  const Icon = menu.icon;
                  return (
                    <button
                      key={menu.id}
                      type="button"
                      onClick={() => onSelectMenu(menu.id)}
                      className="group flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-4 text-left transition-all hover:border-blue-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-zinc-800 dark:bg-[#111114] dark:hover:border-blue-400"
                    >
                      <div className="flex w-full items-start justify-between gap-2">
                        <span
                          className={`flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 bg-[#FAFAFA] transition-colors group-hover:border-blue-600/30 group-hover:bg-blue-600/10 dark:border-zinc-800 dark:bg-[#09090B] ${menu.accentText}`}
                        >
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <span className="font-mono text-[10px] font-medium text-zinc-400 dark:text-zinc-500">
                          {menu.channelCode}
                        </span>
                      </div>

                      <div className="mt-3.5">
                        <p className="font-display text-sm font-semibold text-zinc-950 transition-colors group-hover:text-blue-600 dark:text-zinc-50 dark:group-hover:text-blue-400">
                          {menu.label}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                          {menu.subtitle}
                        </p>
                      </div>

                      <div className="mt-3 border-t border-zinc-100 pt-2.5 font-mono text-xs font-semibold text-zinc-800 tabular-nums dark:border-zinc-800/80 dark:text-zinc-200">
                        {getMenuLiveMeta(menu.id, state)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
