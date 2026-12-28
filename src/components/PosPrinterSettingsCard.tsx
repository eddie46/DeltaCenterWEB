import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bluetooth,
  CheckCircle2,
  Loader2,
  Printer,
  Usb,
  X,
} from 'lucide-react';
import {
  connectBluetoothPrinter,
  connectUsbPrinter,
  disconnectPrinter,
  getPrinterConnectionInfo,
  isWebBluetoothSupported,
  isWebSerialSupported,
  subscribePrinterConnection,
  type PrinterConnectionInfo,
  type ThermalPaperWidth,
  type ThermalPrintMode,
  type ThermalPrinterSettings,
} from '../lib/thermalPrinter';

interface PosPrinterSettingsCardProps {
  settings: ThermalPrinterSettings;
  onChange: (next: ThermalPrinterSettings) => void;
  onTestPrint: () => Promise<void>;
  compact?: boolean;
}

const PAPER_OPTIONS: { value: ThermalPaperWidth; label: string; hint: string }[] = [
  { value: '58mm', label: '58mm', hint: 'Mini / portable' },
  { value: '80mm', label: '80mm', hint: 'Kasir meja' },
];

const MODE_OPTIONS: { value: ThermalPrintMode; label: string }[] = [
  { value: 'browser', label: 'Browser' },
  { value: 'bluetooth', label: 'Bluetooth' },
  { value: 'usb', label: 'USB' },
];

