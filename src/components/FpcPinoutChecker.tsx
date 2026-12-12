import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, RotateCcw, ScanLine } from 'lucide-react';
import type { WaveTelemetryState } from '../lib/waveIdSerial';

interface FpcPinSpec {
  pin: number;
  name: string;
  minV: number;
  maxV: number;
  isGnd?: boolean;
}

interface FpcTemplate {
  id: string;
  label: string;
  subtitle: string;
  pins: FpcPinSpec[];
}

interface PinMeasurement {
  display: string;
  status: 'normal' | 'short' | 'open' | 'info';
}

const FPC_TEMPLATES: FpcTemplate[] = [
  {
    id: 'lcd',
    label: 'FPC LCD (10 Pin)',
    subtitle: 'Ukur Mode Dioda (Probe Merah ke GND, Hitam ke Pin)',
    pins: [
      { pin: 1, name: 'LED_A (Backlight+)', minV: 0.35, maxV: 0.62 },
      { pin: 2, name: 'LED_K (Backlight−)', minV: 0.38, maxV: 0.68 },
      { pin: 3, name: 'VSP (+5.5V)', minV: 0.36, maxV: 0.58 },
      { pin: 4, name: 'VSN (−5.5V)', minV: 0.45, maxV: 0.78 },
      { pin: 5, name: 'VIO (1.8V)', minV: 0.3, maxV: 0.52 },
      { pin: 6, name: 'MIPI_D0P', minV: 0.35, maxV: 0.55 },
      { pin: 7, name: 'MIPI_D0N', minV: 0.35, maxV: 0.55 },
      { pin: 8, name: 'MIPI_CLKP', minV: 0.35, maxV: 0.55 },
      { pin: 9, name: 'LCM_RST', minV: 0.38, maxV: 0.65 },
      { pin: 10, name: 'GND', minV: 0, maxV: 0.04, isGnd: true },
    ],
  },
  {
    id: 'batt',
    label: 'Baterai VBAT (6 Pin)',
    subtitle: 'Cek short VBAT, jalur ID & NTC termistor baterai',
    pins: [
      { pin: 1, name: 'VBAT +', minV: 0.34, maxV: 0.48 },
      { pin: 2, name: 'VBAT +', minV: 0.34, maxV: 0.48 },
      { pin: 3, name: 'BAT_ID', minV: 0.42, maxV: 0.72 },
      { pin: 4, name: 'BAT_NTC (Suhu)', minV: 0.4, maxV: 0.7 },
      { pin: 5, name: 'GND', minV: 0, maxV: 0.04, isGnd: true },
      { pin: 6, name: 'GND', minV: 0, maxV: 0.04, isGnd: true },
    ],
  },
  {
    id: 'charger',
    label: 'FPC Charger (8 Pin)',
    subtitle: 'Cek jalur VBUS, D+/D−, CC & audio sub-board',
    pins: [
      { pin: 1, name: 'VBUS (5V)', minV: 0.38, maxV: 0.62 },
      { pin: 2, name: 'USB_DP (D+)', minV: 0.44, maxV: 0.68 },
      { pin: 3, name: 'USB_DM (D−)', minV: 0.44, maxV: 0.68 },
      { pin: 4, name: 'CC1 / OTG', minV: 0.42, maxV: 0.72 },
      { pin: 5, name: 'SPK_P', minV: 0.36, maxV: 0.62 },
      { pin: 6, name: 'SPK_N', minV: 0.36, maxV: 0.62 },
      { pin: 7, name: 'MIC_BIAS', minV: 0.45, maxV: 0.75 },
      { pin: 8, name: 'GND', minV: 0, maxV: 0.04, isGnd: true },
    ],
  },
  {
    id: 'camera',
    label: 'FPC Kamera (8 Pin)',
    subtitle: 'Cek LDO kamera, I2C SDA/SCL & MCLK',
    pins: [
      { pin: 1, name: 'AVDD (2.8V)', minV: 0.34, maxV: 0.56 },
      { pin: 2, name: 'DVDD (1.2V)', minV: 0.18, maxV: 0.42 },
      { pin: 3, name: 'IOVDD (1.8V)', minV: 0.32, maxV: 0.52 },
      { pin: 4, name: 'I2C_SCL', minV: 0.4, maxV: 0.62 },
      { pin: 5, name: 'I2C_SDA', minV: 0.4, maxV: 0.62 },
      { pin: 6, name: 'CAM_MCLK', minV: 0.36, maxV: 0.6 },
      { pin: 7, name: 'MIPI_D0P', minV: 0.35, maxV: 0.55 },
      { pin: 8, name: 'GND', minV: 0, maxV: 0.04, isGnd: true },
    ],
  },
];

