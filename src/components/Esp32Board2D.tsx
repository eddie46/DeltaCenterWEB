import { RotateCcw, Usb } from 'lucide-react';

interface PartitionSegment {
  id: string;
  label: string;
  offsetHex: string;
  loaded: boolean;
  enabled: boolean;
  sizeBytes: number;
}

interface Esp32Board2DProps {
  chipLabel: string;
  chipDescription?: string;
  mac?: string;
  flashSize?: string;
  flashIdHex?: string;
  crystalMHz?: string;
  baudRate: number;
  connected: boolean;
  connecting: boolean;
  busyAction: 'none' | 'flash' | 'erase' | 'reset' | 'info';
  progressPercent: number;
  partitions: PartitionSegment[];
  onResetBoard: () => void;
  onToggleConnect: () => void;
}

const TOP_PINS = [
  '3V3', 'EN', 'VP', 'VN', 'IO34', 'IO35', 'IO32', 'IO33',
  'IO25', 'IO26', 'IO27', 'IO14', 'IO12', 'GND', 'IO13',
];

const BOTTOM_PINS = [
  '5V', 'GND', 'IO15', 'IO2', 'IO0', 'IO4', 'RX2', 'TX2',
  'IO5', 'IO18', 'IO19', 'IO21', 'RX0', 'TX0', 'IO22',
];

