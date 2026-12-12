import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Plug, PlugZap } from 'lucide-react';
import {
  applyIncomingSerialLine,
  createInitialWaveState,
  isWebSerialSupported,
  type WaveMenuId,
  type WaveTelemetryState,
  type WebSerialPortLike,
} from '../lib/waveIdSerial';
import { HpAnalyzerBeranda, WAVE_MENUS } from './HpAnalyzerBeranda';
import { HpAnalyzerSubViews } from './HpAnalyzerSubViews';

interface HpAnalyzerViewProps {
  onBackHome: () => void;
}

export function HpAnalyzerView({ onBackHome }: HpAnalyzerViewProps) {
  const [activeMenu, setActiveMenu] = useState<WaveMenuId>('beranda');
  const [state, setState] = useState<WaveTelemetryState>(() => createInitialWaveState());
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [commandHint, setCommandHint] = useState<string | null>(null);

  const serialSupported = isWebSerialSupported();
  const portRef = useRef<WebSerialPortLike | null>(null);
  const readerRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);
  const writerRef = useRef<WritableStreamDefaultWriter<Uint8Array> | null>(null);
  const keepReadingRef = useRef(false);

  const sendCommand = useCallback(async (cmd: string) => {
    const writer = writerRef.current;
    if (!writer) {
      setCommandHint('Hubungkan perangkat WaveID ESP32 via USB terlebih dahulu untuk mengirim perintah.');
      return;
    }
    setCommandHint(null);
    try {
      const encoded = new TextEncoder().encode(`${cmd}\n`);
      await writer.write(encoded);
      setState((prev) => ({
        ...prev,
        rawLog: [...prev.rawLog.slice(-79), `> ${cmd}`],
      }));
    } catch {
      setConnectionError('Gagal mengirim perintah ke port USB serial.');
    }
  }, []);

  const disconnectSerial = useCallback(async () => {
    keepReadingRef.current = false;
    try {
      if (readerRef.current) {
        await readerRef.current.cancel();
        readerRef.current.releaseLock();
        readerRef.current = null;
      }
    } catch {
      // Abaikan error saat menutup reader
    }
    try {
      if (writerRef.current) {
        writerRef.current.releaseLock();
        writerRef.current = null;
      }
    } catch {
      // Abaikan error saat melepas writer
    }
    try {
      if (portRef.current) {
        await portRef.current.close();
        portRef.current = null;
      }
    } catch {
      // Abaikan error saat menutup port
    }
    setState((prev) => ({
      ...prev,
      connected: false,
      portLabel: 'Belum terhubung',
      osc: { ...prev.osc, running: false },
    }));
  }, []);

  const connectSerial = useCallback(async () => {
    const navSerial = (
      navigator as Navigator & {
        serial?: { requestPort: () => Promise<WebSerialPortLike> };
      }
    ).serial;

    if (!navSerial) {
      setConnectionError(
        'Browser ini tidak mendukung Web Serial API. Gunakan Google Chrome atau Microsoft Edge versi desktop.'
      );
      return;
    }

    setIsConnecting(true);
    setConnectionError(null);
    setCommandHint(null);

    try {
      const port = await navSerial.requestPort();
      await port.open({ baudRate: 115200 });
      portRef.current = port;

      const info = port.getInfo?.();
      const label = info?.usbVendorId
        ? `USB 0x${info.usbVendorId.toString(16).toUpperCase()}`
        : 'USB Serial 115200';

      if (port.writable) {
        writerRef.current = port.writable.getWriter();
      }

      setState((prev) => ({
        ...prev,
        connected: true,
        portLabel: label,
      }));

      // Initial WaveID V3 handshake
      if (writerRef.current) {
        const encoder = new TextEncoder();
        for (const initCmd of [
          'FW_VER?',
          'SENSOR_CHECK',
          'GET_ALL_SETTINGS',
          'GET_FAN',
          'WIFI:STATUS',
        ]) {
          await writerRef.current.write(encoder.encode(`${initCmd}\n`));
        }
      }

      // Start background serial read loop
      if (port.readable) {
        keepReadingRef.current = true;
        const reader = port.readable.getReader();
        readerRef.current = reader;
        const decoder = new TextDecoder();
        let buffer = '';

        (async () => {
          try {
            while (keepReadingRef.current) {
              const { value, done } = await reader.read();
              if (done) break;
              if (!value) continue;
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split(/\r?\n/);
              buffer = lines.pop() ?? '';
              if (lines.length > 0) {
                setState((prev) => {
                  let next = prev;
                  for (const line of lines) {
                    next = applyIncomingSerialLine(next, line);
                  }
                  return next;
                });
              }
            }
          } catch {
            if (keepReadingRef.current) {
              setConnectionError('Koneksi USB serial terputus. Periksa kabel data ESP32.');
            }
          } finally {
            if (keepReadingRef.current) {
              await disconnectSerial();
            }
          }
        })();
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'NotFoundError') {
        setConnectionError(null);
      } else {
        setConnectionError(
          'Tidak dapat membuka port USB serial. Pastikan port tidak dipakai aplikasi lain.'
        );
      }
    } finally {
      setIsConnecting(false);
    }
  }, [disconnectSerial]);

  // Clean up USB connection on unmount
  useEffect(() => {
    return () => {
      void disconnectSerial();
    };
  }, [disconnectSerial]);

  // Keep-alive heartbeat & active screen telemetry polling when connected
  useEffect(() => {
    if (!state.connected) return;

    const pingTimer = window.setInterval(() => {
      void sendCommand('{"ping":1}');
    }, 4000);

    let pollTimer: number | null = null;
    if (
      activeMenu === 'volt' ||
      activeMenu === 'diode' ||
      activeMenu === 'ohm' ||
      activeMenu === 'temp' ||
      activeMenu === 'solder'
    ) {
      const cmdMap = {
        volt: 'GET_VOLT',
        diode: 'GET_DIODE',
        ohm: 'GET_OHM',
        temp: 'GET_TEMP',
        solder: 'GET_SOLDER',
      } as const;
      pollTimer = window.setInterval(() => {
        void sendCommand(cmdMap[activeMenu]);
      }, 450);
    }

    return () => {
      window.clearInterval(pingTimer);
      if (pollTimer !== null) window.clearInterval(pollTimer);
    };
  }, [state.connected, activeMenu, sendCommand]);

  const handleSelectMenu = useCallback(
    (menu: Exclude<WaveMenuId, 'beranda'>) => {
      setActiveMenu(menu);
      setCommandHint(null);
      if (!state.connected) return;

      const def = WAVE_MENUS.find((m) => m.id === menu);
      if (!def) return;

      if (menu === 'mbr') {
        void sendCommand('SET_MODE_PSU');
        void sendCommand('OCP_OFF');
      } else if (menu === 'psu') {
        void sendCommand('SET_MODE_PSU');
        void sendCommand('OCP_ON');
      } else {
        void sendCommand(def.command);
      }
    },
    [state.connected, sendCommand]
  );

  if (activeMenu === 'beranda') {
    return (
      <HpAnalyzerBeranda
        state={state}
        serialSupported={serialSupported}
        connectionError={connectionError}
        isConnecting={isConnecting}
        onConnect={connectSerial}
        onDisconnect={disconnectSerial}
        onSelectMenu={handleSelectMenu}
        onBackHome={onBackHome}
      />
    );
  }

  const currentMenuDef = WAVE_MENUS.find((m) => m.id === activeMenu);

  return (
    <div className="space-y-5">
      {/* Single unified top bar — zero stacked navigation */}
      <div className="flex flex-col gap-3 border-b border-zinc-200 pb-4 lg:flex-row lg:items-center lg:justify-between dark:border-zinc-800">
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (activeMenu === 'osc' && state.connected) {
                void sendCommand('OSC_OFF');
              }
              setActiveMenu('beranda');
            }}
            className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-zinc-600 transition-colors hover:text-blue-600 whitespace-nowrap dark:text-zinc-300 dark:hover:text-blue-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Beranda Analisa HP</span>
          </button>
          <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">
            /
          </span>
          <span className="font-display text-sm font-semibold text-zinc-950 whitespace-nowrap dark:text-zinc-50">
            {currentMenuDef?.label}
          </span>
        </div>

        {/* Compact horizontal icon menu switcher */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0">
          {WAVE_MENUS.map((m) => {
            const Icon = m.icon;
            const active = activeMenu === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => handleSelectMenu(m.id)}
                title={m.label}
                className={`inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800/80 dark:hover:text-zinc-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{m.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Compact USB button */}
        <div className="shrink-0">
          {state.connected ? (
            <button
              type="button"
              onClick={disconnectSerial}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-700 transition-colors hover:border-red-400 hover:bg-red-500/10 hover:text-red-600 whitespace-nowrap dark:text-emerald-400 dark:hover:text-red-400"
            >
              <Plug className="h-3.5 w-3.5" aria-hidden="true" />
              <span>USB Terhubung</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={connectSerial}
              disabled={isConnecting || !serialSupported}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
            >
              <PlugZap className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isConnecting ? 'Menghubungkan...' : 'Hubungkan USB'}</span>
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

      {commandHint && !state.connected && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
          {commandHint}
        </p>
      )}

      <HpAnalyzerSubViews
        activeMenu={activeMenu}
        state={state}
        onSendCommand={sendCommand}
        onSelectMenu={handleSelectMenu}
        onClearUart={() =>
          setState((prev) => ({ ...prev, uart: { ...prev.uart, lines: [] } }))
        }
        onClearOsc={() =>
          setState((prev) => ({ ...prev, osc: { ...prev.osc, samples: [], lastVolt: 0 } }))
        }
        onResetPowerCurve={(channel) =>
          setState((prev) =>
            channel === 'usb'
              ? { ...prev, usb: { ...prev.usb, history: [], peakCurr: 0 } }
              : { ...prev, psu: { ...prev.psu, history: [], peakCurr: 0 } }
          )
        }
        onResetProbeMinMax={() =>
          setState((prev) => ({
            ...prev,
            probe: { ...prev.probe, minVal: null, maxVal: null, history: [] },
          }))
        }
        onMarkRffeScanning={() =>
          setState((prev) => ({ ...prev, rffe: { ...prev.rffe, scanning: true } }))
        }
      />
    </div>
  );
}
