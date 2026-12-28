import type { CartItem, PaymentMethod, PaymentStatus } from '../types/pos';

export type ThermalPaperWidth = '58mm' | '80mm';
export type ThermalPrintMode = 'browser' | 'bluetooth' | 'usb';

export interface ThermalPrinterSettings {
  paperWidth: ThermalPaperWidth;
  mode: ThermalPrintMode;
  autoPrintAfterSave: boolean;
}

export interface ThermalReceiptData {
  shopName: string;
  receiptTitle: string;
  address?: string;
  phone?: string;
  invoiceNo: string;
  createdAt?: string;
  customerName: string;
  metaLabel: string;
  metaValue: string;
  warrantyLabel?: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  items: CartItem[];
  subtotal: number;
  discount: number;
  total: number;
  paidAmount: number;
  remainingBalance: number;
  footer: string;
}

export interface PrinterConnectionInfo {
  connected: boolean;
  type: 'bluetooth' | 'usb' | null;
  deviceName: string | null;
}

const STORAGE_PRINTER_KEY = 'delta_pos_printer_settings_v1';

export const DEFAULT_PRINTER_SETTINGS: ThermalPrinterSettings = {
  paperWidth: '58mm',
  mode: 'browser',
  autoPrintAfterSave: false,
};

export function loadPrinterSettings(): ThermalPrinterSettings {
  try {
    const raw = localStorage.getItem(STORAGE_PRINTER_KEY);
    if (!raw) return DEFAULT_PRINTER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ThermalPrinterSettings>;
    return {
      paperWidth: parsed.paperWidth === '80mm' ? '80mm' : '58mm',
      mode:
        parsed.mode === 'bluetooth' || parsed.mode === 'usb'
          ? parsed.mode
          : 'browser',
      autoPrintAfterSave: Boolean(parsed.autoPrintAfterSave),
    };
  } catch {
    return DEFAULT_PRINTER_SETTINGS;
  }
}

export function savePrinterSettings(settings: ThermalPrinterSettings): void {
  try {
    localStorage.setItem(STORAGE_PRINTER_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

// --- Web Bluetooth / Web Serial minimal typings (no extra packages needed) ---

interface BleCharacteristicLike {
  properties?: {
    write?: boolean;
    writeWithoutResponse?: boolean;
  };
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
  writeValueWithResponse?: (value: BufferSource) => Promise<void>;
  writeValue?: (value: BufferSource) => Promise<void>;
}

interface BleServiceLike {
  getCharacteristics: () => Promise<BleCharacteristicLike[]>;
}

interface BleGattServerLike {
  connected: boolean;
  connect: () => Promise<BleGattServerLike>;
  disconnect: () => void;
  getPrimaryServices: () => Promise<BleServiceLike[]>;
  getPrimaryService: (uuid: string) => Promise<BleServiceLike>;
}

interface BleDeviceLike {
  name?: string;
  gatt?: BleGattServerLike;
  addEventListener: (event: string, listener: () => void) => void;
}

interface SerialPortLike {
  open: (options: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
  writable: WritableStream<Uint8Array> | null;
}

const KNOWN_BLE_SERVICE_UUIDS = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '0000fee7-0000-1000-8000-00805f9b34fb',
  '0000af30-0000-1000-8000-00805f9b34fb',
  '00001101-0000-1000-8000-00805f9b34fb',
];

let bleDevice: BleDeviceLike | null = null;
let bleCharacteristic: BleCharacteristicLike | null = null;
let serialPort: SerialPortLike | null = null;

type ConnectionListener = (info: PrinterConnectionInfo) => void;
const connectionListeners = new Set<ConnectionListener>();

function emitConnectionChange(): void {
  const info = getPrinterConnectionInfo();
  connectionListeners.forEach((listener) => listener(info));
}

export function subscribePrinterConnection(
  listener: ConnectionListener
): () => void {
  connectionListeners.add(listener);
  listener(getPrinterConnectionInfo());
  return () => {
    connectionListeners.delete(listener);
  };
}

export function isWebBluetoothSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    'bluetooth' in navigator &&
    typeof (navigator as { bluetooth?: { requestDevice?: unknown } }).bluetooth
      ?.requestDevice === 'function'
  );
}

export function isWebSerialSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    'serial' in navigator &&
    typeof (navigator as { serial?: { requestPort?: unknown } }).serial
      ?.requestPort === 'function'
  );
}

