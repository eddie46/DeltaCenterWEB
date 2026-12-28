import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Ban,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Minus,
  PackageCheck,
  Pencil,
  Plus,
  Printer,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { trackEvent } from '../lib/analytics';
import { getBusinessPreset } from '../lib/businessPresets';
import type { DeviceLayoutMode } from '../lib/deviceLayout';
import type {
  PosShopSettings,
  PurchaseOrder,
  PurchaseOrderItem,
  PurchaseOrderStatus,
  StockCategory,
  StockItem,
  StoreBusinessType,
} from '../types/pos';

interface PosPurchaseOrderTabProps {
  orders: PurchaseOrder[];
  stockItems: StockItem[];
  shopSettings: PosShopSettings;
  businessType?: StoreBusinessType;
  deviceLayout?: DeviceLayoutMode;
  onOrdersChange: (updater: (prev: PurchaseOrder[]) => PurchaseOrder[]) => void;
  onReceiveOrderItems: (params: {
    orderId: string;
    receivedMap: Record<string, number>;
    addMissingToStock: boolean;
  }) => void;
}

const PO_STATUS_FILTERS: Array<'Semua' | PurchaseOrderStatus> = [
  'Semua',
  'Draft',
  'Dipesan',
  'Diterima Sebagian',
  'Selesai',
  'Dibatalkan',
];

function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

function generatePoNumber(): string {
  const now = new Date();
  const y = now.getFullYear().toString().slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const seq = String(Math.floor(100 + Math.random() * 900));
  return `DC-PO-${y}${m}${d}-${seq}`;
}

function getStatusTextColor(status: PurchaseOrderStatus): string {
  switch (status) {
    case 'Dipesan':
      return 'text-blue-600 dark:text-blue-400';
    case 'Diterima Sebagian':
      return 'text-amber-600 dark:text-amber-400';
    case 'Selesai':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'Dibatalkan':
      return 'text-red-600 dark:text-red-400';
    default:
      return 'text-zinc-600 dark:text-zinc-400';
  }
}

