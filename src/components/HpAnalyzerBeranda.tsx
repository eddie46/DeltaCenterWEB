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

function buildMiniOscPath(samples: number[]): string {
  const w = 220;
  const h = 72;
  if (samples.length < 2) {
    const pts: string[] = [];
    for (let i = 0; i <= 48; i++) {
      const x = (i / 48) * w;
      const y = h / 2 - Math.sin((i / 48) * Math.PI * 5) * 18;
      pts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    return pts.join(' ');
  }
  const slice = samples.slice(-60);
  return slice
    .map((v, i) => {
      const x = (i / Math.max(1, slice.length - 1)) * w;
      const norm = Math.min(1, Math.max(0, v / 5.0));
      const y = h - 7 - norm * (h - 14);
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
}

function buildMiniPsuTrace(
  history: WaveTelemetryState['psu']['history'],
  maxScale: number
): string {
  const w = 240;
  const h = 44;
  if (history.length < 2) {
    return `M 0 ${h - 6} L ${w} ${h - 6}`;
  }
  const slice = history.slice(-50);
  return slice
    .map((pt, i) => {
      const x = (i / Math.max(1, slice.length - 1)) * w;
      const norm = Math.min(1, Math.max(0, pt.a / Math.max(0.5, maxScale)));
      const y = h - 6 - norm * (h - 12);
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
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
  const isMbr = !state.psu.ocpEnabled;
  const psuActive = isMbr ? state.psu.mbrOutput : state.psu.psuOutput;
  const psuBootStatus = classifyBootCurrent(state.psu.curr, state.psu.ocpTripped);
  const psuMaxScale = isMbr ? 5.0 : Math.max(2.0, state.psu.ocpThreshold);
  const psuLitSegs = Math.round(Math.min(1, Math.max(0, state.psu.curr / psuMaxScale)) * 16);
  const psuTracePath = buildMiniPsuTrace(state.psu.history, psuMaxScale);

  const dmmMode = state.probe.activeMode;
  const dmmIsShort = dmmMode === 'DIODE' && state.probe.diodeState === 'SHORT';
  const dmmReading =
    dmmMode === 'VOLT'
      ? state.probe.voltDisplay
      : dmmMode === 'DIODE'
        ? dmmIsShort
          ? 'SHORT 0mV'
          : state.probe.diodeDisplay
        : dmmMode === 'OHM'
          ? state.probe.ohmDisplay
          : state.probe.tempDisplay;
  const dmmDialDeg =
    dmmMode === 'VOLT' ? -50 : dmmMode === 'DIODE' ? -18 : dmmMode === 'OHM' ? 18 : 50;

  const rffeAlive = state.rffe.results.filter((r) => r.alive).length;
  const miniOscPath = buildMiniOscPath(state.osc.samples);

  const usbWatt = state.usb.volt * state.usb.curr;
  const dpPct = Math.min(100, Math.max(0, (state.usb.dp / 3.6) * 100));
  const dmPct = Math.min(100, Math.max(0, (state.usb.dm / 3.6) * 100));

  const solderHeatRatio = Math.min(1, Math.max(0, (state.solder.tempC - 60) / 320));
  const solderTipColor =
    solderHeatRatio > 0.7 ? '#fb923c' : solderHeatRatio > 0.35 ? '#f59e0b' : '#94a3b8';
  const solderPwmSegs = Math.round((Math.min(100, Math.max(0, state.solder.powerPct)) / 100) * 12);
  const fanSpinning = state.settings.fanMode !== 'OFF';

  const i2cChips = [
    { name: 'INA3221', ok: state.sensors.ina3221 },
    { name: 'ADS1115', ok: state.sensors.ads1115 },
    { name: 'PCF8574', ok: state.sensors.pcf8574 },
  ];

  return (
    <div className="flex min-h-[calc(100vh-118px)] flex-col gap-3">
      {/* Compact Header & Hardware USB Controls */}
      <div className="flex flex-col gap-2 border-b border-zinc-200 pb-2.5 sm:flex-row sm:items-end sm:justify-between dark:border-zinc-800">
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
            Meja Kerja 2D Analisa HP
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectMenu('split')}
            className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-blue-600/40 bg-blue-600/10 px-3 py-1.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-600 hover:text-white dark:border-blue-400/40 dark:text-blue-300 dark:hover:bg-blue-600 dark:hover:text-white"
          >
            <Columns2 className="h-4 w-4" aria-hidden="true" />
            <span>Mode Split PSU + Multitester</span>
          </button>

          {state.connected ? (
            <>
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <CircuitBoard className="h-4 w-4" aria-hidden="true" />
                <span>
                  {state.portLabel}
                  {state.fwVersion !== '-' ? ` · FW ${state.fwVersion}` : ''}
                </span>
              </span>
              <button
                type="button"
                onClick={onDisconnect}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 transition-colors hover:border-red-500 hover:text-red-600 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-200 dark:hover:text-red-400"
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
              className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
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
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {connectionError}
        </p>
      )}

      {/* ===================================================================== */}
      {/* FULL-VIEWPORT 2D ESD WORKBENCH SURFACE (FILLS SCREEN WITH ZERO VOID)  */}
      {/* ===================================================================== */}
      <div className="flex flex-1 flex-col overflow-hidden rounded-2xl border-2 border-zinc-700 bg-gradient-to-b from-[#171E2B] via-[#111620] to-[#0B0F17] text-zinc-100 shadow-lg">
        {/* Top ESD Bench Mat Rail */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-[#0D121B] px-4 py-2 font-mono text-[11px]">
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-3.5 w-3.5 items-center justify-center rounded-full border border-amber-400/70 bg-zinc-900"
              aria-hidden="true"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            </span>
            <span className="font-bold tracking-wider text-zinc-200">
              ESD WORKBENCH 2D · KLIK ALAT UNTUK MEMBUKA PANEL PENUH
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[10px] text-zinc-400">
            <span>
              INA3221:{' '}
              <strong className={state.sensors.ina3221 ? 'text-emerald-400' : 'text-zinc-500'}>
                {state.sensors.ina3221 === true ? 'OK' : '--'}
              </strong>
            </span>
            <span>
              ADS1115:{' '}
              <strong className={state.sensors.ads1115 ? 'text-emerald-400' : 'text-zinc-500'}>
                {state.sensors.ads1115 === true ? 'OK' : '--'}
              </strong>
            </span>
            <span>
              PCF8574:{' '}
              <strong className={state.sensors.pcf8574 ? 'text-emerald-400' : 'text-zinc-500'}>
                {state.sensors.pcf8574 === true ? 'OK' : '--'}
              </strong>
            </span>
          </div>
        </div>

        {/* ESD Silicone Mat Workspace Area — 2 Balanced Rows Filling Available Height */}
        <div className="grid flex-1 grid-rows-[auto_auto] gap-3.5 p-3.5 sm:p-4 lg:grid-rows-[minmax(285px,1.06fr)_minmax(275px,1fr)]">
          {/* TOP BENCH SHELF: Heavy Benchtop Equipment (PSU-3005D | DSO-103B | Solder T210) */}
          <div className="grid h-full grid-cols-1 gap-3.5 lg:grid-cols-12">
            {/* 1. 2D BENCH PSU-3005D & MBR */}
            <button
              type="button"
              onClick={() => onSelectMenu('psu-mbr')}
              className="group flex h-full flex-col overflow-hidden rounded-xl border-2 border-zinc-700 bg-gradient-to-b from-[#232934] to-[#141922] text-left transition-all hover:border-cyan-400 focus-visible:outline-2 focus-visible:outline-cyan-400 lg:col-span-5"
            >
              <div className="flex w-full items-center justify-between border-b border-zinc-700/80 bg-[#151A22] px-3.5 py-2 font-mono text-[11px]">
                <span className="font-bold tracking-wider text-zinc-100 group-hover:text-cyan-300">
                  DELTA PSU-3005D · {isMbr ? 'MBR SHORT' : 'BENCH PSU'}
                </span>
                <span
                  className={`font-bold ${
                    state.psu.ocpTripped
                      ? 'text-red-400'
                      : psuActive
                        ? isMbr
                          ? 'text-red-400'
                          : 'text-emerald-400'
                        : 'text-zinc-500'
                  }`}
                >
                  {state.psu.ocpTripped ? '● OCP TRIP' : psuActive ? '● OUT ON' : '○ STANDBY'}
                </span>
              </div>

              <div className="grid w-full flex-1 grid-cols-[minmax(0,1fr)_128px] gap-3 p-3">
                {/* Recessed OLED Screen with Dual Readouts + Bargraph + Live Mini Trace */}
                <div className="flex flex-col justify-between rounded-lg border-2 border-zinc-900 bg-[#05080E] p-3 shadow-inner">
                  <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums">
                    <div>
                      <span className="block text-[9px] text-zinc-500">VOLTAGE</span>
                      <span className="text-3xl font-bold text-cyan-400">
                        {state.psu.volt.toFixed(2)}
                        <span className="ml-0.5 text-sm font-normal text-cyan-400/70">V</span>
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="block text-[9px] text-zinc-500">CURRENT</span>
                      <span
                        className={`text-3xl font-bold ${
                          isMbr || state.psu.ocpTripped ? 'text-red-400' : 'text-amber-400'
                        }`}
                      >
                        {state.psu.curr.toFixed(3)}
                        <span className="ml-0.5 text-sm font-normal opacity-70">A</span>
                      </span>
                    </div>
                  </div>

                  {/* Mini OLED Current Trace */}
                  <div className="my-2 overflow-hidden rounded border border-zinc-800/90 bg-[#04070C] px-1.5 py-1">
                    <svg
                      viewBox="0 0 240 44"
                      className="h-11 w-full"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      <line x1="0" y1="22" x2="240" y2="22" stroke="#151E2E" strokeWidth="1" />
                      <line x1="80" y1="0" x2="80" y2="44" stroke="#151E2E" strokeWidth="1" />
                      <line x1="160" y1="0" x2="160" y2="44" stroke="#151E2E" strokeWidth="1" />
                      <path
                        d={psuTracePath}
                        fill="none"
                        stroke={isMbr ? '#F87171' : '#FBBF24'}
                        strokeWidth="2"
                      />
                    </svg>
                  </div>

                  {/* 16-segment load bar + boot diagnosis */}
                  <div>
                    <div className="grid grid-cols-[repeat(16,minmax(0,1fr))] gap-0.5" aria-hidden="true">
                      {Array.from({ length: 16 }).map((_, idx) => (
                        <span
                          key={idx}
                          className={`h-2 rounded-xs ${
                            idx < psuLitSegs
                              ? idx >= 12
                                ? 'bg-red-500'
                                : idx >= 8
                                  ? 'bg-amber-400'
                                  : 'bg-emerald-400'
                              : 'bg-zinc-800'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-zinc-400 tabular-nums">
                      <span>{Math.round(state.psu.curr * 1000)} mA</span>
                      <span className="truncate font-semibold text-zinc-200">
                        {psuBootStatus.label}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Physical Right Deck: Knobs + Output Status + 3 Binding Posts */}
                <div className="flex flex-col justify-between rounded-lg border border-zinc-800 bg-[#171C25] p-2.5">
                  <div className="grid grid-cols-2 gap-1.5 text-center font-mono text-[8px] text-zinc-400">
                    <div className="flex flex-col items-center gap-1">
                      <span className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-zinc-600 bg-gradient-to-b from-zinc-700 to-zinc-900 shadow">
                        <span className="h-3 w-1 -translate-y-2 rounded-full bg-cyan-400" />
                      </span>
                      <span>VOLT</span>
                    </div>
                    <div className="flex flex-col items-center gap-1">
                      <span className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-zinc-600 bg-gradient-to-b from-zinc-700 to-zinc-900 shadow">
                        <span className="h-3 w-1 -translate-y-2 rounded-full bg-amber-400" />
                      </span>
                      <span>OCP</span>
                    </div>
                  </div>

                  <div
                    className={`rounded-md border py-1.5 text-center font-mono text-[10px] font-bold ${
                      psuActive
                        ? isMbr
                          ? 'border-red-400 bg-red-600 text-white'
                          : 'border-emerald-400 bg-emerald-600 text-white'
                        : 'border-zinc-700 bg-[#0D1118] text-zinc-400'
                    }`}
                  >
                    {psuActive ? 'OUTPUT ON' : 'OUTPUT OFF'}
                  </div>

                  <div>
                    <div className="flex items-center justify-between px-1" aria-hidden="true">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-red-500 bg-red-600/20">
                        <span className="h-2 w-2 rounded-full bg-amber-300" />
                      </span>
                      <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-emerald-500 bg-emerald-600/20">
                        <span className="h-2 w-2 rounded-full bg-amber-300" />
                      </span>
                      <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-zinc-500 bg-zinc-800">
                        <span className="h-2 w-2 rounded-full bg-amber-300" />
                      </span>
                    </div>
                    <p className="mt-1 text-center font-mono text-[8px] font-bold text-zinc-500">
                      OUT+ · GND · OUT−
                    </p>
                  </div>
                </div>
              </div>
            </button>

            {/* 2. 2D OSCILLOSCOPE & BUS ANALYZER DSO-103B (OSC / RFFE / UART) */}
            <button
              type="button"
              onClick={() => onSelectMenu('signal-bus')}
              className="group flex h-full flex-col overflow-hidden rounded-xl border-2 border-zinc-700 bg-gradient-to-b from-[#232934] to-[#141922] text-left transition-all hover:border-cyan-400 focus-visible:outline-2 focus-visible:outline-cyan-400 lg:col-span-4"
            >
              <div className="flex w-full items-center justify-between border-b border-zinc-700/80 bg-[#151A22] px-3.5 py-2 font-mono text-[11px]">
                <span className="font-bold tracking-wider text-zinc-100 group-hover:text-cyan-300">
                  DSO-103B · OSC / RFFE / UART
                </span>
                <span className={state.osc.running ? 'font-bold text-cyan-400' : 'text-zinc-500'}>
                  {state.osc.running ? '● RUN' : '○ READY'}
                </span>
              </div>

              <div className="grid w-full flex-1 grid-cols-[minmax(0,1fr)_96px] gap-2.5 p-3">
                {/* Recessed CRT/TFT Graticule Screen */}
                <div className="flex flex-col justify-between rounded-lg border-2 border-zinc-900 bg-[#04070C] p-2.5 shadow-inner">
                  <div className="flex items-center justify-between font-mono text-[9px] text-zinc-500">
                    <span className="text-cyan-400">CH3 DSO</span>
                    <span>TB {(state.osc.sampleUs / 1000).toFixed(0)}ms</span>
                  </div>

                  <svg
                    viewBox="0 0 220 72"
                    className="my-1.5 h-20 w-full"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <line x1="0" y1="18" x2="220" y2="18" stroke="#152033" strokeWidth="1" />
                    <line x1="0" y1="36" x2="220" y2="36" stroke="#1D2C44" strokeWidth="1" />
                    <line x1="0" y1="54" x2="220" y2="54" stroke="#152033" strokeWidth="1" />
                    <line x1="55" y1="0" x2="55" y2="72" stroke="#152033" strokeWidth="1" />
                    <line x1="110" y1="0" x2="110" y2="72" stroke="#1D2C44" strokeWidth="1" />
                    <line x1="165" y1="0" x2="165" y2="72" stroke="#152033" strokeWidth="1" />
                    <path
                      d={miniOscPath}
                      fill="none"
                      stroke="#22D3EE"
                      strokeWidth="2"
                      strokeLinejoin="round"
                    />
                  </svg>

                  <div className="flex items-center justify-between border-t border-zinc-800/80 pt-1.5 font-mono text-[10px] text-zinc-400 tabular-nums">
                    <span className="font-bold text-cyan-400">{state.osc.lastVolt.toFixed(2)}V</span>
                    <span className="font-bold text-emerald-400">RF {rffeAlive}/15</span>
                    <span>{state.uart.enabled ? `${state.uart.baud}` : 'UART2'}</span>
                  </div>
                </div>

                {/* Scope Right Control Deck (Dual Knobs + Mode LEDs + BNC + Header) */}
                <div className="flex flex-col items-center justify-between rounded-lg border border-zinc-800 bg-[#171C25] p-2">
                  <div className="flex flex-col items-center gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-zinc-600 bg-gradient-to-b from-zinc-700 to-zinc-900">
                      <span className="h-2.5 w-1 -translate-y-1.5 rounded-full bg-cyan-400" />
                    </span>
                    <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-zinc-600 bg-gradient-to-b from-zinc-700 to-zinc-900">
                      <span className="h-2.5 w-1 -translate-y-1.5 rounded-full bg-amber-400" />
                    </span>
                  </div>

                  <div className="flex flex-col items-center gap-1.5" aria-hidden="true">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-zinc-400 bg-zinc-900">
                      <span className="h-2 w-2 rounded-full bg-amber-300" />
                    </span>
                    <div className="flex gap-1 rounded border border-zinc-700 bg-zinc-950 px-1.5 py-1">
                      <span className="h-1.5 w-1.5 rounded-xs bg-blue-400" />
                      <span className="h-1.5 w-1.5 rounded-xs bg-blue-400" />
                      <span className="h-1.5 w-1.5 rounded-xs bg-emerald-400" />
                      <span className="h-1.5 w-1.5 rounded-xs bg-zinc-500" />
                    </div>
                  </div>
                </div>
              </div>
            </button>

            {/* 3. 2D MICRO-SOLDERING STATION T210 */}
            <button
              type="button"
              onClick={() => onSelectMenu('solder')}
              className="group flex h-full flex-col overflow-hidden rounded-xl border-2 border-zinc-700 bg-gradient-to-b from-[#232934] to-[#141922] text-left transition-all hover:border-orange-400 focus-visible:outline-2 focus-visible:outline-orange-400 lg:col-span-3"
            >
              <div className="flex w-full items-center justify-between border-b border-zinc-700/80 bg-[#151A22] px-3.5 py-2 font-mono text-[11px]">
                <span className="font-bold tracking-wider text-zinc-100 group-hover:text-orange-300">
                  DELTA T210 · SOLDER
                </span>
                <span className="font-bold text-orange-400">{state.solder.state}</span>
              </div>

              <div className="flex w-full flex-1 flex-col justify-between gap-2.5 p-3">
                <div className="flex flex-1 flex-col justify-between rounded-lg border-2 border-zinc-900 bg-[#05080D] p-3 shadow-inner">
                  <div className="flex items-baseline justify-between font-mono tabular-nums">
                    <div>
                      <span className="block text-[9px] text-zinc-500">TIP TEMP</span>
                      <span className="text-3xl font-bold text-orange-400">
                        {state.solder.tempC}°C
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="block text-[9px] text-zinc-500">TARGET</span>
                      <span className="text-sm font-bold text-zinc-200">
                        {state.solder.setTempC}°C
                      </span>
                    </div>
                  </div>

                  {/* Heated C210 Handle SVG */}
                  <svg viewBox="0 0 200 42" className="my-1.5 h-10 w-full" aria-hidden="true">
                    <rect
                      x="6"
                      y="13"
                      width="72"
                      height="16"
                      rx="5"
                      fill="#1E293B"
                      stroke="#475569"
                    />
                    <rect x="44" y="12" width="26" height="18" rx="3" fill="#1D4ED8" />
                    <rect x="78" y="15" width="14" height="12" fill="#B45309" />
                    <rect x="92" y="18" width="58" height="6" fill="#CBD5E1" />
                    <polygon points="150,18 184,20 184,22 150,24" fill={solderTipColor} />
                  </svg>

                  {/* Mini 12-Segment Heater PWM Bar */}
                  <div>
                    <div className="grid grid-cols-12 gap-0.5" aria-hidden="true">
                      {Array.from({ length: 12 }).map((_, idx) => (
                        <span
                          key={idx}
                          className={`h-1.5 rounded-xs ${
                            idx < solderPwmSegs
                              ? idx >= 9
                                ? 'bg-red-500'
                                : idx >= 6
                                  ? 'bg-orange-400'
                                  : 'bg-emerald-400'
                              : 'bg-zinc-800'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="mt-1 flex items-center justify-between font-mono text-[9px] text-zinc-400 tabular-nums">
                      <span>PWM {state.solder.powerPct}%</span>
                      <span>{state.solder.standResting ? 'DUDUKAN' : 'AKTIF'}</span>
                    </div>
                  </div>
                </div>

                {/* Bottom GX12 Aviation Socket + Rotary Temp Knob */}
                <div className="flex items-center justify-between rounded-lg border border-zinc-800 bg-[#171C25] px-3 py-2 font-mono text-[9px]">
                  <span className="flex items-center gap-2 text-zinc-300">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-zinc-400 bg-zinc-900">
                      <span className="h-2.5 w-2.5 rounded-full bg-amber-300/80" />
                    </span>
                    <span>GX12 · C210</span>
                  </span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-zinc-600 bg-zinc-800">
                    <span className="h-2 w-0.5 -translate-y-1 rounded-full bg-orange-400" />
                  </span>
                </div>
              </div>
            </button>
          </div>

          {/* BOTTOM ESD MAT: Handheld & Portable Instruments (Multimeter | USB Doctor | Speaker AFG | Mainboard PCB) */}
          <div className="grid h-full grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-12">
            {/* 4. 2D HANDHELD MULTIMETER DELTA 87V (RUGGED YELLOW HOLSTER) */}
            <button
              type="button"
              onClick={() => onSelectMenu('multimeter')}
              className="group flex h-full flex-col justify-between rounded-[22px] border-[4px] border-amber-500/95 bg-gradient-to-b from-[#252B36] to-[#13171F] p-3 text-left transition-all hover:border-amber-300 focus-visible:outline-2 focus-visible:outline-amber-400 lg:col-span-3"
            >
              <div className="flex w-full items-center justify-between font-mono">
                <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold text-zinc-950">
                  DELTA 87V
                </span>
                <span className="text-[10px] font-bold text-emerald-400">
                  TRUE RMS · {dmmMode}
                </span>
              </div>

              {/* Backlit Handheld LCD */}
              <div
                className={`my-2 w-full rounded-xl border-2 border-zinc-900 px-3 py-2.5 shadow-inner ${
                  dmmIsShort
                    ? 'bg-gradient-to-b from-[#4B0E12] to-[#2B0709] text-red-100'
                    : 'bg-gradient-to-b from-[#A7BCA4] to-[#8FA88D] text-[#0B1711]'
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[9px] font-bold opacity-80">
                  <span>V⎓ · →|• · Ω · °C</span>
                  <span>AUTO</span>
                </div>
                <p className="mt-1 truncate font-mono text-3xl font-extrabold tracking-tight tabular-nums">
                  {dmmReading}
                </p>
              </div>

              {/* Centered Mini Rotary Dial + Mode Arc */}
              <div className="flex w-full items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-[#121721] px-3 py-2">
                <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 border-zinc-600 bg-[#0D1118]">
                  <span
                    className="flex h-10 w-3 justify-center rounded-sm border border-zinc-500 bg-zinc-800"
                    style={{ transform: `rotate(${dmmDialDeg}deg)` }}
                  >
                    <span className="mt-0.5 h-2.5 w-1 rounded-full bg-amber-400" />
                  </span>
                </div>
                <div className="min-w-0 font-mono text-[10px] leading-snug text-zinc-400">
                  <p className="font-bold text-zinc-100 group-hover:text-amber-300">
                    MULTITESTER PROBE
                  </p>
                  <p className="mt-0.5">Volt, Dioda, Ohm, Suhu</p>
                  <p className="text-[9px] text-amber-400/90">Suara + Peta Pin FPC</p>
                </div>
              </div>

              {/* Bottom 3 Shrouded Banana Probe Jacks */}
              <div className="mt-2 grid w-full grid-cols-3 gap-2 border-t border-zinc-800 pt-2 text-center font-mono text-[8px]">
                <div className="flex flex-col items-center gap-0.5 opacity-55">
                  <span className="h-5 w-5 rounded-full border-2 border-red-600 bg-zinc-950" />
                  <span className="text-red-400">10A</span>
                </div>
                <div className="flex flex-col items-center gap-0.5">
                  <span className="h-5 w-5 rounded-full border-2 border-zinc-400 bg-zinc-950" />
                  <span className="text-zinc-200">COM</span>
                </div>
                <div className="flex flex-col items-center gap-0.5">
                  <span className="h-5 w-5 rounded-full border-2 border-red-500 bg-zinc-950" />
                  <span className="text-red-400">VΩ→|•</span>
                </div>
              </div>
            </button>

            {/* 5. 2D POWER-Z USB-C INLINE METER */}
            <button
              type="button"
              onClick={() => onSelectMenu('usb')}
              className="group flex h-full flex-col justify-between rounded-xl border-2 border-zinc-600 bg-gradient-to-b from-[#2A313E] to-[#13171F] p-3 text-left transition-all hover:border-cyan-400 focus-visible:outline-2 focus-visible:outline-cyan-400 lg:col-span-3"
            >
              <div className="flex w-full items-center justify-between font-mono text-[11px]">
                <span className="font-bold text-zinc-100 group-hover:text-cyan-300">
                  POWER-Z · USB-C METER
                </span>
                <span className="font-bold text-amber-400">{state.usb.charge}</span>
              </div>

              {/* Sleek Horizontal Inline USB-C Dongle + Crisp IPS Screen */}
              <div className="my-auto flex w-full flex-col gap-2.5 py-2">
                <div className="flex w-full items-center">
                  <span
                    className="h-11 w-3 shrink-0 rounded-l border-y-2 border-l-2 border-zinc-400 bg-gradient-to-b from-zinc-200 to-zinc-400"
                    aria-hidden="true"
                  />
                  <div className="flex flex-1 flex-col justify-between gap-2.5 rounded-xl border-2 border-zinc-900 bg-[#05080D] p-3 shadow-inner">
                    <div className="flex items-baseline justify-between font-mono tabular-nums">
                      <div>
                        <span className="block text-[9px] text-zinc-500">VBUS</span>
                        <span className="text-2xl font-bold text-cyan-400">
                          {state.usb.volt.toFixed(2)}V
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="block text-[9px] text-zinc-500">CHARGE</span>
                        <span className="text-2xl font-bold text-amber-400">
                          {state.usb.curr.toFixed(2)}A
                        </span>
                      </div>
                    </div>

                    {/* Live D+ / D- Bars */}
                    <div className="space-y-1.5 border-t border-zinc-800/80 pt-2 font-mono text-[9px] tabular-nums">
                      <div>
                        <div className="flex justify-between text-zinc-400">
                          <span>D+ DATA</span>
                          <span className="text-emerald-400">{state.usb.dp.toFixed(2)} V</span>
                        </div>
                        <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-zinc-800">
                          <div className="h-full bg-emerald-400" style={{ width: `${dpPct}%` }} />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-zinc-400">
                          <span>D− DATA</span>
                          <span className="text-sky-400">{state.usb.dm.toFixed(2)} V</span>
                        </div>
                        <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-zinc-800">
                          <div className="h-full bg-sky-400" style={{ width: `${dmPct}%` }} />
                        </div>
                      </div>
                    </div>
                  </div>
                  <span
                    className="h-11 w-2.5 shrink-0 rounded-r border-y-2 border-r-2 border-zinc-500 bg-zinc-800"
                    aria-hidden="true"
                  />
                </div>
                <div className="flex items-center justify-between px-3 font-mono text-[9px] text-zinc-500">
                  <span>IN · ADAPTER</span>
                  <span>FLOW →</span>
                  <span>OUT · HP</span>
                </div>
              </div>

              <div className="flex w-full items-center justify-between border-t border-zinc-800 pt-2 font-mono text-[10px] text-zinc-400 tabular-nums">
                <span className="font-bold text-emerald-400">{usbWatt.toFixed(2)} W</span>
                <span>{state.usb.mah.toFixed(0)} mAh · INA3221</span>
              </div>
            </button>

            {/* 6. 2D AUDIO FUNCTION GENERATOR AFG-5K (SPEAKER TESTER) */}
            <button
              type="button"
              onClick={() => onSelectMenu('speaker')}
              className="group flex h-full flex-col justify-between rounded-xl border-2 border-zinc-700 bg-gradient-to-b from-[#232934] to-[#141922] p-3 text-left transition-all hover:border-blue-400 focus-visible:outline-2 focus-visible:outline-blue-400 lg:col-span-3"
            >
              <div className="flex w-full items-center justify-between font-mono text-[11px]">
                <span className="font-bold text-zinc-100 group-hover:text-blue-300">
                  AFG-5K · SPEAKER
                </span>
                <span className="font-bold text-cyan-400">SINE OUT</span>
              </div>

              {/* Recessed Sine Wave OLED */}
              <div className="my-2 flex w-full flex-1 flex-col justify-between rounded-xl border-2 border-zinc-900 bg-[#05080D] p-3 shadow-inner">
                <div className="flex items-center justify-between font-mono text-[9px] text-zinc-500">
                  <span>AF GENERATOR</span>
                  <span className="text-cyan-400">100 – 5000 Hz</span>
                </div>

                <svg viewBox="0 0 200 54" className="my-1.5 h-14 w-full" aria-hidden="true">
                  <line x1="0" y1="27" x2="200" y2="27" stroke="#1E293B" strokeDasharray="3 3" />
                  <line x1="50" y1="0" x2="50" y2="54" stroke="#1E293B" strokeDasharray="3 3" />
                  <line x1="100" y1="0" x2="100" y2="54" stroke="#1E293B" strokeDasharray="3 3" />
                  <line x1="150" y1="0" x2="150" y2="54" stroke="#1E293B" strokeDasharray="3 3" />
                  <path
                    d="M 0 27 Q 12.5 5 25 27 T 50 27 T 75 27 T 100 27 T 125 27 T 150 27 T 175 27 T 200 27"
                    fill="none"
                    stroke="#22D3EE"
                    strokeWidth="2.2"
                  />
                </svg>

                <p className="font-mono text-[10px] font-semibold text-zinc-300">
                  Uji Membran, Buzzer &amp; Earpiece HP
                </p>
              </div>

              {/* Bottom Rotary Tuning Dial + SPK Terminals + Acoustic Grille */}
              <div className="flex w-full items-center justify-between border-t border-zinc-800 pt-2">
                <div className="flex items-center gap-2" aria-hidden="true">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-red-400 bg-red-600">
                    <span className="h-1.5 w-1.5 rounded-full bg-zinc-950" />
                  </span>
                  <span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-zinc-500 bg-zinc-900">
                    <span className="h-1.5 w-1.5 rounded-full bg-zinc-700" />
                  </span>
                  <span className="font-mono text-[9px] font-bold text-zinc-400">SPK ±</span>
                </div>

                <span
                  className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-zinc-600 bg-zinc-800"
                  aria-hidden="true"
                >
                  <span className="h-2.5 w-0.5 -translate-y-1.5 rounded-full bg-cyan-400" />
                </span>

                <div
                  className="grid grid-cols-5 gap-1 rounded border border-zinc-800 bg-zinc-950 p-1.5"
                  aria-hidden="true"
                >
                  {Array.from({ length: 10 }).map((_, i) => (
                    <span key={i} className="h-1 w-1 rounded-full bg-zinc-600" />
                  ))}
                </div>
              </div>
            </button>

            {/* 7. 2D WAVEID V3 ESP32 MAINBOARD / PENGATURAN ALAT */}
            <button
              type="button"
              onClick={() => onSelectMenu('setting')}
              className="group relative flex h-full flex-col justify-between rounded-xl border-2 border-emerald-900/90 bg-[#081210] p-3 text-left transition-all hover:border-emerald-400 focus-visible:outline-2 focus-visible:outline-emerald-400 lg:col-span-3"
            >
              <div className="flex w-full items-center justify-between font-mono text-[11px]">
                <span className="font-bold text-zinc-100 group-hover:text-emerald-300">
                  WAVEID V3 · SETTING
                </span>
                <span className="text-[10px] text-zinc-400">
                  {state.fwVersion !== '-' ? `FW ${state.fwVersion}` : 'ESP32'}
                </span>
              </div>

              {/* PCB Center: ESP32 Metallic RF Shield + Smart Cooling Fan */}
              <div className="my-2 flex w-full flex-1 flex-col justify-between gap-2.5">
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex-1 rounded-lg border-2 border-zinc-400 bg-gradient-to-br from-zinc-300 via-zinc-400 to-zinc-500 px-3 py-3 font-mono text-zinc-950 shadow">
                    <p className="text-[8px] font-bold text-zinc-700">ESPRESSIF MCU</p>
                    <p className="mt-0.5 text-xs font-black">ESP32-S3</p>
                    <p className="mt-1 text-[9px] font-semibold text-zinc-800">
                      {state.connected ? 'USB CONNECTED' : 'PREVIEW MODE'}
                    </p>
                  </div>

                  {/* Smart Cooling Fan 2D SVG */}
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border-2 border-zinc-700 bg-[#05080D]">
                    <svg
                      viewBox="0 0 64 64"
                      className={`h-12 w-12 ${fanSpinning ? 'animate-spin' : ''}`}
                      style={fanSpinning ? { animationDuration: '2.4s' } : undefined}
                      aria-hidden="true"
                    >
                      <circle cx="32" cy="32" r="27" fill="none" stroke="#334155" strokeWidth="2.5" />
                      {[0, 60, 120, 180, 240, 300].map((deg) => (
                        <path
                          key={deg}
                          d="M32 32 C34 18, 46 12, 50 20 C52 26, 42 30, 32 32 Z"
                          fill={fanSpinning ? '#38BDF8' : '#475569'}
                          transform={`rotate(${deg} 32 32)`}
                        />
                      ))}
                      <circle cx="32" cy="32" r="7" fill="#0F172A" />
                    </svg>
                  </div>
                </div>

                {/* 3 Discrete SMD I2C Chips */}
                <div className="grid grid-cols-3 gap-1.5 font-mono text-[9px]">
                  {i2cChips.map((chip) => (
                    <div
                      key={chip.name}
                      className={`rounded-md border px-1.5 py-1.5 text-center ${
                        chip.ok === true
                          ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                          : 'border-zinc-800 bg-[#0C1414] text-zinc-400'
                      }`}
                    >
                      <p className="font-bold text-zinc-200">{chip.name}</p>
                      <p className="text-[8px]">{chip.ok === true ? 'I2C OK' : 'IDLE'}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex w-full items-center justify-between border-t border-emerald-950 pt-2 font-mono text-[10px] text-zinc-400">
                <span>FAN: {state.settings.fanMode}</span>
                <span>Audio · WiFi · Kalibrasi</span>
              </div>
            </button>
          </div>
        </div>

        {/* Bottom Bench Shortcut Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800 bg-[#0D121B] px-4 py-2 font-mono text-[10px] text-zinc-400">
          <span>
            Shortcut bengkel: [1–4] Mode DMM · [O] Output PSU · [R] Reset OCP · [V] Suara · [B] Layar Besar
          </span>
          <button
            type="button"
            onClick={() => onSelectMenu('split')}
            className="font-semibold text-cyan-400 hover:underline"
          >
            Buka Meja Split (PSU + DMM) →
          </button>
        </div>
      </div>
    </div>
  );
}
