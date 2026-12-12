import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Plus,
  RefreshCw,
  Send,
  Settings,
  Trash2,
  Wifi,
} from 'lucide-react';
import type { WaveMenuId, WaveTelemetryState } from '../lib/waveIdSerial';
import { PowerCurveCanvas, SolderThermalCanvas } from './HpBenchCharts';
import { BenchPsuFaceplate } from './BenchPsuFaceplate';
import { DigitalMultimeterFaceplate } from './DigitalMultimeterFaceplate';
import { FpcPinoutChecker } from './FpcPinoutChecker';
import { MicroscopeHudModal } from './MicroscopeHudModal';
import { UsbDoctorFaceplate } from './UsbDoctorFaceplate';
import { SignalBusFaceplate } from './SignalBusFaceplate';
import { SolderStationFaceplate } from './SolderStationFaceplate';
import { SpeakerGeneratorFaceplate } from './SpeakerGeneratorFaceplate';
import { HardwareSettingFaceplate } from './HardwareSettingFaceplate';

export type ProbeSubMode = 'VOLT' | 'DIODE' | 'OHM' | 'TEMP';
export type PowerSubMode = 'PSU' | 'MBR';
export type SignalSubMode = 'OSC' | 'RFFE' | 'UART';

interface HpAnalyzerSubViewsProps {
  activeMenu: Exclude<WaveMenuId, 'beranda'>;
  signalTab: SignalSubMode;
  state: WaveTelemetryState;
  hudToggleTick: number;
  hudCloseTick: number;
  voiceToggleTick: number;
  spaceActionTick: number;
  onSendCommand: (cmd: string) => Promise<void>;
  onSwitchProbeMode: (mode: ProbeSubMode) => void;
  onSwitchPowerMode: (mode: PowerSubMode) => void;
  onSwitchSignalTab: (mode: SignalSubMode) => void;
  onClearUart: () => void;
  onClearOsc: () => void;
  onResetPowerCurve: (channel: 'usb' | 'psu') => void;
  onResetProbeMinMax: () => void;
  onMarkRffeScanning: () => void;
}

interface ProbeLogEntry {
  id: string;
  point: string;
  mode: string;
  value: string;
  time: string;
}

const PSU_RAIL_PRESETS = [
  { v: 1.8, tag: 'VIO / 1V8' },
  { v: 3.0, tag: 'VREG 3V0' },
  { v: 4.0, tag: 'VPH_PWR' },
  { v: 4.2, tag: 'VBAT HP' },
  { v: 5.0, tag: 'VBUS 5V' },
  { v: 7.0, tag: '7.0 V' },
  { v: 12.0, tag: '12V / C210' },
  { v: 18.0, tag: '18V / QC' },
];

const MBR_RAIL_PRESETS = [
  { v: 1.0, tag: 'CPU / VDD' },
  { v: 1.8, tag: 'VIO 1.8V' },
  { v: 3.0, tag: 'VREG 3.0V' },
  { v: 4.0, tag: 'VPH_PWR' },
  { v: 4.2, tag: 'VBAT 4.2V' },
  { v: 5.0, tag: 'VBUS 5.0V' },
];

const PWM_DURATIONS = [50, 100, 250, 500, 1000, 2000, 3000, 5000];
const SOLDER_PRESETS = [200, 280, 300, 320, 350, 380];
const AUDIO_MODES = ['BUZZER', 'LOUD', 'SPEAKER', 'MARIO', 'NOKIA', 'SOFT', 'MUTE'] as const;
const FAN_MODES = ['AUTO', 'LOAD', 'ON', 'OFF'] as const;
const DISP_MODES = ['AUTO', 'DUAL', 'TFT', 'OLED'] as const;

const HP_DIODE_REFERENCES = [
  { rail: 'VBAT / VPH_PWR', normal: '0.350 – 0.450 V', note: '< 0.050 V = Short penuh' },
  { rail: 'USB D+ / D- (Data)', normal: '0.450 – 0.680 V', note: 'Harus seimbang kiri-kanan' },
  { rail: 'I2C SDA / SCL', normal: '0.420 – 0.560 V', note: 'OL = jalur putus / pull-up' },
  { rail: 'MIPI LCD / Kamera', normal: '0.350 – 0.520 V', note: 'Cek EMI filter jika OL' },
  { rail: 'Buck CPU / GPU', normal: '0.020 – 0.120 V', note: 'Impedansi rendah (normal)' },
];

