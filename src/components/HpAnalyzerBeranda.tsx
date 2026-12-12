import {
  Activity,
  ArrowLeft,
  CircuitBoard,
  Columns2,
  Flame,
  Gauge,
  Plug,
  PlugZap,
  Settings,
  Usb,
  Volume2,
  Waves,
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
  id: Exclude<WaveMenuId, 'beranda' | 'split'>;
  label: string;
  shortLabel: string;
  channelCode: string;
  subtitle: string;
  icon: typeof Usb;
  command: string;
  accentText: string;
}

export const WAVE_MENUS: WaveMenuDefinition[] = [
  {
    id: 'psu-mbr',
    label: 'PSU & MBR',
    shortLabel: 'PSU/MBR',
    channelCode: 'CH2 · DC/SHORT',
    subtitle: 'Panel Bench PSU 1.25–30V, kurva arus boot, OCP & MBR',
    icon: Gauge,
    command: 'SET_MODE_PSU',
    accentText: 'text-amber-600 dark:text-amber-400',
  },
  {
    id: 'multimeter',
    label: 'Multimeter Probe',
    shortLabel: 'Multitester',
    channelCode: 'DMM · V/D/Ω/°C',
    subtitle: 'Selektor putar Volt/Dioda/Ohm/Suhu, suara & pin FPC',
    icon: Activity,
    command: 'SET_PROBE_VOLT',
    accentText: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    id: 'usb',
    label: 'USB Doctor',
    shortLabel: 'USB',
    channelCode: 'CH1 · VBUS',
    subtitle: 'VBUS, kurva arus cas, D+/D-, QC/PD & mAh',
    icon: Usb,
    command: 'SET_MODE_USB',
    accentText: 'text-cyan-600 dark:text-cyan-400',
  },
  {
    id: 'signal-bus',
    label: 'OSC, RFFE & UART',
    shortLabel: 'OSC/RF/UART',
    channelCode: 'DSO · RF · TX',
    subtitle: 'Oscilloscope CH3, MIPI RFFE Scanner & UART2 Boot Log',
    icon: Waves,
    command: 'OSC_ON',
    accentText: 'text-cyan-600 dark:text-cyan-400',
  },
  {
    id: 'solder',
    label: 'Solder C210',
    shortLabel: 'Solder',
    channelCode: 'PID · 12V',
    subtitle: 'Kontrol suhu C210, memori CH1–CH3 & boost',
    icon: Flame,
    command: 'SET_MODE_SOLDER',
    accentText: 'text-orange-600 dark:text-orange-400',
  },
  {
    id: 'speaker',
    label: 'Speaker Tester',
    shortLabel: 'Speaker',
    channelCode: 'AF · TONE',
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
    subtitle: 'Sensor I2C, Fan, Audio, WiFi & Kalibrasi',
    icon: Settings,
    command: 'GET_ALL_SETTINGS',
    accentText: 'text-zinc-600 dark:text-zinc-400',
  },
];

