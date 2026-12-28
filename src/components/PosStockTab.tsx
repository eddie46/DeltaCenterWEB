import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Boxes,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Minus,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { getBusinessPreset } from '../lib/businessPresets';
import type { DeviceLayoutMode } from '../lib/deviceLayout';
import type { StockCategory, StockItem, StoreBusinessType } from '../types/pos';

interface PosStockTabProps {
  items: StockItem[];
  businessType?: StoreBusinessType;
  canManage?: boolean;
  deviceLayout?: DeviceLayoutMode;
  onItemsChange: (updater: (prev: StockItem[]) => StockItem[]) => void;
  onOpenPo?: () => void;
}

function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

function generateSku(
  category: StockCategory,
  prefixes: Partial<Record<StockCategory, string>>
): string {
  const prefix = prefixes[category] ?? 'ITM';
  const seq = String(Math.floor(100 + Math.random() * 900));
  return `${prefix}-${seq}`;
}

export function PosStockTab({
  items,
  businessType = 'service',
  canManage = true,
  deviceLayout = 'pc',
  onItemsChange,
  onOpenPo,
}: PosStockTabProps) {
  const isHpLayout = deviceLayout === 'hp';
  const preset = getBusinessPreset(businessType);
  const isSimpleMode = businessType !== 'service';
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'Semua' | 'Menipis' | StockCategory>('Semua');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [hpPane, setHpPane] = useState<'list' | 'form'>('list');

  // Form state (add / edit)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sku, setSku] = useState(() =>
    generateSku(preset.stockDefaultCategory, preset.stockSkuPrefixes)
  );
  const [name, setName] = useState('');
  const [category, setCategory] = useState<StockCategory>(preset.stockDefaultCategory);
  const [buyPrice, setBuyPrice] = useState('');
  const [sellPrice, setSellPrice] = useState('');
  const [quantity, setQuantity] = useState('5');
  const [minStock, setMinStock] = useState('2');
  const [formError, setFormError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  useEffect(() => {
    setCategoryFilter('Semua');
    setEditingId(null);
    setCategory(preset.stockDefaultCategory);
    setSku(generateSku(preset.stockDefaultCategory, preset.stockSkuPrefixes));
  }, [businessType, preset.stockDefaultCategory, preset.stockSkuPrefixes]);

  const resetForm = (nextCategory: StockCategory = preset.stockDefaultCategory) => {
    setEditingId(null);
    setCategory(nextCategory);
    setSku(generateSku(nextCategory, preset.stockSkuPrefixes));
    setName('');
    setBuyPrice('');
    setSellPrice('');
    setQuantity('5');
    setMinStock('2');
    setFormError(null);
  };

  const handleStartEdit = (item: StockItem) => {
    setEditingId(item.id);
    setSku(item.sku);
    setName(item.name);
    setCategory(item.category);
    setBuyPrice(String(item.buyPrice));
    setSellPrice(String(item.sellPrice));
    setQuantity(String(item.quantity));
    setMinStock(String(item.minStock));
    setFormError(null);
    if (isHpLayout) setHpPane('form');
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const parsedSell = Math.max(0, Number(sellPrice.replace(/[^0-9]/g, '')) || 0);
    const parsedBuy = Math.max(0, Number(buyPrice.replace(/[^0-9]/g, '')) || 0);
    const parsedQty = Math.max(0, Number(quantity.replace(/[^0-9]/g, '')) || 0);
    const parsedMin = Math.max(0, Number(minStock.replace(/[^0-9]/g, '')) || 0);

    if (!name.trim() || parsedSell <= 0) {
      setFormError('Isi nama barang dan harga jual yang valid.');
      return;
    }

    setFormError(null);
    const nowIso = new Date().toISOString();

    if (editingId) {
      onItemsChange((prev) =>
        prev.map((item) =>
          item.id === editingId
            ? {
                ...item,
                sku: sku.trim() || item.sku,
                name: name.trim(),
                category,
                buyPrice: parsedBuy,
                sellPrice: parsedSell,
                quantity: parsedQty,
                minStock: parsedMin,
                updatedAt: nowIso,
              }
            : item
        )
      );
      setSavedBanner(`Data stok "${name.trim()}" diperbarui.`);
      resetForm(category);
    } else {
      const newItem: StockItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sku: sku.trim() || generateSku(category, preset.stockSkuPrefixes),
        name: name.trim(),
        category,
        buyPrice: parsedBuy,
        sellPrice: parsedSell,
        quantity: parsedQty,
        minStock: parsedMin,
        updatedAt: nowIso,
      };
      onItemsChange((prev) => [newItem, ...prev]);
      setSavedBanner(`"${newItem.name}" ditambahkan ke stok & katalog kasir.`);
      resetForm(category);
    }

    if (isHpLayout) setHpPane('list');
    setTimeout(() => setSavedBanner(null), 4000);
  };

  const adjustQty = (id: string, delta: number) => {
    onItemsChange((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              quantity: Math.max(0, item.quantity + delta),
              updatedAt: new Date().toISOString(),
            }
          : item
      )
    );
  };

  const handleDelete = (id: string) => {
    if (editingId === id) {
      resetForm();
    }
    onItemsChange((prev) => prev.filter((item) => item.id !== id));
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const matchesCat =
        categoryFilter === 'Semua'
          ? true
          : categoryFilter === 'Menipis'
            ? item.quantity <= item.minStock
            : item.category === categoryFilter;
      const matchesQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [items, searchQuery, categoryFilter]);

  const totalUnits = items.reduce((sum, i) => sum + i.quantity, 0);
  const lowStockCount = items.filter((i) => i.quantity <= i.minStock).length;
  const totalAssetValue = items.reduce(
    (sum, i) => sum + (i.buyPrice > 0 ? i.buyPrice : i.sellPrice) * i.quantity,
    0
  );

  return (
    <div className="space-y-4">
      {isHpLayout && canManage && (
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
            Daftar ({items.length})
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
            {editingId
              ? 'Edit'
              : `+ ${businessType === 'fnb' ? 'Menu' : businessType === 'retail' ? 'Produk' : 'Stok'}`}
          </button>
        </div>
      )}

      <div className={isHpLayout ? 'grid grid-cols-1 gap-4' : 'grid grid-cols-1 gap-8 lg:grid-cols-12'}>
        {/* LEFT: Form Tambah / Edit Stok (Khusus Pemilik Toko) */}
        {canManage && (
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
            <div className="flex items-center justify-between border-b border-zinc-200 pb-3.5 dark:border-zinc-800">
              <div>
                <h2 className={`font-display font-semibold text-zinc-950 dark:text-zinc-50 ${isHpLayout ? 'text-base' : 'text-lg'}`}>
                  {editingId ? preset.stockEditTitle : preset.stockFormTitle}
                </h2>
                {!isHpLayout && (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Item dengan stok tersedia otomatis muncul di katalog Kasir.
                  </p>
                )}
              </div>
              {editingId ? (
                <button
                  type="button"
                  onClick={() => resetForm()}
                  aria-label="Batal edit"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : (
                <Boxes className="h-5 w-5 text-zinc-400" aria-hidden="true" />
              )}
            </div>

          {isSimpleMode ? (
            <>
              <div>
                <label
                  htmlFor="stock-name"
                  className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                >
                  {preset.stockNameLabel} *
                </label>
                <input
                  id="stock-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={preset.stockNamePlaceholder}
                  className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2.5 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                />
              </div>

              <div>
                <label
                  htmlFor="stock-category"
                  className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                >
                  {preset.stockCategoryLabel}
                </label>
                <select
                  id="stock-category"
                  value={category}
                  onChange={(e) => {
                    const next = e.target.value as StockCategory;
                    setCategory(next);
                    if (!editingId) setSku(generateSku(next, preset.stockSkuPrefixes));
                  }}
                  className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-2.5 py-2.5 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                >
                  {preset.stockCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="stock-sell"
                    className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                  >
                    Harga Jual (Rp) *
                  </label>
                  <input
                    id="stock-sell"
                    type="number"
                    min="0"
                    value={sellPrice}
                    onChange={(e) => setSellPrice(e.target.value)}
                    placeholder="0"
                    className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2.5 font-mono text-sm text-zinc-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="stock-qty"
                    className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                  >
                    Jumlah Stok
                  </label>
                  <input
                    id="stock-qty"
                    type="number"
                    min="0"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2.5 font-mono text-sm text-zinc-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowAdvanced((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              >
                {showAdvanced ? (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {showAdvanced
                    ? 'Sembunyikan detail lanjutan'
                    : 'Atur SKU, harga modal & batas stok'}
                </span>
              </button>

              {showAdvanced && (
                <div className="grid grid-cols-1 gap-3 border-t border-zinc-200 pt-3 sm:grid-cols-3 dark:border-zinc-800">
                  <div>
                    <label
                      htmlFor="stock-sku"
                      className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                    >
                      Kode / SKU
                    </label>
                    <input
                      id="stock-sku"
                      type="text"
                      value={sku}
                      onChange={(e) => setSku(e.target.value)}
                      placeholder="Auto"
                      className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="stock-buy"
                      className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                    >
                      Harga Modal
                    </label>
                    <input
                      id="stock-buy"
                      type="number"
                      min="0"
                      value={buyPrice}
                      onChange={(e) => setBuyPrice(e.target.value)}
                      placeholder="0"
                      className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-zinc-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="stock-min"
                      className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                    >
                      Batas Menipis
                    </label>
                    <input
                      id="stock-min"
                      type="number"
                      min="0"
                      value={minStock}
                      onChange={(e) => setMinStock(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-zinc-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                    />
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="stock-sku"
                    className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                  >
                    Kode / SKU
                  </label>
                  <input
                    id="stock-sku"
                    type="text"
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="HP-101"
                    className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="stock-category"
                    className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                  >
                    {preset.stockCategoryLabel}
                  </label>
                  <select
                    id="stock-category"
                    value={category}
                    onChange={(e) => {
                      const next = e.target.value as StockCategory;
                      setCategory(next);
                      if (!editingId) setSku(generateSku(next, preset.stockSkuPrefixes));
                    }}
                    className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-2.5 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                  >
                    {preset.stockCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="stock-name"
                  className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                >
                  {preset.stockNameLabel} *
                </label>
                <input
                  id="stock-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={preset.stockNamePlaceholder}
                  className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="stock-buy"
                    className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                  >
                    Harga Modal (Rp)
                  </label>
                  <input
                    id="stock-buy"
                    type="number"
                    min="0"
                    value={buyPrice}
                    onChange={(e) => setBuyPrice(e.target.value)}
                    placeholder="0"
                    className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-zinc-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="stock-sell"
                    className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                  >
                    Harga Jual (Rp) *
                  </label>
                  <input
                    id="stock-sell"
                    type="number"
                    min="0"
                    value={sellPrice}
                    onChange={(e) => setSellPrice(e.target.value)}
                    placeholder="0"
                    className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-zinc-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="stock-qty"
                    className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                  >
                    Jumlah Stok
                  </label>
                  <input
                    id="stock-qty"
                    type="number"
                    min="0"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-zinc-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="stock-min"
                    className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                  >
                    Batas Stok Menipis
                  </label>
                  <input
                    id="stock-min"
                    type="number"
                    min="0"
                    value={minStock}
                    onChange={(e) => setMinStock(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-zinc-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                  />
                </div>
              </div>
            </>
          )}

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

          <button
            type="submit"
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{editingId ? 'Simpan Perubahan Stok' : 'Simpan ke Daftar Stok'}</span>
          </button>
        </form>
      </div>
      )}

      {/* RIGHT: Summary & Inventory List */}
      <div
        className={`${isHpLayout ? 'space-y-3.5' : 'space-y-5'} ${
          isHpLayout
            ? canManage && hpPane === 'form'
              ? 'hidden'
              : 'block'
            : canManage
              ? 'lg:col-span-7'
              : 'lg:col-span-12'
        }`}
      >
        {isHpLayout && savedBanner && (
          <p className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{savedBanner}</span>
          </p>
        )}

        {/* Quiet Summary Bar */}
        <div
          className={`flex flex-wrap items-center justify-between border-y border-zinc-200 text-xs dark:border-zinc-800 ${
            isHpLayout ? 'gap-2.5 py-2.5' : 'gap-4 py-4'
          }`}
        >
          <div
            className={`grid flex-1 ${
              isHpLayout
                ? canManage
                  ? 'grid-cols-3 gap-2'
                  : 'grid-cols-2 gap-3'
                : canManage
                  ? 'grid-cols-3 gap-4'
                  : 'grid-cols-2 gap-4'
            }`}
          >
            <div>
              <p className={`text-zinc-500 dark:text-zinc-400 ${isHpLayout ? 'text-[11px]' : ''}`}>
                {isSimpleMode ? `Total ${preset.stockTabLabel}` : 'Total Unit'}
              </p>
              <p
                className={`mt-0.5 font-display font-bold text-zinc-950 tabular-nums dark:text-zinc-50 ${
                  isHpLayout ? 'text-lg' : 'mt-1 text-2xl'
                }`}
              >
                {isSimpleMode ? items.length : totalUnits}
              </p>
            </div>
            <div>
              <p className={`text-zinc-500 dark:text-zinc-400 ${isHpLayout ? 'text-[11px]' : ''}`}>
                Menipis
              </p>
              <p
                className={`mt-0.5 font-display font-bold tabular-nums ${
                  isHpLayout ? 'text-lg' : 'mt-1 text-2xl'
                } ${
                  lowStockCount > 0
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {lowStockCount}
              </p>
            </div>
            {canManage && (
              <div>
                <p className={`text-zinc-500 dark:text-zinc-400 ${isHpLayout ? 'text-[11px]' : ''}`}>
                  {isHpLayout ? 'Nilai Stok' : 'Estimasi Nilai Stok'}
                </p>
                <p
                  className={`mt-0.5 truncate font-display font-bold text-zinc-950 tabular-nums dark:text-zinc-50 ${
                    isHpLayout ? 'text-sm' : 'mt-1 text-xl sm:text-2xl'
                  }`}
                >
                  {formatRupiah(totalAssetValue)}
                </p>
              </div>
            )}
          </div>
          {isSimpleMode && canManage && onOpenPo && (
            <button
              type="button"
              onClick={onOpenPo}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-700 transition-colors hover:border-blue-600 hover:text-blue-600 whitespace-nowrap dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-300 dark:hover:border-blue-400"
            >
              <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isHpLayout ? 'PO' : 'Purchase Order (PO)'}</span>
            </button>
          )}
        </div>

        {/* Search & Filter */}
        <div className="space-y-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <label htmlFor="stock-search" className="sr-only">
              Cari nama sparepart atau kode SKU
            </label>
            <input
              id="stock-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Cari nama ${preset.stockItemUnitLabel}, kategori, atau SKU...`}
              className="min-h-10 w-full rounded-xl border border-zinc-200 bg-white pl-10 pr-4 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100"
            />
          </div>

          <div
            role="group"
            aria-label="Filter kategori stok"
            className={`flex items-center gap-1.5 ${
              isHpLayout ? 'flex-nowrap overflow-x-auto pb-1 -mx-1 px-1' : 'flex-wrap'
            }`}
          >
            {(['Semua', 'Menipis', ...preset.stockCategories] as const).map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  aria-pressed={active}
                  className={`min-h-8 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'
                      : 'text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
                  }`}
                >
                  {cat === 'Menipis' ? `Menipis (${lowStockCount})` : cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Stock List */}
        {filteredItems.length === 0 ? (
          <div className="rounded-2xl border border-zinc-200 bg-white px-6 py-14 text-center dark:border-zinc-800 dark:bg-[#111114]">
            <p className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              Tidak ada {preset.stockItemUnitLabel} yang cocok
            </p>
            <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
              Tambahkan {preset.stockItemUnitLabel} baru di sebelah kiri atau ubah kata kunci pencarian.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-[#111114]">
            {filteredItems.map((item) => {
              const isLow = item.quantity <= item.minStock;
              const isOut = item.quantity === 0;

              return (
                <div
                  key={item.id}
                  className={
                    isHpLayout
                      ? 'flex flex-col gap-2.5 p-3'
                      : 'flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between'
                  }
                >
                  <div className="min-w-0 space-y-0.5">
                    {!isHpLayout ? (
                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                        <span className="font-mono font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                          {item.sku}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{item.category}</span>
                        {isLow && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                              <AlertCircle className="h-3 w-3" aria-hidden="true" />
                              <span>{isOut ? 'Habis' : 'Stok Menipis'}</span>
                            </span>
                          </>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-semibold text-zinc-950 dark:text-zinc-50">
                          {item.name}
                        </p>
                        <span className="shrink-0 font-mono text-xs font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                          {formatRupiah(item.sellPrice)}
                        </span>
                      </div>
                    )}

                    {!isHpLayout && (
                      <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                        {item.name}
                      </p>
                    )}

                    {isHpLayout ? (
                      <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                        {item.category}
                        {isLow && (
                          <span className="ml-1.5 font-semibold text-amber-600 dark:text-amber-400">
                            · {isOut ? 'Habis' : 'Menipis'}
                          </span>
                        )}
                      </p>
                    ) : (
                      <p className="font-mono text-xs text-zinc-600 tabular-nums dark:text-zinc-400">
                        Jual{' '}
                        <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {formatRupiah(item.sellPrice)}
                        </strong>
                        {canManage && item.buyPrice > 0 && ` · Modal ${formatRupiah(item.buyPrice)}`}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {canManage ? (
                      <>
                        <div className="inline-flex items-center rounded-lg border border-zinc-200 dark:border-zinc-800">
                          <button
                            type="button"
                            onClick={() => adjustQty(item.id, -1)}
                            disabled={item.quantity === 0}
                            aria-label={`Kurangi stok ${item.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center text-zinc-600 hover:text-zinc-950 disabled:opacity-40 dark:text-zinc-400 dark:hover:text-zinc-100"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span
                            className={`min-w-9 text-center font-mono text-xs font-bold tabular-nums ${
                              isOut
                                ? 'text-red-600 dark:text-red-400'
                                : isLow
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-zinc-950 dark:text-zinc-50'
                            }`}
                          >
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => adjustQty(item.id, 1)}
                            aria-label={`Tambah stok ${item.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleStartEdit(item)}
                          aria-label={`Edit ${item.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 transition-colors hover:border-blue-600 hover:text-blue-600 dark:border-zinc-800 dark:text-zinc-300 dark:hover:border-blue-400"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          aria-label={`Hapus ${item.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : (
                      <span
                        className={`inline-flex min-h-8 items-center rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 font-mono text-xs font-semibold tabular-nums dark:border-zinc-800 dark:bg-[#09090B] ${
                          isOut
                            ? 'text-red-600 dark:text-red-400'
                            : isLow
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-zinc-900 dark:text-zinc-100'
                        }`}
                      >
                        Sisa: {item.quantity} unit
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      </div>
    </div>
  );
}
