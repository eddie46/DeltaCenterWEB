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
  Power,
  Radar,
  Radio,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  SlidersHorizontal,
  Square,
  Terminal,
  Thermometer,
  Trash2,
  Usb,
  Volume2,
  Waves,
  Wifi,
  Zap,
} from 'lucide-react';
import type { WaveMenuId, WaveTelemetryState } from '../lib/waveIdSerial';

interface HpAnalyzerSubViewsProps {
  activeMenu: Exclude<WaveMenuId, 'beranda'>;
  state: WaveTelemetryState;
  onSendCommand: (cmd: string) => Promise<void>;
  onSelectMenu: (menu: Exclude<WaveMenuId, 'beranda'>) => void;
  onClearUart: () => void;
  onClearOsc: () => void;
  onMarkRffeScanning: () => void;
}

const PSU_PRESETS = [1.8, 3.0, 4.2, 5.0, 5.2, 7.0, 12.0, 18.0];
const MBR_PRESETS = [1.8, 3.0, 4.0, 4.2, 5.0];
const PWM_DURATIONS = [50, 100, 250, 500, 1000, 2000, 3000, 5000];
const OSC_INTERVALS = [4000, 5000, 10000, 20000, 50000];
const SOLDER_PRESETS = [200, 280, 300, 320, 350, 380];
const UART_BAUDS = [57600, 115200, 230400, 921600];
const AUDIO_MODES = ['BUZZER', 'LOUD', 'SPEAKER', 'MARIO', 'NOKIA', 'SOFT', 'MUTE'] as const;
const FAN_MODES = ['AUTO', 'LOAD', 'ON', 'OFF'] as const;
const DISP_MODES = ['AUTO', 'DUAL', 'TFT', 'OLED'] as const;
const SPEAKER_TONES = [
  { label: 'Low 440 Hz', freq: 440, dur: 350 },
  { label: 'Mid 1 kHz', freq: 1000, dur: 450 },
  { label: 'High 2 kHz', freq: 2000, dur: 400 },
  { label: 'Crisp 3 kHz', freq: 3000, dur: 350 },
  { label: 'Beep 500 Hz', freq: 500, dur: 300 },
];

