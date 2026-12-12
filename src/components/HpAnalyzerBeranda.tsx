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
  subtitle: string;
  icon: typeof Usb;
  command: string;
}

export const WAVE_MENUS: WaveMenuDefinition[] = [
  {
    id: 'usb',
    label: 'USB Doctor',
    shortLabel: 'USB',
    subtitle: 'Monitor VBUS, arus, D+/D-, QC/PD & mAh',
    icon: Usb,
    command: 'SET_MODE_USB',
  },
  {
    id: 'psu',
    label: 'PSU Monitor',
    shortLabel: 'PSU',
    subtitle: 'Power supply 1.25–30V, OCP & rekam arus',
    icon: Gauge,
    command: 'SET_MODE_PSU',
  },
  {
    id: 'mbr',
    label: 'MBR Inject',
    shortLabel: 'MBR',
    subtitle: 'Short killer DC kontinu & denyut PWM',
    icon: Zap,
    command: 'OCP_OFF',
  },
  {
    id: 'volt',
    label: 'Voltmeter',
    shortLabel: 'Volt',
    subtitle: 'Ukur tegangan DC jalur PCB presisi',
    icon: Activity,
    command: 'SET_PROBE_VOLT',
  },
  {
    id: 'diode',
    label: 'Diode & Beep',
    shortLabel: 'Diode',
    subtitle: 'Nilai dioda, continuity short & ohm',
    icon: Radio,
    command: 'SET_PROBE_DIODE',
  },
  {
    id: 'ohm',
    label: 'Ohmmeter',
    shortLabel: 'Ohm',
    subtitle: 'Ukur resistor SMD 0 Ω – 2.1 MΩ',
    icon: SlidersHorizontal,
    command: 'SET_PROBE_OHM',
  },
  {
    id: 'temp',
    label: 'NTC Temp',
    shortLabel: 'Suhu',
    subtitle: 'Sensor suhu probe NTC 10K (-40–500°C)',
    icon: Thermometer,
    command: 'SET_PROBE_TEMP',
  },
  {
    id: 'osc',
    label: 'Oscilloscope',
    shortLabel: 'OSC',
    subtitle: 'Grafik gelombang live INA3221 CH3',
    icon: Waves,
    command: 'OSC_ON',
  },
  {
    id: 'solder',
    label: 'Solder C210',
    shortLabel: 'Solder',
    subtitle: 'Kontrol suhu PID, boost & standby C210',
    icon: Flame,
    command: 'SET_MODE_SOLDER',
  },
  {
    id: 'rffe',
    label: 'RFFE Scanner',
    shortLabel: 'RFFE',
    subtitle: 'Scan bus MIPI RFFE 0x0–0xF iPhone RF',
    icon: Radar,
    command: 'SET_MODE_RFFE',
  },
  {
    id: 'uart',
    label: 'UART2 Log',
    shortLabel: 'UART2',
    subtitle: 'Log boot serial Qualcomm & MediaTek',
    icon: Terminal,
    command: 'UART2_ON',
  },
  {
    id: 'speaker',
    label: 'Speaker Tester',
    shortLabel: 'Speaker',
    subtitle: 'Uji sweep, 1kHz, buzzer & earpiece HP',
    icon: Volume2,
    command: 'SET_MODE_SPK_TESTER',
  },
  {
    id: 'setting',
    label: 'Pengaturan Alat',
    shortLabel: 'Setting',
    subtitle: 'Audio, Fan, LED, WiFi NTP & Kalibrasi',
    icon: Settings,
    command: 'GET_ALL_SETTINGS',
  },
];

