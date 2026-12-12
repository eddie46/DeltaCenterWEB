import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Cpu,
  Plus,
  Receipt,
  RotateCcw,
  Smartphone,
  Trash2,
  Upload,
  Usb,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { trackEvent } from '../lib/analytics';

export type DeltaToolId = 'pos' | 'analisa-hp' | 'flash-esp32';

interface DeltaWorkspaceViewProps {
  activeTool: DeltaToolId;
  onSelectTool: (tool: DeltaToolId) => void;
  onBackHome: () => void;
}

interface PosItem {
  id: string;
  name: string;
  price: number;
  qty: number;
}

const DEFAULT_POS_CATALOG = [
  { name: 'Jasa Analisa & Diagnostik HP', price: 50000 },
  { name: 'Ganti Baterai / Kalibrasi', price: 185000 },
  { name: 'Flash Firmware ESP32', price: 75000 },
  { name: 'Modul ESP32 DevKit v1', price: 68000 },
];

const HP_CHECKLIST_ITEMS = [
  { id: 'screen', label: 'Layar & Respons Sentuh (Touchscreen)' },
  { id: 'battery', label: 'Kesehatan Baterai & Pengisian Daya' },
  { id: 'audio', label: 'Speaker, Earpiece & Mikrofon' },
  { id: 'camera', label: 'Kamera Depan, Belakang & Fokus' },
  { id: 'network', label: 'Sinyal Seluler, Wi-Fi & Bluetooth' },
  { id: 'port', label: 'Port USB-C / Lightning & Transfer Data' },
] as const;

const ESP32_BOARDS = [
  { id: 'esp32', label: 'ESP32 DevKit v1', chip: 'esp32', offset: '0x10000' },
  { id: 'esp32s3', label: 'ESP32-S3', chip: 'esp32s3', offset: '0x10000' },
  { id: 'esp32c3', label: 'ESP32-C3', chip: 'esp32c3', offset: '0x10000' },
  { id: 'esp32cam', label: 'ESP32-CAM', chip: 'esp32', offset: '0x1000' },
] as const;

const BAUD_RATES = ['115200', '460800', '921600'] as const;

