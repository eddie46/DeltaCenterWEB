import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  Copy,
  Flame,
  Gauge,
  Pause,
  Play,
  Plus,
  Power,
  Radar,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings,
  SlidersHorizontal,
  Square,
  Terminal,
  Thermometer,
  Trash2,
  Usb,
  Volume2,
  VolumeX,
  Waves,
  Wifi,
  Zap,
} from 'lucide-react';
import type { WaveMenuId, WaveTelemetryState } from '../lib/waveIdSerial';
import {
  classifyBootCurrent,
  DmmBargraph,
  DsoScopeCanvas,
  PowerCurveCanvas,
  SolderThermalCanvas,
} from './HpBenchCharts';

interface HpAnalyzerSubViewsProps {
  activeMenu: Exclude<WaveMenuId, 'beranda'>;
  state: WaveTelemetryState;
  onSendCommand: (cmd: string) => Promise<void>;
  onSelectMenu: (menu: Exclude<WaveMenuId, 'beranda'>) => void;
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
const OSC_INTERVALS = [4000, 5000, 10000, 20000, 50000];
const SOLDER_CHANNELS = [
  { ch: 'CH1', temp: 280, note: 'SMD Halus / FPC' },
  { ch: 'CH2', temp: 320, note: 'Standar PCB HP' },
  { ch: 'CH3', temp: 360, note: 'Ground / Kaleng' },
];
const SOLDER_PRESETS = [200, 280, 300, 320, 350, 380];
const UART_BAUDS = [57600, 115200, 230400, 921600];
const AUDIO_MODES = ['BUZZER', 'LOUD', 'SPEAKER', 'MARIO', 'NOKIA', 'SOFT', 'MUTE'] as const;
const FAN_MODES = ['AUTO', 'LOAD', 'ON', 'OFF'] as const;
const DISP_MODES = ['AUTO', 'DUAL', 'TFT', 'OLED'] as const;

const SPEAKER_TONES = [
  { label: '250 Hz · Membran', freq: 250, dur: 450 },
  { label: '500 Hz · Earpiece', freq: 500, dur: 400 },
  { label: '1 kHz · Standar', freq: 1000, dur: 450 },
  { label: '2 kHz · Buzzer', freq: 2000, dur: 400 },
  { label: '3 kHz · Cek Sember', freq: 3000, dur: 400 },
];

const HP_DIODE_REFERENCES = [
  { rail: 'VBAT / VPH_PWR', normal: '0.350 – 0.450 V', note: '< 0.050 V = Short penuh' },
  { rail: 'USB D+ / D- (Data)', normal: '0.450 – 0.680 V', note: 'Harus seimbang kiri-kanan' },
  { rail: 'I2C SDA / SCL', normal: '0.420 – 0.560 V', note: 'OL = jalur putus / pull-up' },
  { rail: 'MIPI LCD / Kamera', normal: '0.350 – 0.520 V', note: 'Cek EMI filter jika OL' },
  { rail: 'Buck CPU / GPU', normal: '0.020 – 0.120 V', note: 'Impedansi rendah (normal)' },
];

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

export function HpAnalyzerSubViews({
  activeMenu,
  state,
  onSendCommand,
  onSelectMenu,
  onClearUart,
  onClearOsc,
  onResetPowerCurve,
  onResetProbeMinMax,
  onMarkRffeScanning,
}: HpAnalyzerSubViewsProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // PSU / MBR inputs
  const [customVolt, setCustomVolt] = useState(state.psu.setVolt.toFixed(2));
  const [ocpInput, setOcpInput] = useState(state.psu.ocpThreshold.toFixed(1));
  const [usbViewCap, setUsbViewCap] = useState(false);

  // Bench DMM states (HOLD, Beep audio, Pin measurement log)
  const [dmmHold, setDmmHold] = useState(false);
  const [heldReading, setHeldReading] = useState<string | null>(null);
  const [audioBeepEnabled, setAudioBeepEnabled] = useState(false);
  const [pinLabel, setPinLabel] = useState('');
  const [probeLogs, setProbeLogs] = useState<ProbeLogEntry[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);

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

  // Audible continuity beep in Diode mode when SHORT is detected and enabled
  useEffect(() => {
    if (!audioBeepEnabled || activeMenu !== 'diode' || state.probe.diodeState !== 'SHORT') {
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
  }, [audioBeepEnabled, activeMenu, state.probe.diodeState, state.probe.diodeVdrop]);

  // Auto-scroll UART2 log
  useEffect(() => {
    if (activeMenu === 'uart' && !uartFilter.trim()) {
      uartBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeMenu, state.uart.lines.length, uartFilter]);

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
  // 1. USB DOCTOR (POWER-Z STYLE)
  // =========================================================================
  if (activeMenu === 'usb') {
    const watt = state.usb.volt * state.usb.curr;
    const dpDiff = Math.abs(state.usb.dp - state.usb.dm);
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          {/* Obsidian OLED Instrument Display */}
          <div className="overflow-hidden rounded-xl border border-zinc-800 bg-[#07090E] text-zinc-100">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-[#0B0E17] px-4 py-2.5 font-mono text-xs">
              <div className="flex items-center gap-2 text-cyan-400">
                <Usb className="h-4 w-4" aria-hidden="true" />
                <span className="font-semibold">CH1 · USB DOCTOR &amp; CHARGING ANALYZER</span>
              </div>
              <span className="text-zinc-400">
                Protokol: <strong className="text-emerald-400">{state.usb.charge}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 divide-y divide-zinc-800/80 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              <div className="p-5">
                <p className="font-mono text-[11px] text-zinc-400">VBUS TEGANGAN</p>
                <p className="mt-1.5 font-mono text-4xl font-bold text-cyan-400 tabular-nums">
                  {state.usb.volt.toFixed(3)}
                  <span className="ml-1 text-base font-normal text-cyan-400/70">V</span>
                </p>
              </div>
              <div className="p-5">
                <p className="font-mono text-[11px] text-zinc-400">ARUS PENGISIAN</p>
                <p className="mt-1.5 font-mono text-4xl font-bold text-amber-400 tabular-nums">
                  {state.usb.curr.toFixed(3)}
                  <span className="ml-1 text-base font-normal text-amber-400/70">A</span>
                </p>
                <p className="mt-1 font-mono text-[11px] text-zinc-500 tabular-nums">
                  Peak: {state.usb.peakCurr.toFixed(3)} A
                </p>
              </div>
              <div className="p-5">
                <p className="font-mono text-[11px] text-zinc-400">DAYA MASUK</p>
                <p className="mt-1.5 font-mono text-4xl font-bold text-emerald-400 tabular-nums">
                  {watt.toFixed(2)}
                  <span className="ml-1 text-base font-normal text-emerald-400/70">W</span>
                </p>
                <p className="mt-1 font-mono text-[11px] text-zinc-500 tabular-nums">
                  {state.usb.mah.toFixed(1)} mAh · {state.usb.mwh.toFixed(1)} mWh
                </p>
              </div>
            </div>

            {/* Data lines D+ / D- diagnostics */}
            <div className="grid grid-cols-3 divide-x divide-zinc-800/80 border-t border-zinc-800 bg-[#0B0E17] px-4 py-3 font-mono text-xs tabular-nums">
              <div>
                <span className="text-zinc-500">Jalur D+: </span>
                <strong className="text-zinc-100">{state.usb.dp.toFixed(2)} V</strong>
              </div>
              <div className="pl-4">
                <span className="text-zinc-500">Jalur D-: </span>
                <strong className="text-zinc-100">{state.usb.dm.toFixed(2)} V</strong>
              </div>
              <div className="pl-4">
                <span className="text-zinc-500">Selisih ΔD: </span>
                <strong className={dpDiff > 1.5 ? 'text-amber-400' : 'text-emerald-400'}>
                  {dpDiff.toFixed(2)} V
                </strong>
              </div>
            </div>
          </div>

          {/* Live Dual-Trace Charging Curve */}
          <PowerCurveCanvas
            history={state.usb.history}
            maxCurrentScale={3.0}
            maxVoltScale={12.0}
            emptyHint="Colokkan kabel charger HP ke port USB Doctor WaveID untuk melihat kurva VBUS & Arus."
          />
        </div>

        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-xl border border-zinc-200 bg-white p-5 space-y-3 dark:border-zinc-800 dark:bg-[#111114]">
            <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Kontrol Port USB Doctor
            </h3>
            <button
              type="button"
              onClick={() => onSendCommand('SET_MODE_USB')}
              className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Aktifkan Mode USB di Alat</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !usbViewCap;
                setUsbViewCap(next);
                onSendCommand(next ? 'USB_VIEW_CAP' : 'USB_VIEW_STD');
              }}
              className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
            >
              <span>Layar Alat: {usbViewCap ? 'Kapasitas mAh' : 'Standar D+/D-'}</span>
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onSendCommand('REC_FAST:USB:10')}
                className="min-h-9 rounded-lg border border-zinc-200 px-3 text-xs font-medium text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
              >
                Fast 10Hz
              </button>
              <button
                type="button"
                onClick={() => onSendCommand('REC_FAST:OFF')}
                className="min-h-9 rounded-lg border border-zinc-200 px-3 text-xs font-medium text-zinc-800 hover:border-zinc-400 dark:border-zinc-800 dark:text-zinc-200"
              >
                Normal
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => onSendCommand('RESET_MAH')}
                className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-zinc-800 hover:border-red-500 hover:text-red-600 dark:border-zinc-800 dark:text-zinc-200"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset mAh</span>
              </button>
              <button
                type="button"
                onClick={() => onResetPowerCurve('usb')}
                className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-zinc-800 hover:border-zinc-400 dark:border-zinc-800 dark:text-zinc-200"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset Grafik</span>
              </button>
            </div>
          </div>

          {/* Charging diagnosis reference for HP technicians */}
          <div className="rounded-xl border border-zinc-200 bg-white p-5 space-y-2.5 text-xs dark:border-zinc-800 dark:bg-[#111114]">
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
  // 2. PSU MONITOR (QIANLI / MECHANIC BOOT CURRENT BENCH)
  // =========================================================================
  if (activeMenu === 'psu') {
    const watt = state.psu.volt * state.psu.curr;
    const bootDiag = classifyBootCurrent(state.psu.curr, state.psu.ocpTripped);

    return (
      <div className="space-y-5">
        {state.psu.ocpTripped && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-red-400 bg-red-50 px-5 py-3.5 dark:border-red-900/70 dark:bg-red-950/50">
            <div className="flex items-center gap-3 text-red-700 dark:text-red-300">
              <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold">OCP Proteksi Trip — Output Diputus Otomatis</p>
                <p className="text-xs opacity-90">
                  Arus melebihi batas {state.psu.ocpThreshold.toFixed(1)} A. Periksa short pada jalur VBAT/VPH_PWR sebelum mengaktifkan lagi.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSendCommand('RESET_OCP')}
              className="min-h-10 rounded-lg bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-700"
            >
              Reset OCP
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-8">
            {/* Obsidian Digital Bench PSU Display */}
            <div className="overflow-hidden rounded-xl border border-zinc-800 bg-[#07090E] text-zinc-100">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 bg-[#0B0E17] px-4 py-2.5">
                <div className="flex items-center gap-2 font-mono text-xs text-amber-400">
                  <Gauge className="h-4 w-4" aria-hidden="true" />
                  <span className="font-semibold">CH2 · BENCH DC POWER SUPPLY</span>
                  <span className="text-zinc-500">· DAC {state.psu.dacOk ? 'OK' : 'ERR'}</span>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onSendCommand(state.psu.psuOutput ? 'SET_PSU_OUTPUT:OFF' : 'SET_PSU_OUTPUT:ON')
                  }
                  className={`inline-flex min-h-9 items-center gap-2 rounded-lg px-4 font-mono text-xs font-bold transition-colors ${
                    state.psu.psuOutput
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                      : 'border border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-blue-500'
                  }`}
                >
                  <Power className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{state.psu.psuOutput ? 'OUTPUT ON' : 'OUTPUT OFF'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 divide-y divide-zinc-800/80 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <div className="p-5">
                  <p className="font-mono text-[11px] text-zinc-400">TEGANGAN OUTPUT</p>
                  <p className="mt-1.5 font-mono text-4xl font-bold text-cyan-400 tabular-nums">
                    {state.psu.volt.toFixed(2)}
                    <span className="ml-1 text-base font-normal text-cyan-400/70">V</span>
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-zinc-500 tabular-nums">
                    Set: {state.psu.setVolt.toFixed(2)} V
                  </p>
                </div>

                <div className="p-5">
                  <p className="font-mono text-[11px] text-zinc-400">ARUS BOOT / BEBAN</p>
                  <p className="mt-1.5 font-mono text-4xl font-bold text-amber-400 tabular-nums">
                    {state.psu.curr.toFixed(3)}
                    <span className="ml-1 text-base font-normal text-amber-400/70">A</span>
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-zinc-500 tabular-nums">
                    Peak: {state.psu.peakCurr.toFixed(3)} A · OCP {state.psu.ocpThreshold.toFixed(1)} A
                  </p>
                </div>

                <div className="p-5">
                  <p className="font-mono text-[11px] text-zinc-400">DAYA &amp; MILLIAMPERE</p>
                  <p className="mt-1.5 font-mono text-4xl font-bold text-zinc-100 tabular-nums">
                    {Math.round(state.psu.curr * 1000)}
                    <span className="ml-1 text-base font-normal text-zinc-400">mA</span>
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-zinc-500 tabular-nums">
                    Daya: {watt.toFixed(2)} W
                  </p>
                </div>
              </div>

              {/* Automatic HP Boot-Current Analyzer Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800 bg-[#0B0E17] px-4 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`font-mono font-semibold ${
                      bootDiag.tone === 'danger'
                        ? 'text-red-400'
                        : bootDiag.tone === 'warn'
                          ? 'text-amber-400'
                          : bootDiag.tone === 'ok'
                            ? 'text-emerald-400'
                            : 'text-zinc-400'
                    }`}
                  >
                    Analisa Boot: {bootDiag.label}
                  </span>
                  <span className="text-zinc-500">— {bootDiag.detail}</span>
                </div>
              </div>
            </div>

            {/* Live Boot-Current Curve */}
            <PowerCurveCanvas
              history={state.psu.history}
              maxCurrentScale={Math.max(2.0, state.psu.ocpThreshold)}
              maxVoltScale={Math.max(5.0, state.psu.setVolt + 1)}
              emptyHint="Aktifkan Output PSU & tekan tombol power HP untuk memantau kurva arus boot mA."
            />
          </div>

          {/* Right Bench Controls */}
          <div className="space-y-4 lg:col-span-4">
            <div className="rounded-xl border border-zinc-200 bg-white p-5 space-y-4 dark:border-zinc-800 dark:bg-[#111114]">
              <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Preset Jalur Tegangan HP
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {PSU_RAIL_PRESETS.map((preset) => {
                  const active = Math.abs(state.psu.setVolt - preset.v) < 0.05;
                  return (
                    <button
                      key={preset.v}
                      type="button"
                      onClick={() => {
                        setCustomVolt(preset.v.toFixed(2));
                        onSendCommand(`SET_PSU_VOLT:${preset.v.toFixed(2)}`);
                      }}
                      className={`flex min-h-11 flex-col items-start justify-center rounded-lg border px-3 py-1.5 text-left transition-colors ${
                        active
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-zinc-200 bg-[#FAFAFA] text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-200'
                      }`}
                    >
                      <span className="font-mono text-xs font-bold tabular-nums">
                        {preset.v.toFixed(1)} V
                      </span>
                      <span
                        className={`text-[10px] ${
                          active ? 'text-blue-100' : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {preset.tag}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="border-t border-zinc-200 pt-4 space-y-3 dark:border-zinc-800">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Tegangan Custom (1.25 – 30.00 V)
                  </label>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      type="number"
                      step="0.1"
                      min="1.25"
                      max="30"
                      value={customVolt}
                      onChange={(e) => setCustomVolt(e.target.value)}
                      className="w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const val = Math.min(30, Math.max(1.25, Number(customVolt) || 4.2));
                        onSendCommand(`SET_PSU_VOLT:${val.toFixed(2)}`);
                      }}
                      className="min-h-10 shrink-0 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Set V
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Batas Proteksi OCP (0.5 – 10.0 A)
                  </label>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      type="number"
                      step="0.1"
                      min="0.5"
                      max="10"
                      value={ocpInput}
                      onChange={(e) => setOcpInput(e.target.value)}
                      className="w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const val = Math.min(10, Math.max(0.5, Number(ocpInput) || 3.0));
                        onSendCommand(`SET_OCP:${val.toFixed(1)}`);
                      }}
                      className="min-h-10 shrink-0 rounded-lg border border-zinc-200 px-3.5 text-xs font-semibold text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
                    >
                      Set A
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => onSendCommand('REC_FAST:PSU:10')}
                  className="min-h-9 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
                >
                  Kurva 10Hz
                </button>
                <button
                  type="button"
                  onClick={() => onResetPowerCurve('psu')}
                  className="min-h-9 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-800 hover:border-zinc-400 dark:border-zinc-800 dark:text-zinc-200"
                >
                  Reset Grafik
                </button>
                <button
                  type="button"
                  onClick={() => onSendCommand('OCP_ON')}
                  className="min-h-9 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
                >
                  OCP Aktif
                </button>
                <button
                  type="button"
                  onClick={() => onSendCommand('CAL_DAC_AUTO')}
                  className="min-h-9 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
                >
                  Auto Cal DAC
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 3. MBR INJECT (SHORT KILLER WORKSTATION)
  // =========================================================================
  if (activeMenu === 'mbr') {
    return (
      <div className="space-y-5">
        <div className="flex items-start gap-3 rounded-xl border border-amber-400/70 bg-amber-50 px-4 py-3 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="text-xs leading-relaxed">
            <strong>Mode MBR Short Killer (OCP OFF):</strong> Cocokkan tegangan dengan spesifikasi jalur
            (contoh <strong>1.0V</strong> untuk CPU/VDD, <strong>1.8V</strong> untuk VIO/PMIC,{' '}
            <strong>4.0–4.2V</strong> untuk VPH_PWR/VBAT). Gunakan rosin/thermal cam untuk menemukan
            kapasitor short yang memanas.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-8">
            <div className="overflow-hidden rounded-xl border border-zinc-800 bg-[#07090E] text-zinc-100">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 bg-[#0B0E17] px-4 py-2.5">
                <div className="flex items-center gap-2 font-mono text-xs text-red-400">
                  <Zap className="h-4 w-4" aria-hidden="true" />
                  <span className="font-semibold">CH2 · MBR SHORT KILLER INJECTOR</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onSendCommand(state.psu.mbrOutput ? 'SET_MBR_OUTPUT:OFF' : 'SET_MBR_OUTPUT:ON')
                  }
                  className={`inline-flex min-h-9 items-center gap-2 rounded-lg px-4 font-mono text-xs font-bold transition-colors ${
                    state.psu.mbrOutput
                      ? 'bg-red-600 text-white hover:bg-red-700'
                      : 'bg-blue-600 text-white hover:bg-blue-700'
                  }`}
                >
                  <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{state.psu.mbrOutput ? 'STOP INJEKSI' : 'MULAI INJEKSI'}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 divide-x divide-zinc-800/80">
                <div className="p-5">
                  <p className="font-mono text-[11px] text-zinc-400">TEGANGAN INJEKSI</p>
                  <p className="mt-1.5 font-mono text-4xl font-bold text-cyan-400 tabular-nums">
                    {state.psu.volt.toFixed(2)}
                    <span className="ml-1 text-base font-normal text-cyan-400/70">V</span>
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-zinc-500">
                    Target Jalur: {state.psu.setVolt.toFixed(2)} V
                  </p>
                </div>
                <div className="p-5">
                  <p className="font-mono text-[11px] text-zinc-400">TARIKAN ARUS SHORT</p>
                  <p className="mt-1.5 font-mono text-4xl font-bold text-red-400 tabular-nums">
                    {state.psu.curr.toFixed(3)}
                    <span className="ml-1 text-base font-normal text-red-400/70">A</span>
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-zinc-500">
                    Pola: {state.psu.pwmEnabled ? `Pulse ${state.psu.pwmDur} ms` : 'DC Kontinu'}
                  </p>
                </div>
              </div>

              <div className="border-t border-zinc-800 px-5 py-3">
                <DmmBargraph value={state.psu.curr} max={5} unit="A" danger={state.psu.curr > 2.5} />
              </div>
            </div>

            <PowerCurveCanvas
              history={state.psu.history}
              maxCurrentScale={5.0}
              maxVoltScale={5.0}
              emptyHint="Grafik lonjakan arus short MBR akan tampil saat injeksi aktif."
            />
          </div>

          <div className="space-y-4 lg:col-span-4">
            <div className="rounded-xl border border-zinc-200 bg-white p-5 space-y-4 dark:border-zinc-800 dark:bg-[#111114]">
              <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Pilih Jalur Aman HP
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {MBR_RAIL_PRESETS.map((preset) => {
                  const active = Math.abs(state.psu.setVolt - preset.v) < 0.05;
                  return (
                    <button
                      key={preset.v}
                      type="button"
                      onClick={() => onSendCommand(`SET_PSU_VOLT:${preset.v.toFixed(2)}`)}
                      className={`flex min-h-11 flex-col items-start justify-center rounded-lg border px-3 py-1.5 text-left transition-colors ${
                        active
                          ? 'border-red-600 bg-red-600 text-white'
                          : 'border-zinc-200 bg-[#FAFAFA] text-zinc-800 hover:border-red-500 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-200'
                      }`}
                    >
                      <span className="font-mono text-xs font-bold tabular-nums">
                        {preset.v.toFixed(1)} V
                      </span>
                      <span
                        className={`text-[10px] ${
                          active ? 'text-red-100' : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {preset.tag}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="border-t border-zinc-200 pt-4 dark:border-zinc-800">
                <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Mode Injeksi Output
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onSendCommand('PWM_OFF')}
                    className={`min-h-10 rounded-lg border text-xs font-semibold ${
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
                    className={`min-h-10 rounded-lg border text-xs font-semibold ${
                      state.psu.pwmEnabled
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-zinc-200 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300'
                    }`}
                  >
                    Pulse Denyut
                  </button>
                </div>
              </div>

              <div className="border-t border-zinc-200 pt-4 dark:border-zinc-800">
                <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Durasi Denyut PWM (ms)
                </p>
                <div className="mt-2 grid grid-cols-4 gap-1.5">
                  {PWM_DURATIONS.map((ms) => (
                    <button
                      key={ms}
                      type="button"
                      onClick={() => onSendCommand(`SET_PWM_DUR:${ms}`)}
                      className={`min-h-9 rounded-lg border font-mono text-[11px] tabular-nums ${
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
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 4–7. DIGITAL MULTIMETER BENCH CONSOLE (VOLT / DIODE / OHM / NTC TEMP)
  // =========================================================================
  if (
    activeMenu === 'volt' ||
    activeMenu === 'diode' ||
    activeMenu === 'ohm' ||
    activeMenu === 'temp'
  ) {
    const meta = {
      volt: {
        code: 'DMM · DC VOLTMETER',
        title: 'Voltmeter DC Jalur PCB',
        icon: Activity,
        liveReading: state.probe.voltDisplay,
        barVal: Math.abs(state.probe.volt),
        barMax: 20,
        barUnit: 'V',
        status: state.probe.voltStable ? 'STABIL' : 'MEMBACA',
        pollCmd: 'GET_VOLT',
        isDanger: false,
        accentColor: 'text-emerald-400',
        formatStat: (n: number) => `${n.toFixed(2)} V`,
      },
      diode: {
        code: 'DMM · DIODE & CONTINUITY',
        title: 'Mode Dioda & Buzzer Short',
        icon: Radio,
        liveReading: state.probe.diodeState === 'SHORT' ? 'SHORT 0.000V' : state.probe.diodeDisplay,
        barVal: state.probe.diodeState === 'OPEN' ? 0 : state.probe.diodeVdrop,
        barMax: 2.0,
        barUnit: 'V',
        status: state.probe.diodeState,
        pollCmd: 'GET_DIODE',
        isDanger: state.probe.diodeState === 'SHORT',
        accentColor: state.probe.diodeState === 'SHORT' ? 'text-red-400' : 'text-amber-400',
        formatStat: (n: number) => `${n.toFixed(3)} V`,
      },
      ohm: {
        code: 'DMM · SMD OHMMETER',
        title: 'Ohmmeter Resistor SMD',
        icon: SlidersHorizontal,
        liveReading: state.probe.ohmDisplay,
        barVal: state.probe.ohmOpen ? 0 : Math.min(10000, state.probe.ohmValue),
        barMax: 10000,
        barUnit: 'Ω',
        status: state.probe.ohmOpen ? 'OPEN / OL' : 'TERUKUR',
        pollCmd: 'GET_OHM',
        isDanger: false,
        accentColor: 'text-cyan-400',
        formatStat: (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(2)} kΩ` : `${n.toFixed(1)} Ω`),
      },
      temp: {
        code: 'NTC · PROBE SUHU 10K',
        title: 'Sensor Suhu IC & Board',
        icon: Thermometer,
        liveReading: state.probe.tempDisplay,
        barVal: state.probe.tempValid ? Math.max(0, state.probe.tempC) : 0,
        barMax: 150,
        barUnit: '°C',
        status: state.probe.tempValid ? 'TERDETEKSI' : 'PROBE OPEN',
        pollCmd: 'GET_TEMP',
        isDanger: state.probe.tempValid && state.probe.tempC > 75,
        accentColor: 'text-orange-400',
        formatStat: (n: number) => `${n.toFixed(1)}°C`,
      },
    }[activeMenu];

    const displayedValue = dmmHold && heldReading ? heldReading : meta.liveReading;
    const Icon = meta.icon;

    const addProbeLog = () => {
      const pointName = pinLabel.trim() || `Titik #${probeLogs.length + 1}`;
      const entry: ProbeLogEntry = {
        id: `${Date.now()}`,
        point: pointName,
        mode: activeMenu.toUpperCase(),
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
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          {/* Recessed Fluke / Uni-T Style Obsidian LCD Console */}
          <div className="overflow-hidden rounded-xl border border-zinc-800 bg-[#07090E] text-zinc-100">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-[#0B0E17] px-4 py-2.5 font-mono text-xs">
              <div className={`flex items-center gap-2 ${meta.accentColor}`}>
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span className="font-semibold">{meta.code}</span>
              </div>
              <div className="flex items-center gap-3 text-zinc-400">
                {dmmHold && <span className="font-bold text-amber-400">HOLD</span>}
                <span>STATUS: {meta.status}</span>
              </div>
            </div>

            <div className="px-6 py-8">
              <div className="flex flex-wrap items-baseline justify-between gap-4">
                <p
                  className={`font-mono text-5xl font-bold tracking-tight tabular-nums sm:text-6xl ${meta.accentColor}`}
                >
                  {displayedValue}
                </p>
                <div className="space-y-1 text-right font-mono text-xs text-zinc-400 tabular-nums">
                  <div>
                    MIN:{' '}
                    <span className="text-zinc-200">
                      {state.probe.minVal !== null ? meta.formatStat(state.probe.minVal) : '--'}
                    </span>
                  </div>
                  <div>
                    MAX:{' '}
                    <span className="text-zinc-200">
                      {state.probe.maxVal !== null ? meta.formatStat(state.probe.maxVal) : '--'}
                    </span>
                  </div>
                  {activeMenu === 'diode' && state.probe.diodeOhm !== null && (
                    <div>
                      R: <span className="text-zinc-200">{state.probe.diodeOhm.toFixed(1)} Ω</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-7">
                <DmmBargraph
                  value={meta.barVal}
                  max={meta.barMax}
                  unit={meta.barUnit}
                  danger={meta.isDanger}
                />
              </div>
            </div>

            {/* Tactile DMM Function Buttons Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800 bg-[#0B0E17] px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (dmmHold) {
                      setDmmHold(false);
                      setHeldReading(null);
                    } else {
                      setDmmHold(true);
                      setHeldReading(meta.liveReading);
                    }
                  }}
                  className={`min-h-9 rounded-lg border px-3 font-mono text-xs font-semibold transition-colors ${
                    dmmHold
                      ? 'border-amber-500 bg-amber-500 text-zinc-950'
                      : 'border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-blue-500'
                  }`}
                >
                  HOLD
                </button>
                <button
                  type="button"
                  onClick={onResetProbeMinMax}
                  className="min-h-9 rounded-lg border border-zinc-700 bg-zinc-900 px-3 font-mono text-xs font-semibold text-zinc-200 hover:border-blue-500"
                >
                  RESET MIN/MAX
                </button>
                <button
                  type="button"
                  onClick={() => onSendCommand(meta.pollCmd)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3 font-mono text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>BACA</span>
                </button>
                {activeMenu === 'diode' && (
                  <>
                    <button
                      type="button"
                      onClick={() => onSendCommand('DIODE_OHM_ZERO')}
                      className="min-h-9 rounded-lg border border-zinc-700 bg-zinc-900 px-3 font-mono text-xs font-semibold text-zinc-200 hover:border-blue-500"
                    >
                      ZERO PROBE
                    </button>
                    <button
                      type="button"
                      onClick={() => setAudioBeepEnabled((v) => !v)}
                      className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 font-mono text-xs font-semibold ${
                        audioBeepEnabled
                          ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                          : 'border-zinc-700 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {audioBeepEnabled ? (
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>BEEP PC</span>
                    </button>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => handleCopy('dmm-val', `${meta.title}: ${displayedValue}`)}
                className="inline-flex min-h-9 items-center gap-1.5 font-mono text-xs text-cyan-400 hover:underline"
              >
                {copiedKey === 'dmm-val' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedKey === 'dmm-val' ? 'Tersalin' : 'Salin'}</span>
              </button>
            </div>
          </div>

          {/* Quick DMM Range Selector Strip */}
          <div className="grid grid-cols-4 gap-2">
            {(
              [
                { id: 'volt', label: 'DC Volt', icon: Activity },
                { id: 'diode', label: 'Diode / Short', icon: Radio },
                { id: 'ohm', label: 'Ohmmeter', icon: SlidersHorizontal },
                { id: 'temp', label: 'NTC Temp', icon: Thermometer },
              ] as const
            ).map((mode) => {
              const ModeIcon = mode.icon;
              const active = activeMenu === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => {
                    setDmmHold(false);
                    setHeldReading(null);
                    onSelectMenu(mode.id);
                  }}
                  className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                    active
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:border-blue-600 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-200'
                  }`}
                >
                  <ModeIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{mode.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Pin Measurement Logger + Standard HP Reference Table */}
        <div className="space-y-5 lg:col-span-5">
          {/* PCB Pin Logger */}
          <div className="rounded-xl border border-zinc-200 bg-white p-5 space-y-3.5 dark:border-zinc-800 dark:bg-[#111114]">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                Catat Titik Ukur Jalur PCB
              </h3>
              {probeLogs.length > 0 && (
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
                className="flex-1 rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
              <button
                type="submit"
                className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700"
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
              <div className="max-h-40 divide-y divide-zinc-100 overflow-y-auto text-xs dark:divide-zinc-800">
                {probeLogs.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                        {item.point}
                      </p>
                      <p className="font-mono text-[10px] text-zinc-500">
                        {item.mode} · {item.time}
                      </p>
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

          {/* Standard HP Motherboard Reference Table */}
          <div className="rounded-xl border border-zinc-200 bg-white p-5 space-y-3 dark:border-zinc-800 dark:bg-[#111114]">
            <h3 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              Referensi Nilai Dioda Jalur HP
            </h3>
            <div className="divide-y divide-zinc-100 text-xs dark:divide-zinc-800">
              {HP_DIODE_REFERENCES.map((ref) => (
                <div key={ref.rail} className="flex items-start justify-between gap-3 py-2">
                  <div>
                    <p className="font-medium text-zinc-900 dark:text-zinc-100">{ref.rail}</p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{ref.note}</p>
                  </div>
                  <span className="shrink-0 font-mono font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                    {ref.normal}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 8. OSCILLOSCOPE (DSO INA3221 CH3)
  // =========================================================================
  if (activeMenu === 'osc') {
    const samples = state.osc.samples;
    const vMin = samples.length ? Math.min(...samples) : 0;
    const vMax = samples.length ? Math.max(...samples) : 0;
    const vpp = Math.max(0, vMax - vMin);
    const vAvg = samples.length ? samples.reduce((acc, v) => acc + v, 0) / samples.length : 0;

    return (
      <div className="space-y-5">
        <div className="rounded-xl border border-zinc-200 bg-white p-5 space-y-4 dark:border-zinc-800 dark:bg-[#111114]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Waves className="h-5 w-5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                Digital Oscilloscope (INA3221 CH3)
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onSendCommand(state.osc.running ? 'OSC_OFF' : 'OSC_ON')}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold text-white ${
                  state.osc.running
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {state.osc.running ? (
                  <>
                    <Square className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Stop</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Mulai Stream</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onSendCommand('OSC_FREEZE')}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
              >
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Freeze</span>
              </button>
              <button
                type="button"
                onClick={onClearOsc}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-zinc-800 hover:border-zinc-400 dark:border-zinc-800 dark:text-zinc-200"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Bersihkan</span>
              </button>
            </div>
          </div>

          <DsoScopeCanvas
            samples={samples}
            sampleUs={state.osc.sampleUs}
            triggerV={oscTriggerV}
          />

          <div className="grid grid-cols-2 gap-4 border-y border-zinc-200 py-4 font-mono sm:grid-cols-5 dark:border-zinc-800">
            <div>
              <p className="text-[11px] text-zinc-500">TERAKHIR</p>
              <p className="mt-1 text-lg font-bold text-cyan-600 tabular-nums dark:text-cyan-400">
                {state.osc.lastVolt.toFixed(3)} V
              </p>
            </div>
            <div>
              <p className="text-[11px] text-zinc-500">VMIN</p>
              <p className="mt-1 text-lg font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                {vMin.toFixed(3)} V
              </p>
            </div>
            <div>
              <p className="text-[11px] text-zinc-500">VMAX</p>
              <p className="mt-1 text-lg font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                {vMax.toFixed(3)} V
              </p>
            </div>
            <div>
              <p className="text-[11px] text-zinc-500">VPP (RIPPLE)</p>
              <p className="mt-1 text-lg font-semibold text-amber-600 tabular-nums dark:text-amber-400">
                {vpp.toFixed(3)} V
              </p>
            </div>
            <div>
              <p className="text-[11px] text-zinc-500">VAVG</p>
              <p className="mt-1 text-lg font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                {vAvg.toFixed(3)} V
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Timebase:
              </span>
              {OSC_INTERVALS.map((us) => (
                <button
                  key={us}
                  type="button"
                  onClick={() => onSendCommand(`OSC_INTERVAL_US:${us}`)}
                  className={`min-h-8 rounded-lg border px-2.5 font-mono text-xs tabular-nums ${
                    state.osc.sampleUs === us
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-zinc-200 text-zinc-700 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  {(us / 1000).toFixed(0)} ms
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 text-xs">
              <span className="font-mono text-zinc-500">Trigger: {oscTriggerV.toFixed(1)}V</span>
              <input
                type="range"
                min="0.2"
                max="5.0"
                step="0.2"
                value={oscTriggerV}
                onChange={(e) => setOscTriggerV(Number(e.target.value))}
                className="w-32 accent-amber-500"
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 9. SOLDER C210 (AIXUN / SUGON MICRO-SOLDERING STATION)
  // =========================================================================
  if (activeMenu === 'solder') {
    const tempTone =
      state.solder.tempC < 80
        ? 'text-cyan-400'
        : Math.abs(state.solder.tempC - state.solder.setTempC) <= 10
          ? 'text-emerald-400'
          : 'text-orange-400';

    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          <div className="overflow-hidden rounded-xl border border-zinc-800 bg-[#07090E] text-zinc-100">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 bg-[#0B0E17] px-4 py-2.5 font-mono text-xs">
              <div className="flex items-center gap-2 text-orange-400">
                <Flame className="h-4 w-4" aria-hidden="true" />
                <span className="font-semibold">
                  STATION {state.solder.tipName} · {state.solder.state}
                </span>
              </div>
              <span className="text-zinc-400">
                {state.solder.tipPresent ? 'TIP OK' : 'NO TIP'} ·{' '}
                {state.solder.standResting ? 'DI DUDUKAN' : 'DIANGKAT'}
              </span>
            </div>

            <div className="grid grid-cols-1 divide-y divide-zinc-800/80 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              <div className="p-5">
                <p className="font-mono text-[11px] text-zinc-400">SUHU UJUNG TIP</p>
                <p className={`mt-1.5 font-mono text-5xl font-bold tabular-nums ${tempTone}`}>
                  {state.solder.tempC}°C
                </p>
                <p className="mt-1 font-mono text-[11px] text-zinc-500">
                  Target: {state.solder.setTempC}°C · Sleep {state.solder.sleepTempC}°C
                </p>
              </div>
              <div className="p-5">
                <p className="font-mono text-[11px] text-zinc-400">DAYA HEATER PWM</p>
                <p className="mt-1.5 font-mono text-5xl font-bold text-orange-400 tabular-nums">
                  {state.solder.powerPct}%
                </p>
                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full bg-orange-500 transition-all"
                    style={{ width: `${Math.min(100, Math.max(0, state.solder.powerPct))}%` }}
                  />
                </div>
              </div>
              <div className="p-5">
                <p className="font-mono text-[11px] text-zinc-400">SUPLAI DAYA 12V</p>
                <p className="mt-1.5 font-mono text-5xl font-bold text-zinc-100 tabular-nums">
                  {state.solder.vinV.toFixed(1)}
                  <span className="ml-1 text-base font-normal text-zinc-400">V</span>
                </p>
                <p className="mt-1 font-mono text-[11px] text-zinc-500">
                  Standby {state.solder.standbySec}s · Off {state.solder.offMin}m
                </p>
              </div>
            </div>
          </div>

          <SolderThermalCanvas
            history={state.solder.history}
            targetTemp={state.solder.setTempC}
          />
        </div>

        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-xl border border-zinc-200 bg-white p-5 space-y-4 dark:border-zinc-800 dark:bg-[#111114]">
            <h3 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              Memori Cepat CH1 / CH2 / CH3
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {SOLDER_CHANNELS.map((c) => {
                const active = state.solder.setTempC === c.temp;
                return (
                  <button
                    key={c.ch}
                    type="button"
                    onClick={() => {
                      setSolderTargetInput(String(c.temp));
                      onSendCommand(`SET_SOLDER_TEMP:${c.temp}`);
                    }}
                    className={`flex flex-col items-center rounded-lg border px-2 py-2.5 text-center transition-colors ${
                      active
                        ? 'border-orange-500 bg-orange-500 text-white'
                        : 'border-zinc-200 bg-[#FAFAFA] text-zinc-800 hover:border-orange-500 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-200'
                    }`}
                  >
                    <span className="font-mono text-[10px] font-bold">{c.ch}</span>
                    <span className="mt-0.5 font-mono text-sm font-bold tabular-nums">
                      {c.temp}°C
                    </span>
                    <span
                      className={`mt-0.5 text-[9px] leading-tight ${
                        active ? 'text-orange-100' : 'text-zinc-500'
                      }`}
                    >
                      {c.note}
                    </span>
                  </button>
                );
              })}
            </div>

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

            <div className="flex gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <input
                type="number"
                min="150"
                max="450"
                value={solderTargetInput}
                onChange={(e) => setSolderTargetInput(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
              <button
                type="button"
                onClick={() => {
                  const val = Math.min(450, Math.max(150, Number(solderTargetInput) || 300));
                  onSendCommand(`SET_SOLDER_TEMP:${val}`);
                }}
                className="min-h-10 shrink-0 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Set °C
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  onSendCommand(state.solder.boost ? 'SET_SOLDER_BOOST:OFF' : 'SET_SOLDER_BOOST:ON')
                }
                className={`min-h-10 rounded-lg border text-xs font-semibold ${
                  state.solder.boost
                    ? 'border-orange-500 bg-orange-500 text-white'
                    : 'border-zinc-200 text-zinc-800 hover:border-orange-500 dark:border-zinc-800 dark:text-zinc-200'
                }`}
              >
                {state.solder.boost ? 'Boost ON (+50°C)' : 'Boost +50°C'}
              </button>
              <button
                type="button"
                onClick={() => onSendCommand('BYPASS_COOLDOWN')}
                className="min-h-10 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
              >
                Bypass Cooldown
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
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

            <div className="grid grid-cols-3 gap-2">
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
  // 10. RFFE SCANNER (IPHONE RF BUS MATRIX)
  // =========================================================================
  if (activeMenu === 'rffe') {
    const aliveList = state.rffe.results.filter((r) => r.alive);
    const rffeSummary = state.rffe.results
      .map((r, i) => `${r.usid} (${RFFE_USID_ROLES[i]}): ${r.alive ? `ALIVE ${r.raw}` : 'DEAD'}`)
      .join('\n');

    return (
      <div className="overflow-hidden rounded-xl border border-zinc-800 bg-[#07090E] text-zinc-100">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 bg-[#0B0E17] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Radar className="h-5 w-5 text-cyan-400" aria-hidden="true" />
            <div>
              <h2 className="font-mono text-sm font-bold text-zinc-100">
                MIPI RFFE BUS SCANNER · USID 0x0–0xF
              </h2>
              <p className="font-mono text-[11px] text-zinc-400">
                {aliveList.length}/15 IC RF aktif · Klik sel USID untuk scan tunggal pin SCLK/SDATA
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onMarkRffeScanning();
                onSendCommand('RFFE_SCAN_ALL');
              }}
              disabled={state.rffe.scanning}
              className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              <Radar className="h-4 w-4" aria-hidden="true" />
              <span>{state.rffe.scanning ? 'Memindai Bus...' : 'Scan Semua (0x1–0xF)'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleCopy('rffe', rffeSummary)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs font-semibold text-zinc-200 hover:border-blue-500"
            >
              {copiedKey === 'rffe' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedKey === 'rffe' ? 'Tersalin' : 'Salin Laporan'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-4">
          {state.rffe.results.map((node, idx) => {
            const isReserved = idx === 0;
            return (
              <button
                key={node.usid}
                type="button"
                disabled={isReserved}
                onClick={() => {
                  onMarkRffeScanning();
                  onSendCommand(`RFFE_SCAN:${node.usid}`);
                }}
                className={`flex flex-col items-start rounded-lg border p-3.5 text-left transition-colors ${
                  isReserved
                    ? 'cursor-default border-zinc-800 bg-zinc-900/40 opacity-50'
                    : node.alive
                      ? 'border-emerald-500/70 bg-emerald-500/12 hover:border-emerald-400'
                      : 'border-zinc-800 bg-[#0B0E17] hover:border-blue-500'
                }`}
              >
                <div className="flex w-full items-center justify-between font-mono">
                  <span className="text-sm font-bold text-zinc-100">{node.usid}</span>
                  <span
                    className={`text-[11px] font-bold ${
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
                <span className="mt-1.5 text-[11px] text-zinc-400">{RFFE_USID_ROLES[idx]}</span>
                <span className="mt-1 font-mono text-[11px] text-zinc-500 tabular-nums">
                  REG: {node.raw}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 11. UART2 BOOT LOG (QUALCOMM / MEDIATEK)
  // =========================================================================
  if (activeMenu === 'uart') {
    const query = uartFilter.trim().toLowerCase();
    const visibleLines = query
      ? state.uart.lines.filter((line) => line.toLowerCase().includes(query))
      : state.uart.lines;
    const logText = visibleLines.join('\n');

    return (
      <div className="overflow-hidden rounded-xl border border-zinc-800 bg-[#07090E] text-zinc-100">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 bg-[#0B0E17] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Terminal className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <div>
              <h2 className="font-mono text-sm font-bold text-zinc-100">
                UART2 BOOT LOG DEBUGGER
              </h2>
              <p className="font-mono text-[11px] text-zinc-400">
                Baud: {state.uart.baud} bps · {visibleLines.length}/{state.uart.lines.length} baris
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onSendCommand(state.uart.enabled ? 'UART2_OFF' : 'UART2_ON')}
              className={`min-h-9 rounded-lg px-3.5 text-xs font-semibold text-white ${
                state.uart.enabled ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              {state.uart.enabled ? 'Stop UART2' : 'Aktifkan UART2'}
            </button>
            <button
              type="button"
              onClick={() => handleCopy('uart', logText)}
              disabled={!logText}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs font-semibold text-zinc-200 disabled:opacity-40"
            >
              {copiedKey === 'uart' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedKey === 'uart' ? 'Tersalin' : 'Salin'}</span>
            </button>
            <button
              type="button"
              onClick={onClearUart}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs font-semibold text-zinc-200"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bersihkan</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {UART_BAUDS.map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => onSendCommand(`SET_UART_BAUD:${b}`)}
                className={`min-h-8 rounded-lg border px-2.5 font-mono text-[11px] tabular-nums ${
                  state.uart.baud === b
                    ? 'border-blue-500 bg-blue-600 text-white'
                    : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-blue-500'
                }`}
              >
                {b === 115200 ? '115200 (QCOM)' : b === 921600 ? '921600 (MTK)' : b}
              </button>
            ))}
          </div>

          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-zinc-500" />
            <input
              type="text"
              value={uartFilter}
              onChange={(e) => setUartFilter(e.target.value)}
              placeholder="Filter log (ERR, FAIL, DDR, PMIC)..."
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 py-1.5 pr-3 pl-8 font-mono text-xs text-zinc-200 placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="h-[360px] overflow-y-auto p-4 font-mono text-xs leading-relaxed">
          {visibleLines.length === 0 ? (
            <p className="text-zinc-500">
              Menunggu log serial UART2 dari pin TX/RX motherboard HP...
            </p>
          ) : (
            visibleLines.map((line, i) => {
              const lower = line.toLowerCase();
              const isErr = lower.includes('err') || lower.includes('fail') || lower.includes('panic');
              const isWarn = lower.includes('warn') || lower.includes('timeout');
              return (
                <div
                  key={`${i}-${line.slice(0, 10)}`}
                  className={`whitespace-pre-wrap break-all ${
                    isErr ? 'text-red-400' : isWarn ? 'text-amber-300' : 'text-zinc-200'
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
    );
  }

  // =========================================================================
  // 12. SPEAKER & EARPIECE TESTER
  // =========================================================================
  if (activeMenu === 'speaker') {
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="overflow-hidden rounded-xl border border-zinc-800 bg-[#07090E] text-zinc-100">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 bg-[#0B0E17] px-5 py-3">
              <div className="flex items-center gap-2 font-mono text-xs text-cyan-400">
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                <span className="font-semibold">AF GENERATOR · SPEAKER &amp; EARPIECE TESTER</span>
              </div>
              <button
                type="button"
                onClick={() => onSendCommand('SET_MODE_SPK_TESTER')}
                className="min-h-8 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Aktifkan di Alat
              </button>
            </div>

            <div className="p-6">
              <div className="flex items-baseline justify-between font-mono">
                <div>
                  <p className="text-[11px] text-zinc-400">FREKUENSI UJI</p>
                  <p className="mt-1 text-4xl font-bold text-cyan-400 tabular-nums">
                    {toneFreq} <span className="text-base text-cyan-400/70">Hz</span>
                  </p>
                </div>
                <span className="text-xs text-zinc-400 tabular-nums">Durasi {toneDur} ms</span>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {SPEAKER_TONES.map((tone) => (
                  <button
                    key={tone.label}
                    type="button"
                    onClick={() => {
                      setToneFreq(tone.freq);
                      setToneDur(String(tone.dur));
                      onSendCommand(`PLAY_TONE:${tone.freq},${tone.dur}`);
                    }}
                    className="flex min-h-14 flex-col items-start justify-center rounded-lg border border-zinc-800 bg-[#0B0E17] px-3.5 py-2 text-left transition-colors hover:border-cyan-500"
                  >
                    <span className="text-xs font-semibold text-zinc-100">{tone.label}</span>
                    <span className="mt-0.5 font-mono text-[11px] text-zinc-400">
                      {tone.dur} ms
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="rounded-xl border border-zinc-200 bg-white p-5 space-y-4 dark:border-zinc-800 dark:bg-[#111114]">
            <h3 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              Sapuan Frekuensi Manual
            </h3>
            <div>
              <div className="flex justify-between font-mono text-xs text-zinc-600 dark:text-zinc-400">
                <span>100 Hz</span>
                <span>{toneFreq} Hz</span>
                <span>5000 Hz</span>
              </div>
              <input
                type="range"
                min="100"
                max="5000"
                step="50"
                value={toneFreq}
                onChange={(e) => setToneFreq(Number(e.target.value))}
                className="mt-2 w-full accent-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Durasi Nada (ms)
              </label>
              <input
                type="number"
                min="50"
                max="3000"
                value={toneDur}
                onChange={(e) => setToneDur(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-sm dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                const d = Math.min(3000, Math.max(50, Number(toneDur) || 400));
                onSendCommand(`PLAY_TONE:${toneFreq},${d}`);
              }}
              className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              <span>Bunyikan Nada ({toneFreq} Hz)</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 13. PENGATURAN ALAT (HARDWARE, KALIBRASI & RAW SERIAL CONSOLE)
  // =========================================================================
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="space-y-5 lg:col-span-7">
        <div className="rounded-xl border border-zinc-200 bg-white p-5 space-y-5 dark:border-zinc-800 dark:bg-[#111114]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
            <div className="flex items-center gap-2">
              <Settings className="h-5 w-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                Konfigurasi Hardware WaveID V3
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                onSendCommand('GET_ALL_SETTINGS');
                onSendCommand('SENSOR_CHECK');
                onSendCommand('GET_FAN');
              }}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sinkronkan Alat</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3 font-mono text-xs">
            {(
              [
                { name: 'INA3221', ok: state.sensors.ina3221 },
                { name: 'ADS1115', ok: state.sensors.ads1115 },
                { name: 'PCF8574', ok: state.sensors.pcf8574 },
              ] as const
            ).map((s) => (
              <div
                key={s.name}
                className="rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2.5 dark:border-zinc-800 dark:bg-[#09090B]"
              >
                <p className="text-zinc-500">{s.name}</p>
                <p
                  className={`mt-1 font-semibold ${
                    s.ok === true
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : s.ok === false
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-zinc-500'
                  }`}
                >
                  {s.ok === true ? 'OK' : s.ok === false ? 'ERR' : 'Belum Dicek'}
                </p>
              </div>
            ))}
          </div>

          <div>
            <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Profil Audio &amp; Buzzer
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {AUDIO_MODES.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onSendCommand(`SET_BUZZER_MODE:${m}`)}
                  className={`min-h-8 rounded-lg border px-2.5 font-mono text-xs ${
                    state.settings.soundProfile === m
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-zinc-200 text-zinc-700 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="mt-3 flex items-center gap-3">
              <span className="font-mono text-xs text-zinc-500">Volume ({volumeVal}%)</span>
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

          <div className="grid grid-cols-1 gap-4 border-t border-zinc-200 pt-4 sm:grid-cols-2 dark:border-zinc-800">
            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-zinc-700 dark:text-zinc-300">Smart Fan</span>
                <span className="font-mono text-zinc-500">
                  {state.settings.boxTempC !== null ? `${state.settings.boxTempC.toFixed(1)}°C` : '-'}
                </span>
              </div>
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {FAN_MODES.map((fm) => (
                  <button
                    key={fm}
                    type="button"
                    onClick={() => onSendCommand(`SET_FAN:${fm}`)}
                    className={`min-h-8 rounded-lg border font-mono text-[11px] font-semibold ${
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
              <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Output Layar TFT / OLED
              </p>
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {DISP_MODES.map((dm) => (
                  <button
                    key={dm}
                    type="button"
                    onClick={() => onSendCommand(`SET_DISP:${dm}`)}
                    className={`min-h-8 rounded-lg border font-mono text-[11px] font-semibold ${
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

          <div className="border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                LED Indikator ({state.settings.ledType})
              </p>
              <div className="flex gap-1.5">
                {(['WS2812B', 'CA'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onSendCommand(`SET_LED_TYPE:${t}`)}
                    className={`min-h-8 rounded-lg border px-2.5 font-mono text-[11px] ${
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
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-zinc-500">Bright ({ledBright}%)</span>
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
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  max="32"
                  value={ledCount}
                  onChange={(e) => setLedCount(e.target.value)}
                  className="w-20 rounded-lg border border-zinc-200 bg-[#FAFAFA] px-2.5 py-1.5 font-mono text-xs dark:border-zinc-800 dark:bg-[#09090B]"
                />
                <button
                  type="button"
                  onClick={() => onSendCommand(`SET_LED_COUNT:${Number(ledCount) || 1}`)}
                  className="min-h-8 rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-zinc-700 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
                >
                  Set LED
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-5 lg:col-span-5">
        <div className="rounded-xl border border-zinc-200 bg-white p-5 space-y-3.5 dark:border-zinc-800 dark:bg-[#111114]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wifi className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                WiFi &amp; Jam NTP
              </h3>
            </div>
            <span className="font-mono text-xs text-zinc-500">{state.settings.timeStr}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              placeholder="SSID WiFi"
              value={wifiSsid}
              onChange={(e) => setWifiSsid(e.target.value)}
              className="rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
            />
            <input
              type="password"
              placeholder="Password"
              value={wifiPass}
              onChange={(e) => setWifiPass(e.target.value)}
              className="rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                if (wifiSsid.trim()) onSendCommand(`WIFI:${wifiSsid.trim()},${wifiPass}`);
              }}
              className="min-h-9 flex-1 rounded-lg bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Simpan WiFi
            </button>
            <button
              type="button"
              onClick={() => onSendCommand('WIFI:SYNC')}
              className="min-h-9 rounded-lg border border-zinc-200 px-3.5 text-xs font-semibold text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
            >
              Sync NTP
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5 space-y-3 dark:border-zinc-800 dark:bg-[#111114]">
          <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Kalibrasi &amp; Sistem
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onSendCommand('GET_CAL')}
              className="min-h-9 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
            >
              Baca Kalibrasi
            </button>
            <button
              type="button"
              onClick={() => onSendCommand('SAVE_CAL')}
              className="min-h-9 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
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
              className={`min-h-9 rounded-lg border text-xs font-semibold ${
                confirmAction === 'reset_cal'
                  ? 'border-red-600 bg-red-600 text-white'
                  : 'border-zinc-200 text-red-600 hover:border-red-500 dark:border-zinc-800 dark:text-red-400'
              }`}
            >
              {confirmAction === 'reset_cal' ? 'Klik Lagi: Reset?' : 'Reset Kalibrasi'}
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
              className={`min-h-9 rounded-lg border text-xs font-semibold ${
                confirmAction === 'restart'
                  ? 'border-red-600 bg-red-600 text-white'
                  : 'border-zinc-200 text-red-600 hover:border-red-500 dark:border-zinc-800 dark:text-red-400'
              }`}
            >
              {confirmAction === 'restart' ? 'Klik Lagi: Restart?' : 'Restart ESP32'}
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5 space-y-3 dark:border-zinc-800 dark:bg-[#111114]">
          <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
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
            className="flex gap-2"
          >
            <input
              type="text"
              placeholder="FW_VER?, GET_CAL, GET_FAN..."
              value={manualCmd}
              onChange={(e) => setManualCmd(e.target.value)}
              className="flex-1 rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-xs focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
            />
            <button
              type="submit"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Kirim</span>
            </button>
          </form>
          <div className="max-h-36 overflow-y-auto rounded-lg border border-zinc-800 bg-[#07090E] p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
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
  );
}