export function Esp32Board2D({
  chipLabel,
  chipDescription,
  mac,
  flashSize,
  flashIdHex,
  crystalMHz,
  baudRate,
  connected,
  connecting,
  busyAction,
  progressPercent,
  partitions,
  onResetBoard,
  onToggleConnect,
}: Esp32Board2DProps) {
  const isFlashing = busyAction === 'flash';
  const isErasing = busyAction === 'erase';
  const isActiveTx = isFlashing || isErasing || connecting;
  const loadedCount = partitions.filter((p) => p.enabled && p.loaded).length;

  return (
    <div className="relative overflow-hidden rounded-xl border-2 border-zinc-700/90 bg-[#080C10] p-3 shadow-inner">
      {/* Subtle ESD Bench Mat Grid Background */}
      <div
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(148,163,184,0.18)_1px,transparent_1px),linear-gradient(to_bottom,rgba(148,163,184,0.18)_1px,transparent_1px)] bg-[size:20px_20px] opacity-20"
        aria-hidden="true"
      />

      <div className="relative flex flex-col gap-2.5 lg:flex-row lg:items-center">
        {/* 2D ESP32 DEVKIT PCB MODULE */}
        <div className="relative flex-1 rounded-xl border-2 border-[#1F3A33] bg-gradient-to-br from-[#0E1E1B] via-[#0B1715] to-[#081210] px-3 py-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.55)]">
          {/* 4 Corner Gold ENIG Mounting Holes */}
          <span className="pointer-events-none absolute top-1.5 left-1.5 h-2.5 w-2.5 rounded-full border-2 border-amber-400/80 bg-[#070B0E]" />
          <span className="pointer-events-none absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full border-2 border-amber-400/80 bg-[#070B0E]" />
          <span className="pointer-events-none absolute bottom-1.5 left-1.5 h-2.5 w-2.5 rounded-full border-2 border-amber-400/80 bg-[#070B0E]" />
          <span className="pointer-events-none absolute bottom-1.5 right-1.5 h-2.5 w-2.5 rounded-full border-2 border-amber-400/80 bg-[#070B0E]" />

          {/* Top 2.54mm Gold Header Pins */}
          <div className="mx-3 mb-2 grid grid-cols-[repeat(15,minmax(0,1fr))] gap-0.5" aria-hidden="true">
            {TOP_PINS.map((pin) => (
              <div key={pin} className="flex flex-col items-center gap-0.5">
                <span className="h-2.5 w-2.5 rounded-full border-2 border-amber-300/85 bg-[#090F0D] shadow-xs" />
                <span className="hidden font-mono text-[7px] leading-none text-zinc-400 sm:block">
                  {pin}
                </span>
              </div>
            ))}
          </div>

          {/* PCB Center Strip: PCB Antenna + Brushed Aluminum RF Shield + USB-UART Bridge + Tactile EN/BOOT + USB-C */}
          <div className="mx-1 grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-2.5">
            {/* 2.4GHz Gold Meander PCB Antenna */}
            <div
              className="flex h-24 flex-col items-center justify-center rounded-md border border-emerald-900/70 bg-[#07110F] p-1"
              aria-hidden="true"
            >
              <svg viewBox="0 0 36 84" className="h-full w-full">
                <path
                  d="M 6 76 L 6 10 L 14 10 L 14 66 L 22 66 L 22 10 L 30 10 L 30 76"
                  fill="none"
                  stroke="#EAB308"
                  strokeWidth="2.4"
                  strokeLinecap="square"
                  strokeLinejoin="miter"
                  opacity="0.88"
                />
                <circle cx="6" cy="76" r="2.2" fill="#FACC15" />
                <circle cx="30" cy="76" r="2.2" fill="#FACC15" />
              </svg>
            </div>

            {/* Brushed Metallic ESP32 RF Shield Can */}
            <div className="relative flex min-h-24 flex-col justify-between rounded-lg border-2 border-zinc-400/70 bg-gradient-to-br from-zinc-200 via-zinc-300 to-zinc-400 px-3 py-2 text-zinc-900 shadow-md">
              {/* Laser-etched corner notches */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[9px] font-bold tracking-widest text-zinc-600">
                      ESPRESSIF
                    </span>
                    <span className="font-mono text-[9px] text-zinc-500">·</span>
                    <span className="font-mono text-[9px] font-semibold text-zinc-700">
                      {crystalMHz || '40 MHz'}
                    </span>
                  </div>
                  <p className="truncate font-mono text-sm font-black tracking-tight text-zinc-950">
                    {chipDescription || `${chipLabel} WROOM`}
                  </p>
                </div>

                <span
                  className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                    connected
                      ? 'bg-emerald-900/90 text-emerald-200'
                      : 'bg-zinc-800/80 text-zinc-200'
                  }`}
                >
                  {isFlashing
                    ? `WRITING ${progressPercent}%`
                    : isErasing
                      ? 'ERASING'
                      : connected
                        ? 'STUB READY'
                        : 'STANDBY'}
                </span>
              </div>

              {/* Etched Memory & MAC Specs on Shield */}
              <div className="mt-1.5 grid grid-cols-2 gap-x-3 border-t border-zinc-500/35 pt-1.5 font-mono text-[9.5px] font-semibold text-zinc-800 tabular-nums">
                <div className="truncate">
                  <span className="text-zinc-600">MAC </span>
                  <span>{mac || 'XX:XX:XX:XX:XX:XX'}</span>
                </div>
                <div className="truncate text-right">
                  <span className="text-zinc-600">SPI </span>
                  <span>
                    {flashSize || 'AUTO'}
                    {flashIdHex && flashIdHex !== '—' ? ` · ${flashIdHex}` : ''}
                  </span>
                </div>
              </div>

              {/* Visual SPI Flash Partition Map Bar */}
              <div className="mt-1.5 flex items-center gap-1">
                {partitions.slice(0, 5).map((part) => (
                  <div
                    key={part.id}
                    title={`${part.offsetHex} · ${part.label}`}
                    className={`h-1.5 flex-1 rounded-xs transition-colors ${
                      !part.enabled
                        ? 'bg-zinc-500/30'
                        : part.loaded
                          ? isFlashing
                            ? 'bg-blue-700'
                            : 'bg-emerald-700'
                          : 'bg-zinc-600/50'
                    }`}
                  />
                ))}
                <span className="ml-1 font-mono text-[8.5px] font-bold text-zinc-700 tabular-nums">
                  {loadedCount}/{partitions.length} BIN
                </span>
              </div>
            </div>

            {/* Right PCB Area: USB-UART Chip + SMD LEDs + Tactile EN/BOOT Switches + USB-C Jack */}
            <div className="flex items-center gap-2">
              {/* CP2102 / CH340 QFN Chip + 4 SMD Status LEDs */}
              <div className="hidden flex-col items-center gap-2 sm:flex">
                {/* QFN-28 USB-UART IC */}
                <div className="flex h-10 w-10 flex-col items-center justify-center rounded border border-zinc-600 bg-[#15181E] font-mono text-[7.5px] font-bold text-zinc-300 shadow-inner">
                  <span>UART</span>
                  <span className="text-[6.5px] text-zinc-500">BRIDGE</span>
                </div>

                {/* 4 Physical SMD Status LEDs */}
                <div className="grid grid-cols-2 gap-x-2 gap-y-1 font-mono text-[7px] text-zinc-400">
                  <div className="flex items-center gap-1">
                    <span
                      className={`h-2 w-2 rounded-xs border border-zinc-700 ${
                        connected
                          ? 'bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.9)]'
                          : 'bg-rose-950'
                      }`}
                    />
                    <span>PWR</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span
                      className={`h-2 w-2 rounded-xs border border-zinc-700 ${
                        connected
                          ? 'bg-blue-400 shadow-[0_0_6px_rgba(96,165,250,0.9)]'
                          : 'bg-blue-950'
                      }`}
                    />
                    <span>IO0</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span
                      className={`h-2 w-2 rounded-xs border border-zinc-700 ${
                        isActiveTx
                          ? 'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.95)]'
                          : 'bg-amber-950'
                      }`}
                    />
                    <span>TX</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span
                      className={`h-2 w-2 rounded-xs border border-zinc-700 ${
                        isFlashing || connected
                          ? 'bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.85)]'
                          : 'bg-cyan-950'
                      }`}
                    />
                    <span>RX</span>
                  </div>
                </div>
              </div>

              {/* Physical SMD Tactile Switches (EN/RST + BOOT) */}
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={onResetBoard}
                  disabled={!connected || busyAction !== 'none'}
                  title="Hard Reset Board via RTS (EN)"
                  className="group flex items-center gap-1.5 rounded border border-zinc-600 bg-[#1B222C] px-2 py-1 text-left transition-colors hover:border-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="flex h-4 w-4 items-center justify-center rounded-xs border border-zinc-400 bg-zinc-300 shadow-inner">
                    <span className="h-2 w-2 rounded-full bg-zinc-800 group-active:scale-90" />
                  </span>
                  <span className="font-mono text-[9px] font-bold text-zinc-200">EN/RST</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleConnect}
                  disabled={connecting || busyAction !== 'none'}
                  title="Masuk Download Mode / Hubungkan Bootloader (IO0)"
                  className="group flex items-center gap-1.5 rounded border border-zinc-600 bg-[#1B222C] px-2 py-1 text-left transition-colors hover:border-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="flex h-4 w-4 items-center justify-center rounded-xs border border-zinc-400 bg-zinc-300 shadow-inner">
                    <span
                      className={`h-2 w-2 rounded-full group-active:scale-90 ${
                        connected ? 'bg-emerald-600' : 'bg-zinc-800'
                      }`}
                    />
                  </span>
                  <span className="font-mono text-[9px] font-bold text-zinc-200">BOOT</span>
                </button>
              </div>

              {/* Metallic USB-C Port Receptacle on Right Edge */}
              <button
                type="button"
                onClick={onToggleConnect}
                disabled={connecting || busyAction !== 'none'}
                title={connected ? 'Putuskan USB-C Serial' : 'Hubungkan USB-C Serial'}
                className={`-mr-2 flex h-16 w-9 flex-col items-center justify-center rounded-l-md border-2 border-r-0 transition-colors ${
                  connected
                    ? 'border-emerald-400 bg-gradient-to-b from-zinc-300 via-zinc-400 to-zinc-300 text-emerald-950'
                    : 'border-zinc-400 bg-gradient-to-b from-zinc-300 via-zinc-400 to-zinc-500 text-zinc-800 hover:border-cyan-400'
                }`}
              >
                <Usb className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="mt-0.5 font-mono text-[7px] font-black tracking-tighter">
                  USB-C
                </span>
              </button>
            </div>
          </div>

          {/* Bottom 2.54mm Gold Header Pins */}
          <div className="mx-3 mt-2 grid grid-cols-[repeat(15,minmax(0,1fr))] gap-0.5" aria-hidden="true">
            {BOTTOM_PINS.map((pin) => (
              <div key={pin} className="flex flex-col items-center gap-0.5">
                <span className="hidden font-mono text-[7px] leading-none text-zinc-400 sm:block">
                  {pin}
                </span>
                <span className="h-2.5 w-2.5 rounded-full border-2 border-amber-300/85 bg-[#090F0D] shadow-xs" />
              </div>
            ))}
          </div>
        </div>

        {/* Live USB-C Data Link Indicator Strip (Right side of PCB on desktop) */}
        <div className="flex shrink-0 flex-row items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-[#0D131B] px-3 py-2 font-mono text-[10px] lg:w-36 lg:flex-col lg:items-stretch lg:py-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-zinc-500">PORT</span>
            <span className={connected ? 'font-bold text-emerald-400' : 'text-zinc-400'}>
              {connected ? 'ONLINE' : 'IDLE'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-zinc-500">BAUD</span>
            <span className="font-semibold tabular-nums text-cyan-300">{baudRate}</span>
          </div>
          <div className="hidden items-center justify-between gap-2 lg:flex">
            <span className="text-zinc-500">PROTO</span>
            <span className="text-zinc-300">SLIP/ROM</span>
          </div>
          <button
            type="button"
            onClick={onResetBoard}
            disabled={!connected || busyAction !== 'none'}
            className="inline-flex min-h-7 items-center justify-center gap-1 rounded border border-zinc-700 bg-[#151D28] px-2 text-[10px] font-bold text-zinc-200 transition-colors hover:border-cyan-500/70 hover:text-cyan-300 disabled:opacity-40"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>RTS RESET</span>
          </button>
        </div>
      </div>
    </div>
  );
}
