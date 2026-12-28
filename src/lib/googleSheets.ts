import type {
  CartItem,
  DeviceKind,
  IntakeRecord,
  LinkedSpreadsheet,
  PaymentMethod,
  PaymentStatus,
  PurchaseOrder,
  PurchaseOrderItem,
  PurchaseOrderStatus,
  RepairStatus,
  SavedTransaction,
  StockCategory,
  StockItem,
} from '../types/pos';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

export const INTAKE_SHEET_TITLE = 'Penerimaan';
export const TX_SHEET_TITLE = 'Transaksi';
export const STOCK_SHEET_TITLE = 'Stok';
export const PO_SHEET_TITLE = 'Purchase Order';

export const INTAKE_HEADERS = [
  'ID',
  'No. Servis',
  'Tanggal Masuk',
  'Pelanggan',
  'No. HP',
  'Jenis Perangkat',
  'Merek & Tipe',
  'IMEI / SN',
  'Keluhan',
  'Kondisi Fisik',
  'Kelengkapan',
  'Estimasi Biaya',
  'DP Awal',
  'Estimasi Selesai',
  'Status',
];

export const TX_HEADERS = [
  'ID',
  'No. Nota',
  'Tanggal',
  'Pelanggan',
  'No. HP',
  'Jenis Perangkat',
  'Detail Perangkat',
  'Garansi',
  'Metode Bayar',
  'Status Bayar',
  'Rincian Item',
  'Items JSON',
  'Subtotal',
  'Diskon',
  'Total',
  'Dibayar',
  'Sisa Tagihan',
];

export const STOCK_HEADERS = [
  'ID',
  'SKU',
  'Nama Barang',
  'Kategori',
  'Harga Modal',
  'Harga Jual',
  'Stok',
  'Batas Minimum',
  'Diperbarui',
];

export const PO_HEADERS = [
  'ID',
  'No. PO',
  'Tanggal',
  'Supplier',
  'No. HP Supplier',
  'Estimasi Datang',
  'Status',
  'Catatan',
  'Rincian Item',
  'Items JSON',
  'Total Nilai',
  'Diterima Pada',
];

export class SheetsApiError extends Error {
  status: number;
  needsReconsent: boolean;

  constructor(message: string, status: number, needsReconsent = false) {
    super(message);
    this.name = 'SheetsApiError';
    this.status = status;
    this.needsReconsent = needsReconsent;
  }
}

interface SpreadsheetMetaResponse {
  spreadsheetId: string;
  spreadsheetUrl?: string;
  properties?: { title?: string };
  sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
}

async function sheetsFetch<T>(
  url: string,
  accessToken: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (!res.ok) {
    let message = `Gagal mengakses Google Sheets (${res.status}).`;
    let needsReconsent = res.status === 401;

    try {
      const errBody = (await res.json()) as {
        error?: {
          message?: string;
          status?: string;
          details?: Array<{ reason?: string }>;
        };
      };
      const rawMsg = errBody?.error?.message ?? '';
      const reasons = (errBody?.error?.details ?? [])
        .map((d) => d.reason ?? '')
        .join(' ');
      const lower = `${rawMsg} ${reasons}`.toLowerCase();

      if (res.status === 401) {
        message =
          'Sesi akses Google Sheets berakhir. Klik "Sambungkan Google Sheets" untuk melanjutkan.';
      } else if (res.status === 403) {
        if (
          lower.includes('insufficient') ||
          lower.includes('access_token_scope_insufficient') ||
          lower.includes('scope')
        ) {
          needsReconsent = true;
          message =
            'Izin akses Google belum dicentang saat login. Klik "Sambungkan Google Sheets" lalu centang kotak izin file Google Drive pada jendela persetujuan Google.';
        } else if (
          lower.includes('service_disabled') ||
          lower.includes('has not been used') ||
          lower.includes('is disabled')
        ) {
          message = `Google Sheets API belum aktif pada proyek Google Cloud. (${rawMsg})`;
        } else {
          message = rawMsg
            ? `Akses ditolak Google Sheets: ${rawMsg}. Dengan izin drive.file, gunakan tombol "Buat Sheet POS Baru" dan pastikan akun Anda memiliki izin Editor.`
            : 'Akun Google Anda tidak memiliki izin pada spreadsheet ini. Gunakan "Buat Sheet POS Baru" untuk membuat file yang bisa diakses aplikasi.';
        }
      } else if (res.status === 404) {
        message =
          'Spreadsheet tidak ditemukan atau belum dibuat melalui Delta Center. Dengan izin drive.file, buat spreadsheet baru lewat tombol "Buat Sheet POS Baru".';
      } else if (rawMsg) {
        message = rawMsg;
      }
    } catch {
      // Gunakan pesan default
    }

    throw new SheetsApiError(message, res.status, needsReconsent);
  }

  return (await res.json()) as T;
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch?.[1]) {
    return urlMatch[1];
  }

  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

