import type {
  ThermalPaperWidth,
  ThermalReceiptData,
} from '../lib/thermalPrinter';

interface PosThermalReceiptProps {
  receipt: ThermalReceiptData | null;
  paperWidth: ThermalPaperWidth;
}

function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Clean black-on-white thermal receipt rendered strictly during printing
 * when body[data-print-mode="receipt"] is active.
 */
export function PosThermalReceipt({
  receipt,
  paperWidth,
}: PosThermalReceiptProps) {
  if (!receipt) return null;

  const dateStr = new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(receipt.createdAt ? new Date(receipt.createdAt) : new Date());

  const widthClass = paperWidth === '80mm' ? 'w-[72mm]' : 'w-[48mm]';
  const changeAmount = Math.max(0, receipt.paidAmount - receipt.total);

  return (
    <div
      id="thermal-receipt-sheet"
      aria-hidden="true"
      className="hidden bg-white text-black font-mono leading-tight"
    >
      <div className={`${widthClass} mx-auto py-3 px-1 text-[10px]`}>
        {/* Header */}
        <div className="text-center space-y-0.5">
          <p className="text-[13px] font-bold uppercase tracking-tight">
            {receipt.shopName}
          </p>
          {receipt.receiptTitle && (
            <p className="text-[10px] font-semibold uppercase">
              {receipt.receiptTitle}
            </p>
          )}
          {receipt.address && <p className="text-[9px]">{receipt.address}</p>}
          {receipt.phone && <p className="text-[9px]">WA/Telp: {receipt.phone}</p>}
        </div>

        <div className="my-2 border-t border-dashed border-black" />

        {/* Meta */}
        <div className="space-y-0.5 text-[9.5px]">
          <div className="flex justify-between gap-2">
            <span>No. Nota</span>
            <span className="font-semibold text-right">{receipt.invoiceNo}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>Tanggal</span>
            <span className="text-right">{dateStr}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>Pelanggan</span>
            <span className="text-right">{receipt.customerName}</span>
          </div>
          {receipt.metaValue && receipt.metaValue !== '-' && (
            <div className="flex justify-between gap-2">
              <span>{receipt.metaLabel}</span>
              <span className="text-right">{receipt.metaValue}</span>
            </div>
          )}
          {receipt.warrantyLabel && (
            <div className="flex justify-between gap-2">
              <span>Garansi</span>
              <span className="text-right">{receipt.warrantyLabel}</span>
            </div>
          )}
        </div>

        <div className="my-2 border-t border-dashed border-black" />

        {/* Items */}
        <div className="space-y-1.5 text-[9.5px]">
          {receipt.items.map((item) => (
            <div key={item.id}>
              <p className="font-medium break-words">{item.name}</p>
              <div className="flex justify-between gap-2 pl-2">
                <span>
                  {item.qty} × {formatRupiah(item.price)}
                </span>
                <span className="whitespace-nowrap">
                  {formatRupiah(item.price * item.qty)}
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="my-2 border-t border-dashed border-black" />

        {/* Totals */}
        <div className="space-y-0.5 text-[9.5px]">
          <div className="flex justify-between gap-2">
            <span>Subtotal</span>
            <span>{formatRupiah(receipt.subtotal)}</span>
          </div>
          {receipt.discount > 0 && (
            <div className="flex justify-between gap-2">
              <span>Diskon</span>
              <span>-{formatRupiah(receipt.discount)}</span>
            </div>
          )}
          <div className="flex justify-between gap-2 pt-0.5 text-[11px] font-bold">
            <span>TOTAL</span>
            <span>{formatRupiah(receipt.total)}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>Bayar ({receipt.paymentMethod})</span>
            <span>{formatRupiah(receipt.paidAmount)}</span>
          </div>
          {receipt.remainingBalance > 0 ? (
            <div className="flex justify-between gap-2 font-semibold">
              <span>Status / Sisa</span>
              <span>DP {formatRupiah(receipt.remainingBalance)}</span>
            </div>
          ) : (
            <>
              <div className="flex justify-between gap-2">
                <span>Kembalian</span>
                <span>{formatRupiah(changeAmount)}</span>
              </div>
              <div className="flex justify-between gap-2 font-semibold">
                <span>Status</span>
                <span>LUNAS</span>
              </div>
            </>
          )}
        </div>

        <div className="my-2 border-t border-dashed border-black" />

        {/* Footer */}
        <p className="text-center text-[9px] whitespace-pre-wrap break-words">
          {receipt.footer}
        </p>
        <div className="h-4" />
      </div>
    </div>
  );
}
