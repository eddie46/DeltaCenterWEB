import type { RefObject, WheelEvent } from 'react';
import {
  Check,
  Copy,
  Pause,
  Play,
  Radar,
  Search,
  Square,
  Terminal,
  Trash2,
  Waves,
} from 'lucide-react';
import type { WaveTelemetryState } from '../lib/waveIdSerial';
import { DsoScopeCanvas } from './HpBenchCharts';

export type SignalBusTab = 'OSC' | 'RFFE' | 'UART';

const OSC_INTERVALS = [4000, 5000, 10000, 20000, 50000];
const UART_BAUDS = [57600, 115200, 230400, 921600];

const RFFE_USID_ROLES: Record<number, string> = {
  0: 'Broadcast / Reserved',
  1: 'ASM / Switch RF',
  2: 'LNA / Diversity',
  3: 'FEM / Switch Antena',
  4: 'PA Low Band',
  5: 'PAMiD / PA Mid-High',
  6: 'PA 2G / GSM',
  7: 'PAMiD / LMB PA',
  8: 'Antenna Tuner 1',
  9: 'Antenna Tuner 2',
  10: 'APT / QET Modulator',
  11: 'ET / Power Tracker',
  12: 'RF Power / Coupler',
  13: 'Sub-6G / Aux RF',
  14: 'RF Transceiver Aux',
  15: 'XCVR / SDR Utama',
};

interface SignalBusFaceplateProps {
  state: WaveTelemetryState;
  signalTab: SignalBusTab;
  oscTriggerV: number;
  uartFilter: string;
  copiedKey: string | null;
  uartBottomRef: RefObject<HTMLDivElement | null>;
  onSwitchTab: (tab: SignalBusTab) => void;
  onChangeTriggerV: (v: number) => void;
  onChangeUartFilter: (text: string) => void;
  onSendCommand: (cmd: string) => Promise<void>;
  onClearOsc: () => void;
  onClearUart: () => void;
  onMarkRffeScanning: () => void;
  onCopy: (key: string, text: string) => void;
}

