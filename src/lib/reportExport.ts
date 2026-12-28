import { getBusinessPreset } from './businessPresets';
import type {
  PosShopSettings,
  SavedTransaction,
  StockItem,
  StoreBusinessType,
} from '../types/pos';

export type ReportPeriodId = 'semua' | 'hari-ini' | '7-hari' | 'bulan-ini';

export interface PosReportExportInput {
  shopSettings: PosShopSettings;
  businessType: StoreBusinessType;
  period: ReportPeriodId;
  transactions: SavedTransaction[];
  stockItems: StockItem[];
  totalRevenue: number;
  totalReceivable: number;
  methodBreakdown: {
    Tunai: number;
    QRIS: number;
    Transfer: number;
  };
}

const PERIOD_LABELS: Record<ReportPeriodId, string> = {
  semua: 'Semua Periode',
  'hari-ini': 'Hari Ini',
  '7-hari': '7 Hari Terakhir',
  'bulan-ini': 'Bulan Ini',
};

function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function buildFileSlug(shopName: string, period: ReportPeriodId): string {
  const safeShop =
    shopName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'toko';
  const dateStamp = new Date().toISOString().slice(0, 10);
  return `laporan-${safeShop}-${period}-${dateStamp}`;
}

export async function exportPosReportToExcel(
  input: PosReportExportInput
): Promise<void> {
  const XLSX = await import('xlsx');
  const preset = getBusinessPreset(input.businessType);
  const periodLabel = PERIOD_LABELS[input.period];
  const generatedAt = formatDateTime(new Date().toISOString());
  const lowStockCount = input.stockItems.filter(
    (item) => item.quantity <= item.minStock
  ).length;
  const totalAssetValue = input.stockItems.reduce(
    (sum, item) =>
      sum + (item.buyPrice > 0 ? item.buyPrice : item.sellPrice) * item.quantity,
    0
  );

  // Sheet 1: Ringkasan
  const summaryRows: Array<Array<string | number>> = [
    ['LAPORAN TRANSAKSI & REKAP KASIR'],
    ['Nama Toko', input.shopSettings.shopName],
    ['Bidang Usaha', preset.label],
    ['Periode Laporan', periodLabel],
    ['Tanggal Cetak', generatedAt],
    ...(input.shopSettings.phone ? [['WhatsApp / Telp', input.shopSettings.phone]] : []),
    ...(input.shopSettings.address ? [['Alamat', input.shopSettings.address]] : []),
    [],
    ['RINGKASAN KEUANGAN', 'NILAI'],
    ['Jumlah Transaksi', input.transactions.length],
    ['Total Pemasukan (Rp)', input.totalRevenue],
    ['Pembayaran Tunai (Rp)', input.methodBreakdown.Tunai],
    ['Pembayaran QRIS (Rp)', input.methodBreakdown.QRIS],
    ['Pembayaran Transfer (Rp)', input.methodBreakdown.Transfer],
    ['Sisa Piutang / DP (Rp)', input.totalReceivable],
    [],
    [`RINGKASAN ${preset.stockTabLabel.toUpperCase()}`, 'NILAI'],
    [`Total Item ${preset.stockTabLabel}`, input.stockItems.length],
    ['Stok Menipis', lowStockCount],
    ['Estimasi Nilai Stok (Rp)', totalAssetValue],
  ];

  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
  summarySheet['!cols'] = [{ wch: 28 }, { wch: 32 }];

  // Sheet 2: Transaksi
  const txHeader = [
    'No',
    'No Nota',
    'Tanggal',
    'Pelanggan',
    preset.kindLabel,
    'Detail / Catatan',
    'Daftar Item',
    'Metode Bayar',
    'Status',
    'Subtotal (Rp)',
    'Diskon (Rp)',
    'Total (Rp)',
    'Dibayar (Rp)',
    'Sisa DP (Rp)',
  ];

  const txRows = input.transactions.map((tx, idx) => [
    idx + 1,
    tx.invoiceNo,
    formatDateTime(tx.createdAt),
    tx.customerName,
    tx.deviceKind,
    tx.deviceDetail === '-' ? '' : tx.deviceDetail,
    tx.items.map((item) => `${item.name} (${item.qty}x)`).join(', '),
    tx.paymentMethod,
    tx.paymentStatus,
    tx.subtotal,
    tx.discount,
    tx.total,
    tx.paidAmount,
    tx.remainingBalance,
  ]);

  const txSheet = XLSX.utils.aoa_to_sheet([txHeader, ...txRows]);
  txSheet['!cols'] = [
    { wch: 5 },
    { wch: 18 },
    { wch: 20 },
    { wch: 20 },
    { wch: 14 },
    { wch: 22 },
    { wch: 36 },
    { wch: 13 },
    { wch: 10 },
    { wch: 14 },
    { wch: 12 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
  ];

  // Sheet 3: Stok / Menu / Produk
  const stockHeader = [
    'No',
    'SKU',
    'Nama',
    'Kategori',
    'Harga Modal (Rp)',
    'Harga Jual (Rp)',
    'Stok',
    'Batas Menipis',
    'Nilai Aset (Rp)',
  ];

  const stockRows = input.stockItems.map((item, idx) => [
    idx + 1,
    item.sku,
    item.name,
    item.category,
    item.buyPrice,
    item.sellPrice,
    item.quantity,
    item.minStock,
    (item.buyPrice > 0 ? item.buyPrice : item.sellPrice) * item.quantity,
  ]);

  const stockSheet = XLSX.utils.aoa_to_sheet([stockHeader, ...stockRows]);
  stockSheet['!cols'] = [
    { wch: 5 },
    { wch: 12 },
    { wch: 28 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 8 },
    { wch: 13 },
    { wch: 16 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Ringkasan');
  XLSX.utils.book_append_sheet(workbook, txSheet, 'Transaksi');
  const stockSheetName = preset.stockTabLabel.slice(0, 31) || 'Stok';
  XLSX.utils.book_append_sheet(workbook, stockSheet, stockSheetName);

  const fileName = `${buildFileSlug(input.shopSettings.shopName, input.period)}.xlsx`;
  XLSX.writeFile(workbook, fileName);
}

export async function exportPosReportToPdf(
  input: PosReportExportInput
): Promise<void> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);

  const preset = getBusinessPreset(input.businessType);
  const periodLabel = PERIOD_LABELS[input.period];
  const generatedAt = formatDateTime(new Date().toISOString());

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  let cursorY = 16;

  // Store Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text(input.shopSettings.shopName.toUpperCase(), 14, cursorY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  cursorY += 5;
  const subParts = [
    preset.label,
    input.shopSettings.phone ? `WA/Telp: ${input.shopSettings.phone}` : '',
  ].filter(Boolean);
  doc.text(subParts.join('  ·  '), 14, cursorY);

  if (input.shopSettings.address) {
    cursorY += 4.5;
    doc.text(input.shopSettings.address, 14, cursorY);
  }

  // Right-side Report Meta
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(37, 99, 235);
  doc.text('LAPORAN PENJUALAN', pageWidth - 14, 16, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Periode: ${periodLabel}`, pageWidth - 14, 21, { align: 'right' });
  doc.text(`Dicetak: ${generatedAt}`, pageWidth - 14, 25.5, { align: 'right' });

  cursorY = Math.max(cursorY + 5, 30);
  doc.setDrawColor(226, 232, 240);
  doc.line(14, cursorY, pageWidth - 14, cursorY);
  cursorY += 6;

  // Summary Table
  autoTable(doc, {
    startY: cursorY,
    margin: { left: 14, right: 14 },
    theme: 'grid',
    styles: {
      fontSize: 8.5,
      cellPadding: 2.5,
      textColor: [24, 24, 27],
      lineColor: [228, 228, 231],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [24, 24, 27],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    head: [['Ringkasan Periode', 'Nilai', 'Rincian Pembayaran', 'Nominal']],
    body: [
      [
        'Total Pemasukan',
        formatRupiah(input.totalRevenue),
        'Tunai',
        formatRupiah(input.methodBreakdown.Tunai),
      ],
      [
        'Jumlah Transaksi',
        `${input.transactions.length} nota`,
        'QRIS',
        formatRupiah(input.methodBreakdown.QRIS),
      ],
      [
        'Sisa Piutang / DP',
        formatRupiah(input.totalReceivable),
        'Transfer',
        formatRupiah(input.methodBreakdown.Transfer),
      ],
    ],
    columnStyles: {
      1: { halign: 'right', fontStyle: 'bold' },
      3: { halign: 'right' },
    },
  });

  const afterSummaryY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? cursorY + 28;

  // Transactions Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Daftar Transaksi (${input.transactions.length})`,
    14,
    afterSummaryY + 8
  );

  autoTable(doc, {
    startY: afterSummaryY + 11,
    margin: { left: 14, right: 14, bottom: 16 },
    theme: 'striped',
    styles: {
      fontSize: 8,
      cellPadding: 2.2,
      textColor: [24, 24, 27],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [37, 99, 235],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    head: [['Tanggal', 'No Nota', 'Pelanggan', 'Item', 'Bayar', 'Total']],
    body: input.transactions.map((tx) => [
      formatDateTime(tx.createdAt),
      tx.invoiceNo,
      tx.customerName,
      tx.items.map((item) => `${item.name} (${item.qty}x)`).join(', '),
      `${tx.paymentMethod}${tx.paymentStatus === 'DP' ? ' (DP)' : ''}`,
      formatRupiah(tx.total),
    ]),
    columnStyles: {
      0: { cellWidth: 28 },
      1: { cellWidth: 27 },
      2: { cellWidth: 28 },
      3: { cellWidth: 52 },
      4: { cellWidth: 21 },
      5: { cellWidth: 26, halign: 'right', fontStyle: 'bold' },
    },
  });

  // Footer with page numbers
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    const pageHeight = doc.internal.pageSize.getHeight();
    doc.text(
      `${input.shopSettings.shopName} · Laporan ${periodLabel}`,
      14,
      pageHeight - 8
    );
    doc.text(
      `Halaman ${page} / ${totalPages}`,
      pageWidth - 14,
      pageHeight - 8,
      { align: 'right' }
    );
  }

  const fileName = `${buildFileSlug(input.shopSettings.shopName, input.period)}.pdf`;
  doc.save(fileName);
}
