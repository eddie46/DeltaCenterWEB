import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Columns2, Plug, PlugZap } from 'lucide-react';
import {
  applyIncomingSerialLine,
  createInitialWaveState,
  isWebSerialSupported,
  type WaveMenuId,
  type WaveTelemetryState,
  type WebSerialPortLike,
} from '../lib/waveIdSerial';
import { HpAnalyzerBeranda, WAVE_MENUS } from './HpAnalyzerBeranda';
import {
  HpAnalyzerSubViews,
  type PowerSubMode,
  type ProbeSubMode,
  type SignalSubMode,
} from './HpAnalyzerSubViews';

interface HpAnalyzerViewProps {
  onBackHome: () => void;
}

export function HpAnalyzerView({ onBackHome }: HpAnalyzerViewProps) {
  const [activeMenu, setActiveMenu] = useState<WaveMenuId>('beranda');
  const [signalTab, setSignalTab] = useState<SignalSubMode>('OSC');
  const [state, setState] = useState<WaveTelemetryState>(() => createInitialWaveState());
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [commandHint, setCommandHint] = useState<string | null>(null);

  // Keyboard shortcut signal counters passed to instrument views
  const [hudToggleTick, setHudToggleTick] = useState(0);
  const [hudCloseTick, setHudCloseTick] = useState(0);
  const [voiceToggleTick, setVoiceToggleTick] = useState(0);
  const [spaceActionTick, setSpaceActionTick] = useState(0);

  const serialSupported = isWebSerialSupported();
  const portRef = useRef<WebSerialPortLike | null>(null);
  const readerRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);
  const writerRef = useRef<WritableStreamDefaultWriter<Uint8Array> | null>(null);
  const keepReadingRef = useRef(false);

  const applyLocalCommandFeedback = useCallback((cmd: string) => {
    setState((prev) => {
      if (cmd.startsWith('SET_PSU_VOLT:')) {
        const v = Number(cmd.slice('SET_PSU_VOLT:'.length));
        if (Number.isFinite(v)) {
          const outOn = prev.psu.ocpEnabled ? prev.psu.psuOutput : prev.psu.mbrOutput;
          return {
            ...prev,
            psu: { ...prev.psu, setVolt: v, volt: outOn ? v : prev.psu.volt },
          };
        }
      } else if (cmd.startsWith('SET_OCP:')) {
        const a = Number(cmd.slice('SET_OCP:'.length));
        if (Number.isFinite(a)) {
          return { ...prev, psu: { ...prev.psu, ocpThreshold: a } };
        }
      } else if (cmd === 'SET_PSU_OUTPUT:ON') {
        return {
          ...prev,
          psu: { ...prev.psu, psuOutput: true, volt: prev.psu.setVolt },
        };
      } else if (cmd === 'SET_PSU_OUTPUT:OFF') {
        return { ...prev, psu: { ...prev.psu, psuOutput: false, volt: 0, curr: 0 } };
      } else if (cmd === 'SET_MBR_OUTPUT:ON') {
        return {
          ...prev,
          psu: { ...prev.psu, mbrOutput: true, volt: prev.psu.setVolt },
        };
      } else if (cmd === 'SET_MBR_OUTPUT:OFF') {
        return { ...prev, psu: { ...prev.psu, mbrOutput: false, volt: 0, curr: 0 } };
      } else if (cmd === 'RESET_OCP') {
        return { ...prev, psu: { ...prev.psu, ocpTripped: false } };
      } else if (cmd === 'PWM_ON') {
        return { ...prev, psu: { ...prev.psu, pwmEnabled: true } };
      } else if (cmd === 'PWM_OFF') {
        return { ...prev, psu: { ...prev.psu, pwmEnabled: false } };
      } else if (cmd.startsWith('SET_PWM_DUR:')) {
        const ms = Number(cmd.slice('SET_PWM_DUR:'.length));
        if (Number.isFinite(ms)) {
          return { ...prev, psu: { ...prev.psu, pwmDur: ms } };
        }
      } else if (cmd.startsWith('SET_SOLDER_TEMP:')) {
        const t = Number(cmd.slice('SET_SOLDER_TEMP:'.length));
        if (Number.isFinite(t)) {
          return { ...prev, solder: { ...prev.solder, setTempC: t } };
        }
      } else if (cmd === 'SET_SOLDER_BOOST:ON') {
        return { ...prev, solder: { ...prev.solder, boost: true } };
      } else if (cmd === 'SET_SOLDER_BOOST:OFF') {
        return { ...prev, solder: { ...prev.solder, boost: false } };
      } else if (cmd === 'OSC_ON') {
        return { ...prev, osc: { ...prev.osc, running: true } };
      } else if (cmd === 'OSC_OFF') {
        return { ...prev, osc: { ...prev.osc, running: false } };
      }
      return prev;
    });
  }, []);

  const sendCommand = useCallback(
    async (cmd: string) => {
      applyLocalCommandFeedback(cmd);
      const writer = writerRef.current;
      if (!writer) {
        setCommandHint(
          'Mode pratinjau lokal aktif — hubungkan perangkat WaveID ESP32 via USB untuk sinkronisasi hardware langsung.'
        );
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
    },
    [applyLocalCommandFeedback]
  );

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
    if (activeMenu === 'multimeter' || activeMenu === 'split') {
      const probeCmdMap: Record<ProbeSubMode, string> = {
        VOLT: 'GET_VOLT',
        DIODE: 'GET_DIODE',
        OHM: 'GET_OHM',
        TEMP: 'GET_TEMP',
      };
      const cmd = probeCmdMap[state.probe.activeMode];
      pollTimer = window.setInterval(() => {
        void sendCommand(cmd);
      }, 450);
    } else if (activeMenu === 'solder') {
      pollTimer = window.setInterval(() => {
        void sendCommand('GET_SOLDER');
      }, 450);
    }

    return () => {
      window.clearInterval(pingTimer);
      if (pollTimer !== null) window.clearInterval(pollTimer);
    };
  }, [state.connected, activeMenu, state.probe.activeMode, sendCommand]);

  const handleSelectMenu = useCallback(
    (menu: Exclude<WaveMenuId, 'beranda'>) => {
      if (activeMenu === 'signal-bus' && menu !== 'signal-bus' && state.osc.running && state.connected) {
        void sendCommand('OSC_OFF');
      }
      setActiveMenu(menu);
      setCommandHint(null);
      if (!state.connected) return;

      if (menu === 'split') {
        void sendCommand('SET_MODE_PSU');
        return;
      }

      const def = WAVE_MENUS.find((m) => m.id === menu);
      if (!def) return;

      if (menu === 'psu-mbr') {
        void sendCommand('SET_MODE_PSU');
        void sendCommand(state.psu.ocpEnabled ? 'OCP_ON' : 'OCP_OFF');
      } else if (menu === 'multimeter') {
        const probeSetCmd: Record<ProbeSubMode, string> = {
          VOLT: 'SET_PROBE_VOLT',
          DIODE: 'SET_PROBE_DIODE',
          OHM: 'SET_PROBE_OHM',
          TEMP: 'SET_PROBE_TEMP',
        };
        void sendCommand(probeSetCmd[state.probe.activeMode]);
      } else if (menu === 'signal-bus') {
        if (signalTab === 'OSC') void sendCommand('OSC_ON');
        else if (signalTab === 'RFFE') void sendCommand('SET_MODE_RFFE');
        else void sendCommand('UART2_ON');
      } else {
        void sendCommand(def.command);
      }
    },
    [
      activeMenu,
      state.connected,
      state.osc.running,
      state.psu.ocpEnabled,
      state.probe.activeMode,
      signalTab,
      sendCommand,
    ]
  );

  const handleSwitchSignalTab = useCallback(
    (nextTab: SignalSubMode) => {
      if (signalTab === 'OSC' && nextTab !== 'OSC' && state.osc.running && state.connected) {
        void sendCommand('OSC_OFF');
      }
      setSignalTab(nextTab);
      if (!state.connected) return;
      if (nextTab === 'RFFE') {
        void sendCommand('SET_MODE_RFFE');
      }
    },
    [signalTab, state.osc.running, state.connected, sendCommand]
  );

  const handleSwitchProbeMode = useCallback(
    (mode: ProbeSubMode) => {
      setState((prev) => ({
        ...prev,
        probe: {
          ...prev.probe,
          activeMode: mode,
          minVal: null,
          maxVal: null,
          history: [],
        },
      }));
      const cmdMap: Record<ProbeSubMode, string> = {
        VOLT: 'SET_PROBE_VOLT',
        DIODE: 'SET_PROBE_DIODE',
        OHM: 'SET_PROBE_OHM',
        TEMP: 'SET_PROBE_TEMP',
      };
      if (state.connected) {
        void sendCommand(cmdMap[mode]);
      }
    },
    [state.connected, sendCommand]
  );

  const handleSwitchPowerMode = useCallback(
    (mode: PowerSubMode) => {
      const ocpOn = mode === 'PSU';
      setState((prev) => ({
        ...prev,
        psu: {
          ...prev.psu,
          ocpEnabled: ocpOn,
          ocpTripped: ocpOn ? prev.psu.ocpTripped : false,
        },
      }));
      if (state.connected) {
        void sendCommand('SET_MODE_PSU');
        void sendCommand(ocpOn ? 'OCP_ON' : 'OCP_OFF');
      }
    },
    [state.connected, sendCommand]
  );

  // Global Bengkel Keyboard Shortcuts (disabled while typing in inputs)
  useEffect(() => {
    if (activeMenu === 'beranda') return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'Escape') {
        setHudCloseTick((n) => n + 1);
        return;
      }

      const lower = e.key.toLowerCase();
      if (activeMenu === 'multimeter' || activeMenu === 'split') {
        if (e.key === '1') {
          handleSwitchProbeMode('VOLT');
          return;
        }
        if (e.key === '2') {
          handleSwitchProbeMode('DIODE');
          return;
        }
        if (e.key === '3') {
          handleSwitchProbeMode('OHM');
          return;
        }
        if (e.key === '4') {
          handleSwitchProbeMode('TEMP');
          return;
        }
        if (e.code === 'Space') {
          e.preventDefault();
          setSpaceActionTick((n) => n + 1);
          return;
        }
        if (lower === 'v') {
          setVoiceToggleTick((n) => n + 1);
          return;
        }
      }

      if (activeMenu === 'psu-mbr' || activeMenu === 'split') {
        if (lower === 'o') {
          const isMbr = !state.psu.ocpEnabled;
          if (isMbr) {
            void sendCommand(state.psu.mbrOutput ? 'SET_MBR_OUTPUT:OFF' : 'SET_MBR_OUTPUT:ON');
          } else {
            void sendCommand(state.psu.psuOutput ? 'SET_PSU_OUTPUT:OFF' : 'SET_PSU_OUTPUT:ON');
          }
          return;
        }
        if (lower === 'r') {
          void sendCommand('RESET_OCP');
          return;
        }
      }

      if (activeMenu === 'signal-bus') {
        if (e.key === '1') {
          handleSwitchSignalTab('OSC');
          return;
        }
        if (e.key === '2') {
          handleSwitchSignalTab('RFFE');
          return;
        }
        if (e.key === '3') {
          handleSwitchSignalTab('UART');
          return;
        }
      }

      if (lower === 'b' && (activeMenu === 'psu-mbr' || activeMenu === 'multimeter' || activeMenu === 'split')) {
        setHudToggleTick((n) => n + 1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeMenu,
    state.psu.ocpEnabled,
    state.psu.psuOutput,
    state.psu.mbrOutput,
    handleSwitchProbeMode,
    handleSwitchSignalTab,
    sendCommand,
  ]);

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

  const currentTitle =
    activeMenu === 'split'
      ? 'Mode Split · PSU + Multitester'
      : WAVE_MENUS.find((m) => m.id === activeMenu)?.label ?? 'Analisa HP';

  return (
    <div className="space-y-3">
      {/* Single unified top bar — zero stacked navigation */}
      <div className="flex flex-col gap-2 border-b border-zinc-200 pb-2.5 lg:flex-row lg:items-center lg:justify-between dark:border-zinc-800">
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (activeMenu === 'signal-bus' && state.osc.running && state.connected) {
                void sendCommand('OSC_OFF');
              }
              setActiveMenu('beranda');
            }}
            className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-zinc-600 transition-colors hover:text-blue-600 whitespace-nowrap dark:text-zinc-300 dark:hover:text-blue-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Beranda Alat</span>
          </button>
          <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">
            /
          </span>
          <span className="font-display text-sm font-semibold text-zinc-950 whitespace-nowrap dark:text-zinc-50">
            {currentTitle}
          </span>
        </div>

        {/* Compact horizontal switcher: Split + 9 tools */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0">
          <button
            type="button"
            onClick={() => handleSelectMenu('split')}
            title="Mode Split PSU + Multitester Bersamaan"
            className={`inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeMenu === 'split'
                ? 'bg-blue-600 text-white'
                : 'border border-blue-600/30 text-blue-700 hover:bg-blue-600/10 dark:border-blue-400/30 dark:text-blue-300'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Split</span>
          </button>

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

        {/* USB Connection Control */}
        <div className="flex items-center gap-2 shrink-0">
          {state.connected ? (
            <button
              type="button"
              onClick={disconnectSerial}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-700 transition-colors hover:border-red-400 hover:bg-red-500/10 hover:text-red-600 whitespace-nowrap dark:text-emerald-400 dark:hover:text-red-400"
            >
              <Plug className="h-3.5 w-3.5" aria-hidden="true" />
              <span>USB OK</span>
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
        signalTab={signalTab}
        state={state}
        hudToggleTick={hudToggleTick}
        hudCloseTick={hudCloseTick}
        voiceToggleTick={voiceToggleTick}
        spaceActionTick={spaceActionTick}
        onSendCommand={sendCommand}
        onSwitchProbeMode={handleSwitchProbeMode}
        onSwitchPowerMode={handleSwitchPowerMode}
        onSwitchSignalTab={handleSwitchSignalTab}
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