interface FpcPinoutCheckerProps {
  state: WaveTelemetryState;
  captureTriggerTick: number;
}

export function FpcPinoutChecker({ state, captureTriggerTick }: FpcPinoutCheckerProps) {
  const [templateId, setTemplateId] = useState('lcd');
  const [selectedPin, setSelectedPin] = useState(1);
  const [records, setRecords] = useState<Record<string, PinMeasurement>>({});
  const [copied, setCopied] = useState(false);

  const template = FPC_TEMPLATES.find((t) => t.id === templateId) ?? FPC_TEMPLATES[0];

  const evaluatePin = useCallback(
    (spec: FpcPinSpec): PinMeasurement => {
      const mode = state.probe.activeMode;
      if (mode === 'DIODE') {
        if (state.probe.diodeState === 'SHORT') {
          return {
            display: '0.000V (SHORT)',
            status: spec.isGnd ? 'normal' : 'short',
          };
        }
        if (state.probe.diodeState === 'OPEN') {
          return {
            display: 'OL (OPEN)',
            status: 'open',
          };
        }
        const v = state.probe.diodeVdrop;
        if (spec.isGnd) {
          return {
            display: `${v.toFixed(3)}V`,
            status: v <= 0.05 ? 'normal' : 'open',
          };
        }
        if (v < 0.05) return { display: `${v.toFixed(3)}V`, status: 'short' };
        if (v >= spec.minV && v <= spec.maxV) {
          return { display: `${v.toFixed(3)}V`, status: 'normal' };
        }
        return { display: `${v.toFixed(3)}V`, status: v < spec.minV ? 'short' : 'open' };
      }

      if (mode === 'VOLT') {
        return { display: state.probe.voltDisplay, status: 'info' };
      }
      if (mode === 'OHM') {
        return {
          display: state.probe.ohmDisplay,
          status: state.probe.ohmOpen ? 'open' : 'info',
        };
      }
      return { display: state.probe.tempDisplay, status: 'info' };
    },
    [state.probe]
  );

  const captureActivePin = useCallback(() => {
    const spec = template.pins.find((p) => p.pin === selectedPin);
    if (!spec) return;
    const key = `${template.id}:${spec.pin}`;
    const result = evaluatePin(spec);
    setRecords((prev) => ({ ...prev, [key]: result }));
    // Auto-advance to next pin for fast bench probing
    if (selectedPin < template.pins.length) {
      setSelectedPin(selectedPin + 1);
    }
  }, [template, selectedPin, evaluatePin]);

  // Allow keyboard Space shortcut from parent to capture current pin cleanly
  useEffect(() => {
    if (captureTriggerTick > 0) {
      captureActivePin();
    }
  }, [captureTriggerTick, captureActivePin]);

  const handleCopyReport = async () => {
    const lines = [
      `DELTA CENTER — HASIL CEK PINOUT ${template.label.toUpperCase()}`,
      ...template.pins.map((p) => {
        const rec = records[`${template.id}:${p.pin}`];
        const statusTxt = rec
          ? rec.status === 'normal'
            ? 'NORMAL'
            : rec.status === 'short'
              ? 'SHORT!'
              : rec.status === 'open'
                ? 'OL/PUTUS'
                : 'TERUKUR'
          : 'BELUM DIUKUR';
        return `Pin ${p.pin} (${p.name}): ${rec ? rec.display : '--'} [${statusTxt}]`;
      }),
    ].join('\n');

    try {
      await navigator.clipboard.writeText(lines);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Abaikan jika clipboard dibatasi
    }
  };

  const resetTemplatePins = () => {
    setRecords((prev) => {
      const next = { ...prev };
      template.pins.forEach((p) => {
        delete next[`${template.id}:${p.pin}`];
      });
      return next;
    });
    setSelectedPin(1);
  };

  const activeSpec = template.pins.find((p) => p.pin === selectedPin) ?? template.pins[0];
  const measuredCount = template.pins.filter((p) => Boolean(records[`${template.id}:${p.pin}`])).length;

  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-3.5 space-y-2.5 dark:border-zinc-800 dark:bg-[#111114]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ScanLine className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <div>
            <h3 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              Peta Pin Konektor FPC &amp; Cek Dioda Otomatis
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {template.subtitle} · {measuredCount}/{template.pins.length} pin terekam
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyReport}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 text-xs font-medium text-zinc-700 hover:border-blue-600 dark:border-zinc-800 dark:text-zinc-300"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Tersalin' : 'Salin Laporan'}</span>
          </button>
          <button
            type="button"
            onClick={resetTemplatePins}
            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-zinc-200 px-2.5 text-xs font-medium text-zinc-700 hover:border-red-500 hover:text-red-600 dark:border-zinc-800 dark:text-zinc-300"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Connector Template Switcher */}
      <div className="flex flex-wrap items-center gap-1.5">
        {FPC_TEMPLATES.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTemplateId(t.id);
              setSelectedPin(1);
            }}
            className={`min-h-8 rounded-lg border px-3 text-xs font-semibold transition-colors ${
              templateId === t.id
                ? 'border-blue-600 bg-blue-600 text-white'
                : 'border-zinc-200 bg-[#FAFAFA] text-zinc-700 hover:border-blue-600 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Visual PCB FPC Connector Pins Grid (2-Row Opposite Pins like Real HP Board) */}
      <div className="rounded-xl border border-zinc-800 bg-[#070B12] p-2.5">
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
          {template.pins.map((p) => {
            const rec = records[`${template.id}:${p.pin}`];
            const isSelected = selectedPin === p.pin;
            const statusClasses = !rec
              ? 'border-zinc-800 bg-[#0E1522] text-zinc-300'
              : rec.status === 'normal'
                ? 'border-emerald-500/80 bg-emerald-500/15 text-emerald-200'
                : rec.status === 'short'
                  ? 'border-red-500 bg-red-500/20 text-red-200'
                  : rec.status === 'open'
                    ? 'border-amber-500/80 bg-amber-500/15 text-amber-200'
                    : 'border-cyan-500/70 bg-cyan-500/15 text-cyan-200';

            return (
              <button
                key={p.pin}
                type="button"
                onClick={() => setSelectedPin(p.pin)}
                className={`flex flex-col items-start rounded-lg border p-2 text-left transition-all ${statusClasses} ${
                  isSelected ? 'ring-2 ring-blue-500' : 'hover:border-zinc-600'
                }`}
              >
                <div className="flex w-full items-center justify-between font-mono text-[9px]">
                  <span className="font-bold text-amber-400">PIN {p.pin}</span>
                  <span className="text-zinc-400">
                    {p.isGnd ? 'GND' : `${p.minV.toFixed(2)}–${p.maxV.toFixed(2)}V`}
                  </span>
                </div>
                <span className="mt-0.5 truncate text-[11px] font-semibold text-zinc-100">{p.name}</span>
                <span className="mt-0.5 font-mono text-[10px] font-bold tabular-nums">
                  {rec ? rec.display : 'Belum diukur'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Pin Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 dark:border-zinc-800 dark:bg-[#09090B]">
        <div className="text-xs">
          <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
            PIN {activeSpec.pin} · {activeSpec.name}
          </span>
          <span className="ml-2 text-zinc-500 dark:text-zinc-400">
            Normal:{' '}
            {activeSpec.isGnd
              ? '0.000V (Ground)'
              : `${activeSpec.minV.toFixed(2)} – ${activeSpec.maxV.toFixed(2)} V`}
          </span>
        </div>

        <button
          type="button"
          onClick={captureActivePin}
          className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-blue-600 px-3 font-mono text-xs font-semibold text-white hover:bg-blue-700"
        >
          <span>Rekam Pin {activeSpec.pin} (Spasi)</span>
        </button>
      </div>
    </div>
  );
}