function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function DeltaWorkspaceView({
  activeTool,
  onSelectTool,
  onBackHome,
}: DeltaWorkspaceViewProps) {
  const prefersReduced = useReducedMotion();

  // POS state
  const [cart, setCart] = useState<PosItem[]>([
    { id: 'init-1', name: 'Jasa Analisa & Diagnostik HP', price: 50000, qty: 1 },
  ]);
  const [customItemName, setCustomItemName] = useState('');
  const [customItemPrice, setCustomItemPrice] = useState('');
  const [paidAmount, setPaidAmount] = useState('100000');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Analisa HP state
  const [deviceModel, setDeviceModel] = useState('');
  const [checks, setChecks] = useState<Record<string, 'ok' | 'issue' | 'pending'>>({
    screen: 'pending',
    battery: 'pending',
    audio: 'pending',
    camera: 'pending',
    network: 'pending',
    port: 'pending',
  });
  const [diagnosticNotes, setDiagnosticNotes] = useState('');
  const [clientEnv, setClientEnv] = useState({
    viewport: '-',
    dpr: '-',
    online: true,
    touchPoints: 0,
  });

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

  useEffect(() => {
    setClientEnv({
      viewport: `${window.innerWidth} × ${window.innerHeight} px`,
      dpr: `${window.devicePixelRatio || 1}x`,
      online: navigator.onLine,
      touchPoints: navigator.maxTouchPoints || 0,
    });
  }, [activeTool]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Abaikan jika clipboard dibatasi
    }
  };

  // POS handlers
  const addCatalogItem = (name: string, price: number) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.name === name && item.price === price);
      if (existing) {
        return prev.map((item) =>
          item.id === existing.id ? { ...item, qty: item.qty + 1 } : item
        );
      }
      return [...prev, { id: `${Date.now()}-${Math.random()}`, name, price, qty: 1 }];
    });
  };

  const handleAddCustomPosItem = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const parsedPrice = Number(customItemPrice.replace(/[^0-9]/g, ''));
    if (!customItemName.trim() || !Number.isFinite(parsedPrice) || parsedPrice <= 0) return;
    addCatalogItem(customItemName.trim(), parsedPrice);
    setCustomItemName('');
    setCustomItemPrice('');
  };

  const subtotal = cart.reduce((acc, item) => acc + item.price * item.qty, 0);
  const paidNum = Number(paidAmount.replace(/[^0-9]/g, '')) || 0;
  const changeAmount = paidNum - subtotal;

  const receiptText = [
    'DELTA CENTER WEB — STRUK TRANSAKSI',
    `Tanggal: ${new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date())}`,
    '-----------------------------------',
    ...cart.map(
      (item) => `${item.name} (${item.qty}x) — ${formatRupiah(item.price * item.qty)}`
    ),
    '-----------------------------------',
    `Total: ${formatRupiah(subtotal)}`,
    `Bayar: ${formatRupiah(paidNum)}`,
    `Kembali: ${formatRupiah(Math.max(0, changeAmount))}`,
  ].join('\n');

  // Analisa HP summary
  const okCount = Object.values(checks).filter((v) => v === 'ok').length;
  const issueCount = Object.values(checks).filter((v) => v === 'issue').length;

  const diagnosticSummaryText = [
    'DELTA CENTER — LAPORAN ANALISA HP',
    `Perangkat: ${deviceModel.trim() || 'Belum diisi'}`,
    `Layar Terdeteksi: ${clientEnv.viewport} (DPR ${clientEnv.dpr}) · Sentuh: ${clientEnv.touchPoints} titik`,
    '-----------------------------------',
    ...HP_CHECKLIST_ITEMS.map((item) => {
      const status = checks[item.id];
      const label = status === 'ok' ? 'Normal' : status === 'issue' ? 'Perlu Perbaikan' : 'Belum Diuji';
      return `- ${item.label}: ${label}`;
    }),
    diagnosticNotes.trim() ? `Catatan: ${diagnosticNotes.trim()}` : '',
  ]
    .filter(Boolean)
    .join('\n');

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
      className="py-10 sm:py-14"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Top Page Bar: Back to Beranda + Menu Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-6 dark:border-zinc-800">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-zinc-600 transition-colors hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 whitespace-nowrap shrink-0 dark:text-zinc-400 dark:hover:text-zinc-100"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Kembali ke Beranda</span>
          </button>

          <div
            role="tablist"
            aria-label="Pindah menu layanan"
            className="inline-flex items-center gap-1 rounded-lg bg-zinc-200/75 p-1 dark:bg-zinc-900"
          >
            {(
              [
                { id: 'pos', label: 'POS', icon: Receipt },
                { id: 'analisa-hp', label: 'Analisa HP', icon: Smartphone },
                { id: 'flash-esp32', label: 'Flash ESP32', icon: Cpu },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTool === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSelectTool(tab.id)}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50'
                      : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* FULL PAGE: POS */}
        {activeTool === 'pos' && (
          <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left Catalog & Custom Item */}
            <div className="space-y-6 lg:col-span-6">
              <div>
                <h1 className="font-display text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                  POS — Kasir Cepat
                </h1>
                <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                  Catat transaksi jasa servis, komponen elektronik, hitung kembalian, dan salin
                  ringkasan struk.
                </p>
              </div>

              <div>
                <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  Katalog Layanan & Produk
                </p>
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {DEFAULT_POS_CATALOG.map((entry) => (
                    <button
                      key={entry.name}
                      type="button"
                      onClick={() => addCatalogItem(entry.name, entry.price)}
                      className="flex min-h-14 flex-col justify-between rounded-xl border border-zinc-200 bg-white p-4 text-left transition-colors hover:border-blue-600 dark:border-zinc-800 dark:bg-[#111114] dark:hover:border-blue-400"
                    >
                      <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {entry.name}
                      </span>
                      <span className="mt-2 font-mono text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                        {formatRupiah(entry.price)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t border-zinc-200 pt-6 dark:border-zinc-800">
                <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  Tambah Item Kustom
                </p>
                <form
                  onSubmit={handleAddCustomPosItem}
                  className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-12"
                >
                  <input
                    type="text"
                    value={customItemName}
                    onChange={(e) => setCustomItemName(e.target.value)}
                    placeholder="Nama item atau jasa"
                    className="min-h-11 rounded-lg border border-zinc-200 bg-white px-3.5 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none sm:col-span-6 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100"
                  />
                  <input
                    type="number"
                    min="0"
                    value={customItemPrice}
                    onChange={(e) => setCustomItemPrice(e.target.value)}
                    placeholder="Harga (Rp)"
                    className="min-h-11 rounded-lg border border-zinc-200 bg-white px-3.5 font-mono text-sm text-zinc-900 focus:border-blue-600 focus:outline-none sm:col-span-4 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100"
                  />
                  <button
                    type="submit"
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-600 sm:col-span-2 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-blue-400"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Tambah</span>
                  </button>
                </form>
              </div>
            </div>

            {/* Right Active Receipt / Cart */}
            <div className="lg:col-span-6">
              <div className="rounded-2xl border border-zinc-200 bg-white p-6 sm:p-7 dark:border-zinc-800 dark:bg-[#111114]">
                <div className="flex items-center justify-between border-b border-zinc-200 pb-4 dark:border-zinc-800">
                  <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                    Rincian Transaksi
                  </h2>
                  <button
                    type="button"
                    onClick={() => setCart([])}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 transition-colors hover:text-red-600 dark:text-zinc-400 dark:hover:text-red-400"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Bersihkan</span>
                  </button>
                </div>

                <div className="py-4">
                  {cart.length === 0 ? (
                    <p className="py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                      Belum ada item transaksi. Pilih dari katalog di sebelah kiri.
                    </p>
                  ) : (
                    <ul className="divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
                      {cart.map((item) => (
                        <li
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-zinc-900 dark:text-zinc-100">
                              {item.name}
                            </p>
                            <p className="font-mono text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                              {formatRupiah(item.price)} × {item.qty}
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-mono text-sm font-semibold text-zinc-950 tabular-nums dark:text-zinc-50">
                              {formatRupiah(item.price * item.qty)}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setCart((prev) => prev.filter((x) => x.id !== item.id))
                              }
                              aria-label={`Hapus ${item.name}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 border-t border-zinc-200 pt-5 sm:grid-cols-2 dark:border-zinc-800">
                  <div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">Total Tagihan</p>
                    <p className="mt-1 font-display text-2xl font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
                      {formatRupiah(subtotal)}
                    </p>
                  </div>
                  <div>
                    <label
                      htmlFor="pos-paid-input"
                      className="block text-xs text-zinc-500 dark:text-zinc-400"
                    >
                      Uang Diterima (Rp)
                    </label>
                    <input
                      id="pos-paid-input"
                      type="number"
                      min="0"
                      value={paidAmount}
                      onChange={(e) => setPaidAmount(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-sm text-zinc-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                    />
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-zinc-200 pt-5 dark:border-zinc-800">
                  <div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {changeAmount >= 0 ? 'Kembalian' : 'Kurang Bayar'}
                    </p>
                    <p
                      className={`mt-0.5 font-display text-2xl font-bold tabular-nums ${
                        changeAmount >= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {formatRupiah(Math.abs(changeAmount))}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => copyText('pos-receipt', receiptText)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
                  >
                    {copiedKey === 'pos-receipt' ? (
                      <>
                        <Check className="h-4 w-4" />
                        <span>Struk Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        <span>Salin Ringkasan Struk</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* FULL PAGE: ANALISA HP */}
        {activeTool === 'analisa-hp' && (
          <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left Info & Notes */}
            <div className="space-y-6 lg:col-span-5">
              <div>
                <h1 className="font-display text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                  Analisa untuk HP
                </h1>
                <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                  Lembar diagnostik perangkat seluler, deteksi lingkungan layar otomatis, dan
                  ringkasan laporan teknisi.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4 border-y border-zinc-200 py-5 text-xs dark:border-zinc-800">
                <div>
                  <p className="text-zinc-500 dark:text-zinc-400">Resolusi Layar</p>
                  <p className="mt-1 font-mono font-medium text-zinc-900 tabular-nums dark:text-zinc-100">
                    {clientEnv.viewport}
                  </p>
                </div>
                <div>
                  <p className="text-zinc-500 dark:text-zinc-400">Rasio Piksel</p>
                  <p className="mt-1 font-mono font-medium text-zinc-900 tabular-nums dark:text-zinc-100">
                    {clientEnv.dpr}
                  </p>
                </div>
                <div>
                  <p className="text-zinc-500 dark:text-zinc-400">Multi-Sentuh</p>
                  <p className="mt-1 font-mono font-medium text-zinc-900 tabular-nums dark:text-zinc-100">
                    {clientEnv.touchPoints} titik
                  </p>
                </div>
                <div>
                  <p className="text-zinc-500 dark:text-zinc-400">Jaringan</p>
                  <p className="mt-1 font-medium text-zinc-900 dark:text-zinc-100">
                    {clientEnv.online ? 'Terhubung' : 'Offline'}
                  </p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="hp-model-input"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                >
                  Tipe / Model HP & IMEI (Opsional)
                </label>
                <input
                  id="hp-model-input"
                  type="text"
                  value={deviceModel}
                  onChange={(e) => setDeviceModel(e.target.value)}
                  placeholder="Contoh: Samsung Galaxy A55 / iPhone 13"
                  className="mt-2 block w-full rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100"
                />
              </div>

              <div>
                <label
                  htmlFor="hp-notes"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                >
                  Catatan Teknisi
                </label>
                <textarea
                  id="hp-notes"
                  rows={3}
                  value={diagnosticNotes}
                  onChange={(e) => setDiagnosticNotes(e.target.value)}
                  placeholder="Tuliskan temuan arus pengisian, kondisi LCD, atau estimasi suku cadang..."
                  className="mt-2 block w-full rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100"
                />
              </div>
            </div>

            {/* Right Hardware Checklist */}
            <div className="lg:col-span-7">
              <div className="rounded-2xl border border-zinc-200 bg-white p-6 sm:p-7 dark:border-zinc-800 dark:bg-[#111114]">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
                  <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                    Daftar Uji Perangkat Keras
                  </h2>
                  <p className="text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                    {okCount} Normal · {issueCount} Bermasalah
                  </p>
                </div>

                <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {HP_CHECKLIST_ITEMS.map((item) => {
                    const state = checks[item.id];
                    return (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-4"
                      >
                        <span className="text-sm text-zinc-800 dark:text-zinc-200">
                          {item.label}
                        </span>
                        <div className="inline-flex items-center gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-900">
                          {(
                            [
                              { value: 'ok', label: 'Normal' },
                              { value: 'issue', label: 'Bermasalah' },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() =>
                                setChecks((prev) => ({
                                  ...prev,
                                  [item.id]: prev[item.id] === opt.value ? 'pending' : opt.value,
                                }))
                              }
                              className={`min-h-8 rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                                state === opt.value
                                  ? opt.value === 'ok'
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-red-600 text-white'
                                  : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-5 flex justify-end border-t border-zinc-200 pt-5 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => copyText('hp-report', diagnosticSummaryText)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
                  >
                    {copiedKey === 'hp-report' ? (
                      <>
                        <Check className="h-4 w-4" />
                        <span>Laporan Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        <span>Salin Laporan Analisa</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* FULL PAGE: FLASH ESP32 */}
        {activeTool === 'flash-esp32' && (
          <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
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