function getMenuLiveMeta(id: Exclude<WaveMenuId, 'beranda'>, s: WaveTelemetryState): string {
  switch (id) {
    case 'usb':
      return `${s.usb.volt.toFixed(2)}V · ${s.usb.curr.toFixed(2)}A · ${s.usb.charge}`;
    case 'psu':
      return s.psu.ocpTripped
        ? 'OCP TRIPPED'
        : `${s.psu.volt.toFixed(2)}V · OCP ${s.psu.ocpThreshold.toFixed(1)}A`;
    case 'mbr':
      return s.psu.pwmEnabled
        ? `Pulse ${s.psu.pwmDur}ms`
        : s.psu.mbrOutput
          ? `Inject ${s.psu.curr.toFixed(2)}A`
          : `Set ${s.psu.setVolt.toFixed(1)}V`;
    case 'volt':
      return s.probe.voltDisplay;
    case 'diode':
      return s.probe.diodeState === 'SHORT' ? 'SHORT' : s.probe.diodeDisplay;
    case 'ohm':
      return s.probe.ohmDisplay;
    case 'temp':
      return s.probe.tempDisplay;
    case 'osc':
      return s.osc.running ? `Live ${s.osc.lastVolt.toFixed(2)}V` : 'INA3221 CH3';
    case 'solder':
      return `${s.solder.tempC}°C · ${s.solder.state}`;
    case 'rffe': {
      const alive = s.rffe.results.filter((r) => r.alive).length;
      return s.rffe.lastScanAt ? `${alive}/15 IC aktif` : 'USID 0x1–0xF';
    }
    case 'uart':
      return s.uart.enabled ? `${s.uart.baud} bps` : '115200 / 921600';
    case 'speaker':
      return 'Sweep · 1kHz';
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
  return (
    <div className="space-y-8">
      {/* Header & Web Serial Connection Controls */}
      <div className="flex flex-col gap-4 border-b border-zinc-200 pb-5 sm:flex-row sm:items-end sm:justify-between dark:border-zinc-800">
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
            <span>Analisa HP · WaveID / R-Phone V3</span>
          </div>
          <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl dark:text-zinc-50">
            Analisa HP Workstation
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {state.connected ? (
            <>
              <span className="inline-flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <CircuitBoard className="h-4 w-4" aria-hidden="true" />
                <span className="font-mono">
                  {state.portLabel}
                  {state.fwVersion !== '-' ? ` · FW ${state.fwVersion}` : ''}
                </span>
              </span>
              <button
                type="button"
                onClick={onDisconnect}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:border-red-400 hover:text-red-600 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-200 dark:hover:text-red-400"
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

      {/* Quiet Live Telemetry Strip */}
      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">USB Doctor</p>
          <p className="mt-1 font-display text-2xl font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
            {state.usb.volt.toFixed(2)}V{' '}
            <span className="font-mono text-sm font-medium text-zinc-500 dark:text-zinc-400">
              {state.usb.curr.toFixed(2)}A
            </span>
          </p>
        </div>
        <div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">PSU Output</p>
          <p className="mt-1 font-display text-2xl font-bold text-blue-600 tabular-nums dark:text-blue-400">
            {state.psu.volt.toFixed(2)}V{' '}
            <span className="font-mono text-sm font-medium text-zinc-500 dark:text-zinc-400">
              {state.psu.curr.toFixed(2)}A
            </span>
          </p>
        </div>
        <div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Probe Aktif</p>
          <p className="mt-1 font-display text-2xl font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
            {state.probe.activeMode === 'VOLT'
              ? state.probe.voltDisplay
              : state.probe.activeMode === 'DIODE'
                ? state.probe.diodeDisplay
                : state.probe.activeMode === 'OHM'
                  ? state.probe.ohmDisplay
                  : state.probe.tempDisplay}
          </p>
        </div>
        <div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Solder C210</p>
          <p className="mt-1 font-display text-2xl font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
            {state.solder.tempC}°C{' '}
            <span className="font-mono text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {state.solder.state}
            </span>
          </p>
        </div>
      </div>

      {/* All Firmware Menus — Clean Icon Card Grid */}
      <div>
        <h2 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
          Menu Instrumen &amp; Diagnosa HP
        </h2>

        <div className="mt-4 grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {WAVE_MENUS.map((menu) => {
            const Icon = menu.icon;
            return (
              <button
                key={menu.id}
                type="button"
                onClick={() => onSelectMenu(menu.id)}
                className="group flex flex-col items-center rounded-2xl border border-zinc-200 bg-white px-4 py-6 text-center transition-all hover:border-blue-600 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-zinc-800 dark:bg-[#111114] dark:hover:border-blue-400"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-zinc-200 bg-[#FAFAFA] text-zinc-900 transition-colors group-hover:border-blue-600/30 group-hover:bg-blue-600/10 group-hover:text-blue-600 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100 dark:group-hover:border-blue-400/30 dark:group-hover:bg-blue-500/15 dark:group-hover:text-blue-400">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>

                <span className="mt-3.5 font-display text-sm font-semibold text-zinc-950 transition-colors group-hover:text-blue-600 dark:text-zinc-50 dark:group-hover:text-blue-400">
                  {menu.label}
                </span>

                <span className="mt-1 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                  {menu.subtitle}
                </span>

                <span className="mt-2.5 font-mono text-[11px] font-medium text-zinc-600 tabular-nums dark:text-zinc-400">
                  {getMenuLiveMeta(menu.id, state)}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
