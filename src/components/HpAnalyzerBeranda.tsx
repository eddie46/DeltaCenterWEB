import {
  Activity,
  ArrowLeft,
  CircuitBoard,
  Flame,
  Gauge,
  Plug,
  PlugZap,
  Radar,
  Settings,
  Terminal,
  Usb,
  Volume2,
  Waves,
} from 'lucide-react';
import type { WaveMenuId, WaveTelemetryState } from '../lib/waveIdSerial';
import { classifyBootCurrent } from './HpBenchCharts';
import { WaveIdBench3D } from './WaveIdBench3D';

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
    subtitle: 'VBUS, kurva arus, D+/D-, QC/PD & mAh',
    icon: Usb,
    command: 'SET_MODE_USB',
    accentText: 'text-cyan-600 dark:text-cyan-400',
  },
  {
    id: 'psu-mbr',
    label: 'PSU & MBR',
    shortLabel: 'PSU/MBR',
    channelCode: 'CH2 · DC/SHORT',
    subtitle: 'Power supply 1.25–30V, OCP & MBR short killer',
    icon: Gauge,
    command: 'SET_MODE_PSU',
    accentText: 'text-amber-600 dark:text-amber-400',
  },
  {
    id: 'multimeter',
    label: 'Multimeter Probe',
    shortLabel: 'Probe DMM',
    channelCode: 'DMM · V/D/Ω/°C',
    subtitle: 'Voltmeter, Diode & Beep, Ohm SMD & NTC Suhu',
    icon: Activity,
    command: 'SET_PROBE_VOLT',
    accentText: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    id: 'osc',
    label: 'Oscilloscope',
    shortLabel: 'OSC',
    channelCode: 'DSO · CH3',
    subtitle: 'Grafik sinyal & ripple INA3221 CH3',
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
    id: 'rffe',
    label: 'RFFE Scanner',
    shortLabel: 'RFFE',
    channelCode: 'MIPI · 0x1-F',
    subtitle: 'Pindai bus IC sinyal RF & baseband iPhone',
    icon: Radar,
    command: 'SET_MODE_RFFE',
    accentText: 'text-blue-600 dark:text-blue-400',
  },
  {
    id: 'uart',
    label: 'UART2 Log',
    shortLabel: 'UART2',
    channelCode: 'TX/RX · LOG',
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

function getMenuLiveMeta(id: Exclude<WaveMenuId, 'beranda'>, s: WaveTelemetryState): string {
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
    case 'osc':
      return s.osc.running ? `${s.osc.lastVolt.toFixed(2)}V Live` : 'INA3221 CH3';
    case 'solder':
      return `${s.solder.tempC}°C / ${s.solder.setTempC}°C · ${s.solder.state}`;
    case 'rffe': {
      const alive = s.rffe.results.filter((r) => r.alive).length;
      return s.rffe.lastScanAt ? `${alive}/15 IC Alive` : 'USID 0x1–0xF';
    }
    case 'uart':
      return s.uart.enabled ? `${s.uart.baud} bps` : '115200 / 921600';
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
    <div className="space-y-6">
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
            Workstation Analisa HP 3D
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

      {/* Interactive 3D Hardware Model of WaveID / R-Phone V3 Workstation */}
      <WaveIdBench3D state={state} activeMenu="beranda" onSelectMenu={onSelectMenu} />

      {/* Compact Live 4-Channel Bench Telemetry Strip */}
      <div className="overflow-hidden rounded-xl border border-zinc-800 bg-[#07090E] text-zinc-100">
        <div className="grid grid-cols-2 divide-y divide-zinc-800/90 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          <button
            type="button"
            onClick={() => onSelectMenu('usb')}
            className="p-3.5 text-left transition-colors hover:bg-zinc-900/70"
          >
            <div className="flex items-center justify-between font-mono text-[10px] text-zinc-400">
              <span>CH1 · USB VBUS</span>
              <span className="text-cyan-400">{state.usb.charge}</span>
            </div>
            <p className="mt-1 font-mono text-lg font-bold text-cyan-400 tabular-nums">
              {state.usb.volt.toFixed(2)}V{' '}
              <span className="text-amber-400">{state.usb.curr.toFixed(3)}A</span>
            </p>
          </button>

          <button
            type="button"
            onClick={() => onSelectMenu('psu-mbr')}
            className="p-3.5 text-left transition-colors hover:bg-zinc-900/70"
          >
            <div className="flex items-center justify-between font-mono text-[10px] text-zinc-400">
              <span>CH2 · {state.psu.ocpEnabled ? 'DC PSU' : 'MBR INJECT'}</span>
              <span className={state.psu.ocpTripped ? 'text-red-400' : 'text-emerald-400'}>
                {state.psu.ocpTripped
                  ? 'OCP TRIP'
                  : state.psu.psuOutput || state.psu.mbrOutput
                    ? 'OUT ON'
                    : 'OFF'}
              </span>
            </div>
            <p className="mt-1 font-mono text-lg font-bold text-zinc-100 tabular-nums">
              {state.psu.volt.toFixed(2)}V{' '}
              <span className="text-amber-400">{state.psu.curr.toFixed(3)}A</span>
            </p>
            <p className="truncate font-mono text-[10px] text-zinc-500">{psuBootStatus.label}</p>
          </button>

          <button
            type="button"
            onClick={() => onSelectMenu('multimeter')}
            className="p-3.5 text-left transition-colors hover:bg-zinc-900/70"
          >
            <div className="flex items-center justify-between font-mono text-[10px] text-zinc-400">
              <span>DMM · PROBE</span>
              <span className="text-emerald-400">{state.probe.activeMode}</span>
            </div>
            <p className="mt-1 font-mono text-lg font-bold text-emerald-400 tabular-nums">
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
          </button>

          <button
            type="button"
            onClick={() => onSelectMenu('solder')}
            className="p-3.5 text-left transition-colors hover:bg-zinc-900/70"
          >
            <div className="flex items-center justify-between font-mono text-[10px] text-zinc-400">
              <span>REWORK · {state.solder.tipName}</span>
              <span className="text-orange-400">{state.solder.state}</span>
            </div>
            <p className="mt-1 font-mono text-lg font-bold text-orange-400 tabular-nums">
              {state.solder.tempC}°C{' '}
              <span className="text-xs font-normal text-zinc-400">
                / {state.solder.setTempC}°C ({state.solder.powerPct}%)
              </span>
            </p>
          </button>
        </div>
      </div>

      {/* Consolidated 9-Menu Instrument Matrix (3x3 Desktop Grid) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            Menu Instrumen WaveID V3 (9 Modul)
          </h2>
          <span className="font-mono text-[11px] text-zinc-500">
            INA3221: {state.sensors.ina3221 === true ? 'OK' : '--'} · ADS1115:{' '}
            {state.sensors.ads1115 === true ? 'OK' : '--'} · PCF8574:{' '}
            {state.sensors.pcf8574 === true ? 'OK' : '--'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {WAVE_MENUS.map((menu) => {
            const Icon = menu.icon;
            return (
              <button
                key={menu.id}
                type="button"
                onClick={() => onSelectMenu(menu.id)}
                className="group flex items-start gap-4 rounded-xl border border-zinc-200 bg-white p-4 text-left transition-all hover:border-blue-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-zinc-800 dark:bg-[#111114] dark:hover:border-blue-400"
              >
                <span
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-[#FAFAFA] transition-colors group-hover:border-blue-600/30 group-hover:bg-blue-600/10 dark:border-zinc-800 dark:bg-[#09090B] ${menu.accentText}`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-display text-sm font-semibold text-zinc-950 transition-colors group-hover:text-blue-600 dark:text-zinc-50 dark:group-hover:text-blue-400">
                      {menu.label}
                    </p>
                    <span className="shrink-0 font-mono text-[10px] text-zinc-400 dark:text-zinc-500">
                      {menu.channelCode}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                    {menu.subtitle}
                  </p>
                  <p className="mt-2 font-mono text-xs font-semibold text-zinc-800 tabular-nums dark:text-zinc-200">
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