export async function fetchSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<{ info: LinkedSpreadsheet; sheetTitles: string[] }> {
  const data = await sheetsFetch<SpreadsheetMetaResponse>(
    `${SHEETS_API_BASE}/${encodeURIComponent(
      spreadsheetId
    )}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties.title`,
    accessToken
  );

  const sheetTitles = (data.sheets ?? [])
    .map((s) => s.properties?.title)
    .filter((t): t is string => Boolean(t));

  return {
    info: {
      id: data.spreadsheetId,
      title: data.properties?.title || 'Google Sheets POS',
      url:
        data.spreadsheetUrl ||
        `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}/edit`,
    },
    sheetTitles,
  };
}

export async function createPosSpreadsheet(
  accessToken: string,
  title = 'Delta Center — Data POS Teknisi'
): Promise<LinkedSpreadsheet> {
  const created = await sheetsFetch<SpreadsheetMetaResponse>(
    SHEETS_API_BASE,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        properties: { title },
        sheets: [
          { properties: { title: INTAKE_SHEET_TITLE } },
          { properties: { title: TX_SHEET_TITLE } },
          { properties: { title: STOCK_SHEET_TITLE } },
          { properties: { title: PO_SHEET_TITLE } },
        ],
      }),
    }
  );

  const spreadsheetId = created.spreadsheetId;

  await sheetsFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          {
            range: `${INTAKE_SHEET_TITLE}!A1:O1`,
            values: [INTAKE_HEADERS],
          },
          {
            range: `${TX_SHEET_TITLE}!A1:Q1`,
            values: [TX_HEADERS],
          },
          {
            range: `${STOCK_SHEET_TITLE}!A1:I1`,
            values: [STOCK_HEADERS],
          },
          {
            range: `'${PO_SHEET_TITLE}'!A1:L1`,
            values: [PO_HEADERS],
          },
        ],
      }),
    }
  );

  return {
    id: spreadsheetId,
    title: created.properties?.title || title,
    url:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    lastSyncedAt: new Date().toISOString(),
  };
}

