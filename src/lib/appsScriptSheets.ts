import type {
  IntakeRecord,
  LinkedSpreadsheet,
  PurchaseOrder,
  SavedTransaction,
  StockItem,
} from '../types/pos';
import {
  buildIntakeRows,
  buildPoRows,
  buildStockRows,
  buildTxRows,
  INTAKE_HEADERS,
  INTAKE_SHEET_TITLE,
  parseIntakeRows,
  parsePoRows,
  parseStockRows,
  parseTxRows,
  PO_HEADERS,
  PO_SHEET_TITLE,
  STOCK_HEADERS,
  STOCK_SHEET_TITLE,
  TX_HEADERS,
  TX_SHEET_TITLE,
} from './googleSheets';

export interface AppsScriptConfig {
  url: string;
  secret: string;
}

interface AppsScriptResponse {
  ok: boolean;
  error?: string;
  info?: {
    id?: string;
    title?: string;
    url?: string;
  };
  data?: {
    intakes?: unknown[][];
    transactions?: unknown[][];
    stocks?: unknown[][] | null;
    purchaseOrders?: unknown[][] | null;
  };
}

export function generateAppsScriptSecret(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `dc_${hex}`;
}

export function isValidAppsScriptUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'script.google.com' &&
      parsed.pathname.includes('/macros/s/') &&
      parsed.pathname.endsWith('/exec')
    );
  } catch {
    return false;
  }
}

export function buildAppsScriptCode(secret: string): string {
  const safeSecret = secret.trim().replace(/'/g, "\\'");
  return `/**
 * Delta Center POS — Bridge Google Apps Script
 * 1. Buka Google Sheets toko Anda
 * 2. Klik menu Extensions (Ekstensi) -> Apps Script
 * 3. Hapus kode lama, tempel seluruh kode ini, lalu tekan Save (Ctrl+S)
 * 4. Klik Deploy -> New deployment -> pilih jenis "Web app"
 *    - Execute as: Me (Saya)
 *    - Who has access: Anyone (Siapa saja)
 * 5. Salin URL Web App (.../exec) lalu tempel ke Delta Center POS
 */
const SECRET_KEY = '${safeSecret}';

const SHEETS = {
  intake: { name: '${INTAKE_SHEET_TITLE}', headers: ${JSON.stringify(INTAKE_HEADERS)} },
  tx: { name: '${TX_SHEET_TITLE}', headers: ${JSON.stringify(TX_HEADERS)} },
  stock: { name: '${STOCK_SHEET_TITLE}', headers: ${JSON.stringify(STOCK_HEADERS)} },
  po: { name: '${PO_SHEET_TITLE}', headers: ${JSON.stringify(PO_HEADERS)} }
};

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getSpreadsheetInfo(ss) {
  return {
    id: ss.getId(),
    title: ss.getName(),
    url: ss.getUrl()
  };
}

function ensureSheet(ss, def) {
  let sh = ss.getSheetByName(def.name);
  if (!sh) {
    sh = ss.insertSheet(def.name);
    sh.getRange(1, 1, 1, def.headers.length).setValues([def.headers]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function readBodyRows(sh) {
  const lastRow = sh.getLastRow();
  const lastCol = sh.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return [];
  return sh.getRange(2, 1, lastRow - 1, lastCol).getDisplayValues();
}

function replaceSheetRows(sh, rows) {
  sh.clearContents();
  if (rows && rows.length > 0) {
    sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
    sh.setFrozenRows(1);
  }
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const body = JSON.parse(raw);

    if (!SECRET_KEY || body.secret !== SECRET_KEY) {
      return jsonOut({ ok: false, error: 'Kunci rahasia Apps Script tidak cocok.' });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const action = body.action || 'ping';

    if (action === 'ping') {
      Object.keys(SHEETS).forEach(function (k) { ensureSheet(ss, SHEETS[k]); });
      return jsonOut({ ok: true, info: getSpreadsheetInfo(ss) });
    }

    if (action === 'read') {
      const intakeSh = ss.getSheetByName(SHEETS.intake.name);
      const txSh = ss.getSheetByName(SHEETS.tx.name);
      const stockSh = ss.getSheetByName(SHEETS.stock.name);
      const poSh = ss.getSheetByName(SHEETS.po.name);

      return jsonOut({
        ok: true,
        info: getSpreadsheetInfo(ss),
        data: {
          intakes: intakeSh ? readBodyRows(intakeSh) : [],
          transactions: txSh ? readBodyRows(txSh) : [],
          stocks: stockSh ? readBodyRows(stockSh) : null,
          purchaseOrders: poSh ? readBodyRows(poSh) : null
        }
      });
    }

    if (action === 'write') {
      const lock = LockService.getScriptLock();
      lock.waitLock(15000);
      try {
        const intakeSh = ensureSheet(ss, SHEETS.intake);
        const txSh = ensureSheet(ss, SHEETS.tx);
        const stockSh = ensureSheet(ss, SHEETS.stock);
        const poSh = ensureSheet(ss, SHEETS.po);

        const payload = body.payload || {};
        replaceSheetRows(intakeSh, payload.intakes || [SHEETS.intake.headers]);
        replaceSheetRows(txSh, payload.transactions || [SHEETS.tx.headers]);
        replaceSheetRows(stockSh, payload.stocks || [SHEETS.stock.headers]);
        replaceSheetRows(poSh, payload.purchaseOrders || [SHEETS.po.headers]);
        SpreadsheetApp.flush();
      } finally {
        lock.releaseLock();
      }

      return jsonOut({ ok: true, info: getSpreadsheetInfo(ss) });
    }

    return jsonOut({ ok: false, error: 'Aksi tidak dikenal: ' + action });
  } catch (err) {
    return jsonOut({
      ok: false,
      error: err && err.message ? String(err.message) : 'Kesalahan pada Google Apps Script.'
    });
  }
}

function doGet() {
  return jsonOut({ ok: true, service: 'Delta Center POS Bridge aktif' });
}
`;
}

async function callAppsScript(
  config: AppsScriptConfig,
  body: Record<string, unknown>
): Promise<AppsScriptResponse> {
  const url = config.url.trim();
  if (!isValidAppsScriptUrl(url)) {
    throw new Error(
      'URL Web App Apps Script tidak valid. Pastikan diawali https://script.google.com/macros/s/ dan diakhiri /exec.'
    );
  }

  let res: Response;
  try {
    // Use text/plain so browsers skip CORS preflight OPTIONS (Apps Script doesn't handle OPTIONS).
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        ...body,
        secret: config.secret.trim(),
      }),
      redirect: 'follow',
    });
  } catch {
    throw new Error(
      'Gagal menghubungi URL Apps Script. Pastikan deployment disetel "Who has access: Anyone" dan koneksi internet aktif.'
    );
  }

  if (!res.ok) {
    throw new Error(
      `Apps Script mengembalikan status HTTP ${res.status}. Periksa URL deployment /exec dan pastikan akses disetel "Anyone".`
    );
  }

  const text = await res.text();
  let json: AppsScriptResponse;
  try {
    json = JSON.parse(text) as AppsScriptResponse;
  } catch {
    throw new Error(
      'Respons dari Apps Script bukan JSON. Pastikan Anda menyalin kode dengan benar dan memilih "Who has access: Anyone".'
    );
  }

  if (!json.ok) {
    throw new Error(json.error || 'Apps Script menolak permintaan.');
  }

  return json;
}