export function PosPurchaseOrderTab({
  orders,
  stockItems,
  shopSettings,
  businessType = 'service',
  deviceLayout = 'pc',
  onOrdersChange,
  onReceiveOrderItems,
}: PosPurchaseOrderTabProps) {
  const isHpLayout = deviceLayout === 'hp';
  const preset = getBusinessPreset(businessType);
  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Semua' | PurchaseOrderStatus>('Semua');
  const [hpPane, setHpPane] = useState<'list' | 'form'>('list');

  // Form state (create / edit)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [poNumber, setPoNumber] = useState<string>(generatePoNumber);
  const [supplierName, setSupplierName] = useState('');
  const [supplierPhone, setSupplierPhone] = useState('');
  const [expectedDate, setExpectedDate] = useState('');
  const [notes, setNotes] = useState('');
  const [draftItems, setDraftItems] = useState<PurchaseOrderItem[]>([]);

  // Item builder inputs
  const [selectedStockId, setSelectedStockId] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState<StockCategory>(preset.stockDefaultCategory);
  const [itemQty, setItemQty] = useState('1');
  const [itemCost, setItemCost] = useState('');
  const [itemError, setItemError] = useState<string | null>(null);

  useEffect(() => {
    setItemCategory(preset.stockDefaultCategory);
  }, [preset.stockDefaultCategory]);

  // Feedback & modal-free inline receive state
  const [formError, setFormError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [receivingPoId, setReceivingPoId] = useState<string | null>(null);
  const [receiveCounts, setReceiveCounts] = useState<Record<string, number>>({});
  const [addMissingToStock, setAddMissingToStock] = useState(true);
  const [printingPo, setPrintingPo] = useState<PurchaseOrder | null>(null);

  const lowStockItems = useMemo(
    () => stockItems.filter((item) => item.quantity <= item.minStock),
    [stockItems]
  );

  const draftTotal = draftItems.reduce(
    (sum, item) => sum + item.unitCost * item.qty,
    0
  );

  const showBanner = (msg: string) => {
    setSavedBanner(msg);
    setTimeout(() => setSavedBanner(null), 4000);
  };

  const resetForm = () => {
    setEditingId(null);
    setPoNumber(generatePoNumber());
    setSupplierName('');
    setSupplierPhone('');
    setExpectedDate('');
    setNotes('');
    setDraftItems([]);
    setSelectedStockId('');
    setItemName('');
    setItemCategory(preset.stockDefaultCategory);
    setItemQty('1');
    setItemCost('');
    setItemError(null);
    setFormError(null);
  };

  const handleSelectStock = (stockId: string) => {
    setSelectedStockId(stockId);
    setItemError(null);
    const found = stockItems.find((s) => s.id === stockId);
    if (!found) {
      setItemName('');
      setItemCost('');
      return;
    }
    setItemName(found.name);
    setItemCategory(found.category);
    setItemCost(found.buyPrice > 0 ? String(found.buyPrice) : '');
    const suggested = Math.max(1, found.minStock * 2 - found.quantity);
    setItemQty(String(suggested));
  };

  const handleAddItem = () => {
    const cleanName = itemName.trim();
    const parsedQty = Math.max(1, Math.floor(Number(itemQty) || 0));
    const parsedCost = Math.max(0, Number(itemCost.replace(/[^0-9]/g, '')) || 0);

    if (!cleanName) {
      setItemError('Pilih barang dari stok atau ketik nama sparepart terlebih dahulu.');
      return;
    }

    setItemError(null);
    const linked = stockItems.find((s) => s.id === selectedStockId);

    setDraftItems((prev) => {
      const existingIdx = prev.findIndex((row) =>
        linked
          ? row.stockItemId === linked.id
          : !row.stockItemId && row.name.toLowerCase() === cleanName.toLowerCase()
      );
      if (existingIdx >= 0) {
        return prev.map((row, idx) =>
          idx === existingIdx
            ? {
                ...row,
                qty: row.qty + parsedQty,
                unitCost: parsedCost > 0 ? parsedCost : row.unitCost,
              }
            : row
        );
      }
      return [
        ...prev,
        {
          id: `poi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          stockItemId: linked?.id,
          sku: linked?.sku,
          name: cleanName,
          category: linked?.category ?? itemCategory,
          qty: parsedQty,
          receivedQty: 0,
          unitCost: parsedCost,
        },
      ];
    });

    setSelectedStockId('');
    setItemName('');
    setItemQty('1');
    setItemCost('');
  };

  const handleLoadLowStock = () => {
    if (lowStockItems.length === 0) return;
    setDraftItems((prev) => {
      const next = [...prev];
      for (const stock of lowStockItems) {
        const alreadyIn = next.some((item) => item.stockItemId === stock.id);
        if (!alreadyIn) {
          const suggested = Math.max(2, stock.minStock * 2 - stock.quantity);
          next.push({
            id: `poi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            stockItemId: stock.id,
            sku: stock.sku,
            name: stock.name,
            category: stock.category,
            qty: suggested,
            receivedQty: 0,
            unitCost: stock.buyPrice,
          });
        }
      }
      return next;
    });
    setFormError(null);
  };

  const updateDraftQty = (id: string, delta: number) => {
    setDraftItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, qty: Math.max(Math.max(1, item.receivedQty), item.qty + delta) }
          : item
      )
    );
  };

  const updateDraftCost = (id: string, rawVal: string) => {
    const parsed = Math.max(0, Number(rawVal.replace(/[^0-9]/g, '')) || 0);
    setDraftItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, unitCost: parsed } : item))
    );
  };

  const removeDraftItem = (id: string) => {
    setDraftItems((prev) => prev.filter((item) => item.id !== id));
  };

  const saveOrder = (targetStatus: 'Draft' | 'Dipesan') => {
    if (!supplierName.trim()) {
      setFormError('Masukkan nama supplier atau toko sparepart.');
      return;
    }
    if (draftItems.length === 0) {
      setFormError('Tambahkan minimal 1 item barang ke daftar PO.');
      return;
    }

    setFormError(null);
    const totalCost = draftItems.reduce(
      (sum, item) => sum + item.unitCost * item.qty,
      0
    );

    if (editingId) {
      onOrdersChange((prev) =>
        prev.map((order) =>
          order.id === editingId
            ? {
                ...order,
                poNumber: poNumber.trim() || order.poNumber,
                supplierName: supplierName.trim(),
                supplierPhone: supplierPhone.trim(),
                expectedDate,
                status: order.status === 'Diterima Sebagian' ? order.status : targetStatus,
                notes: notes.trim(),
                items: draftItems,
                totalCost,
              }
            : order
        )
      );
      showBanner(`PO ${poNumber} berhasil diperbarui.`);
      resetForm();
      if (isHpLayout) setHpPane('list');
      return;
    }

    const newOrder: PurchaseOrder = {
      id: `po-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      poNumber: poNumber.trim() || generatePoNumber(),
      createdAt: new Date().toISOString(),
      supplierName: supplierName.trim(),
      supplierPhone: supplierPhone.trim(),
      expectedDate,
      status: targetStatus,
      notes: notes.trim(),
      items: draftItems,
      totalCost,
    };

    onOrdersChange((prev) => [newOrder, ...prev]);
    showBanner(
      targetStatus === 'Dipesan'
        ? `PO ${newOrder.poNumber} dibuat & ditandai Dipesan.`
        : `Draft PO ${newOrder.poNumber} tersimpan.`
    );
    trackEvent('outbound_click', `PO ${targetStatus} ${newOrder.poNumber}`);
    resetForm();
    if (isHpLayout) setHpPane('list');
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    saveOrder('Dipesan');
  };

  const handleStartEdit = (order: PurchaseOrder) => {
    setEditingId(order.id);
    setPoNumber(order.poNumber);
    setSupplierName(order.supplierName);
    setSupplierPhone(order.supplierPhone);
    setExpectedDate(order.expectedDate);
    setNotes(order.notes);
    setDraftItems(order.items.map((item) => ({ ...item })));
    setFormError(null);
    setReceivingPoId(null);
    if (isHpLayout) setHpPane('form');
  };

  const handleOpenReceive = (order: PurchaseOrder) => {
    if (receivingPoId === order.id) {
      setReceivingPoId(null);
      return;
    }
    const defaults: Record<string, number> = {};
    for (const item of order.items) {
      const remaining = Math.max(0, item.qty - item.receivedQty);
      defaults[item.id] = remaining;
    }
    setReceiveCounts(defaults);
    setAddMissingToStock(true);
    setReceivingPoId(order.id);
  };

  const handleConfirmReceive = (order: PurchaseOrder) => {
    const totalIncoming = Object.values(receiveCounts).reduce(
      (sum, val) => sum + (val > 0 ? val : 0),
      0
    );
    if (totalIncoming <= 0) {
      return;
    }
    onReceiveOrderItems({
      orderId: order.id,
      receivedMap: receiveCounts,
      addMissingToStock,
    });
    setReceivingPoId(null);
    setReceiveCounts({});
    showBanner(
      `Penerimaan barang PO ${order.poNumber} (${totalIncoming} unit) berhasil masuk ke Stok.`
    );
    trackEvent('outbound_click', `PO Terima ${order.poNumber}`);
  };

  const handleMarkStatus = (id: string, nextStatus: PurchaseOrderStatus) => {
    onOrdersChange((prev) =>
      prev.map((order) =>
        order.id === id ? { ...order, status: nextStatus } : order
      )
    );
    if (receivingPoId === id) setReceivingPoId(null);
  };

  const handleDeleteOrder = (id: string) => {
    if (editingId === id) resetForm();
    if (receivingPoId === id) setReceivingPoId(null);
    onOrdersChange((prev) => prev.filter((order) => order.id !== id));
  };

  const buildPoText = (order: PurchaseOrder) => {
    const dateStr = new Intl.DateTimeFormat('id-ID', {
      dateStyle: 'medium',
    }).format(new Date(order.createdAt));

    const lines = [
      `${shopSettings.shopName.toUpperCase()} — PURCHASE ORDER`,
      `No. PO     : ${order.poNumber}`,
      `Tanggal    : ${dateStr}`,
      `Supplier   : ${order.supplierName}${order.supplierPhone ? ` (${order.supplierPhone})` : ''}`,
      ...(order.expectedDate ? [`Est. Datang: ${order.expectedDate}`] : []),
      `Status     : ${order.status}`,
      '------------------------------------',
      ...order.items.map(
        (item, idx) =>
          `${idx + 1}. ${item.name}${item.sku ? ` [${item.sku}]` : ''} — ${item.qty}x @ ${formatRupiah(item.unitCost)} = ${formatRupiah(item.qty * item.unitCost)}`
      ),
      '------------------------------------',
      `Total PO   : ${formatRupiah(order.totalCost)}`,
      ...(order.notes ? [`Catatan    : ${order.notes}`] : []),
      '',
      'Mohon konfirmasi ketersediaan stok & estimasi pengiriman. Terima kasih.',
    ];
    return lines.join('\n');
  };

  const handleCopyPo = async (order: PurchaseOrder) => {
    try {
      await navigator.clipboard.writeText(buildPoText(order));
      setCopiedId(order.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Abaikan jika clipboard dibatasi
    }
  };

  const handlePrintPo = (order: PurchaseOrder) => {
    setPrintingPo(order);
    setTimeout(() => {
      window.print();
    }, 60);
  };

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      const matchesStatus =
        statusFilter === 'Semua' || order.status === statusFilter;
      const matchesQuery =
        !q ||
        order.poNumber.toLowerCase().includes(q) ||
        order.supplierName.toLowerCase().includes(q) ||
        order.items.some(
          (item) =>
            item.name.toLowerCase().includes(q) ||
            (item.sku ?? '').toLowerCase().includes(q)
        );
      return matchesStatus && matchesQuery;
    });
  }, [orders, searchQuery, statusFilter]);

  const activeOrders = orders.filter(
    (o) =>
      o.status === 'Draft' ||
      o.status === 'Dipesan' ||
      o.status === 'Diterima Sebagian'
  );
  const pendingUnits = activeOrders.reduce(
    (sum, o) =>
      sum +
      o.items.reduce(
        (itemSum, item) => itemSum + Math.max(0, item.qty - item.receivedQty),
        0
      ),
    0
  );
  const activeValue = activeOrders.reduce((sum, o) => sum + o.totalCost, 0);

  return (
    <div className="space-y-4">
      {isHpLayout && (
        <div className="no-print grid grid-cols-2 gap-1.5 rounded-xl bg-zinc-200/80 p-1 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => setHpPane('list')}
            aria-pressed={hpPane === 'list'}
            className={`min-h-10 rounded-lg text-xs font-semibold transition-colors ${
              hpPane === 'list'
                ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            Daftar PO ({orders.length})
          </button>
          <button
            type="button"
            onClick={() => setHpPane('form')}
            aria-pressed={hpPane === 'form'}
            className={`min-h-10 rounded-lg text-xs font-semibold transition-colors ${
              hpPane === 'form'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-zinc-700 dark:text-zinc-300'
            }`}
          >
            {editingId ? 'Edit PO' : '+ Buat PO'}
          </button>
        </div>
      )}

      <div className={`no-print ${isHpLayout ? 'grid grid-cols-1 gap-4' : 'grid grid-cols-1 gap-8 lg:grid-cols-12'}`}>
        {/* LEFT: Form Buat / Edit PO */}
        <div
          className={
            isHpLayout ? (hpPane === 'list' ? 'hidden' : 'block') : 'lg:col-span-5'
          }
        >
          <form
            onSubmit={handleSubmit}
            className={`space-y-4 rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#111114] ${
              isHpLayout ? 'p-4' : 'p-6'
            }`}
          >
            <div className="flex items-center justify-between border-b border-zinc-200 pb-4 dark:border-zinc-800">
              <div>
                <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                  {editingId ? 'Edit Purchase Order' : 'Buat PO Baru'}
                </h2>
                <p className="font-mono text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                  {poNumber}
                </p>
              </div>
              {editingId ? (
                <button
                  type="button"
                  onClick={resetForm}
                  aria-label="Batal edit PO"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : (
                <ClipboardList className="h-5 w-5 text-zinc-400" aria-hidden="true" />
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="po-supplier"
                  className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                >
                  Nama Supplier *
                </label>
                <input
                  id="po-supplier"
                  type="text"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder="Contoh: Sumber Part Jaya"
                  className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                />
              </div>

              <div>
                <label
                  htmlFor="po-phone"
                  className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                >
                  No. HP / WhatsApp Supplier
                </label>
                <input
                  id="po-phone"
                  type="tel"
                  value={supplierPhone}
                  onChange={(e) => setSupplierPhone(e.target.value)}
                  placeholder="0812..."
                  className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="po-number"
                  className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                >
                  Nomor PO
                </label>
                <input
                  id="po-number"
                  type="text"
                  value={poNumber}
                  onChange={(e) => setPoNumber(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                />
              </div>

              <div>
                <label
                  htmlFor="po-expected"
                  className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                >
                  Estimasi Datang
                </label>
                <input
                  id="po-expected"
                  type="date"
                  value={expectedDate}
                  onChange={(e) => setExpectedDate(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                />
              </div>
            </div>

            {/* Tambah Barang ke PO */}
            <div className="space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Item Pembelian
                </h3>
                {lowStockItems.length > 0 && (
                  <button
                    type="button"
                    onClick={handleLoadLowStock}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 transition-colors hover:text-amber-700 dark:text-amber-400 dark:hover:text-amber-300"
                  >
                    <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Muat {lowStockItems.length} stok menipis</span>
                  </button>
                )}
              </div>

              <div>
                <label
                  htmlFor="po-stock-pick"
                  className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
                >
                  Ambil dari Stok (opsional)
                </label>
                <select
                  id="po-stock-pick"
                  value={selectedStockId}
                  onChange={(e) => handleSelectStock(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-2.5 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                >
                  <option value="">-- Input barang baru / manual --</option>
                  {stockItems.map((stock) => (
                    <option key={stock.id} value={stock.id}>
                      [{stock.sku}] {stock.name} (Sisa: {stock.quantity})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="po-item-name"
                    className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
                  >
                    Nama Barang / Sparepart
                  </label>
                  <input
                    id="po-item-name"
                    type="text"
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    placeholder="Contoh: LCD Samsung A54 OLED"
                    className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="po-item-category"
                    className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
                  >
                    Kategori
                  </label>
                  <select
                    id="po-item-category"
                    value={itemCategory}
                    onChange={(e) => setItemCategory(e.target.value as StockCategory)}
                    disabled={Boolean(selectedStockId)}
                    className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-2.5 py-2 text-xs text-zinc-900 disabled:opacity-60 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                  >
                    {preset.stockCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="po-item-qty"
                      className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
                    >
                      Qty
                    </label>
                    <input
                      id="po-item-qty"
                      type="number"
                      min="1"
                      value={itemQty}
                      onChange={(e) => setItemQty(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-2.5 py-2 font-mono text-xs text-zinc-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="po-item-cost"
                      className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
                    >
                      Harga Beli
                    </label>
                    <input
                      id="po-item-cost"
                      type="number"
                      min="0"
                      value={itemCost}
                      onChange={(e) => setItemCost(e.target.value)}
                      placeholder="0"
                      className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-2.5 py-2 font-mono text-xs text-zinc-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                    />
                  </div>
                </div>
              </div>

              {itemError && (
                <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
                  {itemError}
                </p>
              )}

              <button
                type="button"
                onClick={handleAddItem}
                className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-1.5 text-xs font-semibold text-zinc-800 transition-colors hover:border-blue-600 hover:text-blue-600 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-200 dark:hover:border-blue-400"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tambah ke Daftar PO</span>
              </button>

              {/* Draft Items List */}
              {draftItems.length > 0 && (
                <div className="divide-y divide-zinc-200 border-y border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
                  {draftItems.map((item) => (
                    <div key={item.id} className="space-y-2 py-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-zinc-950 dark:text-zinc-50">
                            {item.name}
                          </p>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {item.sku ? `${item.sku} · ` : ''}
                            {item.category}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeDraftItem(item.id)}
                          aria-label={`Hapus ${item.name} dari PO`}
                          className="text-zinc-400 transition-colors hover:text-red-600 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex items-center rounded-md border border-zinc-200 dark:border-zinc-800">
                          <button
                            type="button"
                            onClick={() => updateDraftQty(item.id, -1)}
                            aria-label={`Kurangi qty ${item.name}`}
                            className="inline-flex h-7 w-7 items-center justify-center text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="min-w-7 text-center font-mono text-xs font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateDraftQty(item.id, 1)}
                            aria-label={`Tambah qty ${item.name}`}
                            className="inline-flex h-7 w-7 items-center justify-center text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min="0"
                            aria-label={`Harga beli satuan ${item.name}`}
                            value={item.unitCost}
                            onChange={(e) => updateDraftCost(item.id, e.target.value)}
                            className="w-24 rounded-md border border-zinc-200 bg-[#FAFAFA] px-2 py-1 text-right font-mono text-[11px] text-zinc-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                          />
                          <span className="min-w-20 text-right font-mono text-xs font-semibold text-zinc-950 tabular-nums dark:text-zinc-50">
                            {formatRupiah(item.qty * item.unitCost)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}

                  <div className="flex items-center justify-between pt-3 text-xs">
                    <span className="font-medium text-zinc-500 dark:text-zinc-400">
                      Total Estimasi PO
                    </span>
                    <span className="font-display text-lg font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
                      {formatRupiah(draftTotal)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="po-notes"
                className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
              >
                Catatan Supplier (opsional)
              </label>
              <textarea
                id="po-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Garansi tes, request warna, pengiriman kurir..."
                className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
            </div>

            {formError && (
              <p className="text-xs font-medium text-red-600 dark:text-red-400">
                {formError}
              </p>
            )}
            {savedBanner && (
              <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{savedBanner}</span>
              </p>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => saveOrder('Draft')}
                className="inline-flex min-h-11 items-center justify-center rounded-lg border border-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:border-zinc-800 dark:text-zinc-200 dark:hover:border-zinc-600"
              >
                Simpan Draft
              </button>
              <button
                type="submit"
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{editingId ? 'Simpan PO' : 'Buat & Pesan'}</span>
              </button>
            </div>
          </form>
        </div>

        {/* RIGHT: Ringkasan & Daftar PO */}
        <div
          className={`space-y-4 ${
            isHpLayout ? (hpPane === 'form' ? 'hidden' : 'block') : 'lg:col-span-7'
          }`}
        >
          {isHpLayout && savedBanner && (
            <p className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{savedBanner}</span>
            </p>
          )}
          {/* Quiet Summary Bar */}
          <div className={`grid grid-cols-3 border-y border-zinc-200 text-xs dark:border-zinc-800 ${isHpLayout ? 'gap-2 py-2.5' : 'gap-4 py-4'}`}>
            <div>
              <p className="text-zinc-500 dark:text-zinc-400">PO Aktif</p>
              <p className="mt-1 font-display text-2xl font-bold text-blue-600 tabular-nums dark:text-blue-400">
                {activeOrders.length}
              </p>
            </div>
            <div>
              <p className="text-zinc-500 dark:text-zinc-400">Menunggu Datang</p>
              <p className="mt-1 font-display text-2xl font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
                {pendingUnits} unit
              </p>
            </div>
            <div>
              <p className="text-zinc-500 dark:text-zinc-400">Nilai PO Aktif</p>
              <p className="mt-1 font-display text-xl font-bold text-zinc-950 tabular-nums sm:text-2xl dark:text-zinc-50">
                {formatRupiah(activeValue)}
              </p>
            </div>
          </div>

          {/* Search & Status Filters */}
          <div className="space-y-3">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <label htmlFor="po-search" className="sr-only">
                Cari nomor PO, supplier, atau nama barang
              </label>
              <input
                id="po-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nomor PO, supplier, atau sparepart..."
                className="min-h-10 w-full rounded-xl border border-zinc-200 bg-white pl-10 pr-4 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100"
              />
            </div>

            <div
              role="group"
              aria-label="Filter status PO"
              className={`flex items-center gap-1.5 ${
                isHpLayout ? 'flex-nowrap overflow-x-auto pb-1 -mx-1 px-1' : 'flex-wrap'
              }`}
            >
              {PO_STATUS_FILTERS.map((status) => {
                const active = statusFilter === status;
                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    aria-pressed={active}
                    className={`min-h-8 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'
                        : 'text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
                    }`}
                  >
                    {status}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Orders List */}
          {filteredOrders.length === 0 ? (
            <div className="rounded-2xl border border-zinc-200 bg-white px-6 py-14 text-center dark:border-zinc-800 dark:bg-[#111114]">
              <p className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                {orders.length === 0
                  ? 'Belum ada Purchase Order'
                  : 'Tidak ada PO yang cocok'}
              </p>
              <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
                {orders.length === 0
                  ? 'Buat pesanan pembelian ke supplier di formulir sebelah kiri untuk restock sparepart.'
                  : 'Ubah kata kunci pencarian atau filter status PO.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredOrders.map((order) => {
                const canReceive =
                  order.status === 'Dipesan' ||
                  order.status === 'Diterima Sebagian';
                const canEdit =
                  order.status === 'Draft' || order.status === 'Dipesan';
                const formattedDate = new Intl.DateTimeFormat('id-ID', {
                  dateStyle: 'medium',
                }).format(new Date(order.createdAt));
                const isReceiving = receivingPoId === order.id;

                return (
                  <article
                    key={order.id}
                    className={`rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#111114] ${
                      isHpLayout ? 'p-3.5' : 'p-5'
                    }`}
                  >
                    <div className="flex flex-col gap-3 border-b border-zinc-200 pb-3.5 sm:flex-row sm:items-start sm:justify-between dark:border-zinc-800">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                          <span className="font-mono font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                            {order.poNumber}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formattedDate}</span>
                          <span aria-hidden="true">·</span>
                          <span className={`font-semibold ${getStatusTextColor(order.status)}`}>
                            {order.status}
                          </span>
                        </div>
                        <h3 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">
                          {order.supplierName}
                          {order.supplierPhone && (
                            <span className="ml-2 font-mono text-xs font-normal text-zinc-500 dark:text-zinc-400">
                              {order.supplierPhone}
                            </span>
                          )}
                        </h3>
                        {order.expectedDate && (
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            Estimasi tiba:{' '}
                            <span className="font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                              {order.expectedDate}
                            </span>
                          </p>
                        )}
                      </div>

                      <div className="text-left sm:text-right shrink-0">
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Total PO
                        </p>
                        <p className="font-display text-lg font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
                          {formatRupiah(order.totalCost)}
                        </p>
                      </div>
                    </div>

                    {/* Items breakdown */}
                    <ul className="divide-y divide-zinc-100 py-2 text-xs dark:divide-zinc-800/80">
                      {order.items.map((item) => (
                        <li
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-2"
                        >
                          <div className="min-w-0">
                            <span className="font-medium text-zinc-900 dark:text-zinc-100">
                              {item.name}
                            </span>
                            <span className="ml-2 text-zinc-500 dark:text-zinc-400">
                              {item.sku ? `${item.sku} · ` : ''}
                              {item.category}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                            <span>
                              {item.receivedQty}/{item.qty} pcs
                            </span>
                            <span className="text-zinc-400">@</span>
                            <span>{formatRupiah(item.unitCost)}</span>
                            <span className="min-w-20 text-right font-semibold text-zinc-900 dark:text-zinc-100">
                              {formatRupiah(item.qty * item.unitCost)}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>

                    {order.notes && (
                      <p className="border-t border-zinc-100 pt-2.5 text-xs text-zinc-500 dark:border-zinc-800/80 dark:text-zinc-400">
                        Catatan: {order.notes}
                      </p>
                    )}

                    {/* Inline Receive Panel */}
                    {isReceiving && (
                      <div className="mt-3 space-y-3 rounded-xl border border-blue-200 bg-blue-50/50 p-4 dark:border-blue-900/60 dark:bg-blue-950/20">
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-semibold text-zinc-950 dark:text-zinc-50">
                            Input Jumlah Barang Diterima
                          </p>
                          <button
                            type="button"
                            onClick={() => setReceivingPoId(null)}
                            className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                            aria-label="Tutup form penerimaan"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="space-y-2">
                          {order.items.map((item) => {
                            const remaining = Math.max(0, item.qty - item.receivedQty);
                            if (remaining === 0) return null;
                            return (
                              <div
                                key={item.id}
                                className="flex items-center justify-between gap-3 text-xs"
                              >
                                <span className="min-w-0 truncate text-zinc-800 dark:text-zinc-200">
                                  {item.name} (sisa {remaining})
                                </span>
                                <input
                                  type="number"
                                  min="0"
                                  max={remaining}
                                  value={receiveCounts[item.id] ?? 0}
                                  onChange={(e) => {
                                    const val = Math.min(
                                      remaining,
                                      Math.max(0, Number(e.target.value) || 0)
                                    );
                                    setReceiveCounts((prev) => ({
                                      ...prev,
                                      [item.id]: val,
                                    }));
                                  }}
                                  className="w-20 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-right font-mono text-xs tabular-nums text-zinc-950 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-[#09090B] dark:text-zinc-100"
                                />
                              </div>
                            );
                          })}
                        </div>

                        <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
                          <input
                            type="checkbox"
                            checked={addMissingToStock}
                            onChange={(e) => setAddMissingToStock(e.target.checked)}
                            className="h-4 w-4 rounded border-zinc-300 text-blue-600 focus:ring-blue-600/30 dark:border-zinc-700 dark:bg-zinc-900"
                          />
                          <span>
                            Otomatis tambahkan barang baru yang belum ada ke daftar Stok
                          </span>
                        </label>

                        <button
                          type="button"
                          onClick={() => handleConfirmReceive(order)}
                          className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
                        >
                          <PackageCheck className="h-4 w-4" aria-hidden="true" />
                          <span>Konfirmasi Masuk Stok</span>
                        </button>
                      </div>
                    )}

                    {/* Actions */}
                    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-3.5 dark:border-zinc-800">
                      <div className="flex flex-wrap items-center gap-2">
                        {order.status === 'Draft' && (
                          <button
                            type="button"
                            onClick={() => handleMarkStatus(order.id, 'Dipesan')}
                            className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
                          >
                            <Send className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Tandai Dipesan</span>
                          </button>
                        )}
                        {canReceive && (
                          <button
                            type="button"
                            onClick={() => handleOpenReceive(order)}
                            className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
                          >
                            <PackageCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Terima Barang</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleCopyPo(order)}
                          className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:border-blue-600 hover:text-blue-600 dark:border-zinc-800 dark:text-zinc-300 dark:hover:border-blue-400"
                        >
                          {copiedId === order.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                              <span>Tersalin</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Salin PO</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrintPo(order)}
                          className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:border-zinc-800 dark:text-zinc-300 dark:hover:text-zinc-100"
                        >
                          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Cetak</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => handleStartEdit(order)}
                            aria-label={`Edit ${order.poNumber}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 transition-colors hover:border-blue-600 hover:text-blue-600 dark:border-zinc-800 dark:text-zinc-300 dark:hover:border-blue-400"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {(order.status === 'Draft' || order.status === 'Dipesan') && (
                          <button
                            type="button"
                            onClick={() => handleMarkStatus(order.id, 'Dibatalkan')}
                            aria-label={`Batalkan ${order.poNumber}`}
                            title="Batalkan PO"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-amber-50 hover:text-amber-600 dark:hover:bg-amber-950/40 dark:hover:text-amber-400"
                          >
                            <Ban className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteOrder(order.id)}
                          aria-label={`Hapus ${order.poNumber}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Printable PO Slip (visible only when printing) */}
      {printingPo && (
        <div className="hidden print:block p-6 font-mono text-xs text-black">
          <h2 className="text-base font-bold">
            {shopSettings.shopName.toUpperCase()} — PURCHASE ORDER
          </h2>
          {shopSettings.address && <p>{shopSettings.address}</p>}
          {shopSettings.phone && <p>Telp/WA: {shopSettings.phone}</p>}
          <hr className="my-3 border-black" />
          <p>No. PO     : {printingPo.poNumber}</p>
          <p>
            Tanggal    :{' '}
            {new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' }).format(
              new Date(printingPo.createdAt)
            )}
          </p>
          <p>Supplier   : {printingPo.supplierName}</p>
          {printingPo.supplierPhone && <p>No. HP     : {printingPo.supplierPhone}</p>}
          {printingPo.expectedDate && <p>Est. Datang: {printingPo.expectedDate}</p>}
          <p>Status     : {printingPo.status}</p>
          <hr className="my-3 border-black" />
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-black">
                <th className="py-1">Barang</th>
                <th className="py-1 text-right">Qty</th>
                <th className="py-1 text-right">Harga Beli</th>
                <th className="py-1 text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {printingPo.items.map((item) => (
                <tr key={item.id} className="border-b border-dashed border-zinc-400">
                  <td className="py-1">
                    {item.name}
                    {item.sku ? ` [${item.sku}]` : ''}
                  </td>
                  <td className="py-1 text-right">{item.qty}</td>
                  <td className="py-1 text-right">{formatRupiah(item.unitCost)}</td>
                  <td className="py-1 text-right">
                    {formatRupiah(item.qty * item.unitCost)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-3 text-right font-bold">
            Total PO: {formatRupiah(printingPo.totalCost)}
          </div>
          {printingPo.notes && <p className="mt-3">Catatan: {printingPo.notes}</p>}
        </div>
      )}
    </div>
  );
}