export function getPrinterConnectionInfo(): PrinterConnectionInfo {
  if (bleDevice?.gatt?.connected && bleCharacteristic) {
    return {
      connected: true,
      type: 'bluetooth',
      deviceName: bleDevice.name || 'Printer Bluetooth',
    };
  }
  if (serialPort?.writable) {
    return {
      connected: true,
      type: 'usb',
      deviceName: 'Printer USB Serial',
    };
  }
  return { connected: false, type: null, deviceName: null };
}

export async function connectBluetoothPrinter(): Promise<PrinterConnectionInfo> {
  if (!isWebBluetoothSupported()) {
    throw new Error(
      'Browser ini belum mendukung cetak Bluetooth langsung. Gunakan Chrome/Edge di Android atau Laptop, atau pilih mode Browser.'
    );
  }

  // Disconnect USB if active
  if (serialPort) {
    await disconnectPrinter();
  }

  const nav = navigator as unknown as {
    bluetooth: {
      requestDevice: (options: Record<string, unknown>) => Promise<BleDeviceLike>;
    };
  };

  const device = await nav.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: KNOWN_BLE_SERVICE_UUIDS,
  });

  if (!device.gatt) {
    throw new Error('Perangkat Bluetooth ini tidak mendukung koneksi GATT.');
  }

  const server = await device.gatt.connect();
  let writableChar: BleCharacteristicLike | null = null;

  try {
    const services = await server.getPrimaryServices();
    for (const service of services) {
      const chars = await service.getCharacteristics();
      const found = chars.find(
        (c) => c.properties?.writeWithoutResponse || c.properties?.write
      );
      if (found) {
        writableChar = found;
        break;
      }
    }
  } catch {
    for (const uuid of KNOWN_BLE_SERVICE_UUIDS) {
      try {
        const service = await server.getPrimaryService(uuid);
        const chars = await service.getCharacteristics();
        const found = chars.find(
          (c) => c.properties?.writeWithoutResponse || c.properties?.write
        );
        if (found) {
          writableChar = found;
          break;
        }
      } catch {
        // Try next known service UUID
      }
    }
  }

  if (!writableChar) {
    server.disconnect();
    throw new Error(
      'Karakteristik cetak tidak ditemukan pada perangkat Bluetooth ini. Pastikan perangkat adalah printer thermal BLE (bukan Classic SPP saja), atau gunakan aplikasi RawBT via mode Browser.'
    );
  }

  bleDevice = device;
  bleCharacteristic = writableChar;

  device.addEventListener('gattserverdisconnected', () => {
    bleDevice = null;
    bleCharacteristic = null;
    emitConnectionChange();
  });

  emitConnectionChange();
  return getPrinterConnectionInfo();
}

export async function connectUsbPrinter(): Promise<PrinterConnectionInfo> {
  if (!isWebSerialSupported()) {
    throw new Error(
      'Browser ini belum mendukung cetak USB langsung. Gunakan Chrome/Edge di Laptop/PC, atau pilih mode Browser.'
    );
  }

  if (bleDevice?.gatt?.connected) {
    await disconnectPrinter();
  }

  const nav = navigator as unknown as {
    serial: {
      requestPort: () => Promise<SerialPortLike>;
    };
  };

  const port = await nav.serial.requestPort();
  await port.open({ baudRate: 9600 });
  serialPort = port;
  emitConnectionChange();
  return getPrinterConnectionInfo();
}

export async function disconnectPrinter(): Promise<void> {
  if (bleDevice?.gatt?.connected) {
    try {
      bleDevice.gatt.disconnect();
    } catch {
      // Ignore disconnect errors
    }
  }
  bleDevice = null;
  bleCharacteristic = null;

  if (serialPort) {
    try {
      await serialPort.close();
    } catch {
      // Ignore close errors
    }
    serialPort = null;
  }

  emitConnectionChange();
}

// --- ESC/POS text formatting & encoding ---

function sanitizeAscii(input: string): string {
  return input
    .replace(/×/g, 'x')
    .replace(/[–—]/g, '-')
    .replace(/·/g, '.')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, '...')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function formatRpPlain(amount: number): string {
  const num = Math.round(amount);
  const abs = Math.abs(num)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return num < 0 ? `-Rp${abs}` : `Rp${abs}`;
}

function wrapLine(text: string, width: number): string[] {
  const clean = sanitizeAscii(text).trim();
  if (!clean) return [];
  if (clean.length <= width) return [clean];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word.length > width ? word.slice(0, width) : word;
    } else if (current.length + 1 + word.length <= width) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word.length > width ? word.slice(0, width) : word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function padTwoCol(left: string, right: string, width: number): string {
  const l = sanitizeAscii(left);
  const r = sanitizeAscii(right);
  const maxLeft = Math.max(1, width - r.length - 1);
  const trimmedLeft = l.length > maxLeft ? l.slice(0, maxLeft) : l;
  const spaces = Math.max(1, width - trimmedLeft.length - r.length);
  return `${trimmedLeft}${' '.repeat(spaces)}${r}`;
}