export async function ensurePosSheetsExist(
  accessToken: string,
  spreadsheetId: string
): Promise<LinkedSpreadsheet> {
  const { info, sheetTitles } = await fetchSpreadsheetMetadata(
    accessToken,
    spreadsheetId
  );

  const requests: Array<{ addSheet: { properties: { title: string } } }> = [];
  if (!sheetTitles.includes(INTAKE_SHEET_TITLE)) {
    requests.push({ addSheet: { properties: { title: INTAKE_SHEET_TITLE } } });
  }
  if (!sheetTitles.includes(TX_SHEET_TITLE)) {
    requests.push({ addSheet: { properties: { title: TX_SHEET_TITLE } } });
  }
  if (!sheetTitles.includes(STOCK_SHEET_TITLE)) {
    requests.push({ addSheet: { properties: { title: STOCK_SHEET_TITLE } } });
  }
  if (!sheetTitles.includes(PO_SHEET_TITLE)) {
    requests.push({ addSheet: { properties: { title: PO_SHEET_TITLE } } });
  }

  if (requests.length > 0) {
    await sheetsFetch(
      `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({ requests }),
      }
    );
  }

  return info;
}

function normalizeDeviceKind(val: string | undefined): DeviceKind {
  const allowed: DeviceKind[] = [
    'HP',
    'Laptop',
    'Elektronik Lainnya',
    'Dine-in',
    'Takeaway',
    'Delivery',
    'Penjualan Langsung',
  ];
  return allowed.includes(val as DeviceKind) ? (val as DeviceKind) : 'HP';
}

function normalizeRepairStatus(val: string | undefined): RepairStatus {
  const allowed: RepairStatus[] = [
    'Antri Cek',
    'Sedang Dikerjakan',
    'Menunggu Sparepart',
    'Menunggu Diproses',
    'Sedang Disiapkan',
    'Siap Saji',
    'Selesai',
    'Sudah Diambil',
  ];
  return allowed.includes(val as RepairStatus)
    ? (val as RepairStatus)
    : 'Antri Cek';
}

function normalizePaymentMethod(val: string | undefined): PaymentMethod {
  if (val === 'QRIS' || val === 'Transfer') return val;
  return 'Tunai';
}

function normalizePaymentStatus(val: string | undefined): PaymentStatus {
  return val === 'DP' ? 'DP' : 'Lunas';
}

function normalizeStockCategory(val: string | undefined): StockCategory {
  const allowed: StockCategory[] = [
    'Sparepart HP',
    'Sparepart Laptop',
    'Aksesoris',
    'Elektronik & Lainnya',
    'Makanan',
    'Minuman',
    'Snack & Dessert',
    'Paket / Combo',
    'Produk Utama',
    'Kebutuhan Harian',
    'Perlengkapan',
    'Lainnya',
  ];
  return allowed.includes(val as StockCategory)
    ? (val as StockCategory)
    : 'Sparepart HP';
}

function normalizePoStatus(val: string | undefined): PurchaseOrderStatus {
  const allowed: PurchaseOrderStatus[] = [
    'Draft',
    'Dipesan',
    'Diterima Sebagian',
    'Selesai',
    'Dibatalkan',
  ];
  return allowed.includes(val as PurchaseOrderStatus)
    ? (val as PurchaseOrderStatus)
    : 'Draft';
}

function toSafeNumber(val: string | undefined): number {
  const num = Number(String(val ?? '0').replace(/[^0-9.-]/g, ''));
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

export function parseIntakeRows(rows: unknown[][]): IntakeRecord[] {
  return rows
    .map((r) => r.map((v) => String(v ?? '')))
    .filter((row) => row[1] || row[3])
    .map((row, idx): IntakeRecord => ({
      id: row[0] || `sheet-in-${idx}-${Date.now()}`,
      ticketNo: row[1] || `DC-IN-${idx + 1}`,
      receivedAt:
        row[2] && !Number.isNaN(Date.parse(row[2]))
          ? row[2]
          : new Date().toISOString(),
      customerName: row[3] || 'Pelanggan',
      customerPhone: row[4] || '',
      deviceKind: normalizeDeviceKind(row[5]),
      deviceModel: row[6] || '-',
      serialOrImei: row[7] || '-',
      complaint: row[8] || '-',
      physicalCondition: row[9] || 'Normal',
      accessories: row[10]
        ? row[10]
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : ['Unit Saja'],
      estimatedCost: toSafeNumber(row[11]),
      deposit: toSafeNumber(row[12]),
      estimatedDone: row[13] || '1–2 Hari Kerja',
      status: normalizeRepairStatus(row[14]),
    }));
}

export function parseTxRows(rows: unknown[][]): SavedTransaction[] {
  return rows
    .map((r) => r.map((v) => String(v ?? '')))
    .filter((row) => row[1] || row[3])
    .map((row, idx): SavedTransaction => {
      let parsedItems: CartItem[] = [];
      if (row[11]) {
        try {
          const parsed = JSON.parse(row[11]);
          if (Array.isArray(parsed)) {
            parsedItems = parsed as CartItem[];
          }
        } catch {
          parsedItems = [];
        }
      }
      if (parsedItems.length === 0 && row[10]) {
        parsedItems = [
          {
            id: `sheet-item-${idx}`,
            name: row[10],
            category: 'Servis',
            price: toSafeNumber(row[14]),
            qty: 1,
          },
        ];
      }

      return {
        id: row[0] || `sheet-tx-${idx}-${Date.now()}`,
        invoiceNo: row[1] || `DC-${idx + 1}`,
        createdAt:
          row[2] && !Number.isNaN(Date.parse(row[2]))
            ? row[2]
            : new Date().toISOString(),
        customerName: row[3] || 'Pelanggan Umum',
        customerPhone: row[4] || '',
        deviceKind: normalizeDeviceKind(row[5]),
        deviceDetail: row[6] || '-',
        warranty: row[7] || '30 Hari',
        paymentMethod: normalizePaymentMethod(row[8]),
        paymentStatus: normalizePaymentStatus(row[9]),
        items: parsedItems,
        subtotal: toSafeNumber(row[12]),
        discount: toSafeNumber(row[13]),
        total: toSafeNumber(row[14]),
        paidAmount: toSafeNumber(row[15]),
        remainingBalance: toSafeNumber(row[16]),
      };
    });
}

export function parseStockRows(rows: unknown[][]): StockItem[] {
  return rows
    .map((r) => r.map((v) => String(v ?? '')))
    .filter((row) => row[2])
    .map((row, idx): StockItem => ({
      id: row[0] || `sheet-stk-${idx}-${Date.now()}`,
      sku: row[1] || `SKU-${idx + 1}`,
      name: row[2] || 'Sparepart',
      category: normalizeStockCategory(row[3]),
      buyPrice: toSafeNumber(row[4]),
      sellPrice: toSafeNumber(row[5]),
      quantity: toSafeNumber(row[6]),
      minStock: toSafeNumber(row[7]) || 2,
      updatedAt:
        row[8] && !Number.isNaN(Date.parse(row[8]))
          ? row[8]
          : new Date().toISOString(),
    }));
}

export function parsePoRows(rows: unknown[][]): PurchaseOrder[] {
  return rows
    .map((r) => r.map((v) => String(v ?? '')))
    .filter((row) => row[1] || row[3])
    .map((row, idx): PurchaseOrder => {
      let parsedItems: PurchaseOrderItem[] = [];
      if (row[9]) {
        try {
          const parsed = JSON.parse(row[9]);
          if (Array.isArray(parsed)) {
            parsedItems = parsed as PurchaseOrderItem[];
          }
        } catch {
          parsedItems = [];
        }
      }

      return {
        id: row[0] || `sheet-po-${idx}-${Date.now()}`,
        poNumber: row[1] || `DC-PO-${idx + 1}`,
        createdAt:
          row[2] && !Number.isNaN(Date.parse(row[2]))
            ? row[2]
            : new Date().toISOString(),
        supplierName: row[3] || 'Supplier',
        supplierPhone: row[4] || '',
        expectedDate: row[5] || '',
        status: normalizePoStatus(row[6]),
        notes: row[7] || '',
        items: parsedItems,
        totalCost: toSafeNumber(row[10]),
        receivedAt:
          row[11] && !Number.isNaN(Date.parse(row[11])) ? row[11] : undefined,
      };
    });
}

export function buildIntakeRows(intakes: IntakeRecord[]): (string | number)[][] {
  return [
    INTAKE_HEADERS,
    ...intakes.map((rec) => [
      rec.id,
      rec.ticketNo,
      rec.receivedAt,
      rec.customerName,
      rec.customerPhone,
      rec.deviceKind,
      rec.deviceModel,
      rec.serialOrImei,
      rec.complaint,
      rec.physicalCondition,
      rec.accessories.join(', '),
      rec.estimatedCost,
      rec.deposit,
      rec.estimatedDone,
      rec.status,
    ]),
  ];
}

export function buildTxRows(
  transactions: SavedTransaction[]
): (string | number)[][] {
  return [
    TX_HEADERS,
    ...transactions.map((tx) => [
      tx.id,
      tx.invoiceNo,
      tx.createdAt,
      tx.customerName,
      tx.customerPhone,
      tx.deviceKind,
      tx.deviceDetail,
      tx.warranty,
      tx.paymentMethod,
      tx.paymentStatus,
      tx.items.map((i) => `${i.name} (${i.qty}x)`).join('; '),
      JSON.stringify(tx.items),
      tx.subtotal,
      tx.discount,
      tx.total,
      tx.paidAmount,
      tx.remainingBalance,
    ]),
  ];
}

export function buildStockRows(stocks: StockItem[]): (string | number)[][] {
  return [
    STOCK_HEADERS,
    ...stocks.map((item) => [
      item.id,
      item.sku,
      item.name,
      item.category,
      item.buyPrice,
      item.sellPrice,
      item.quantity,
      item.minStock,
      item.updatedAt,
    ]),
  ];
}

export function buildPoRows(
  purchaseOrders: PurchaseOrder[]
): (string | number)[][] {
  return [
    PO_HEADERS,
    ...purchaseOrders.map((po) => [
      po.id,
      po.poNumber,
      po.createdAt,
      po.supplierName,
      po.supplierPhone,
      po.expectedDate,
      po.status,
      po.notes,
      po.items.map((i) => `${i.name} (${i.receivedQty}/${i.qty}x)`).join('; '),
      JSON.stringify(po.items),
      po.totalCost,
      po.receivedAt ?? '',
    ]),
  ];
}

export async function readPosDataFromSheet(
  accessToken: string,
  spreadsheetId: string
): Promise<{
  info: LinkedSpreadsheet;
  intakes: IntakeRecord[];
  transactions: SavedTransaction[];
  stocks: StockItem[] | null;
  purchaseOrders: PurchaseOrder[] | null;
}> {
  const { info, sheetTitles } = await fetchSpreadsheetMetadata(
    accessToken,
    spreadsheetId
  );

  const ranges: string[] = [];
  if (sheetTitles.includes(INTAKE_SHEET_TITLE)) {
    ranges.push(`${INTAKE_SHEET_TITLE}!A2:O1000`);
  }
  if (sheetTitles.includes(TX_SHEET_TITLE)) {
    ranges.push(`${TX_SHEET_TITLE}!A2:Q1000`);
  }
  if (sheetTitles.includes(STOCK_SHEET_TITLE)) {
    ranges.push(`${STOCK_SHEET_TITLE}!A2:I1000`);
  }
  if (sheetTitles.includes(PO_SHEET_TITLE)) {
    ranges.push(`'${PO_SHEET_TITLE}'!A2:L1000`);
  }

  if (ranges.length === 0) {
    return { info, intakes: [], transactions: [], stocks: null, purchaseOrders: null };
  }

  const query = ranges
    .map((r) => `ranges=${encodeURIComponent(r)}`)
    .join('&');

  const response = await sheetsFetch<{
    valueRanges?: Array<{ range?: string; values?: string[][] }>;
  }>(
    `${SHEETS_API_BASE}/${encodeURIComponent(
      spreadsheetId
    )}/values:batchGet?${query}`,
    accessToken
  );

  const valueRanges = response.valueRanges ?? [];
  let intakes: IntakeRecord[] = [];
  let transactions: SavedTransaction[] = [];
  let stocks: StockItem[] | null = sheetTitles.includes(STOCK_SHEET_TITLE)
    ? []
    : null;
  let purchaseOrders: PurchaseOrder[] | null = sheetTitles.includes(PO_SHEET_TITLE)
    ? []
    : null;

  for (const vr of valueRanges) {
    const rangeName = vr.range ?? '';
    const rows = vr.values ?? [];

    if (
      rangeName.startsWith(INTAKE_SHEET_TITLE) ||
      rangeName.startsWith(`'${INTAKE_SHEET_TITLE}'`)
    ) {
      intakes = rows
        .filter((row) => row[1] || row[3])
        .map((row, idx): IntakeRecord => ({
          id: row[0] || `sheet-in-${idx}-${Date.now()}`,
          ticketNo: row[1] || `DC-IN-${idx + 1}`,
          receivedAt:
            row[2] && !Number.isNaN(Date.parse(row[2]))
              ? row[2]
              : new Date().toISOString(),
          customerName: row[3] || 'Pelanggan',
          customerPhone: row[4] || '',
          deviceKind: normalizeDeviceKind(row[5]),
          deviceModel: row[6] || '-',
          serialOrImei: row[7] || '-',
          complaint: row[8] || '-',
          physicalCondition: row[9] || 'Normal',
          accessories: row[10]
            ? row[10]
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            : ['Unit Saja'],
          estimatedCost: toSafeNumber(row[11]),
          deposit: toSafeNumber(row[12]),
          estimatedDone: row[13] || '1–2 Hari Kerja',
          status: normalizeRepairStatus(row[14]),
        }));
    } else if (
      rangeName.startsWith(TX_SHEET_TITLE) ||
      rangeName.startsWith(`'${TX_SHEET_TITLE}'`)
    ) {
      transactions = rows
        .filter((row) => row[1] || row[3])
        .map((row, idx): SavedTransaction => {
          let parsedItems: CartItem[] = [];
          if (row[11]) {
            try {
              const parsed = JSON.parse(row[11]);
              if (Array.isArray(parsed)) {
                parsedItems = parsed as CartItem[];
              }
            } catch {
              parsedItems = [];
            }
          }
          if (parsedItems.length === 0 && row[10]) {
            parsedItems = [
              {
                id: `sheet-item-${idx}`,
                name: row[10],
                category: 'Servis',
                price: toSafeNumber(row[14]),
                qty: 1,
              },
            ];
          }

          return {
            id: row[0] || `sheet-tx-${idx}-${Date.now()}`,
            invoiceNo: row[1] || `DC-${idx + 1}`,
            createdAt:
              row[2] && !Number.isNaN(Date.parse(row[2]))
                ? row[2]
                : new Date().toISOString(),
            customerName: row[3] || 'Pelanggan Umum',
            customerPhone: row[4] || '',
            deviceKind: normalizeDeviceKind(row[5]),
            deviceDetail: row[6] || '-',
            warranty: row[7] || '30 Hari',
            paymentMethod: normalizePaymentMethod(row[8]),
            paymentStatus: normalizePaymentStatus(row[9]),
            items: parsedItems,
            subtotal: toSafeNumber(row[12]),
            discount: toSafeNumber(row[13]),
            total: toSafeNumber(row[14]),
            paidAmount: toSafeNumber(row[15]),
            remainingBalance: toSafeNumber(row[16]),
          };
        });
    } else if (
      rangeName.startsWith(STOCK_SHEET_TITLE) ||
      rangeName.startsWith(`'${STOCK_SHEET_TITLE}'`)
    ) {
      stocks = rows
        .filter((row) => row[2])
        .map((row, idx): StockItem => ({
          id: row[0] || `sheet-stk-${idx}-${Date.now()}`,
          sku: row[1] || `SKU-${idx + 1}`,
          name: row[2] || 'Sparepart',
          category: normalizeStockCategory(row[3]),
          buyPrice: toSafeNumber(row[4]),
          sellPrice: toSafeNumber(row[5]),
          quantity: toSafeNumber(row[6]),
          minStock: toSafeNumber(row[7]) || 2,
          updatedAt:
            row[8] && !Number.isNaN(Date.parse(row[8]))
              ? row[8]
              : new Date().toISOString(),
        }));
    } else if (
      rangeName.startsWith(PO_SHEET_TITLE) ||
      rangeName.startsWith(`'${PO_SHEET_TITLE}'`)
    ) {
      purchaseOrders = rows
        .filter((row) => row[1] || row[3])
        .map((row, idx): PurchaseOrder => {
          let parsedItems: PurchaseOrderItem[] = [];
          if (row[9]) {
            try {
              const parsed = JSON.parse(row[9]);
              if (Array.isArray(parsed)) {
                parsedItems = parsed as PurchaseOrderItem[];
              }
            } catch {
              parsedItems = [];
            }
          }

          return {
            id: row[0] || `sheet-po-${idx}-${Date.now()}`,
            poNumber: row[1] || `DC-PO-${idx + 1}`,
            createdAt:
              row[2] && !Number.isNaN(Date.parse(row[2]))
                ? row[2]
                : new Date().toISOString(),
            supplierName: row[3] || 'Supplier',
            supplierPhone: row[4] || '',
            expectedDate: row[5] || '',
            status: normalizePoStatus(row[6]),
            notes: row[7] || '',
            items: parsedItems,
            totalCost: toSafeNumber(row[10]),
            receivedAt:
              row[11] && !Number.isNaN(Date.parse(row[11])) ? row[11] : undefined,
          };
        });
    }
  }

  return {
    info: { ...info, lastSyncedAt: new Date().toISOString() },
    intakes,
    transactions,
    stocks,
    purchaseOrders,
  };
}

export async function writePosDataToSheet(
  accessToken: string,
  spreadsheetId: string,
  intakes: IntakeRecord[],
  transactions: SavedTransaction[],
  stocks: StockItem[],
  purchaseOrders: PurchaseOrder[] = []
): Promise<LinkedSpreadsheet> {
  const info = await ensurePosSheetsExist(accessToken, spreadsheetId);

  await sheetsFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(
      spreadsheetId
    )}/values:batchClear`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        ranges: [
          `${INTAKE_SHEET_TITLE}!A1:O1000`,
          `${TX_SHEET_TITLE}!A1:Q1000`,
          `${STOCK_SHEET_TITLE}!A1:I1000`,
          `'${PO_SHEET_TITLE}'!A1:L1000`,
        ],
      }),
    }
  );

  const intakeRows = [
    INTAKE_HEADERS,
    ...intakes.map((rec) => [
      rec.id,
      rec.ticketNo,
      rec.receivedAt,
      rec.customerName,
      rec.customerPhone,
      rec.deviceKind,
      rec.deviceModel,
      rec.serialOrImei,
      rec.complaint,
      rec.physicalCondition,
      rec.accessories.join(', '),
      rec.estimatedCost,
      rec.deposit,
      rec.estimatedDone,
      rec.status,
    ]),
  ];

  const txRows = [
    TX_HEADERS,
    ...transactions.map((tx) => [
      tx.id,
      tx.invoiceNo,
      tx.createdAt,
      tx.customerName,
      tx.customerPhone,
      tx.deviceKind,
      tx.deviceDetail,
      tx.warranty,
      tx.paymentMethod,
      tx.paymentStatus,
      tx.items.map((i) => `${i.name} (${i.qty}x)`).join('; '),
      JSON.stringify(tx.items),
      tx.subtotal,
      tx.discount,
      tx.total,
      tx.paidAmount,
      tx.remainingBalance,
    ]),
  ];

  const stockRows = [
    STOCK_HEADERS,
    ...stocks.map((item) => [
      item.id,
      item.sku,
      item.name,
      item.category,
      item.buyPrice,
      item.sellPrice,
      item.quantity,
      item.minStock,
      item.updatedAt,
    ]),
  ];

  const poRows = [
    PO_HEADERS,
    ...purchaseOrders.map((po) => [
      po.id,
      po.poNumber,
      po.createdAt,
      po.supplierName,
      po.supplierPhone,
      po.expectedDate,
      po.status,
      po.notes,
      po.items.map((i) => `${i.name} (${i.receivedQty}/${i.qty}x)`).join('; '),
      JSON.stringify(po.items),
      po.totalCost,
      po.receivedAt ?? '',
    ]),
  ];

  await sheetsFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(
      spreadsheetId
    )}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          {
            range: `${INTAKE_SHEET_TITLE}!A1`,
            values: intakeRows,
          },
          {
            range: `${TX_SHEET_TITLE}!A1`,
            values: txRows,
          },
          {
            range: `${STOCK_SHEET_TITLE}!A1`,
            values: stockRows,
          },
          {
            range: `'${PO_SHEET_TITLE}'!A1`,
            values: poRows,
          },
        ],
      }),
    }
  );

  return {
    ...info,
    lastSyncedAt: new Date().toISOString(),
  };
}