export function HpAnalyzerSubViews({
  activeMenu,
  signalTab,
  state,
  hudToggleTick,
  hudCloseTick,
  voiceToggleTick,
  spaceActionTick,
  onSendCommand,
  onSwitchProbeMode,
  onSwitchPowerMode,
  onSwitchSignalTab,
  onClearUart,
  onClearOsc,
  onResetPowerCurve,
  onResetProbeMinMax,
  onMarkRffeScanning,
}: HpAnalyzerSubViewsProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Unified PSU / MBR inputs
  const [customVolt, setCustomVolt] = useState(state.psu.setVolt.toFixed(2));
  const [ocpInput, setOcpInput] = useState(state.psu.ocpThreshold.toFixed(1));
  const [usbViewCap, setUsbViewCap] = useState(false);

  // Unified Multimeter DMM states + Indonesian Voice Readout + Microscope HUD
  const [dmmHold, setDmmHold] = useState(false);
  const [heldReading, setHeldReading] = useState<string | null>(null);
  const [audioBeepEnabled, setAudioBeepEnabled] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [hudMode, setHudMode] = useState<'psu' | 'multimeter' | null>(null);
  const [showSplitFpc, setShowSplitFpc] = useState(false);
  const [dmmInfoTab, setDmmInfoTab] = useState<'log' | 'ref'>('log');
  const [pinLabel, setPinLabel] = useState('');
  const [probeLogs, setProbeLogs] = useState<ProbeLogEntry[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const lastSpokenRef = useRef<{ text: string; ts: number }>({ text: '', ts: 0 });

  // DSO trigger state
  const [oscTriggerV, setOscTriggerV] = useState(1.8);

  // Solder inputs
  const [solderTargetInput, setSolderTargetInput] = useState(String(state.solder.setTempC));

  // UART filter
  const [uartFilter, setUartFilter] = useState('');
  const uartBottomRef = useRef<HTMLDivElement | null>(null);

  // Speaker custom tone
  const [toneFreq, setToneFreq] = useState(1000);
  const [toneDur, setToneDur] = useState('400');

  // Settings inputs
  const [volumeVal, setVolumeVal] = useState(state.settings.soundVolume);
  const [ledBright, setLedBright] = useState(state.settings.ledBright);
  const [ledCount, setLedCount] = useState(String(state.settings.ledCount));
  const [wifiSsid, setWifiSsid] = useState(state.settings.wifiSsid);
  const [wifiPass, setWifiPass] = useState('');
  const [manualCmd, setManualCmd] = useState('');
  const [confirmAction, setConfirmAction] = useState<'reset_cal' | 'restart' | null>(null);

  useEffect(() => {
    setCustomVolt(state.psu.setVolt.toFixed(2));
  }, [state.psu.setVolt]);

  useEffect(() => {
    setOcpInput(state.psu.ocpThreshold.toFixed(1));
  }, [state.psu.ocpThreshold]);

  useEffect(() => {
    setSolderTargetInput(String(state.solder.setTempC));
  }, [state.solder.setTempC]);

  useEffect(() => {
    setVolumeVal(state.settings.soundVolume);
  }, [state.settings.soundVolume]);

  useEffect(() => {
    setLedBright(state.settings.ledBright);
  }, [state.settings.ledBright]);

  useEffect(() => {
    setLedCount(String(state.settings.ledCount));
  }, [state.settings.ledCount]);

  useEffect(() => {
    if (state.settings.wifiSsid) setWifiSsid(state.settings.wifiSsid);
  }, [state.settings.wifiSsid]);

  // Sync keyboard shortcut signals from parent
  useEffect(() => {
    if (hudToggleTick > 0) {
      setHudMode((prev) => {
        if (prev) return null;
        return activeMenu === 'psu-mbr' ? 'psu' : 'multimeter';
      });
    }
  }, [hudToggleTick, activeMenu]);

  useEffect(() => {
    if (hudCloseTick > 0) setHudMode(null);
  }, [hudCloseTick]);

  useEffect(() => {
    if (voiceToggleTick > 0) setVoiceEnabled((v) => !v);
  }, [voiceToggleTick]);

  // Audible continuity beep in Multimeter Diode mode when SHORT is detected
  useEffect(() => {
    if (
      !audioBeepEnabled ||
      (activeMenu !== 'multimeter' && activeMenu !== 'split') ||
      state.probe.activeMode !== 'DIODE' ||
      state.probe.diodeState !== 'SHORT'
    ) {
      return;
    }
    try {
      const ctx = audioCtxRef.current ?? new AudioContext();
      audioCtxRef.current = ctx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = 2400;
      gain.gain.value = 0.06;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.12);
    } catch {
      // Abaikan jika browser membatasi Web Audio
    }
  }, [
    audioBeepEnabled,
    activeMenu,
    state.probe.activeMode,
    state.probe.diodeState,
    state.probe.diodeVdrop,
  ]);

  // Indonesian Voice Readout (Web Speech API) for eyes-on-microscope probing
  useEffect(() => {
    if (
      !voiceEnabled ||
      dmmHold ||
      (activeMenu !== 'multimeter' && activeMenu !== 'split') ||
      typeof window === 'undefined' ||
      !('speechSynthesis' in window)
    ) {
      return;
    }

    const mode = state.probe.activeMode;
    let spoken = '';
    if (mode === 'DIODE') {
      if (state.probe.diodeState === 'SHORT') spoken = 'Short';
      else if (state.probe.diodeState === 'OPEN') spoken = 'Open line';
      else spoken = `${state.probe.diodeVdrop.toFixed(2).replace('.', ' koma ')} volt`;
    } else if (mode === 'VOLT') {
      spoken = `${state.probe.volt.toFixed(2).replace('.', ' koma ')} volt`;
    } else if (mode === 'OHM') {
      spoken = state.probe.ohmOpen
        ? 'Open line'
        : state.probe.ohmValue >= 1000
          ? `${(state.probe.ohmValue / 1000).toFixed(1).replace('.', ' koma ')} kilo ohm`
          : `${Math.round(state.probe.ohmValue)} ohm`;
    } else {
      spoken = state.probe.tempValid ? `${Math.round(state.probe.tempC)} derajat` : 'Probe terbuka';
    }

    const now = Date.now();
    if (spoken === lastSpokenRef.current.text && now - lastSpokenRef.current.ts < 3500) return;
    if (now - lastSpokenRef.current.ts < 1500) return;

    lastSpokenRef.current = { text: spoken, ts: now };
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(spoken);
      utter.lang = 'id-ID';
      utter.rate = 1.1;
      window.speechSynthesis.speak(utter);
    } catch {
      // Abaikan jika browser tidak mengizinkan speech synthesis
    }
  }, [
    voiceEnabled,
    dmmHold,
    activeMenu,
    state.probe.activeMode,
    state.probe.volt,
    state.probe.diodeState,
    state.probe.diodeVdrop,
    state.probe.ohmOpen,
    state.probe.ohmValue,
    state.probe.tempValid,
    state.probe.tempC,
  ]);

  // Auto-scroll UART2 log
  useEffect(() => {
    if (activeMenu === 'signal-bus' && signalTab === 'UART' && !uartFilter.trim()) {
      uartBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeMenu, signalTab, state.uart.lines.length, uartFilter]);

  const handleTogglePowerOutputGlobal = () => {
    const isMbrMode = !state.psu.ocpEnabled;
    if (isMbrMode) {
      void onSendCommand(state.psu.mbrOutput ? 'SET_MBR_OUTPUT:OFF' : 'SET_MBR_OUTPUT:ON');
    } else {
      void onSendCommand(state.psu.psuOutput ? 'SET_PSU_OUTPUT:OFF' : 'SET_PSU_OUTPUT:ON');
    }
  };

  const getCurrentLiveProbeReading = () => {
    const mode = state.probe.activeMode;
    if (mode === 'VOLT') return state.probe.voltDisplay;
    if (mode === 'DIODE')
      return state.probe.diodeState === 'SHORT' ? 'SHORT 0.000V' : state.probe.diodeDisplay;
    if (mode === 'OHM') return state.probe.ohmDisplay;
    return state.probe.tempDisplay;
  };

  const handleToggleHoldGlobal = () => {
    if (dmmHold) {
      setDmmHold(false);
      setHeldReading(null);
    } else {
      setDmmHold(true);
      setHeldReading(getCurrentLiveProbeReading());
    }
  };

  const handleSelectDmmRangeGlobal = (nextMode: ProbeSubMode) => {
    setDmmHold(false);
    setHeldReading(null);
    onSwitchProbeMode(nextMode);
  };

  const renderHudModal = () =>
    hudMode ? (
      <MicroscopeHudModal
        mode={hudMode}
        state={state}
        holdActive={dmmHold}
        heldValue={heldReading}
        beepEnabled={audioBeepEnabled}
        voiceEnabled={voiceEnabled}
        onClose={() => setHudMode(null)}
        onToggleOutput={handleTogglePowerOutputGlobal}
        onSetVoltage={(v) => {
          setCustomVolt(v.toFixed(2));
          void onSendCommand(`SET_PSU_VOLT:${v.toFixed(2)}`);
        }}
        onSelectDmmMode={handleSelectDmmRangeGlobal}
        onToggleHold={handleToggleHoldGlobal}
        onToggleBeep={() => setAudioBeepEnabled((v) => !v)}
        onToggleVoice={() => setVoiceEnabled((v) => !v)}
      />
    ) : null;

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Abaikan jika clipboard tidak diizinkan
    }
  };

  // =========================================================================
  // 0. MODE SPLIT MEJA KERJA (BENCH PSU + MULTITESTER BERSAMAAN)
  // =========================================================================
  if (activeMenu === 'split') {
    const isMbrMode = !state.psu.ocpEnabled;
    const probePollMap: Record<ProbeSubMode, string> = {
      VOLT: 'GET_VOLT',
      DIODE: 'GET_DIODE',
      OHM: 'GET_OHM',
      TEMP: 'GET_TEMP',
    };

    return (
      <div className="space-y-3">
        {renderHudModal()}

        <div className="grid grid-cols-1 items-start gap-3.5 xl:grid-cols-12">
          <div className="space-y-3 xl:col-span-7">
            <BenchPsuFaceplate
              state={state}
              compact
              onToggleOutput={handleTogglePowerOutputGlobal}
              onSwitchMode={onSwitchPowerMode}
              onSetVoltage={(v) => {
                setCustomVolt(v.toFixed(2));
                void onSendCommand(`SET_PSU_VOLT:${v.toFixed(2)}`);
              }}
              onSetOcp={(a) => {
                setOcpInput(a.toFixed(1));
                void onSendCommand(`SET_OCP:${a.toFixed(1)}`);
              }}
              onResetOcp={() => void onSendCommand('RESET_OCP')}
              onOpenHud={() => setHudMode('psu')}
            />

            <PowerCurveCanvas
              history={state.psu.history}
              maxCurrentScale={isMbrMode ? 5.0 : Math.max(2.0, state.psu.ocpThreshold)}
              maxVoltScale={Math.max(5.0, state.psu.setVolt + 1)}
              compact
              emptyHint="Kurva arus boot HP (mA) aktif bersamaan saat Anda mengukur jalur PCB dengan Multitester di kanan."
            />
          </div>

          <div className="xl:col-span-5">
            <DigitalMultimeterFaceplate
              state={state}
              holdActive={dmmHold}
              heldValue={heldReading}
              beepEnabled={audioBeepEnabled}
              voiceEnabled={voiceEnabled}
              onSelectMode={handleSelectDmmRangeGlobal}
              onToggleHold={handleToggleHoldGlobal}
              onResetMinMax={onResetProbeMinMax}
              onPollRead={() => void onSendCommand(probePollMap[state.probe.activeMode])}
              onZeroProbe={() => void onSendCommand('DIODE_OHM_ZERO')}
              onToggleBeep={() => setAudioBeepEnabled((v) => !v)}
              onToggleVoice={() => setVoiceEnabled((v) => !v)}
              onOpenHud={() => setHudMode('multimeter')}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
            Shortcut: [1–4] Mode DMM · [Spasi] Rekam Pin FPC · [O] Output PSU · [R] Reset OCP · [V] Suara · [B] Layar Besar
          </p>
          <button
            type="button"
            onClick={() => setShowSplitFpc((v) => !v)}
            className="min-h-8 rounded-lg border border-zinc-200 bg-white px-3 font-mono text-[11px] font-semibold text-zinc-700 transition-colors hover:border-blue-600 hover:text-blue-600 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-200 dark:hover:border-blue-400"
          >
            {showSplitFpc ? 'Sembunyikan Peta Pin FPC' : 'Buka Peta Pin FPC'}
          </button>
        </div>

        {showSplitFpc && (
          <FpcPinoutChecker state={state} captureTriggerTick={spaceActionTick} />
        )}
      </div>
    );
  }

  // =========================================================================
  // 1. USB DOCTOR (2D POWER-Z USB-C INLINE METER FACEPLATE)
  // =========================================================================
  if (activeMenu === 'usb') {
    return (
      <div className="grid grid-cols-1 items-start gap-3.5 xl:grid-cols-12">
        <div className="space-y-3 xl:col-span-8">
          <UsbDoctorFaceplate
            state={state}
            usbViewCap={usbViewCap}
            onActivateUsb={() => void onSendCommand('SET_MODE_USB')}
            onToggleView={() => {
              const next = !usbViewCap;
              setUsbViewCap(next);
              void onSendCommand(next ? 'USB_VIEW_CAP' : 'USB_VIEW_STD');
            }}
            onSetFastRate={(fast) => void onSendCommand(fast ? 'REC_FAST:USB:10' : 'REC_FAST:OFF')}
            onResetMah={() => void onSendCommand('RESET_MAH')}
            onResetCurve={() => onResetPowerCurve('usb')}
          />

          <PowerCurveCanvas
            history={state.usb.history}
            maxCurrentScale={3.0}
            maxVoltScale={12.0}
            compact
            emptyHint="Colokkan kabel charger HP ke port USB Doctor WaveID untuk melihat kurva VBUS & Arus."
          />
        </div>

        <div className="xl:col-span-4">
          <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-2.5 text-xs dark:border-zinc-800 dark:bg-[#111114]">
            <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Panduan Cepat Analisa Cas HP
            </h3>
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              <div className="py-2">
                <p className="font-mono font-semibold text-zinc-800 dark:text-zinc-200">
                  5.0V · 0.00A
                </p>
                <p className="text-zinc-500 dark:text-zinc-400">
                  Konektor cas putus, fleksibel board bawah, atau jalur VBUS open.
                </p>
              </div>
              <div className="py-2">
                <p className="font-mono font-semibold text-zinc-800 dark:text-zinc-200">
                  5.0V · 0.45A (Mentok)
                </p>
                <p className="text-zinc-500 dark:text-zinc-400">
                  Cek jalur D+/D- (fake charging) atau komunikasi IC Charger / Tristar.
                </p>
              </div>
              <div className="py-2">
                <p className="font-mono font-semibold text-zinc-800 dark:text-zinc-200">
                  9.0V / 12V · 1.5A+
                </p>
                <p className="text-zinc-500 dark:text-zinc-400">
                  Negosiasi Quick Charge / PD normal, baterai &amp; IC cas sehat.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. UNIFIED PSU & MBR SHORT KILLER MENU
  // =========================================================================
  if (activeMenu === 'psu-mbr') {
    const isMbrMode = !state.psu.ocpEnabled;
    const activePresets = isMbrMode ? MBR_RAIL_PRESETS : PSU_RAIL_PRESETS;

    return (
      <div className="space-y-2.5">
        {renderHudModal()}

        <div className="grid grid-cols-1 items-start gap-3.5 xl:grid-cols-12">
          {/* LEFT 8 COLS: Clean 2D Bench PSU + Live Power Curve in One Glance */}
          <div className="space-y-3 xl:col-span-8">
            <BenchPsuFaceplate
              state={state}
              onToggleOutput={handleTogglePowerOutputGlobal}
              onSwitchMode={onSwitchPowerMode}
              onSetVoltage={(v) => {
                setCustomVolt(v.toFixed(2));
                void onSendCommand(`SET_PSU_VOLT:${v.toFixed(2)}`);
              }}
              onSetOcp={(a) => {
                setOcpInput(a.toFixed(1));
                void onSendCommand(`SET_OCP:${a.toFixed(1)}`);
              }}
              onResetOcp={() => void onSendCommand('RESET_OCP')}
              onOpenHud={() => setHudMode('psu')}
            />

            {state.psu.ocpTripped && !isMbrMode && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-400 bg-red-50 px-4 py-2.5 dark:border-red-900/70 dark:bg-red-950/50">
                <div className="flex items-center gap-2.5 text-red-700 dark:text-red-300">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <p className="text-xs font-semibold">
                    OCP Trip (&gt;{state.psu.ocpThreshold.toFixed(1)}A) — Periksa short VBAT/VPH_PWR atau pindah ke Mode MBR.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSendCommand('RESET_OCP')}
                  className="min-h-8 rounded-lg bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700"
                >
                  Reset OCP (R)
                </button>
              </div>
            )}

            <PowerCurveCanvas
              history={state.psu.history}
              maxCurrentScale={isMbrMode ? 5.0 : Math.max(2.0, state.psu.ocpThreshold)}
              maxVoltScale={Math.max(5.0, state.psu.setVolt + 1)}
              compact
              emptyHint={
                isMbrMode
                  ? 'Grafik lonjakan arus short MBR akan tampil saat injeksi aktif.'
                  : 'Aktifkan Output PSU & tekan power HP untuk memantau kurva arus boot mA.'
              }
            />
          </div>

          {/* RIGHT 4 COLS: Rail Presets + Mode-Specific Controls */}
          <div className="xl:col-span-4">
            <div className="rounded-xl border border-zinc-200 bg-white p-3.5 space-y-3 dark:border-zinc-800 dark:bg-[#111114]">
              <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {isMbrMode ? 'Preset Tegangan Jalur Short HP' : 'Preset Jalur Tegangan HP'}
              </h3>
              <div className="grid grid-cols-2 gap-1.5">
                {activePresets.map((preset) => {
                  const active = Math.abs(state.psu.setVolt - preset.v) < 0.05;
                  return (
                    <button
                      key={preset.v}
                      type="button"
                      onClick={() => {
                        setCustomVolt(preset.v.toFixed(2));
                        onSendCommand(`SET_PSU_VOLT:${preset.v.toFixed(2)}`);
                      }}
                      className={`flex min-h-9 flex-col items-start justify-center rounded-lg border px-2.5 py-1 text-left transition-colors ${
                        active
                          ? isMbrMode
                            ? 'border-red-600 bg-red-600 text-white'
                            : 'border-blue-600 bg-blue-600 text-white'
                          : 'border-zinc-200 bg-[#FAFAFA] text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-200'
                      }`}
                    >
                      <span className="font-mono text-xs font-bold tabular-nums">
                        {preset.v.toFixed(1)} V
                      </span>
                      <span
                        className={`text-[10px] ${
                          active ? 'text-white/80' : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {preset.tag}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="border-t border-zinc-200 pt-2.5 space-y-2.5 dark:border-zinc-800">
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                    Tegangan Custom (1.25 – 30.00 V)
                  </label>
                  <div className="mt-1 flex gap-1.5">
                    <input
                      type="number"
                      step="0.1"
                      min="1.25"
                      max="30"
                      value={customVolt}
                      onChange={(e) => setCustomVolt(e.target.value)}
                      className="w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-2.5 py-1.5 font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const val = Math.min(30, Math.max(1.25, Number(customVolt) || 4.2));
                        onSendCommand(`SET_PSU_VOLT:${val.toFixed(2)}`);
                      }}
                      className="min-h-8 shrink-0 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Set V
                    </button>
                  </div>
                </div>

                {!isMbrMode ? (
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                      Batas Proteksi OCP (0.5 – 10.0 A)
                    </label>
                    <div className="mt-1 flex gap-1.5">
                      <input
                        type="number"
                        step="0.1"
                        min="0.5"
                        max="10"
                        value={ocpInput}
                        onChange={(e) => setOcpInput(e.target.value)}
                        className="w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-2.5 py-1.5 font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const val = Math.min(10, Math.max(0.5, Number(ocpInput) || 3.0));
                          onSendCommand(`SET_OCP:${val.toFixed(1)}`);
                        }}
                        className="min-h-8 shrink-0 rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
                      >
                        Set A
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div>
                      <p className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                        Pola Injeksi MBR
                      </p>
                      <div className="mt-1 grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSendCommand('PWM_OFF')}
                          className={`min-h-8 rounded-lg border text-xs font-semibold ${
                            !state.psu.pwmEnabled
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-zinc-200 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300'
                          }`}
                        >
                          DC Kontinu
                        </button>
                        <button
                          type="button"
                          onClick={() => onSendCommand('PWM_ON')}
                          className={`min-h-8 rounded-lg border text-xs font-semibold ${
                            state.psu.pwmEnabled
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-zinc-200 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300'
                          }`}
                        >
                          Pulse Denyut
                        </button>
                      </div>
                    </div>

                    <div>
                      <p className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                        Durasi Denyut PWM (ms)
                      </p>
                      <div className="mt-1 grid grid-cols-4 gap-1">
                        {PWM_DURATIONS.map((ms) => (
                          <button
                            key={ms}
                            type="button"
                            onClick={() => onSendCommand(`SET_PWM_DUR:${ms}`)}
                            className={`min-h-7 rounded-lg border font-mono text-[10px] tabular-nums ${
                              state.psu.pwmDur === ms
                                ? 'border-blue-600 bg-blue-600/10 font-bold text-blue-700 dark:border-blue-400 dark:text-blue-300'
                                : 'border-zinc-200 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300'
                            }`}
                          >
                            {ms}ms
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1.5 border-t border-zinc-200 pt-2.5 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => onSendCommand('REC_FAST:PSU:10')}
                  className="min-h-8 rounded-lg border border-zinc-200 text-[11px] font-medium text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
                >
                  Kurva 10Hz
                </button>
                <button
                  type="button"
                  onClick={() => onResetPowerCurve('psu')}
                  className="min-h-8 rounded-lg border border-zinc-200 text-[11px] font-medium text-zinc-800 hover:border-zinc-400 dark:border-zinc-800 dark:text-zinc-200"
                >
                  Reset Grafik
                </button>
                <button
                  type="button"
                  onClick={() => onSendCommand('CAL_DAC_AUTO')}
                  className="min-h-8 rounded-lg border border-zinc-200 text-[11px] font-medium text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
                >
                  Cal DAC
                </button>
              </div>
            </div>
          </div>
        </div>

        <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
          Shortcut: [O] Output ON/OFF · [R] Reset OCP · [B] Layar Mikroskop · Scroll mouse pada knob Voltage/OCP untuk ubah ±0.1
        </p>
      </div>
    );
  }

  // =========================================================================
  // 3. UNIFIED MULTIMETER PROBE (VOLT + DIODE + OHM + NTC TEMP IN 1 MENU)
  // =========================================================================
  if (activeMenu === 'multimeter') {
    const mode = state.probe.activeMode;

    const meta = {
      VOLT: {
        liveReading: state.probe.voltDisplay,
        pollCmd: 'GET_VOLT',
      },
      DIODE: {
        liveReading: state.probe.diodeState === 'SHORT' ? 'SHORT 0.000V' : state.probe.diodeDisplay,
        pollCmd: 'GET_DIODE',
      },
      OHM: {
        liveReading: state.probe.ohmDisplay,
        pollCmd: 'GET_OHM',
      },
      TEMP: {
        liveReading: state.probe.tempDisplay,
        pollCmd: 'GET_TEMP',
      },
    }[mode];

    const displayedValue = dmmHold && heldReading ? heldReading : meta.liveReading;

    const addProbeLog = () => {
      const pointName = pinLabel.trim() || `Titik #${probeLogs.length + 1}`;
      const entry: ProbeLogEntry = {
        id: `${Date.now()}`,
        point: pointName,
        mode,
        value: displayedValue,
        time: new Date().toLocaleTimeString('id-ID', { hour12: false }),
      };
      setProbeLogs((prev) => [entry, ...prev]);
      setPinLabel('');
    };

    const fullLogReport = [
      'DELTA CENTER — LOG PENGUKURAN JALUR PCB HP',
      ...probeLogs.map((l) => `[${l.time}] ${l.point} (${l.mode}): ${l.value}`),
    ].join('\n');

    return (
      <div className="space-y-2.5">
        {renderHudModal()}

        {/* Single-Glance Multimeter Cockpit: Left 2D DMM + Right FPC Pinout & Compact Tabbed Logger/Reference */}
        <div className="grid grid-cols-1 items-start gap-3.5 xl:grid-cols-12">
          <div className="xl:col-span-5">
            <DigitalMultimeterFaceplate
              state={state}
              holdActive={dmmHold}
              heldValue={heldReading}
              beepEnabled={audioBeepEnabled}
              voiceEnabled={voiceEnabled}
              onSelectMode={handleSelectDmmRangeGlobal}
              onToggleHold={handleToggleHoldGlobal}
              onResetMinMax={onResetProbeMinMax}
              onPollRead={() => void onSendCommand(meta.pollCmd)}
              onZeroProbe={() => void onSendCommand('DIODE_OHM_ZERO')}
              onToggleBeep={() => setAudioBeepEnabled((v) => !v)}
              onToggleVoice={() => setVoiceEnabled((v) => !v)}
              onOpenHud={() => setHudMode('multimeter')}
            />
          </div>

          <div className="space-y-3 xl:col-span-7">
            <FpcPinoutChecker state={state} captureTriggerTick={spaceActionTick} />

            {/* Compact Tabbed Bench Card: Catat Titik PCB | Referensi Dioda HP */}
            <div className="rounded-xl border border-zinc-200 bg-white p-3.5 space-y-2.5 dark:border-zinc-800 dark:bg-[#111114]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-2 dark:border-zinc-800">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDmmInfoTab('log')}
                    className={`min-h-7 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                      dmmInfoTab === 'log'
                        ? 'bg-blue-600 text-white'
                        : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800'
                    }`}
                  >
                    Catat Titik PCB ({probeLogs.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDmmInfoTab('ref')}
                    className={`min-h-7 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                      dmmInfoTab === 'ref'
                        ? 'bg-blue-600 text-white'
                        : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800'
                    }`}
                  >
                    Referensi Dioda HP
                  </button>
                </div>

                {dmmInfoTab === 'log' && probeLogs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleCopy('probe-log', fullLogReport)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                  >
                    {copiedKey === 'probe-log' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedKey === 'probe-log' ? 'Tersalin' : 'Salin Log'}</span>
                  </button>
                )}
              </div>

              {dmmInfoTab === 'log' ? (
                <div className="space-y-2.5">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      addProbeLog();
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={pinLabel}
                      onChange={(e) => setPinLabel(e.target.value)}
                      placeholder="Nama pin/jalur (cth: J4200 Pin 3, C1024)"
                      className="flex-1 rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-1.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                    />
                    <button
                      type="submit"
                      className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Catat</span>
                    </button>
                  </form>

                  {probeLogs.length === 0 ? (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Klik Catat saat probe menempel di pin PCB untuk menyimpan nilai ukur ke catatan perbaikan.
                    </p>
                  ) : (
                    <div className="max-h-28 divide-y divide-zinc-100 overflow-y-auto text-xs dark:divide-zinc-800">
                      {probeLogs.map((item) => (
                        <div key={item.id} className="flex items-center justify-between gap-2 py-1.5">
                          <div className="min-w-0">
                            <span className="font-medium text-zinc-900 dark:text-zinc-100">
                              {item.point}
                            </span>
                            <span className="ml-2 font-mono text-[10px] text-zinc-500">
                              {item.mode} · {item.time}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono font-semibold text-blue-600 tabular-nums dark:text-blue-400">
                              {item.value}
                            </span>
                            <button
                              type="button"
                              onClick={() => setProbeLogs((prev) => prev.filter((p) => p.id !== item.id))}
                              className="text-zinc-400 hover:text-red-500"
                              aria-label="Hapus catatan"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-x-4 divide-y divide-zinc-100 text-xs sm:grid-cols-2 sm:divide-y-0 dark:divide-zinc-800">
                  {HP_DIODE_REFERENCES.map((ref) => (
                    <div key={ref.rail} className="flex items-center justify-between gap-2 py-1">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-zinc-900 dark:text-zinc-100">{ref.rail}</p>
                        <p className="truncate text-[10px] text-zinc-500 dark:text-zinc-400">{ref.note}</p>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                        {ref.normal}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
          Shortcut: [1] Volt · [2] Dioda · [3] Ohm · [4] Suhu · [Spasi] Rekam Pin FPC · [V] Suara Bacaan · [B] Layar Mikroskop
        </p>
      </div>
    );
  }

  // =========================================================================
  // 4. UNIFIED SIGNAL & BUS ANALYZER (2D BENCHTOP DSO / RFFE / UART)
  // =========================================================================
  if (activeMenu === 'signal-bus') {
    return (
      <SignalBusFaceplate
        state={state}
        signalTab={signalTab}
        oscTriggerV={oscTriggerV}
        uartFilter={uartFilter}
        copiedKey={copiedKey}
        uartBottomRef={uartBottomRef}
        onSwitchTab={onSwitchSignalTab}
        onChangeTriggerV={setOscTriggerV}
        onChangeUartFilter={setUartFilter}
        onSendCommand={onSendCommand}
        onClearOsc={onClearOsc}
        onClearUart={onClearUart}
        onMarkRffeScanning={onMarkRffeScanning}
        onCopy={handleCopy}
      />
    );
  }

  // =========================================================================
  // 5. SOLDER C210 (2D SUGON/JBC MICRO-SOLDERING STATION)
  // =========================================================================
  if (activeMenu === 'solder') {
    return (
      <div className="grid grid-cols-1 items-start gap-3.5 xl:grid-cols-12">
        <div className="space-y-3 xl:col-span-8">
          <SolderStationFaceplate
            state={state}
            onSetTemp={(tempC) => {
              setSolderTargetInput(String(tempC));
              void onSendCommand(`SET_SOLDER_TEMP:${tempC}`);
            }}
            onToggleBoost={() =>
              void onSendCommand(
                state.solder.boost ? 'SET_SOLDER_BOOST:OFF' : 'SET_SOLDER_BOOST:ON'
              )
            }
            onBypassCooldown={() => void onSendCommand('BYPASS_COOLDOWN')}
          />

          <SolderThermalCanvas
            history={state.solder.history}
            targetTemp={state.solder.setTempC}
            compact
          />
        </div>

        <div className="xl:col-span-4">
          <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-[#111114]">
            <h3 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              Preset Suhu &amp; Profil PID Station
            </h3>

            <div className="grid grid-cols-3 gap-1.5">
              {SOLDER_PRESETS.map((temp) => (
                <button
                  key={temp}
                  type="button"
                  onClick={() => {
                    setSolderTargetInput(String(temp));
                    onSendCommand(`SET_SOLDER_TEMP:${temp}`);
                  }}
                  className="min-h-8 rounded-lg border border-zinc-200 font-mono text-xs text-zinc-700 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-300"
                >
                  {temp}°C
                </button>
              ))}
            </div>

            <div className="flex gap-2 border-t border-zinc-200 pt-2.5 dark:border-zinc-800">
              <input
                type="number"
                min="150"
                max="450"
                value={solderTargetInput}
                onChange={(e) => setSolderTargetInput(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-2.5 py-1.5 font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
              <button
                type="button"
                onClick={() => {
                  const val = Math.min(450, Math.max(150, Number(solderTargetInput) || 300));
                  onSendCommand(`SET_SOLDER_TEMP:${val}`);
                }}
                className="min-h-8 shrink-0 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Set °C
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 border-t border-zinc-200 pt-2.5 dark:border-zinc-800">
              {(['PAGE_ONLY', 'AUTO_RUN'] as const).map((policy) => (
                <button
                  key={policy}
                  type="button"
                  onClick={() => onSendCommand(`SET_SOLDER_POLICY:${policy}`)}
                  className={`min-h-8 rounded-lg border text-[11px] font-semibold ${
                    state.solder.policyName === policy
                      ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:border-blue-400 dark:text-blue-300'
                      : 'border-zinc-200 text-zinc-600 dark:border-zinc-800 dark:text-zinc-400'
                  }`}
                >
                  {policy === 'PAGE_ONLY' ? 'Hanya Halaman' : 'Auto Run'}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(['LOW', 'MID', 'HIGH'] as const).map((prof) => (
                <button
                  key={prof}
                  type="button"
                  onClick={() => onSendCommand(`SET_SOLDER_PROFILE:${prof}`)}
                  className={`min-h-8 rounded-lg border font-mono text-xs font-semibold ${
                    state.solder.profileName === prof
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-zinc-200 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  {prof}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 6. SPEAKER & EARPIECE TESTER (2D AUDIO FUNCTION GENERATOR)
  // =========================================================================
  if (activeMenu === 'speaker') {
    return (
      <SpeakerGeneratorFaceplate
        toneFreq={toneFreq}
        toneDur={toneDur}
        onChangeFreq={setToneFreq}
        onChangeDur={setToneDur}
        onActivateMode={() => void onSendCommand('SET_MODE_SPK_TESTER')}
        onPlayTone={(freq, durMs) => void onSendCommand(`PLAY_TONE:${freq},${durMs}`)}
      />
    );
  }

  // =========================================================================
  // 7. PENGATURAN ALAT (2D WAVEID V3 MAINBOARD + KONFIGURASI & CONSOLE)
  // =========================================================================
  return (
    <div className="space-y-3">
      <HardwareSettingFaceplate
        state={state}
        ledBright={ledBright}
        ledCount={Number(ledCount) || 1}
        onSyncAll={() => {
          void onSendCommand('GET_ALL_SETTINGS');
          void onSendCommand('SENSOR_CHECK');
          void onSendCommand('GET_FAN');
        }}
      />

      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="rounded-xl border border-zinc-200 bg-white p-3.5 space-y-3 dark:border-zinc-800 dark:bg-[#111114]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-2.5 dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <Settings className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                <h2 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                  Konfigurasi Audio, Fan, Layar &amp; LED
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  onSendCommand('GET_ALL_SETTINGS');
                  onSendCommand('SENSOR_CHECK');
                  onSendCommand('GET_FAN');
                }}
                className="inline-flex min-h-7 items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 text-[11px] font-semibold text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>Sinkronkan</span>
              </button>
            </div>

            <div>
              <p className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                Profil Audio &amp; Buzzer
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {AUDIO_MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onSendCommand(`SET_BUZZER_MODE:${m}`)}
                    className={`min-h-7 rounded-lg border px-2 font-mono text-[11px] ${
                      state.settings.soundProfile === m
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-zinc-200 text-zinc-700 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-300'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex items-center gap-3">
                <span className="font-mono text-[11px] text-zinc-500">Volume ({volumeVal}%)</span>
                <input
                  type="range"
                  min="5"
                  max="100"
                  step="5"
                  value={volumeVal}
                  onChange={(e) => setVolumeVal(Number(e.target.value))}
                  onMouseUp={() => onSendCommand(`SET_VOL:${volumeVal}`)}
                  onTouchEnd={() => onSendCommand(`SET_VOL:${volumeVal}`)}
                  className="flex-1 accent-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 border-t border-zinc-200 pt-2.5 sm:grid-cols-2 dark:border-zinc-800">
              <div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-zinc-700 dark:text-zinc-300">Smart Fan</span>
                  <span className="font-mono text-zinc-500">
                    {state.settings.boxTempC !== null ? `${state.settings.boxTempC.toFixed(1)}°C` : '-'}
                  </span>
                </div>
                <div className="mt-1.5 grid grid-cols-4 gap-1">
                  {FAN_MODES.map((fm) => (
                    <button
                      key={fm}
                      type="button"
                      onClick={() => onSendCommand(`SET_FAN:${fm}`)}
                      className={`min-h-7 rounded-lg border font-mono text-[10px] font-semibold ${
                        state.settings.fanMode === fm
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-zinc-200 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300'
                      }`}
                    >
                      {fm}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                  Output Layar TFT / OLED
                </p>
                <div className="mt-1.5 grid grid-cols-4 gap-1">
                  {DISP_MODES.map((dm) => (
                    <button
                      key={dm}
                      type="button"
                      onClick={() => onSendCommand(`SET_DISP:${dm}`)}
                      className={`min-h-7 rounded-lg border font-mono text-[10px] font-semibold ${
                        state.settings.dispMode === dm
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-zinc-200 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300'
                      }`}
                    >
                      {dm}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="border-t border-zinc-200 pt-2.5 dark:border-zinc-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                  LED Indikator ({state.settings.ledType})
                </p>
                <div className="flex gap-1">
                  {(['WS2812B', 'CA'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => onSendCommand(`SET_LED_TYPE:${t}`)}
                      className={`min-h-7 rounded-lg border px-2 font-mono text-[10px] ${
                        state.settings.ledType === t
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-zinc-200 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-zinc-500">Bright ({ledBright}%)</span>
                  <input
                    type="range"
                    min="5"
                    max="100"
                    step="5"
                    value={ledBright}
                    onChange={(e) => setLedBright(Number(e.target.value))}
                    onMouseUp={() => onSendCommand(`SET_LED_BRIGHT:${ledBright}`)}
                    onTouchEnd={() => onSendCommand(`SET_LED_BRIGHT:${ledBright}`)}
                    className="flex-1 accent-blue-600"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="0"
                    max="32"
                    value={ledCount}
                    onChange={(e) => setLedCount(e.target.value)}
                    className="w-16 rounded-lg border border-zinc-200 bg-[#FAFAFA] px-2 py-1 font-mono text-xs dark:border-zinc-800 dark:bg-[#09090B]"
                  />
                  <button
                    type="button"
                    onClick={() => onSendCommand(`SET_LED_COUNT:${Number(ledCount) || 1}`)}
                    className="min-h-7 rounded-lg border border-zinc-200 px-2.5 text-[11px] font-semibold text-zinc-700 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
                  >
                    Set LED
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-3 lg:col-span-5">
          <div className="rounded-xl border border-zinc-200 bg-white p-3.5 space-y-2.5 dark:border-zinc-800 dark:bg-[#111114]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Wifi className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                <h3 className="font-display text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  WiFi &amp; Jam NTP · Kalibrasi Sistem
                </h3>
              </div>
              <span className="font-mono text-[11px] text-zinc-500">{state.settings.timeStr}</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="text"
                placeholder="SSID WiFi"
                value={wifiSsid}
                onChange={(e) => setWifiSsid(e.target.value)}
                className="rounded-lg border border-zinc-200 bg-[#FAFAFA] px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
              <input
                type="password"
                placeholder="Password"
                value={wifiPass}
                onChange={(e) => setWifiPass(e.target.value)}
                className="rounded-lg border border-zinc-200 bg-[#FAFAFA] px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (wifiSsid.trim()) onSendCommand(`WIFI:${wifiSsid.trim()},${wifiPass}`);
                }}
                className="min-h-8 flex-1 rounded-lg bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Simpan WiFi
              </button>
              <button
                type="button"
                onClick={() => onSendCommand('WIFI:SYNC')}
                className="min-h-8 rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
              >
                Sync NTP
              </button>
            </div>
            <div className="grid grid-cols-4 gap-1.5 border-t border-zinc-200 pt-2.5 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => onSendCommand('GET_CAL')}
                className="min-h-7 rounded-lg border border-zinc-200 text-[10px] font-semibold text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
              >
                Baca Cal
              </button>
              <button
                type="button"
                onClick={() => onSendCommand('SAVE_CAL')}
                className="min-h-7 rounded-lg border border-zinc-200 text-[10px] font-semibold text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
              >
                Simpan NVS
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmAction === 'reset_cal') {
                    onSendCommand('RESET_CAL');
                    setConfirmAction(null);
                  } else {
                    setConfirmAction('reset_cal');
                  }
                }}
                className={`min-h-7 rounded-lg border text-[10px] font-semibold ${
                  confirmAction === 'reset_cal'
                    ? 'border-red-600 bg-red-600 text-white'
                    : 'border-zinc-200 text-red-600 hover:border-red-500 dark:border-zinc-800 dark:text-red-400'
                }`}
              >
                {confirmAction === 'reset_cal' ? 'Yakin?' : 'Reset Cal'}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmAction === 'restart') {
                    onSendCommand('RESTART');
                    setConfirmAction(null);
                  } else {
                    setConfirmAction('restart');
                  }
                }}
                className={`min-h-7 rounded-lg border text-[10px] font-semibold ${
                  confirmAction === 'restart'
                    ? 'border-red-600 bg-red-600 text-white'
                    : 'border-zinc-200 text-red-600 hover:border-red-500 dark:border-zinc-800 dark:text-red-400'
                }`}
              >
                {confirmAction === 'restart' ? 'Yakin?' : 'Restart'}
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-3.5 space-y-2 dark:border-zinc-800 dark:bg-[#111114]">
            <h3 className="font-display text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Konsol Serial Langsung
            </h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (manualCmd.trim()) {
                  onSendCommand(manualCmd.trim());
                  setManualCmd('');
                }
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                placeholder="FW_VER?, GET_CAL, GET_FAN..."
                value={manualCmd}
                onChange={(e) => setManualCmd(e.target.value)}
                className="flex-1 rounded-lg border border-zinc-200 bg-[#FAFAFA] px-2.5 py-1.5 font-mono text-xs focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
              <button
                type="submit"
                className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Send className="h-3 w-3" aria-hidden="true" />
                <span>Kirim</span>
              </button>
            </form>
            <div className="max-h-24 overflow-y-auto rounded-lg border border-zinc-800 bg-[#07090E] p-2.5 font-mono text-[11px] leading-relaxed text-zinc-300">
              {state.rawLog.length === 0 ? (
                <span className="text-zinc-500">Belum ada balasan serial...</span>
              ) : (
                state.rawLog.slice(-15).map((entry, idx) => (
                  <div key={`${idx}-${entry.slice(0, 10)}`} className="break-all">
                    {entry}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