function getMenuLiveMeta(id: Exclude<WaveMenuId, 'beranda' | 'split'>, s: WaveTelemetryState): string {
  switch (id) {
    case 'usb':
      return `${s.usb.volt.toFixed(2)}V · ${s.usb.curr.toFixed(3)}A · ${s.usb.charge}`;
    case 'psu-mbr':
      if (s.psu.ocpTripped) return 'OCP TRIPPED';
      return s.psu.ocpEnabled
        ? `PSU ${s.psu.volt.toFixed(2)}V · ${s.psu.curr.toFixed(3)}A`
        : `MBR ${s.psu.setVolt.toFixed(1)}V · ${s.psu.pwmEnabled ? `Pulse ${s.psu.pwmDur}ms` : 'DC'}`;
    case 'multimeter':
      if (s.probe.activeMode === 'VOLT') return `VOLT · ${s.probe.voltDisplay}`;
      if (s.probe.activeMode === 'DIODE')
        return `DIODE · ${s.probe.diodeState === 'SHORT' ? 'SHORT' : s.probe.diodeDisplay}`;
      if (s.probe.activeMode === 'OHM') return `OHM · ${s.probe.ohmDisplay}`;
      return `SUHU · ${s.probe.tempDisplay}`;
    case 'signal-bus': {
      const alive = s.rffe.results.filter((r) => r.alive).length;
      if (s.osc.running) return `OSC ${s.osc.lastVolt.toFixed(2)}V · RF ${alive}/15`;
      if (s.uart.enabled) return `UART ${s.uart.baud} · RF ${alive}/15`;
      return `DSO CH3 · RFFE ${alive}/15 · UART2`;
    }
    case 'solder':
      return `${s.solder.tempC}°C / ${s.solder.setTempC}°C · ${s.solder.state}`;
    case 'speaker':
      return '250 Hz – 3 kHz';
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
    <div className="space-y-3.5">
      {/* Compact Header & Hardware USB Controls */}
      <div className="flex flex-col gap-2.5 border-b border-zinc-200 pb-3 sm:flex-row sm:items-end sm:justify-between dark:border-zinc-800">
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
          <h1 className="mt-0.5 font-display text-xl font-bold tracking-tight text-zinc-950 sm:text-2xl dark:text-zinc-50">
            Workstation Analisa HP
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onSelectMenu('split')}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-blue-600/40 bg-blue-600/10 px-3.5 py-2 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-600 hover:text-white dark:border-blue-400/40 dark:text-blue-300 dark:hover:bg-blue-600 dark:hover:text-white"
          >
            <Columns2 className="h-4 w-4" aria-hidden="true" />
            <span>Mode Split PSU + Multitester</span>
          </button>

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

      {/* High-Contrast Obsidian Live 4-Channel Bench Telemetry Console */}
      <div className="overflow-hidden rounded-xl border border-zinc-800 bg-[#070A10] text-zinc-100">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-[#0D121D] px-3.5 py-2 font-mono text-[11px]">
          <span className="font-semibold text-zinc-200">
            MONITOR MEJA KERJA · PANEL DEPAN CEPAT
          </span>
          <span className="text-zinc-400">
            INA3221: {state.sensors.ina3221 === true ? 'OK' : '--'} · ADS1115:{' '}
            {state.sensors.ads1115 === true ? 'OK' : '--'} · PCF8574:{' '}
            {state.sensors.pcf8574 === true ? 'OK' : '--'}
          </span>
        </div>

        <div className="grid grid-cols-1 divide-y divide-zinc-800/90 sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          <button
            type="button"
            onClick={() => onSelectMenu('psu-mbr')}
            className="p-3 text-left transition-colors hover:bg-zinc-900/70"
          >
            <div className="flex items-center justify-between font-mono text-[10px] text-zinc-400">
              <span>CH2 · {state.psu.ocpEnabled ? 'BENCH PSU' : 'MBR SHORT'}</span>
              <span className={state.psu.ocpTripped ? 'text-red-400' : 'text-emerald-400'}>
                {state.psu.ocpTripped
                  ? 'OCP TRIP'
                  : state.psu.psuOutput || state.psu.mbrOutput
                    ? 'OUT ON'
                    : 'OFF'}
              </span>
            </div>
            <p className="mt-1 font-mono text-xl font-bold text-cyan-400 tabular-nums">
              {state.psu.volt.toFixed(2)}V{' '}
              <span className="text-amber-400">{state.psu.curr.toFixed(3)}A</span>
            </p>
            <p className="mt-0.5 truncate font-mono text-[11px] text-zinc-400">
              {Math.round(state.psu.curr * 1000)} mA · {psuBootStatus.label}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onSelectMenu('multimeter')}
            className="p-3 text-left transition-colors hover:bg-zinc-900/70"
          >
            <div className="flex items-center justify-between font-mono text-[10px] text-zinc-400">
              <span>DMM · MULTITESTER</span>
              <span className="text-emerald-400">{state.probe.activeMode}</span>
            </div>
            <p className="mt-1 font-mono text-xl font-bold text-emerald-400 tabular-nums">
              {state.probe.activeMode === 'VOLT'
                ? state.probe.voltDisplay
                : state.probe.activeMode === 'DIODE'
                  ? state.probe.diodeState === 'SHORT'
                    ? 'SHORT 0mV'
                    : state.probe.diodeDisplay
                  : state.probe.activeMode === 'OHM'
                    ? state.probe.ohmDisplay
                    : state.probe.tempDisplay}
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-zinc-400">
              Selektor putar · Suara · Pin FPC
            </p>
          </button>

          <button
            type="button"
            onClick={() => onSelectMenu('usb')}
            className="p-3 text-left transition-colors hover:bg-zinc-900/70"
          >
            <div className="flex items-center justify-between font-mono text-[10px] text-zinc-400">
              <span>CH1 · USB DOCTOR</span>
              <span className="text-cyan-400">{state.usb.charge}</span>
            </div>
            <p className="mt-1 font-mono text-xl font-bold text-cyan-400 tabular-nums">
              {state.usb.volt.toFixed(2)}V{' '}
              <span className="text-amber-400">{state.usb.curr.toFixed(3)}A</span>
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-zinc-400">
              D+ {state.usb.dp.toFixed(2)}V · D− {state.usb.dm.toFixed(2)}V
            </p>
          </button>

          <button
            type="button"
            onClick={() => onSelectMenu('solder')}
            className="p-3 text-left transition-colors hover:bg-zinc-900/70"
          >
            <div className="flex items-center justify-between font-mono text-[10px] text-zinc-400">
              <span>REWORK · {state.solder.tipName}</span>
              <span className="text-orange-400">{state.solder.state}</span>
            </div>
            <p className="mt-1 font-mono text-xl font-bold text-orange-400 tabular-nums">
              {state.solder.tempC}°C{' '}
              <span className="text-xs font-normal text-zinc-400">
                / {state.solder.setTempC}°C
              </span>
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-zinc-400">
              PWM Heater {state.solder.powerPct}% · Vin {state.solder.vinV.toFixed(1)}V
            </p>
          </button>
        </div>
      </div>

      {/* Consolidated 7-Menu Instrument Matrix (4 columns = 2 neat rows, fits in 1 glance) */}
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            Pilih Instrumen Teknisi (7 Modul)
          </h2>
          <span className="font-mono text-[11px] text-zinc-500">
            Shortcut bengkel: 1–4 Mode DMM · O Output PSU · B Layar Besar · V Suara
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {WAVE_MENUS.map((menu) => {
            const Icon = menu.icon;
            return (
              <button
                key={menu.id}
                type="button"
                onClick={() => onSelectMenu(menu.id)}
                className="group flex items-start gap-3 rounded-xl border border-zinc-200 bg-white p-3 text-left transition-all hover:border-blue-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-zinc-800 dark:bg-[#111114] dark:hover:border-blue-400"
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-[#FAFAFA] transition-colors group-hover:border-blue-600/30 group-hover:bg-blue-600/10 dark:border-zinc-800 dark:bg-[#09090B] ${menu.accentText}`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <p className="truncate font-display text-sm font-semibold text-zinc-950 transition-colors group-hover:text-blue-600 dark:text-zinc-50 dark:group-hover:text-blue-400">
                      {menu.label}
                    </p>
                    <span className="shrink-0 font-mono text-[9px] text-zinc-400 dark:text-zinc-500">
                      {menu.channelCode}
                    </span>
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
                    {menu.subtitle}
                  </p>
                  <p className="mt-1.5 truncate font-mono text-[11px] font-semibold text-zinc-800 tabular-nums dark:text-zinc-200">
                    {getMenuLiveMeta(menu.id, state)}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