export function PosPrinterSettingsCard({
  settings,
  onChange,
  onTestPrint,
  compact = false,
}: PosPrinterSettingsCardProps) {
  const [conn, setConn] = useState<PrinterConnectionInfo>(() =>
    getPrinterConnectionInfo()
  );
  const [isConnecting, setIsConnecting] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    return subscribePrinterConnection(setConn);
  }, []);

  const btSupported = isWebBluetoothSupported();
  const usbSupported = isWebSerialSupported();

  const handleConnect = async (target: 'bluetooth' | 'usb') => {
    setErrorMessage(null);
    setStatusMessage(null);
    setIsConnecting(true);
    try {
      const info =
        target === 'bluetooth'
          ? await connectBluetoothPrinter()
          : await connectUsbPrinter();
      setStatusMessage(
        `Terhubung ke ${info.deviceName || (target === 'bluetooth' ? 'Printer Bluetooth' : 'Printer USB')}.`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menghubungkan printer.';
      // Ignore silent user cancellation message clutter
      if (msg.toLowerCase().includes('cancelled') || msg.toLowerCase().includes('canceled')) {
        setErrorMessage(null);
      } else {
        setErrorMessage(msg);
      }
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    await disconnectPrinter();
    setStatusMessage('Koneksi printer diputuskan.');
  };

  const handleTest = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setIsTesting(true);
    try {
      await onTestPrint();
      if (settings.mode !== 'browser') {
        setStatusMessage('Struk uji dikirim ke printer.');
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal melakukan tes cetak.'
      );
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <section
      className={
        compact
          ? 'space-y-3'
          : 'space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#111114]'
      }
    >
      {!compact && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
          <div>
            <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
              Printer Struk Thermal
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              Pengaturan disimpan di perangkat ini (tiap HP/tablet/laptop kasir bisa memakai printer sendiri).
            </p>
          </div>
          <Printer className="h-5 w-5 text-zinc-400" aria-hidden="true" />
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* Paper width */}
        <div>
          <p className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
            Ukuran Kertas
          </p>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {PAPER_OPTIONS.map((opt) => {
              const active = settings.paperWidth === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChange({ ...settings, paperWidth: opt.value })}
                  aria-pressed={active}
                  className={`flex min-h-10 flex-col items-center justify-center rounded-lg border px-3 py-1.5 text-xs transition-colors ${
                    active
                      ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-300'
                      : 'border-zinc-200 bg-[#FAFAFA] text-zinc-700 hover:border-zinc-300 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-300'
                  }`}
                >
                  <span className="font-semibold">{opt.label}</span>
                  <span className="text-[10px] opacity-80">{opt.hint}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Print mode */}
        <div>
          <p className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
            Mode Cetak
          </p>
          <div className="mt-1.5 grid grid-cols-3 gap-2">
            {MODE_OPTIONS.map((opt) => {
              const active = settings.mode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setErrorMessage(null);
                    setStatusMessage(null);
                    onChange({ ...settings, mode: opt.value });
                  }}
                  aria-pressed={active}
                  className={`min-h-10 rounded-lg border px-2 py-2 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-zinc-200 bg-[#FAFAFA] text-zinc-700 hover:border-zinc-300 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-300'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Mode helper + direct connection controls */}
      {settings.mode === 'browser' ? (
        <p className="rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-400">
          Cocok untuk semua perangkat (Android, iPhone, Laptop). Struk diformat otomatis sesuai lebar{' '}
          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
            {settings.paperWidth}
          </span>{' '}
          melalui dialog cetak browser atau aplikasi seperti RawBT.
        </p>
      ) : (
        <div className="space-y-3 rounded-lg border border-zinc-200 bg-[#FAFAFA] p-3.5 dark:border-zinc-800 dark:bg-[#09090B]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              {settings.mode === 'bluetooth' ? (
                <Bluetooth className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              ) : (
                <Usb className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              )}
              <span className="font-medium text-zinc-800 dark:text-zinc-200">
                {conn.connected && conn.type === settings.mode
                  ? `Terhubung: ${conn.deviceName}`
                  : settings.mode === 'bluetooth'
                    ? 'Printer Bluetooth belum terhubung'
                    : 'Printer USB belum terhubung'}
              </span>
            </div>

            {conn.connected && conn.type === settings.mode ? (
              <button
                type="button"
                onClick={handleDisconnect}
                className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:border-red-300 hover:text-red-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Putuskan</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={
                  isConnecting ||
                  (settings.mode === 'bluetooth' ? !btSupported : !usbSupported)
                }
                onClick={() => handleConnect(settings.mode as 'bluetooth' | 'usb')}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
              >
                {isConnecting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : settings.mode === 'bluetooth' ? (
                  <Bluetooth className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Usb className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {settings.mode === 'bluetooth' ? 'Hubungkan Bluetooth' : 'Hubungkan USB'}
                </span>
              </button>
            )}
          </div>

          {settings.mode === 'bluetooth' && !btSupported && (
            <p className="text-[11px] text-amber-700 dark:text-amber-400">
              Browser ini belum mendukung Web Bluetooth (misalnya Safari iPhone). Gunakan Chrome/Edge di Android/Laptop, atau pindah ke mode Browser.
            </p>
          )}
          {settings.mode === 'usb' && !usbSupported && (
            <p className="text-[11px] text-amber-700 dark:text-amber-400">
              Browser ini belum mendukung Web Serial USB. Gunakan Chrome/Edge di Laptop/PC, atau pindah ke mode Browser.
            </p>
          )}
          {settings.mode === 'bluetooth' && btSupported && (
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Catatan: koneksi langsung bekerja untuk printer thermal BLE (ESC/POS). Jika printer hanya Bluetooth Classic (SPP), gunakan mode Browser + aplikasi RawBT.
            </p>
          )}
        </div>
      )}

      {/* Auto-print toggle + Test print */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
          <input
            type="checkbox"
            checked={settings.autoPrintAfterSave}
            onChange={(e) =>
              onChange({ ...settings, autoPrintAfterSave: e.target.checked })
            }
            className="h-4 w-4 rounded border-zinc-300 text-blue-600 focus:ring-blue-600"
          />
          <span>Otomatis cetak struk setelah transaksi disimpan</span>
        </label>

        <button
          type="button"
          disabled={isTesting}
          onClick={handleTest}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-zinc-800 transition-colors hover:border-blue-600 hover:text-blue-600 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
        >
          {isTesting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>Tes Cetak ({settings.paperWidth})</span>
        </button>
      </div>

      {statusMessage && (
        <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
        </p>
      )}
      {errorMessage && (
        <p className="flex items-start gap-1.5 text-xs font-medium text-red-600 dark:text-red-400">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </p>
      )}
    </section>
  );
}