export function HpAnalyzerSubViews({
  activeMenu,
  state,
  onSendCommand,
  onSelectMenu,
  onClearUart,
  onClearOsc,
  onMarkRffeScanning,
}: HpAnalyzerSubViewsProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // PSU / MBR inputs
  const [customVolt, setCustomVolt] = useState(state.psu.setVolt.toFixed(2));
  const [ocpInput, setOcpInput] = useState(state.psu.ocpThreshold.toFixed(1));
  const [usbViewCap, setUsbViewCap] = useState(false);

  // Solder inputs
  const [solderTargetInput, setSolderTargetInput] = useState(String(state.solder.setTempC));

  // Speaker custom tone
  const [toneFreq, setToneFreq] = useState('1000');
  const [toneDur, setToneDur] = useState('400');

  // Settings inputs
  const [volumeVal, setVolumeVal] = useState(state.settings.soundVolume);
  const [ledBright, setLedBright] = useState(state.settings.ledBright);
  const [ledCount, setLedCount] = useState(String(state.settings.ledCount));
  const [wifiSsid, setWifiSsid] = useState(state.settings.wifiSsid);
  const [wifiPass, setWifiPass] = useState('');
  const [manualCmd, setManualCmd] = useState('');
  const [confirmAction, setConfirmAction] = useState<'reset_cal' | 'restart' | null>(null);

  // Osc canvas ref
  const oscCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const uartBottomRef = useRef<HTMLDivElement | null>(null);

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
    if (state.settings.wifiSsid) {
      setWifiSsid(state.settings.wifiSsid);
    }
  }, [state.settings.wifiSsid]);

  // Draw live oscilloscope waveform
  useEffect(() => {
    if (activeMenu !== 'osc') return;
    const canvas = oscCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Background
    ctx.fillStyle = '#09090B';
    ctx.fillRect(0, 0, w, h);

    // Grid lines
    ctx.strokeStyle = 'rgba(113, 113, 122, 0.25)';
    ctx.lineWidth = 1;
    const cols = 8;
    const rows = 5;
    for (let i = 1; i < cols; i++) {
      const x = (w / cols) * i;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let j = 1; j < rows; j++) {
      const y = (h / rows) * j;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const samples = state.osc.samples;
    if (samples.length < 2) {
      ctx.fillStyle = '#71717A';
      ctx.font = '12px JetBrains Mono, monospace';
      ctx.fillText('Menunggu data gelombang dari INA3221 CH3...', 20, h / 2);
      return;
    }

    const maxSample = Math.max(...samples, 5);
    const minSample = Math.min(...samples, 0);
    const span = Math.max(maxSample - minSample, 0.5);
    const padY = 20;

    ctx.strokeStyle = '#3B82F6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    samples.forEach((v, idx) => {
      const x = (idx / (samples.length - 1)) * w;
      const norm = (v - minSample) / span;
      const y = h - padY - norm * (h - padY * 2);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }, [activeMenu, state.osc.samples]);

  // Auto-scroll UART2 log
  useEffect(() => {
    if (activeMenu === 'uart') {
      uartBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeMenu, state.uart.lines.length]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Abaikan jika clipboard tidak diizinkan
    }
  };

  // 1. USB DOCTOR
  if (activeMenu === 'usb') {
    const watt = state.usb.volt * state.usb.curr;
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#111114]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
              <div className="flex items-center gap-2.5">
                <Usb className="h-5 w-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                  Monitor VBUS &amp; Pengisian USB
                </h2>
              </div>
              <span className="font-mono text-xs font-semibold text-blue-600 dark:text-blue-400">
                Protokol: {state.usb.charge}
              </span>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-3">
              <div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Tegangan VBUS</p>
                <p className="mt-1 font-display text-4xl font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
                  {state.usb.volt.toFixed(2)} <span className="text-lg font-medium text-zinc-400">V</span>
                </p>
              </div>
              <div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Arus Masuk</p>
                <p className="mt-1 font-display text-4xl font-bold text-blue-600 tabular-nums dark:text-blue-400">
                  {state.usb.curr.toFixed(3)} <span className="text-lg font-medium text-zinc-400">A</span>
                </p>
              </div>
              <div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Daya Aktif</p>
                <p className="mt-1 font-display text-4xl font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
                  {watt.toFixed(2)} <span className="text-lg font-medium text-zinc-400">W</span>
                </p>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-4 border-t border-zinc-200 pt-5 sm:grid-cols-4 dark:border-zinc-800">
              <div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Jalur Data D+</p>
                <p className="mt-1 font-mono text-base font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                  {state.usb.dp.toFixed(2)} V
                </p>
              </div>
              <div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Jalur Data D-</p>
                <p className="mt-1 font-mono text-base font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                  {state.usb.dm.toFixed(2)} V
                </p>
              </div>
              <div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Akumulasi mAh</p>
                <p className="mt-1 font-mono text-base font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                  {state.usb.mah.toFixed(1)} mAh
                </p>
              </div>
              <div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Energi mWh</p>
                <p className="mt-1 font-mono text-base font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                  {state.usb.mwh.toFixed(1)} mWh
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-3 dark:border-zinc-800 dark:bg-[#111114]">
            <h3 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
              Kontrol USB Doctor
            </h3>
            <button
              type="button"
              onClick={() => onSendCommand('SET_MODE_USB')}
              className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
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
              className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:border-blue-600 hover:text-blue-600 dark:border-zinc-800 dark:text-zinc-200 dark:hover:border-blue-400 dark:hover:text-blue-400"
            >
              <span>Tampilan Layar Alat: {usbViewCap ? 'Kapasitas (mAh)' : 'Standar (D+/D-)'}</span>
            </button>
            <button
              type="button"
              onClick={() => onSendCommand('RESET_MAH')}
              className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:border-red-500 hover:text-red-600 dark:border-zinc-800 dark:text-zinc-200 dark:hover:text-red-400"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset Counter mAh &amp; mWh</span>
            </button>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => onSendCommand('REC_FAST:USB:10')}
                className="min-h-9 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:border-blue-600 hover:text-blue-600 dark:border-zinc-800 dark:text-zinc-300"
              >
                Fast Stream 10Hz
              </button>
              <button
                type="button"
                onClick={() => onSendCommand('REC_FAST:OFF')}
                className="min-h-9 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:border-zinc-400 dark:border-zinc-800 dark:text-zinc-300"
              >
                Stream Normal
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 2. PSU MONITOR
  if (activeMenu === 'psu') {
    const watt = state.psu.volt * state.psu.curr;
    return (
      <div className="space-y-5">
        {state.psu.ocpTripped && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-red-300 bg-red-50 px-5 py-4 dark:border-red-900/70 dark:bg-red-950/50">
            <div className="flex items-center gap-3 text-red-700 dark:text-red-300">
              <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold">OCP Proteksi Aktif (Over-Current Tripped)</p>
                <p className="text-xs opacity-90">
                  Output PSU otomatis diputus karena arus melebihi batas {state.psu.ocpThreshold.toFixed(1)}A.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSendCommand('RESET_OCP')}
              className="min-h-10 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
            >
              Reset OCP
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#111114]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
                <div className="flex items-center gap-2.5">
                  <Gauge className="h-5 w-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                  <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                    PSU Digital 1.25–30V
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onSendCommand(state.psu.psuOutput ? 'SET_PSU_OUTPUT:OFF' : 'SET_PSU_OUTPUT:ON')
                  }
                  className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                    state.psu.psuOutput
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                      : 'border border-zinc-200 bg-zinc-50 text-zinc-800 hover:border-blue-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200'
                  }`}
                >
                  <Power className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{state.psu.psuOutput ? 'Output ON' : 'Output OFF'}</span>
                </button>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-3">
                <div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">Tegangan Aktual</p>
                  <p className="mt-1 font-display text-4xl font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
                    {state.psu.volt.toFixed(2)} <span className="text-lg text-zinc-400">V</span>
                  </p>
                  <p className="mt-1 font-mono text-xs text-zinc-500 tabular-nums">
                    Target: {state.psu.setVolt.toFixed(2)} V
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">Arus Beban</p>
                  <p className="mt-1 font-display text-4xl font-bold text-blue-600 tabular-nums dark:text-blue-400">
                    {state.psu.curr.toFixed(3)} <span className="text-lg text-zinc-400">A</span>
                  </p>
                  <p className="mt-1 font-mono text-xs text-zinc-500 tabular-nums">
                    Batas OCP: {state.psu.ocpThreshold.toFixed(1)} A
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">Daya Output</p>
                  <p className="mt-1 font-display text-4xl font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
                    {watt.toFixed(2)} <span className="text-lg text-zinc-400">W</span>
                  </p>
                  <p className="mt-1 font-mono text-xs text-zinc-500">
                    DAC: {state.psu.dacOk ? 'Siap' : 'Cek I2C'}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#111114]">
              <h3 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
                Preset Tegangan Cepat
              </h3>
              <div className="mt-3 grid grid-cols-4 gap-2.5">
                {PSU_PRESETS.map((v) => {
                  const active = Math.abs(state.psu.setVolt - v) < 0.05;
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() => {
                        setCustomVolt(v.toFixed(2));
                        onSendCommand(`SET_PSU_VOLT:${v.toFixed(2)}`);
                      }}
                      className={`min-h-10 rounded-lg border font-mono text-xs font-semibold tabular-nums transition-colors ${
                        active
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-zinc-200 bg-[#FAFAFA] text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-200'
                      }`}
                    >
                      {v.toFixed(1)} V
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-2xl border border-zinc-200 bg-white p-6 space-y-5 dark:border-zinc-800 dark:bg-[#111114]">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Atur Tegangan Custom (1.25 – 30.00 V)
                </label>
                <div className="mt-2 flex gap-2">
                  <input
                    type="number"
                    step="0.1"
                    min="1.25"
                    max="30"
                    value={customVolt}
                    onChange={(e) => setCustomVolt(e.target.value)}
                    className="w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-sm text-zinc-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = Math.min(30, Math.max(1.25, Number(customVolt) || 4.2));
                      onSendCommand(`SET_PSU_VOLT:${val.toFixed(2)}`);
                    }}
                    className="min-h-10 shrink-0 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    Terapkan
                  </button>
                </div>
              </div>

              <div className="border-t border-zinc-200 pt-4 dark:border-zinc-800">
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Batas Proteksi OCP (0.5 – 10.0 A)
                </label>
                <div className="mt-2 flex gap-2">
                  <input
                    type="number"
                    step="0.1"
                    min="0.5"
                    max="10"
                    value={ocpInput}
                    onChange={(e) => setOcpInput(e.target.value)}
                    className="w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-sm text-zinc-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = Math.min(10, Math.max(0.5, Number(ocpInput) || 3.0));
                      onSendCommand(`SET_OCP:${val.toFixed(1)}`);
                    }}
                    className="min-h-10 shrink-0 rounded-lg border border-zinc-200 px-4 text-xs font-semibold text-zinc-800 hover:border-blue-600 hover:text-blue-600 dark:border-zinc-800 dark:text-zinc-200"
                  >
                    Set OCP
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 border-t border-zinc-200 pt-4 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => onSendCommand('OCP_ON')}
                  className="min-h-9 rounded-lg border border-zinc-200 px-3 text-xs font-medium text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
                >
                  Proteksi OCP ON
                </button>
                <button
                  type="button"
                  onClick={() => onSendCommand('CAL_DAC_AUTO')}
                  className="min-h-9 rounded-lg border border-zinc-200 px-3 text-xs font-medium text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
                >
                  Auto Cal DAC
                </button>
                <button
                  type="button"
                  onClick={() => onSendCommand('REC_FAST:PSU:10')}
                  className="min-h-9 rounded-lg border border-zinc-200 px-3 text-xs font-medium text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
                >
                  Stream 10Hz
                </button>
                <button
                  type="button"
                  onClick={() => onSendCommand('REC_FAST:OFF')}
                  className="min-h-9 rounded-lg border border-zinc-200 px-3 text-xs font-medium text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
                >
                  Stream Normal
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 3. MBR INJECT (SHORT KILLER)
  if (activeMenu === 'mbr') {
    return (
      <div className="space-y-5">
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="text-xs leading-relaxed">
            <p className="font-semibold">Mode MBR Inject — Proteksi OCP Nonaktif</p>
            <p className="mt-0.5 opacity-90">
              Pastikan tegangan injeksi sesuai spesifikasi jalur PCB (contoh 1.8V untuk jalur VIO/CPU,
              4.0–4.2V untuk VBAT/VPH_PWR) sebelum mengaktifkan output.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#111114]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
                <div className="flex items-center gap-2.5">
                  <Zap className="h-5 w-5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                    MBR Short Killer &amp; Pulse Inject
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onSendCommand(state.psu.mbrOutput ? 'SET_MBR_OUTPUT:OFF' : 'SET_MBR_OUTPUT:ON')
                  }
                  className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                    state.psu.mbrOutput
                      ? 'bg-red-600 text-white hover:bg-red-700'
                      : 'bg-blue-600 text-white hover:bg-blue-700'
                  }`}
                >
                  <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{state.psu.mbrOutput ? 'Hentikan Injeksi' : 'Mulai Injeksi MBR'}</span>
                </button>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-6">
                <div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">Tegangan Injeksi</p>
                  <p className="mt-1 font-display text-4xl font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
                    {state.psu.volt.toFixed(2)} <span className="text-lg text-zinc-400">V</span>
                  </p>
                  <p className="mt-1 font-mono text-xs text-zinc-500">
                    Set: {state.psu.setVolt.toFixed(2)} V
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">Arus Short Terdeteksi</p>
                  <p className="mt-1 font-display text-4xl font-bold text-amber-600 tabular-nums dark:text-amber-400">
                    {state.psu.curr.toFixed(3)} <span className="text-lg text-zinc-400">A</span>
                  </p>
                  <p className="mt-1 font-mono text-xs text-zinc-500">
                    Mode: {state.psu.pwmEnabled ? `Pulse ${state.psu.pwmDur} ms` : 'DC Kontinu'}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#111114]">
              <h3 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
                Preset Tegangan Jalur HP
              </h3>
              <div className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                {MBR_PRESETS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => onSendCommand(`SET_PSU_VOLT:${v.toFixed(2)}`)}
                    className={`min-h-10 rounded-lg border font-mono text-xs font-semibold tabular-nums transition-colors ${
                      Math.abs(state.psu.setVolt - v) < 0.05
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-zinc-200 bg-[#FAFAFA] text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-200'
                    }`}
                  >
                    {v.toFixed(1)} V
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-zinc-200 bg-white p-6 space-y-5 dark:border-zinc-800 dark:bg-[#111114]">
              <div>
                <h3 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
                  Pola Output Injeksi
                </h3>
                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => onSendCommand('PWM_OFF')}
                    className={`min-h-10 rounded-lg border text-xs font-semibold transition-colors ${
                      !state.psu.pwmEnabled
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-zinc-200 text-zinc-700 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-300'
                    }`}
                  >
                    DC Kontinu
                  </button>
                  <button
                    type="button"
                    onClick={() => onSendCommand('PWM_ON')}
                    className={`min-h-10 rounded-lg border text-xs font-semibold transition-colors ${
                      state.psu.pwmEnabled
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-zinc-200 text-zinc-700 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-300'
                    }`}
                  >
                    Pulse Denyut (PWM)
                  </button>
                </div>
              </div>

              <div className="border-t border-zinc-200 pt-4 dark:border-zinc-800">
                <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Durasi Denyut PWM (ms)
                </p>
                <div className="mt-2.5 grid grid-cols-4 gap-2">
                  {PWM_DURATIONS.map((ms) => (
                    <button
                      key={ms}
                      type="button"
                      onClick={() => onSendCommand(`SET_PWM_DUR:${ms}`)}
                      className={`min-h-9 rounded-lg border font-mono text-xs tabular-nums transition-colors ${
                        state.psu.pwmDur === ms
                          ? 'border-blue-600 bg-blue-600/10 font-semibold text-blue-700 dark:border-blue-400 dark:text-blue-300'
                          : 'border-zinc-200 text-zinc-700 hover:border-zinc-400 dark:border-zinc-800 dark:text-zinc-300'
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

  // 4–7. PROBE INSTRUMENTS: VOLT / DIODE / OHM / TEMP
  if (
    activeMenu === 'volt' ||
    activeMenu === 'diode' ||
    activeMenu === 'ohm' ||
    activeMenu === 'temp'
  ) {
    const meta = {
      volt: {
        title: 'Voltmeter DC Presisi',
        icon: Activity,
        reading: state.probe.voltDisplay,
        status: state.probe.voltStable ? 'STABIL' : 'MEMBACA',
        pollCmd: 'GET_VOLT',
        hint: 'Tempelkan probe hitam ke GND dan probe merah ke test-point jalur tegangan PCB.',
      },
      diode: {
        title: 'Diode Value & Continuity Beep',
        icon: Radio,
        reading: state.probe.diodeState === 'SHORT' ? 'SHORT (0 mV)' : state.probe.diodeDisplay,
        status: state.probe.diodeState,
        pollCmd: 'GET_DIODE',
        hint: 'Probe merah ke GND, probe hitam ke pin IC/konektor untuk membaca nilai dioda (mV) dan deteksi short.',
      },
      ohm: {
        title: 'Ohmmeter SMD (0 Ω – 2.1 MΩ)',
        icon: SlidersHorizontal,
        reading: state.probe.ohmDisplay,
        status: state.probe.ohmOpen ? 'OPEN / OL' : 'TERUKUR',
        pollCmd: 'GET_OHM',
        hint: 'Pastikan daya mesin HP sudah dilepas (tanpa baterai/charger) sebelum mengukur hambatan resistor.',
      },
      temp: {
        title: 'Sensor Suhu Probe NTC 10K',
        icon: Thermometer,
        reading: state.probe.tempDisplay,
        status: state.probe.tempValid ? 'TERDETEKSI' : 'PROBE OPEN',
        pollCmd: 'GET_TEMP',
        hint: 'Gunakan probe NTC 10K untuk memantau suhu IC PMIC, CPU, atau area PCB saat analisa panas.',
      },
    }[activeMenu];

    const Icon = meta.icon;

    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8 dark:border-zinc-800 dark:bg-[#111114]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
              <div className="flex items-center gap-2.5">
                <Icon className="h-5 w-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                  {meta.title}
                </h2>
              </div>
              <span
                className={`font-mono text-xs font-semibold ${
                  activeMenu === 'diode' && state.probe.diodeState === 'SHORT'
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                Status: {meta.status}
              </span>
            </div>

            <div className="py-10 text-center">
              <p
                className={`font-display text-5xl font-bold tracking-tight tabular-nums sm:text-6xl ${
                  activeMenu === 'diode' && state.probe.diodeState === 'SHORT'
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-zinc-950 dark:text-zinc-50'
                }`}
              >
                {meta.reading}
              </p>
              {activeMenu === 'diode' && state.probe.diodeOhm !== null && (
                <p className="mt-3 font-mono text-sm text-zinc-500 tabular-nums dark:text-zinc-400">
                  Resistansi jalur: {state.probe.diodeOhm.toFixed(1)} Ω
                </p>
              )}
              <p className="mx-auto mt-4 max-w-lg text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                {meta.hint}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-5 dark:border-zinc-800">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onSendCommand(meta.pollCmd)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Baca Sekarang</span>
                </button>
                {activeMenu === 'diode' && (
                  <button
                    type="button"
                    onClick={() => onSendCommand('DIODE_OHM_ZERO')}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-zinc-200 px-3.5 text-xs font-semibold text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Zero Kalibrasi Probe</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => handleCopy('probe-val', `${meta.title}: ${meta.reading}`)}
                className="inline-flex min-h-9 items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                {copiedKey === 'probe-val' ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Salin Nilai Ukur</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4">
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-3 dark:border-zinc-800 dark:bg-[#111114]">
            <h3 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
              Pindah Mode Probe Cepat
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { id: 'volt', label: 'Voltmeter', icon: Activity },
                  { id: 'diode', label: 'Diode', icon: Radio },
                  { id: 'ohm', label: 'Ohmmeter', icon: SlidersHorizontal },
                  { id: 'temp', label: 'NTC Temp', icon: Thermometer },
                ] as const
              ).map((item) => {
                const ItemIcon = item.icon;
                const active = activeMenu === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectMenu(item.id)}
                    className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl border text-xs font-semibold transition-colors ${
                      active
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-zinc-200 bg-[#FAFAFA] text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-200'
                    }`}
                  >
                    <ItemIcon className="h-4 w-4" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 8. OSCILLOSCOPE (INA3221 CH3)
  if (activeMenu === 'osc') {
    const samples = state.osc.samples;
    const vMin = samples.length ? Math.min(...samples) : 0;
    const vMax = samples.length ? Math.max(...samples) : 0;
    const vpp = Math.max(0, vMax - vMin);

    return (
      <div className="space-y-5">
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#111114]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
            <div className="flex items-center gap-2.5">
              <Waves className="h-5 w-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                Oscilloscope Live (INA3221 CH3)
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onSendCommand(state.osc.running ? 'OSC_OFF' : 'OSC_ON')}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold text-white transition-colors ${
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

          <div className="mt-5 overflow-hidden rounded-xl border border-zinc-800 bg-[#09090B]">
            <canvas
              ref={oscCanvasRef}
              width={920}
              height={280}
              className="block h-[240px] w-full sm:h-[280px]"
            />
          </div>

          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Terakhir</p>
              <p className="mt-1 font-mono text-lg font-bold text-blue-600 tabular-nums dark:text-blue-400">
                {state.osc.lastVolt.toFixed(3)} V
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Vmin</p>
              <p className="mt-1 font-mono text-lg font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                {vMin.toFixed(3)} V
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Vmax</p>
              <p className="mt-1 font-mono text-lg font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                {vMax.toFixed(3)} V
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Vpp</p>
              <p className="mt-1 font-mono text-lg font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                {vpp.toFixed(3)} V
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Interval Sampling:
            </span>
            {OSC_INTERVALS.map((us) => (
              <button
                key={us}
                type="button"
                onClick={() => onSendCommand(`OSC_INTERVAL_US:${us}`)}
                className={`min-h-8 rounded-lg border px-2.5 font-mono text-xs tabular-nums transition-colors ${
                  state.osc.sampleUs === us
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-zinc-200 text-zinc-700 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-300'
                }`}
              >
                {(us / 1000).toFixed(0)} ms
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 9. SOLDER C210
  if (activeMenu === 'solder') {
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#111114]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
              <div className="flex items-center gap-2.5">
                <Flame className="h-5 w-5 text-orange-500" aria-hidden="true" />
                <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                  Solder Station {state.solder.tipName}
                </h2>
              </div>
              <span className="font-mono text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                {state.solder.state} · {state.solder.tipPresent ? 'Tip Terpasang' : 'NO TIP'}
              </span>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-3">
              <div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Suhu Ujung Tip</p>
                <p className="mt-1 font-display text-4xl font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
                  {state.solder.tempC}°C
                </p>
                <p className="mt-1 font-mono text-xs text-zinc-500">
                  Target: {state.solder.setTempC}°C
                </p>
              </div>
              <div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Daya Heater PWM</p>
                <p className="mt-1 font-display text-4xl font-bold text-orange-500 tabular-nums">
                  {state.solder.powerPct}%
                </p>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                  <div
                    className="h-full bg-orange-500 transition-all"
                    style={{ width: `${Math.min(100, Math.max(0, state.solder.powerPct))}%` }}
                  />
                </div>
              </div>
              <div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Input Daya 12V</p>
                <p className="mt-1 font-display text-4xl font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
                  {state.solder.vinV.toFixed(1)} <span className="text-lg text-zinc-400">V</span>
                </p>
                <p className="mt-1 font-mono text-xs text-zinc-500">
                  Stand: {state.solder.standResting ? 'Di Dudukan' : 'Diangkat'}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#111114]">
            <h3 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
              Preset Suhu Kerja
            </h3>
            <div className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-6">
              {SOLDER_PRESETS.map((temp) => (
                <button
                  key={temp}
                  type="button"
                  onClick={() => {
                    setSolderTargetInput(String(temp));
                    onSendCommand(`SET_SOLDER_TEMP:${temp}`);
                  }}
                  className={`min-h-10 rounded-lg border font-mono text-xs font-semibold tabular-nums transition-colors ${
                    state.solder.setTempC === temp
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-zinc-200 bg-[#FAFAFA] text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-200'
                  }`}
                >
                  {temp}°C
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 space-y-5 dark:border-zinc-800 dark:bg-[#111114]">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Target Suhu Custom (150 – 450°C)
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  type="number"
                  min="150"
                  max="450"
                  value={solderTargetInput}
                  onChange={(e) => setSolderTargetInput(e.target.value)}
                  className="w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-sm text-zinc-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                />
                <button
                  type="button"
                  onClick={() => {
                    const val = Math.min(450, Math.max(150, Number(solderTargetInput) || 300));
                    onSendCommand(`SET_SOLDER_TEMP:${val}`);
                  }}
                  className="min-h-10 shrink-0 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Set Suhu
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 border-t border-zinc-200 pt-4 dark:border-zinc-800">
              <button
                type="button"
                onClick={() =>
                  onSendCommand(state.solder.boost ? 'SET_SOLDER_BOOST:OFF' : 'SET_SOLDER_BOOST:ON')
                }
                className={`min-h-10 rounded-lg border text-xs font-semibold transition-colors ${
                  state.solder.boost
                    ? 'border-orange-500 bg-orange-500 text-white'
                    : 'border-zinc-200 text-zinc-800 hover:border-orange-500 dark:border-zinc-800 dark:text-zinc-200'
                }`}
              >
                {state.solder.boost ? 'Boost Aktif (+50°C)' : 'Boost +50°C'}
              </button>
              <button
                type="button"
                onClick={() => onSendCommand('BYPASS_COOLDOWN')}
                className="min-h-10 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
              >
                Bypass Cooldown
              </button>
            </div>

            <div className="border-t border-zinc-200 pt-4 dark:border-zinc-800">
              <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Kebijakan Aktivasi Solder
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {(['PAGE_ONLY', 'AUTO_RUN'] as const).map((policy) => (
                  <button
                    key={policy}
                    type="button"
                    onClick={() => onSendCommand(`SET_SOLDER_POLICY:${policy}`)}
                    className={`min-h-9 rounded-lg border text-xs font-medium ${
                      state.solder.policyName === policy
                        ? 'border-blue-600 bg-blue-600/10 font-semibold text-blue-700 dark:border-blue-400 dark:text-blue-300'
                        : 'border-zinc-200 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300'
                    }`}
                  >
                    {policy === 'PAGE_ONLY' ? 'Hanya di Halaman' : 'Auto Run'}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-zinc-200 pt-4 dark:border-zinc-800">
              <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Profil Gain Sensor
              </p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {(['LOW', 'MID', 'HIGH'] as const).map((prof) => (
                  <button
                    key={prof}
                    type="button"
                    onClick={() => onSendCommand(`SET_SOLDER_PROFILE:${prof}`)}
                    className={`min-h-9 rounded-lg border font-mono text-xs font-semibold ${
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
      </div>
    );
  }

  // 10. RFFE SCANNER (iPhone RF)
  if (activeMenu === 'rffe') {
    const aliveList = state.rffe.results.filter((r) => r.alive);
    const rffeSummary = state.rffe.results
      .map((r) => `${r.usid}: ${r.alive ? `ALIVE (${r.raw})` : 'DEAD'}`)
      .join('\n');

    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#111114]">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-4 dark:border-zinc-800">
          <div className="flex items-center gap-2.5">
            <Radar className="h-5 w-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <div>
              <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                MIPI RFFE Bus Scanner (0x0 – 0xF)
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {aliveList.length} IC RF merespons · Klik alamat USID untuk scan tunggal.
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
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              <Radar className="h-4 w-4" aria-hidden="true" />
              <span>{state.rffe.scanning ? 'Memindai Bus...' : 'Scan Semua (0x1–0xF)'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleCopy('rffe', rffeSummary)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-zinc-200 px-3.5 text-xs font-semibold text-zinc-800 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-200"
            >
              {copiedKey === 'rffe' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedKey === 'rffe' ? 'Tersalin' : 'Salin Hasil'}</span>
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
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
                className={`flex flex-col items-start rounded-xl border p-4 text-left transition-colors ${
                  isReserved
                    ? 'cursor-default border-zinc-200 bg-zinc-50 opacity-60 dark:border-zinc-800 dark:bg-zinc-900/40'
                    : node.alive
                      ? 'border-emerald-500/60 bg-emerald-500/10 hover:border-emerald-500'
                      : 'border-zinc-200 bg-[#FAFAFA] hover:border-blue-600 dark:border-zinc-800 dark:bg-[#09090B] dark:hover:border-blue-400'
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="font-mono text-sm font-bold text-zinc-950 dark:text-zinc-50">
                    {node.usid}
                  </span>
                  <span
                    className={`font-mono text-[11px] font-semibold ${
                      isReserved
                        ? 'text-zinc-400'
                        : node.alive
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-zinc-400'
                    }`}
                  >
                    {isReserved ? 'BCAST' : node.alive ? 'ALIVE' : 'DEAD'}
                  </span>
                </div>
                <span className="mt-2 font-mono text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                  RAW: {node.raw}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // 11. UART2 LOG (QUALCOMM / MTK)
  if (activeMenu === 'uart') {
    const logText = state.uart.lines.join('\n');
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#111114]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
          <div className="flex items-center gap-2.5">
            <Terminal className="h-5 w-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <div>
              <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                UART2 Boot Log Bridge
              </h2>
              <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                Baud aktif: {state.uart.baud} bps · {state.uart.lines.length} baris
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onSendCommand(state.uart.enabled ? 'UART2_OFF' : 'UART2_ON')}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold text-white ${
                state.uart.enabled ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              <span>{state.uart.enabled ? 'Matikan UART2' : 'Aktifkan UART2'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleCopy('uart', logText)}
              disabled={!logText}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-zinc-800 disabled:opacity-40 dark:border-zinc-800 dark:text-zinc-200"
            >
              {copiedKey === 'uart' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedKey === 'uart' ? 'Tersalin' : 'Salin Log'}</span>
            </button>
            <button
              type="button"
              onClick={onClearUart}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-zinc-800 dark:border-zinc-800 dark:text-zinc-200"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bersihkan</span>
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">Baud Rate:</span>
          {UART_BAUDS.map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => onSendCommand(`SET_UART_BAUD:${b}`)}
              className={`min-h-8 rounded-lg border px-3 font-mono text-xs tabular-nums transition-colors ${
                state.uart.baud === b
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-zinc-200 text-zinc-700 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-300'
              }`}
            >
              {b === 115200 ? '115200 (QCOM)' : b === 921600 ? '921600 (MTK)' : b}
            </button>
          ))}
        </div>

        <div className="mt-4 h-[340px] overflow-y-auto rounded-xl border border-zinc-800 bg-[#09090B] p-4 font-mono text-xs leading-relaxed text-zinc-200">
          {state.uart.lines.length === 0 ? (
            <p className="text-zinc-500">
              Menunggu log serial UART2 dari pin TX/RX motherboard HP...
            </p>
          ) : (
            state.uart.lines.map((line, i) => (
              <div key={`${i}-${line.slice(0, 12)}`} className="whitespace-pre-wrap break-all">
                {line}
              </div>
            ))
          )}
          <div ref={uartBottomRef} />
        </div>
      </div>
    );
  }

  // 12. SPEAKER TESTER
  if (activeMenu === 'speaker') {
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#111114]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
              <div className="flex items-center gap-2.5">
                <Volume2 className="h-5 w-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                  Speaker &amp; Earpiece Tester
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onSendCommand('SET_MODE_SPK_TESTER')}
                className="min-h-9 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Buka Mode di Alat
              </button>
            </div>

            <p className="mt-4 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              Kirim nada uji frekuensi langsung ke output audio alat untuk memeriksa spul buzzer,
              earpiece, atau speaker bawah HP yang sember/mati.
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {SPEAKER_TONES.map((tone) => (
                <button
                  key={tone.label}
                  type="button"
                  onClick={() => onSendCommand(`PLAY_TONE:${tone.freq},${tone.dur}`)}
                  className="flex min-h-14 flex-col items-center justify-center rounded-xl border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-center transition-colors hover:border-blue-600 hover:text-blue-600 dark:border-zinc-800 dark:bg-[#09090B] dark:hover:border-blue-400 dark:hover:text-blue-400"
                >
                  <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    {tone.label}
                  </span>
                  <span className="mt-0.5 font-mono text-[11px] text-zinc-500">
                    {tone.dur} ms
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 space-y-4 dark:border-zinc-800 dark:bg-[#111114]">
            <h3 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
              Nada Frekuensi Custom
            </h3>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Frekuensi (Hz)
              </label>
              <input
                type="number"
                min="100"
                max="8000"
                value={toneFreq}
                onChange={(e) => setToneFreq(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-sm text-zinc-900 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Durasi (ms)
              </label>
              <input
                type="number"
                min="50"
                max="3000"
                value={toneDur}
                onChange={(e) => setToneDur(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-sm text-zinc-900 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                const f = Math.min(8000, Math.max(100, Number(toneFreq) || 1000));
                const d = Math.min(3000, Math.max(50, Number(toneDur) || 400));
                onSendCommand(`PLAY_TONE:${f},${d}`);
              }}
              className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              <span>Bunyikan Nada Uji</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 13. PENGATURAN ALAT (AUDIO, FAN, DISPLAY, LED, WIFI, KALIBRASI, RAW CONSOLE)
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="space-y-6 lg:col-span-7">
        {/* Audio & Display */}
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 space-y-5 dark:border-zinc-800 dark:bg-[#111114]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
            <div className="flex items-center gap-2.5">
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

          {/* Sensor Status */}
          <div className="grid grid-cols-3 gap-3 text-xs">
            {(
              [
                { name: 'INA3221', ok: state.sensors.ina3221 },
                { name: 'ADS1115', ok: state.sensors.ads1115 },
                { name: 'PCF8574', ok: state.sensors.pcf8574 },
              ] as const
            ).map((s) => (
              <div
                key={s.name}
                className="rounded-xl border border-zinc-200 bg-[#FAFAFA] px-3.5 py-2.5 dark:border-zinc-800 dark:bg-[#09090B]"
              >
                <p className="font-mono text-zinc-500 dark:text-zinc-400">{s.name}</p>
                <p
                  className={`mt-1 font-semibold ${
                    s.ok === true
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : s.ok === false
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-zinc-500'
                  }`}
                >
                  {s.ok === true ? 'OK' : s.ok === false ? 'Tidak Terdeteksi' : 'Belum Dicek'}
                </p>
              </div>
            ))}
          </div>

          {/* Audio Profile */}
          <div>
            <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Profil Audio &amp; Buzzer
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {AUDIO_MODES.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onSendCommand(`SET_BUZZER_MODE:${m}`)}
                  className={`min-h-8 rounded-lg border px-3 font-mono text-xs transition-colors ${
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
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Volume ({volumeVal}%)
              </span>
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

          {/* Smart Fan & Display */}
          <div className="grid grid-cols-1 gap-5 border-t border-zinc-200 pt-4 sm:grid-cols-2 dark:border-zinc-800">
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
                Mode Layar TFT / OLED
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

          {/* LED RGB */}
          <div className="border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                LED Indikator ({state.settings.ledType})
              </p>
              <div className="flex gap-2">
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
                <span className="text-xs text-zinc-500">Kecerahan ({ledBright}%)</span>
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
                  Set Jumlah LED
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right column: WiFi NTP, Calibration & Raw Console */}
      <div className="space-y-6 lg:col-span-5">
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 space-y-4 dark:border-zinc-800 dark:bg-[#111114]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wifi className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <h3 className="text-xs font-semibold tracking-wide text-zinc-700 uppercase dark:text-zinc-300">
                WiFi &amp; Jam NTP
              </h3>
            </div>
            <span className="font-mono text-xs text-zinc-500">{state.settings.timeStr}</span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              type="text"
              placeholder="SSID WiFi"
              value={wifiSsid}
              onChange={(e) => setWifiSsid(e.target.value)}
              className="rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
            />
            <input
              type="password"
              placeholder="Password WiFi"
              value={wifiPass}
              onChange={(e) => setWifiPass(e.target.value)}
              className="rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                if (wifiSsid.trim()) {
                  onSendCommand(`WIFI:${wifiSsid.trim()},${wifiPass}`);
                }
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

        {/* Calibration & System Actions */}
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 space-y-3 dark:border-zinc-800 dark:bg-[#111114]">
          <h3 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
            Kalibrasi &amp; Sistem ESP32
          </h3>
          <div className="grid grid-cols-2 gap-2.5">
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
              {confirmAction === 'reset_cal' ? 'Klik Lagi: Yakin Reset?' : 'Reset Kalibrasi'}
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

        {/* Raw Serial Command Console */}
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 space-y-3 dark:border-zinc-800 dark:bg-[#111114]">
          <h3 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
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
              placeholder="Contoh: FW_VER? atau GET_CAL"
              value={manualCmd}
              onChange={(e) => setManualCmd(e.target.value)}
              className="flex-1 rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
            />
            <button
              type="submit"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Kirim</span>
            </button>
          </form>
          <div className="max-h-36 overflow-y-auto rounded-lg border border-zinc-800 bg-[#09090B] p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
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