function toLinkedInfo(
  rawInfo: AppsScriptResponse['info'],
  fallbackUrl: string
): LinkedSpreadsheet {
  return {
    id: rawInfo?.id || 'apps-script',
    title: rawInfo?.title || 'Google Sheets Toko',
    url: rawInfo?.url || fallbackUrl,
    lastSyncedAt: new Date().toISOString(),
  };
}

export async function pingAppsScript(
  config: AppsScriptConfig
): Promise<LinkedSpreadsheet> {
  const res = await callAppsScript(config, { action: 'ping' });
  return toLinkedInfo(res.info, config.url);
}

export async function readPosDataFromAppsScript(
  config: AppsScriptConfig
): Promise<{
  info: LinkedSpreadsheet;
  intakes: IntakeRecord[];
  transactions: SavedTransaction[];
  stocks: StockItem[] | null;
  purchaseOrders: PurchaseOrder[] | null;
}> {
  const res = await callAppsScript(config, { action: 'read' });
  const data = res.data ?? {};
  return {
    info: toLinkedInfo(res.info, config.url),
    intakes: Array.isArray(data.intakes) ? parseIntakeRows(data.intakes) : [],
    transactions: Array.isArray(data.transactions)
      ? parseTxRows(data.transactions)
      : [],
    stocks: Array.isArray(data.stocks) ? parseStockRows(data.stocks) : null,
    purchaseOrders: Array.isArray(data.purchaseOrders)
      ? parsePoRows(data.purchaseOrders)
      : null,
  };
}

export async function writePosDataToAppsScript(
  config: AppsScriptConfig,
  intakes: IntakeRecord[],
  transactions: SavedTransaction[],
  stocks: StockItem[],
  purchaseOrders: PurchaseOrder[]
): Promise<LinkedSpreadsheet> {
  const res = await callAppsScript(config, {
    action: 'write',
    payload: {
      intakes: buildIntakeRows(intakes),
      transactions: buildTxRows(transactions),
      stocks: buildStockRows(stocks),
      purchaseOrders: buildPoRows(purchaseOrders),
    },
  });
  return toLinkedInfo(res.info, config.url);
}