export function SignalBusFaceplate({
  state,
  signalTab,
  oscTriggerV,
  uartFilter,
  copiedKey,
  uartBottomRef,
  onSwitchTab,
  onChangeTriggerV,
  onChangeUartFilter,
  onSendCommand,
  onClearOsc,
  onClearUart,
  onMarkRffeScanning,
  onCopy,
}: SignalBusFaceplateProps) {
  const samples = state.osc.samples;
  const vMin = samples.length ? Math.min(...samples) : 0;
  const vMax = samples.length ? Math.max(...samples) : 0;
  const vpp = Math.max(0, vMax - vMin);
  const vAvg = samples.length ? samples.reduce((acc, v) => acc + v, 0) / samples.length : 0;

  const aliveList = state.rffe.results.filter((r) => r.alive);
  const rffeSummary = state.rffe.results
    .map((r, i) => `${r.usid} (${RFFE_USID_ROLES[i]}): ${r.alive ? `ALIVE ${r.raw}` : 'DEAD'}`)
    .join('\n');

  const query = uartFilter.trim().toLowerCase();
  const visibleLines = query
    ? state.uart.lines.filter((line) => line.toLowerCase().includes(query))
    : state.uart.lines;
  const logText = visibleLines.join('\n');

  const timebaseIdx = Math.max(0, OSC_INTERVALS.indexOf(state.osc.sampleUs));
  const timebaseKnobDeg = -110 + (timebaseIdx / (OSC_INTERVALS.length - 1)) * 220;
  const triggerKnobDeg = -135 + ((oscTriggerV - 0.2) / 4.8) * 270;

  const stepTimebase = (dir: 1 | -1) => {
    const nextIdx = Math.min(OSC_INTERVALS.length - 1, Math.max(0, timebaseIdx + dir));
    void onSendCommand(`OSC_INTERVAL_US:${OSC_INTERVALS[nextIdx]}`);
  };

  const stepTrigger = (delta: number) => {
    const next = Math.min(5.0, Math.max(0.2, Math.round((oscTriggerV + delta) * 10) / 10));
    onChangeTriggerV(next);
  };

  const handleTimebaseWheel = (e: WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    stepTimebase(e.deltaY < 0 ? 1 : -1);
  };

  const handleTriggerWheel = (e: WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    stepTrigger(e.deltaY < 0 ? 0.2 : -0.2);
  };

  const activeModeLabel =
    signalTab === 'OSC'
      ? 'CH3 DSO · OSCILLOSCOPE'
      : signalTab === 'RFFE'
        ? 'MIPI RFFE · BUS MATRIX 0x0–0xF'
        : 'UART2 · SERIAL BOOT DEBUGGER';

  return (
    <div className="mx-auto w-full max-w-[1220px] space-y-2.5">
      {/* Benchtop Digital Oscilloscope & Bus Analyzer 2D Chassis */}
      <div className="overflow-hidden rounded-2xl border-2 border-zinc-700 bg-gradient-to-b from-[#232934] via-[#1A1F28] to-[#12161D] text-zinc-100 shadow-lg">
        {/* Engraved Instrument Top Bezel */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-700/80 bg-[#151A22] px-3.5 py-2">
          <div className="flex items-center gap-2.5">
            <span
              className="h-2.5 w-2.5 rounded-full border border-zinc-500 bg-zinc-700"
              aria-hidden="true"
            />
            <span className="font-mono text-xs font-bold tracking-wider text-zinc-100">
              DELTA DSO-103B · MIXED SIGNAL &amp; BUS ANALYZER
            </span>
            <span className="font-mono text-[11px] text-cyan-400">· {activeModeLabel}</span>
          </div>

          <div className="flex items-center gap-3 font-mono text-[11px] text-zinc-400">
            <span>
              OSC:{' '}
              <strong className={state.osc.running ? 'text-cyan-400' : 'text-zinc-500'}>
                {state.osc.running ? 'RUN' : 'STOP'}
              </strong>
            </span>
            <span>
              RF: <strong className="text-emerald-400">{aliveList.length}/15</strong>
            </span>
            <span>
              UART:{' '}
              <strong className={state.uart.enabled ? 'text-emerald-400' : 'text-zinc-500'}>
                {state.uart.enabled ? `${state.uart.baud}` : 'OFF'}
              </strong>
            </span>
          </div>
        </div>

        {/* Main Front Panel: Left Wide Recessed CRT/TFT Screen + Right Fixed 350px Control Deck */}
        <div className="grid grid-cols-1 items-stretch gap-3.5 p-3.5 lg:grid-cols-[minmax(0,1fr)_350px]">
          {/* LEFT: Recessed Instrument Display Screen */}
          <div className="flex min-w-0 flex-col">
            <div className="flex flex-1 flex-col overflow-hidden rounded-xl border-2 border-zinc-900 bg-[#05080E] shadow-inner">
              {/* Screen Top Mode Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/90 bg-[#0A0F18] px-3.5 py-1.5 font-mono text-[11px]">
                <span className="font-bold text-cyan-400">{activeModeLabel}</span>
                {signalTab === 'OSC' && (
                  <span className="text-zinc-400 tabular-nums">
                    TB: {(state.osc.sampleUs / 1000).toFixed(0)}ms · TRIG: {oscTriggerV.toFixed(1)}V ·{' '}
                    <strong className="text-cyan-400">{state.osc.lastVolt.toFixed(3)}V</strong>
                  </span>
                )}
                {signalTab === 'RFFE' && (
                  <span className="text-zinc-400 tabular-nums">
                    {aliveList.length}/15 IC RF AKTIF · KLIK SEL UNTUK SCAN TUNGGAL
                  </span>
                )}
                {signalTab === 'UART' && (
                  <span className="text-zinc-400 tabular-nums">
                    {state.uart.baud} bps · {visibleLines.length}/{state.uart.lines.length} BARIS
                  </span>
                )}
              </div>

              {/* Screen Body: OSC Mode */}
              {signalTab === 'OSC' && (
                <div className="flex flex-1 flex-col justify-between gap-2.5 p-3">
                  <DsoScopeCanvas
                    samples={samples}
                    sampleUs={state.osc.sampleUs}
                    triggerV={oscTriggerV}
                  />

                  <div className="grid grid-cols-2 gap-2.5 border-t border-zinc-800/90 pt-2 font-mono sm:grid-cols-5">
                    <div>
                      <p className="text-[10px] text-zinc-500">TERAKHIR</p>
                      <p className="mt-0.5 text-base font-bold text-cyan-400 tabular-nums">
                        {state.osc.lastVolt.toFixed(3)} V
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-zinc-500">VMIN</p>
                      <p className="mt-0.5 text-base font-semibold text-zinc-200 tabular-nums">
                        {vMin.toFixed(3)} V
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-zinc-500">VMAX</p>
                      <p className="mt-0.5 text-base font-semibold text-zinc-200 tabular-nums">
                        {vMax.toFixed(3)} V
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-zinc-500">VPP (RIPPLE)</p>
                      <p className="mt-0.5 text-base font-semibold text-amber-400 tabular-nums">
                        {vpp.toFixed(3)} V
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-zinc-500">VAVG</p>
                      <p className="mt-0.5 text-base font-semibold text-zinc-200 tabular-nums">
                        {vAvg.toFixed(3)} V
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Screen Body: RFFE Mode */}
              {signalTab === 'RFFE' && (
                <div className="grid flex-1 grid-cols-2 content-between gap-2 p-3 sm:grid-cols-4">
                  {state.rffe.results.map((node, idx) => {
                    const isReserved = idx === 0;
                    return (
                      <button
                        key={node.usid}
                        type="button"
                        disabled={isReserved}
                        onClick={() => {
                          onMarkRffeScanning();
                          void onSendCommand(`RFFE_SCAN:${node.usid}`);
                        }}
                        className={`flex flex-col items-start rounded-lg border p-2 text-left transition-colors ${
                          isReserved
                            ? 'cursor-default border-zinc-800 bg-zinc-900/40 opacity-50'
                            : node.alive
                              ? 'border-emerald-500/70 bg-emerald-500/12 hover:border-emerald-400'
                              : 'border-zinc-800 bg-[#0B0F19] hover:border-blue-500'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between font-mono">
                          <span className="text-sm font-bold text-zinc-100">{node.usid}</span>
                          <span
                            className={`text-[10px] font-bold ${
                              isReserved
                                ? 'text-zinc-500'
                                : node.alive
                                  ? 'text-emerald-400'
                                  : 'text-zinc-500'
                            }`}
                          >
                            {isReserved ? 'BCAST' : node.alive ? 'ALIVE' : 'DEAD'}
                          </span>
                        </div>
                        <span className="mt-1 text-[11px] text-zinc-400">{RFFE_USID_ROLES[idx]}</span>
                        <span className="mt-0.5 font-mono text-[10px] text-zinc-500 tabular-nums">
                          REG: {node.raw}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Screen Body: UART Mode */}
              {signalTab === 'UART' && (
                <div className="flex flex-1 flex-col">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 bg-[#080C14] px-4 py-2">
                    <div className="relative flex-1 sm:max-w-xs">
                      <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-zinc-500" />
                      <input
                        type="text"
                        value={uartFilter}
                        onChange={(e) => onChangeUartFilter(e.target.value)}
                        placeholder="Filter log (ERR, FAIL, DDR, PMIC)..."
                        className="w-full rounded-md border border-zinc-800 bg-[#05080D] py-1 pr-3 pl-8 font-mono text-xs text-zinc-200 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div className="flex items-center gap-2 font-mono text-[10px]">
                      <span className={state.uart.enabled ? 'text-emerald-400' : 'text-zinc-500'}>
                        ● RX READY
                      </span>
                      <span className="text-zinc-500">1.8V / 3.3V TTL</span>
                    </div>
                  </div>

                  <div className="min-h-[300px] max-h-[380px] flex-1 overflow-y-auto p-3 font-mono text-xs leading-relaxed">
                    {visibleLines.length === 0 ? (
                      <p className="text-zinc-500">
                        Menunggu log serial UART2 dari pin TX/RX motherboard HP...
                      </p>
                    ) : (
                      visibleLines.map((line, i) => {
                        const lower = line.toLowerCase();
                        const isErr =
                          lower.includes('err') ||
                          lower.includes('fail') ||
                          lower.includes('panic');
                        const isWarn = lower.includes('warn') || lower.includes('timeout');
                        return (
                          <div
                            key={`${i}-${line.slice(0, 10)}`}
                            className={`whitespace-pre-wrap break-all ${
                              isErr
                                ? 'text-red-400'
                                : isWarn
                                  ? 'text-amber-300'
                                  : 'text-zinc-200'
                            }`}
                          >
                            {line}
                          </div>
                        );
                      })
                    )}
                    <div ref={uartBottomRef} />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Physical Oscilloscope/Analyzer Tactile Control Panel (fixed 330px) */}
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-800 bg-[#171C25] p-3">
            {/* Hardware Mode Selector Keys */}
            <div>
              <p className="font-mono text-[10px] font-bold tracking-wider text-zinc-400">
                MODE INSTRUMEN (1–3)
              </p>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'OSC', label: 'DSO', sub: '[1]', icon: Waves, active: 'border-cyan-400 bg-cyan-500/20 text-cyan-300' },
                    { id: 'RFFE', label: 'RFFE', sub: '[2]', icon: Radar, active: 'border-blue-400 bg-blue-500/20 text-blue-300' },
                    { id: 'UART', label: 'UART', sub: '[3]', icon: Terminal, active: 'border-emerald-400 bg-emerald-500/20 text-emerald-300' },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = signalTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSwitchTab(item.id)}
                      className={`flex flex-col items-center justify-center rounded-lg border py-2 font-mono text-[11px] font-bold transition-colors ${
                        active
                          ? item.active
                          : 'border-zinc-700 bg-[#0E1219] text-zinc-400 hover:border-zinc-500 hover:text-zinc-200'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="mt-1">{item.label}</span>
                      <span className="text-[9px] opacity-70">{item.sub}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Mode-Specific Physical Knobs & Tactile Keys */}
            {signalTab === 'OSC' && (
              <div className="space-y-4">
                {/* Dual Rotary Encoder Knobs (Timebase + Trigger) */}
                <div className="grid grid-cols-2 gap-3">
                  <div
                    onWheel={handleTimebaseWheel}
                    className="flex flex-col items-center rounded-lg border border-zinc-800 bg-[#10141C] p-2.5"
                    title="Scroll mouse untuk ubah Timebase"
                  >
                    <span className="font-mono text-[9px] font-bold text-zinc-400">
                      HORIZONTAL (ms)
                    </span>
                    <button
                      type="button"
                      onClick={() => stepTimebase(1)}
                      className="relative mt-2 flex h-14 w-14 items-center justify-center rounded-full border-2 border-zinc-600 bg-gradient-to-b from-zinc-700 to-zinc-900 shadow-md transition-transform active:scale-95"
                      aria-label="Putar Timebase"
                    >
                      <span
                        className="absolute inset-1.5 rounded-full border border-zinc-600/60"
                        style={{ transform: `rotate(${timebaseKnobDeg}deg)` }}
                      >
                        <span className="mx-auto mt-0.5 block h-3 w-1 rounded-full bg-cyan-400" />
                      </span>
                    </button>
                    <span className="mt-1.5 font-mono text-[11px] font-bold text-cyan-400 tabular-nums">
                      {(state.osc.sampleUs / 1000).toFixed(0)} ms
                    </span>
                  </div>

                  <div
                    onWheel={handleTriggerWheel}
                    className="flex flex-col items-center rounded-lg border border-zinc-800 bg-[#10141C] p-2.5"
                    title="Scroll mouse untuk ubah Trigger V"
                  >
                    <span className="font-mono text-[9px] font-bold text-zinc-400">
                      TRIGGER LEVEL
                    </span>
                    <button
                      type="button"
                      onClick={() => stepTrigger(oscTriggerV >= 5.0 ? -4.8 : 0.4)}
                      className="relative mt-2 flex h-14 w-14 items-center justify-center rounded-full border-2 border-zinc-600 bg-gradient-to-b from-zinc-700 to-zinc-900 shadow-md transition-transform active:scale-95"
                      aria-label="Putar Trigger"
                    >
                      <span
                        className="absolute inset-1.5 rounded-full border border-zinc-600/60"
                        style={{ transform: `rotate(${triggerKnobDeg}deg)` }}
                      >
                        <span className="mx-auto mt-0.5 block h-3 w-1 rounded-full bg-amber-400" />
                      </span>
                    </button>
                    <span className="mt-1.5 font-mono text-[11px] font-bold text-amber-400 tabular-nums">
                      {oscTriggerV.toFixed(1)} V
                    </span>
                  </div>
                </div>

                {/* Quick Timebase Keys */}
                <div className="grid grid-cols-5 gap-1">
                  {OSC_INTERVALS.map((us) => (
                    <button
                      key={us}
                      type="button"
                      onClick={() => void onSendCommand(`OSC_INTERVAL_US:${us}`)}
                      className={`min-h-7 rounded border font-mono text-[10px] font-bold tabular-nums ${
                        state.osc.sampleUs === us
                          ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
                          : 'border-zinc-700 bg-[#0D1118] text-zinc-400 hover:border-zinc-500'
                      }`}
                    >
                      {(us / 1000).toFixed(0)}ms
                    </button>
                  ))}
                </div>

                {/* Physical RUN/STOP, FREEZE, CLEAR Keys */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => void onSendCommand(state.osc.running ? 'OSC_OFF' : 'OSC_ON')}
                    className={`col-span-2 inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border font-mono text-xs font-bold transition-colors ${
                      state.osc.running
                        ? 'border-red-500 bg-red-600 text-white hover:bg-red-700'
                        : 'border-emerald-500 bg-emerald-600 text-white hover:bg-emerald-700'
                    }`}
                  >
                    {state.osc.running ? (
                      <>
                        <Square className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>STOP STREAM</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>RUN / STREAM</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void onSendCommand('OSC_FREEZE')}
                    className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-[#0D1118] font-mono text-[11px] font-semibold text-zinc-200 hover:border-cyan-400"
                  >
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>FREEZE</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClearOsc}
                    className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-[#0D1118] font-mono text-[11px] font-semibold text-zinc-200 hover:border-zinc-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>CLEAR</span>
                  </button>
                </div>
              </div>
            )}

            {signalTab === 'RFFE' && (
              <div className="space-y-3">
                <div className="rounded-lg border border-zinc-800 bg-[#10141C] p-3 font-mono text-[11px] space-y-1">
                  <div className="flex justify-between">
                    <span className="text-zinc-400">BUS PROTOKOL</span>
                    <strong className="text-blue-400">MIPI RFFE v2</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">IC TERDETEKSI</span>
                    <strong className="text-emerald-400">{aliveList.length} / 15</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">SCAN TERAKHIR</span>
                    <strong className="text-zinc-300">{state.rffe.lastScanAt ?? '--:--'}</strong>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={state.rffe.scanning}
                  onClick={() => {
                    onMarkRffeScanning();
                    void onSendCommand('RFFE_SCAN_ALL');
                  }}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-blue-500 bg-blue-600 font-mono text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  <Radar className="h-4 w-4" aria-hidden="true" />
                  <span>{state.rffe.scanning ? 'MEMINDAI BUS...' : 'SCAN SEMUA (0x1–0xF)'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onCopy('rffe', rffeSummary)}
                  className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-[#0D1118] font-mono text-[11px] font-semibold text-zinc-200 hover:border-blue-400"
                >
                  {copiedKey === 'rffe' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedKey === 'rffe' ? 'LAPORAN TERSALIN' : 'SALIN LAPORAN RF'}</span>
                </button>
              </div>
            )}

            {signalTab === 'UART' && (
              <div className="space-y-3">
                <div>
                  <p className="font-mono text-[10px] font-bold text-zinc-400">BAUD RATE SELECT</p>
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                    {UART_BAUDS.map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => void onSendCommand(`SET_UART_BAUD:${b}`)}
                        className={`min-h-8 rounded-lg border font-mono text-[11px] font-bold tabular-nums ${
                          state.uart.baud === b
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                            : 'border-zinc-700 bg-[#0D1118] text-zinc-300 hover:border-emerald-500'
                        }`}
                      >
                        {b === 115200 ? '115200 QCOM' : b === 921600 ? '921600 MTK' : `${b}`}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void onSendCommand(state.uart.enabled ? 'UART2_OFF' : 'UART2_ON')}
                  className={`inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border font-mono text-xs font-bold text-white ${
                    state.uart.enabled
                      ? 'border-red-500 bg-red-600 hover:bg-red-700'
                      : 'border-emerald-500 bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{state.uart.enabled ? 'STOP UART2' : 'AKTIFKAN UART2'}</span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onCopy('uart', logText)}
                    disabled={!logText}
                    className="inline-flex min-h-9 items-center justify-center gap-1 rounded-lg border border-zinc-700 bg-[#0D1118] font-mono text-[11px] font-semibold text-zinc-200 disabled:opacity-40"
                  >
                    {copiedKey === 'uart' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedKey === 'uart' ? 'TERSALIN' : 'SALIN'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClearUart}
                    className="inline-flex min-h-9 items-center justify-center gap-1 rounded-lg border border-zinc-700 bg-[#0D1118] font-mono text-[11px] font-semibold text-zinc-200 hover:border-zinc-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>CLEAR</span>
                  </button>
                </div>
              </div>
            )}

            {/* Bottom Hardware BNC & Logic Header Connector Strip */}
            <div className="flex items-center justify-between gap-2 border-t border-zinc-800 pt-3">
              {/* BNC CH3 Coaxial Jack */}
              <div className="flex items-center gap-2">
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-full border-2 bg-gradient-to-b from-zinc-300 to-zinc-500 shadow-inner ${
                    signalTab === 'OSC' ? 'border-cyan-400' : 'border-zinc-500'
                  }`}
                  aria-hidden="true"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-zinc-900">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />
                  </span>
                </span>
                <div className="font-mono text-[9px] leading-tight">
                  <p className="font-bold text-cyan-400">BNC CH3</p>
                  <p className="text-zinc-500">1MΩ DC</p>
                </div>
              </div>

              {/* 5-Pin Header (RFFE SCLK/SDATA + UART TX/RX/GND) */}
              <div className="flex flex-col items-end">
                <div
                  className="flex items-center gap-1.5 rounded border border-zinc-700 bg-[#090C12] px-2 py-1.5"
                  aria-hidden="true"
                >
                  {[
                    { c: signalTab === 'RFFE' ? 'bg-blue-400' : 'bg-amber-300/70' },
                    { c: signalTab === 'RFFE' ? 'bg-blue-400' : 'bg-amber-300/70' },
                    { c: signalTab === 'UART' ? 'bg-emerald-400' : 'bg-amber-300/70' },
                    { c: signalTab === 'UART' ? 'bg-emerald-400' : 'bg-amber-300/70' },
                    { c: 'bg-zinc-500' },
                  ].map((pin, idx) => (
                    <span key={idx} className={`h-2 w-2 rounded-xs ${pin.c}`} />
                  ))}
                </div>
                <span className="mt-1 font-mono text-[8px] text-zinc-500">
                  SCK · SDA · TX · RX · GND
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
        Shortcut: [1] Oscilloscope CH3 · [2] MIPI RFFE Scanner · [3] UART2 Boot Log · Scroll mouse pada knob Timebase/Trigger saat mode DSO
      </p>
    </div>
  );
}
