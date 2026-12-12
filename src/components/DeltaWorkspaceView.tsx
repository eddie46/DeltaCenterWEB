import { useState, type ChangeEvent } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Upload,
  Usb,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { trackEvent } from '../lib/analytics';
import { HpAnalyzerView } from './HpAnalyzerView';
import { PosTechnicianView } from './PosTechnicianView';

export type DeltaToolId = 'pos' | 'analisa-hp' | 'flash-esp32';

interface DeltaWorkspaceViewProps {
  activeTool: DeltaToolId;
  onSelectTool: (tool: DeltaToolId) => void;
  onBackHome: () => void;
}

const ESP32_BOARDS = [
  { id: 'esp32', label: 'ESP32 DevKit v1', chip: 'esp32', offset: '0x10000' },
  { id: 'esp32s3', label: 'ESP32-S3', chip: 'esp32s3', offset: '0x10000' },
  { id: 'esp32c3', label: 'ESP32-C3', chip: 'esp32c3', offset: '0x10000' },
  { id: 'esp32cam', label: 'ESP32-CAM', chip: 'esp32', offset: '0x1000' },
] as const;

const BAUD_RATES = ['115200', '460800', '921600'] as const;

export function DeltaWorkspaceView({
  activeTool,
  onBackHome,
}: DeltaWorkspaceViewProps) {
  const prefersReduced = useReducedMotion();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Flash ESP32 state
  const [selectedBoard, setSelectedBoard] = useState<(typeof ESP32_BOARDS)[number]>(
    ESP32_BOARDS[0]
  );
  const [baudRate, setBaudRate] = useState<(typeof BAUD_RATES)[number]>('460800');
  const [firmwareFile, setFirmwareFile] = useState<{
    name: string;
    size: number;
    sha256: string;
  } | null>(null);
  const [serialStatus, setSerialStatus] = useState<string>(
    'Siap menghubungkan port USB serial.'
  );

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Abaikan jika clipboard dibatasi
    }
  };

  // Flash ESP32 handlers
  const handleSelectFirmware = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    let hashHex = 'Tidak tersedia';
    try {
      const buffer = await file.arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256', buffer);
      hashHex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
        .slice(0, 16);
    } catch {
      // Abaikan jika Web Crypto tidak tersedia
    }
    setFirmwareFile({ name: file.name, size: file.size, sha256: hashHex });
    trackEvent('outbound_click', `ESP32 Firmware: ${file.name}`);
  };

  const handleConnectSerial = async () => {
    const navSerial = (navigator as Navigator & {
      serial?: { requestPort: () => Promise<{ getInfo: () => Record<string, unknown> }> };
    }).serial;

    if (!navSerial) {
      setSerialStatus(
        'Browser ini belum mendukung Web Serial API. Gunakan Chrome/Edge desktop atau salin perintah esptool.py di bawah.'
      );
      return;
    }

    try {
      setSerialStatus('Meminta izin koneksi port USB serial...');
      const port = await navSerial.requestPort();
      const info = port.getInfo();
      const vid = info.usbVendorId ? `0x${Number(info.usbVendorId).toString(16)}` : 'USB';
      setSerialStatus(`Port serial terdeteksi (${vid}). Siap menjalankan proses flash.`);
      trackEvent('outbound_click', `ESP32 Serial Connect (${selectedBoard.label})`);
    } catch (err) {
      setSerialStatus(
        err instanceof Error && err.name === 'NotFoundError'
          ? 'Pemilihan port dibatalkan oleh pengguna.'
          : 'Koneksi port serial diblokir atau perangkat belum terhubung via USB.'
      );
    }
  };

  const esptoolCommand = `esptool.py --chip ${selectedBoard.chip} --baud ${baudRate} write_flash -z ${selectedBoard.offset} ${firmwareFile?.name || 'firmware.bin'}`;

  return (
    <motion.section
      key={activeTool}
      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className={activeTool === 'analisa-hp' ? 'py-2.5 sm:py-3' : 'py-5 sm:py-7'}
    >
      <div
        className={`mx-auto px-4 sm:px-6 ${
          activeTool === 'analisa-hp' ? 'max-w-[1440px] lg:px-6' : 'max-w-7xl lg:px-8'
        }`}
      >
        {/* Single compact back link only for Flash ESP32 (POS & Analisa HP provide integrated single-row navigation) */}
        {activeTool === 'flash-esp32' && (
          <div className="no-print mb-5">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex min-h-9 items-center gap-1.5 text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 whitespace-nowrap shrink-0 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Kembali ke Beranda</span>
            </button>
          </div>
        )}

        {/* FULL PAGE: POS KASIR TEKNISI */}
        {activeTool === 'pos' && <PosTechnicianView onBackHome={onBackHome} />}

        {/* FULL PAGE: ANALISA HP (WAVEID / R-PHONE V3 WORKSTATION) */}
        {activeTool === 'analisa-hp' && <HpAnalyzerView onBackHome={onBackHome} />}

        {/* FULL PAGE: FLASH ESP32 */}
        {activeTool === 'flash-esp32' && (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left Board & Firmware Config */}
            <div className="space-y-6 lg:col-span-6">
              <div>
                <h1 className="font-display text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                  Flash ESP32
                </h1>
                <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                  Pilih board, muat berkas firmware <span className="font-mono">.bin</span>, cek
                  checksum SHA-256 secara lokal, dan hubungkan melalui USB Web Serial atau{' '}
                  <span className="font-mono">esptool.py</span>.
                </p>
              </div>

              <div>
                <span className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Target Board ESP32
                </span>
                <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                  {ESP32_BOARDS.map((board) => {
                    const active = selectedBoard.id === board.id;
                    return (
                      <button
                        key={board.id}
                        type="button"
                        onClick={() => setSelectedBoard(board)}
                        className={`min-h-11 rounded-xl border px-4 py-2.5 text-left text-xs font-medium transition-colors ${
                          active
                            ? 'border-blue-600 bg-blue-600/8 text-blue-700 dark:border-blue-400 dark:bg-blue-500/15 dark:text-blue-300'
                            : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-300'
                        }`}
                      >
                        {board.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Baud Rate Serial
                </span>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {BAUD_RATES.map((rate) => {
                    const active = baudRate === rate;
                    return (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => setBaudRate(rate)}
                        className={`min-h-10 rounded-lg border px-4 py-2 font-mono text-xs font-medium tabular-nums transition-colors ${
                          active
                            ? 'border-blue-600 bg-blue-600/8 text-blue-700 dark:border-blue-400 dark:bg-blue-500/15 dark:text-blue-300'
                            : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-300'
                        }`}
                      >
                        {rate}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2.5 text-xs text-zinc-500 dark:text-zinc-400">
                  Alamat offset flash:{' '}
                  <span className="font-mono text-zinc-800 dark:text-zinc-200">
                    {selectedBoard.offset}
                  </span>
                </p>
              </div>

              <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-5 dark:border-zinc-700 dark:bg-[#111114]">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {firmwareFile ? firmwareFile.name : 'Pilih Berkas Firmware (.bin)'}
                    </p>
                    <p className="mt-1 font-mono text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                      {firmwareFile
                        ? `${(firmwareFile.size / 1024).toFixed(1)} KB · SHA-256: ${firmwareFile.sha256}...`
                        : 'Diproses lokal di browser, tidak diunggah ke server.'}
                    </p>
                  </div>
                  <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 bg-[#FAFAFA] px-4 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:border-blue-600 hover:text-blue-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-blue-400 dark:hover:text-blue-400">
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Muat .bin</span>
                    <input
                      type="file"
                      accept=".bin"
                      onChange={handleSelectFirmware}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Right Web Serial & CLI Command */}
            <div className="lg:col-span-6">
              <div className="space-y-6 rounded-2xl border border-zinc-200 bg-white p-6 sm:p-7 dark:border-zinc-800 dark:bg-[#111114]">
                <div>
                  <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                    Koneksi USB Serial & Perintah Flash
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {serialStatus}
                  </p>
                  <button
                    type="button"
                    onClick={handleConnectSerial}
                    className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
                  >
                    <Usb className="h-4 w-4" aria-hidden="true" />
                    <span>Hubungkan USB Serial</span>
                  </button>
                </div>

                <div className="border-t border-zinc-200 pt-5 dark:border-zinc-800">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      Perintah CLI (esptool.py)
                    </p>
                    <button
                      type="button"
                      onClick={() => copyText('esptool-cmd', esptoolCommand)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      {copiedKey === 'esptool-cmd' ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>Tersalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Salin Perintah</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="mt-2.5 overflow-x-auto rounded-xl border border-zinc-200 bg-zinc-950 p-4 font-mono text-xs leading-relaxed text-zinc-200 dark:border-zinc-800">
                    <code>{esptoolCommand}</code>
                  </pre>
                </div>

                <div className="border-t border-zinc-200 pt-5 text-xs leading-relaxed text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
                  <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                    Langkah Cepat Mode Bootloader
                  </p>
                  <ol className="mt-2 list-decimal space-y-1.5 pl-4">
                    <li>Sambungkan kabel USB data ke board {selectedBoard.label}.</li>
                    <li>Tahan tombol BOOT, tekan singkat tombol EN/RST, lalu lepaskan BOOT.</li>
                    <li>Klik Hubungkan USB Serial atau jalankan perintah esptool.py di terminal.</li>
                  </ol>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </motion.section>
  );
}