function concatBytes(parts: number[][]): Uint8Array {
  const total = parts.reduce((acc, part) => acc + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function encodeLine(text: string): number[] {
  const clean = sanitizeAscii(text);
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i += 1) {
    bytes.push(clean.charCodeAt(i) & 0x7f);
  }
  bytes.push(0x0a); // LF
  return bytes;
}

export function buildEscPosReceipt(
  receipt: ThermalReceiptData,
  paperWidth: ThermalPaperWidth
): Uint8Array {
  const width = paperWidth === '80mm' ? 48 : 32;
  const sep = '-'.repeat(width);
  const doubleSep = '='.repeat(width);
  const dateStr = new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(receipt.createdAt ? new Date(receipt.createdAt) : new Date());

  const ESC = 0x1b;
  const GS = 0x1d;
  const chunks: number[][] = [];

  const alignCenter = [ESC, 0x61, 0x01];
  const alignLeft = [ESC, 0x61, 0x00];
  const boldOn = [ESC, 0x45, 0x01];
  const boldOff = [ESC, 0x45, 0x00];
  const doubleSizeOn = [GS, 0x21, 0x11];
  const normalSize = [GS, 0x21, 0x00];

  // Initialize
  chunks.push([ESC, 0x40]);

  // Header (centered)
  chunks.push(alignCenter, boldOn, doubleSizeOn);
  // Double width fits half the characters per line
  for (const line of wrapLine(receipt.shopName.toUpperCase(), Math.floor(width / 2))) {
    chunks.push(encodeLine(line));
  }
  chunks.push(normalSize, boldOff);

  if (receipt.receiptTitle) {
    chunks.push(boldOn);
    for (const line of wrapLine(receipt.receiptTitle, width)) {
      chunks.push(encodeLine(line));
    }
    chunks.push(boldOff);
  }
  if (receipt.address) {
    for (const line of wrapLine(receipt.address, width)) {
      chunks.push(encodeLine(line));
    }
  }
  if (receipt.phone) {
    chunks.push(encodeLine(`WA/Telp: ${receipt.phone}`));
  }

  // Metadata (left)
  chunks.push(alignLeft, encodeLine(doubleSep));
  chunks.push(encodeLine(padTwoCol('No. Nota', receipt.invoiceNo, width)));
  chunks.push(encodeLine(padTwoCol('Tanggal', dateStr, width)));
  chunks.push(encodeLine(padTwoCol('Pelanggan', receipt.customerName, width)));
  if (receipt.metaValue && receipt.metaValue !== '-') {
    chunks.push(
      encodeLine(padTwoCol(receipt.metaLabel, receipt.metaValue, width))
    );
  }
  if (receipt.warrantyLabel) {
    chunks.push(encodeLine(padTwoCol('Garansi', receipt.warrantyLabel, width)));
  }
  chunks.push(encodeLine(sep));

  // Items
  for (const item of receipt.items) {
    for (const line of wrapLine(item.name, width)) {
      chunks.push(encodeLine(line));
    }
    chunks.push(
      encodeLine(
        padTwoCol(
          `  ${item.qty} x ${formatRpPlain(item.price)}`,
          formatRpPlain(item.price * item.qty),
          width
        )
      )
    );
  }

  // Totals
  chunks.push(encodeLine(sep));
  chunks.push(
    encodeLine(padTwoCol('Subtotal', formatRpPlain(receipt.subtotal), width))
  );
  if (receipt.discount > 0) {
    chunks.push(
      encodeLine(padTwoCol('Diskon', `-${formatRpPlain(receipt.discount)}`, width))
    );
  }
  chunks.push(boldOn);
  chunks.push(encodeLine(padTwoCol('TOTAL', formatRpPlain(receipt.total), width)));
  chunks.push(boldOff);
  chunks.push(
    encodeLine(
      padTwoCol(
        `Bayar (${receipt.paymentMethod})`,
        formatRpPlain(receipt.paidAmount),
        width
      )
    )
  );
  if (receipt.remainingBalance > 0) {
    chunks.push(
      encodeLine(
        padTwoCol('Status / Sisa', `DP ${formatRpPlain(receipt.remainingBalance)}`, width)
      )
    );
  } else {
    chunks.push(
      encodeLine(
        padTwoCol(
          'Kembalian',
          formatRpPlain(Math.max(0, receipt.paidAmount - receipt.total)),
          width
        )
      )
    );
    chunks.push(encodeLine(padTwoCol('Status', 'LUNAS', width)));
  }

  // Footer
  chunks.push(encodeLine(doubleSep), alignCenter);
  for (const line of wrapLine(receipt.footer, width)) {
    chunks.push(encodeLine(line));
  }
  // Feed lines & partial cut (safe no-op on mini printers without cutter)
  chunks.push(encodeLine(''), encodeLine(''), encodeLine(''), encodeLine(''));
  chunks.push([GS, 0x56, 0x42, 0x00]);

  return concatBytes(chunks);
}

async function sendBytesToBluetooth(data: Uint8Array): Promise<void> {
  if (!bleDevice?.gatt?.connected || !bleCharacteristic) {
    throw new Error('Printer Bluetooth belum terhubung.');
  }
  const chunkSize = 100;
  for (let offset = 0; offset < data.length; offset += chunkSize) {
    const slice = data.slice(offset, offset + chunkSize);
    if (bleCharacteristic.writeValueWithoutResponse) {
      await bleCharacteristic.writeValueWithoutResponse(slice);
    } else if (bleCharacteristic.writeValueWithResponse) {
      await bleCharacteristic.writeValueWithResponse(slice);
    } else if (bleCharacteristic.writeValue) {
      await bleCharacteristic.writeValue(slice);
    } else {
      throw new Error('Printer Bluetooth tidak mendukung penulisan data.');
    }
    if (offset + chunkSize < data.length) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }
}

async function sendBytesToUsb(data: Uint8Array): Promise<void> {
  if (!serialPort?.writable) {
    throw new Error('Printer USB belum terhubung.');
  }
  const writer = serialPort.writable.getWriter();
  try {
    await writer.write(data);
  } finally {
    writer.releaseLock();
  }
}

export async function printEscPosReceipt(
  receipt: ThermalReceiptData,
  settings: ThermalPrinterSettings
): Promise<void> {
  const bytes = buildEscPosReceipt(receipt, settings.paperWidth);
  const conn = getPrinterConnectionInfo();

  if (settings.mode === 'bluetooth') {
    if (conn.type !== 'bluetooth' || !conn.connected) {
      throw new Error('Printer Bluetooth belum terhubung.');
    }
    await sendBytesToBluetooth(bytes);
    return;
  }

  if (settings.mode === 'usb') {
    if (conn.type !== 'usb' || !conn.connected) {
      throw new Error('Printer USB belum terhubung.');
    }
    await sendBytesToUsb(bytes);
    return;
  }

  throw new Error('Mode printer tidak menggunakan ESC/POS langsung.');
}

/**
 * Triggers browser print dialog formatted specifically for the thermal receipt sheet.
 * Uses a scoped body attribute and dynamic @page rule so A4 Purchase Order printing
 * continues to work normally.
 */
export function triggerBrowserThermalPrint(paperWidth: ThermalPaperWidth): void {
  const pageStyleId = 'delta-thermal-page-style';
  let styleEl = document.getElementById(pageStyleId) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = pageStyleId;
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = `@media print { @page { size: ${paperWidth} auto; margin: 0; } }`;

  document.body.dataset.printMode = 'receipt';

  const cleanup = () => {
    delete document.body.dataset.printMode;
    if (styleEl) styleEl.textContent = '';
    window.removeEventListener('afterprint', cleanup);
  };

  window.addEventListener('afterprint', cleanup);

  // Allow React to flush the thermal receipt DOM before opening print preview
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      window.print();
      // Safety cleanup for mobile browsers that don't always emit afterprint
      window.setTimeout(cleanup, 1500);
    });
  });
}

export function buildSampleReceipt(
  shopName: string,
  phone: string,
  address: string,
  footer: string,
  receiptTitle: string
): ThermalReceiptData {
  return {
    shopName,
    receiptTitle,
    address,
    phone,
    invoiceNo: 'TEST-0001',
    createdAt: new Date().toISOString(),
    customerName: 'Tes Cetak Struk',
    metaLabel: 'Mode',
    metaValue: 'Uji Printer Thermal',
    paymentMethod: 'Tunai',
    paymentStatus: 'Lunas',
    items: [
      { id: 't1', name: 'Contoh Item Pertama', category: 'Uji', qty: 1, price: 25000 },
      { id: 't2', name: 'Contoh Item Kedua', category: 'Uji', qty: 2, price: 15000 },
    ],
    subtotal: 55000,
    discount: 0,
    total: 55000,
    paidAmount: 60000,
    remainingBalance: 0,
    footer,
  };
}
