import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  Boxes,
  Check,
  CheckCircle2,
  Copy,
  Download,
  History,
  Loader2,
  Minus,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  Settings,
  Trash2,
  Wrench,
} from 'lucide-react';
import { trackEvent } from '../lib/analytics';
import {
  clearAccessToken,
  getRememberMePreference,
  googleSignIn,
  initPosAuth,
  logoutPos,
} from '../lib/googleAuth';
import {
  createPosSpreadsheet,
  readPosDataFromSheet,
  SheetsApiError,
  writePosDataToSheet,
} from '../lib/googleSheets';
import type {
  CartItem,
  DeviceKind,
  IntakeRecord,
  LinkedSpreadsheet,
  PaymentMethod,
  PaymentStatus,
  PosShopSettings,
  SavedTransaction,
  StockItem,
} from '../types/pos';
import { PosAuthGate } from './PosAuthGate';
import { PosBerandaView, type PosSection } from './PosBerandaView';
import { PosIntakeTab } from './PosIntakeTab';
import { PosSettingsTab } from './PosSettingsTab';
import { PosStockTab } from './PosStockTab';

type ServiceCategory =
  | 'Semua'
  | 'Servis HP'
  | 'Servis Laptop'
  | 'Elektronik & Lainnya'
  | 'Sparepart';

type HistoryPeriod = 'semua' | 'hari-ini' | '7-hari' | 'bulan-ini';

interface CatalogService {
  id: string;
  stockItemId?: string;
  stockQty?: number;
  name: string;
  category: Exclude<ServiceCategory, 'Semua'>;
  price: number;
}

const STORAGE_TX_KEY = 'delta_pos_transactions_v1';
const STORAGE_INTAKE_KEY = 'delta_pos_intake_v1';
const STORAGE_STOCK_KEY = 'delta_pos_stock_v1';
const STORAGE_SETTINGS_KEY = 'delta_pos_settings_v1';

const DEFAULT_SHOP_SETTINGS: PosShopSettings = {
  shopName: 'Delta Center',
  tagline: 'Servis HP, Laptop & Elektronik',
  phone: '',
  address: '',
  defaultWarranty: '30 Hari',
  receiptFooter: 'Terima kasih telah mempercayakan servis di Delta Center.',
};

const DEFAULT_STOCK_ITEMS: StockItem[] = [
  {
    id: 'stk-tg',
    sku: 'AKS-101',
    name: 'Tempered Glass / Hydrogel Premium',
    category: 'Aksesoris',
    buyPrice: 12000,
    sellPrice: 35000,
    quantity: 12,
    minStock: 3,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'stk-cable',
    sku: 'AKS-102',
    name: 'Kabel Data Fast Charging Type-C',
    category: 'Aksesoris',
    buyPrice: 20000,
    sellPrice: 45000,
    quantity: 8,
    minStock: 3,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'stk-paste',
    sku: 'LT-101',
    name: 'Thermal Paste High-Conductivity',
    category: 'Sparepart Laptop',
    buyPrice: 35000,
    sellPrice: 65000,
    quantity: 6,
    minStock: 2,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'stk-ssd',
    sku: 'LT-102',
    name: 'SSD NVMe 256GB (OEM)',
    category: 'Sparepart Laptop',
    buyPrice: 275000,
    sellPrice: 385000,
    quantity: 4,
    minStock: 2,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'stk-bat-hp',
    sku: 'HP-101',
    name: 'Baterai HP Universal / OEM',
    category: 'Sparepart HP',
    buyPrice: 95000,
    sellPrice: 185000,
    quantity: 5,
    minStock: 2,
    updatedAt: new Date().toISOString(),
  },
];

function getSheetStorageKey(email: string | null | undefined): string {
  return `delta_pos_linked_sheet_${(email || 'default').toLowerCase()}`;
}

function loadLinkedSheet(email: string | null | undefined): LinkedSpreadsheet | null {
  try {
    const raw = localStorage.getItem(getSheetStorageKey(email));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LinkedSpreadsheet;
    return parsed?.id ? parsed : null;
  } catch {
    return null;
  }
}

function saveLinkedSheet(
  email: string | null | undefined,
  sheet: LinkedSpreadsheet | null
): void {
  try {
    const key = getSheetStorageKey(email);
    if (!sheet) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(sheet));
    }
  } catch {
    // Abaikan jika storage dibatasi
  }
}

function loadIntakeRecords(): IntakeRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_INTAKE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as IntakeRecord[]) : [];
  } catch {
    return [];
  }
}

function loadStockItems(): StockItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_STOCK_KEY);
    if (!raw) return DEFAULT_STOCK_ITEMS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StockItem[]) : DEFAULT_STOCK_ITEMS;
  } catch {
    return DEFAULT_STOCK_ITEMS;
  }
}

function loadShopSettings(): PosShopSettings {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (!raw) return DEFAULT_SHOP_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PosShopSettings>;
    return { ...DEFAULT_SHOP_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_SHOP_SETTINGS;
  }
}

const SERVICE_CATEGORIES: ServiceCategory[] = [
  'Semua',
  'Servis HP',
  'Servis Laptop',
  'Elektronik & Lainnya',
  'Sparepart',
];

const WARRANTY_OPTIONS = ['Tanpa Garansi', '7 Hari', '30 Hari', '90 Hari'] as const;

const TECHNICIAN_CATALOG: CatalogService[] = [
  // Servis HP
  { id: 'hp-lcd', name: 'Ganti LCD / Touchscreen HP', category: 'Servis HP', price: 350000 },
  { id: 'hp-bat', name: 'Ganti Baterai HP + Kalibrasi', category: 'Servis HP', price: 185000 },
  { id: 'hp-ic', name: 'Servis Konektor / IC Charging HP', category: 'Servis HP', price: 150000 },
  { id: 'hp-sw', name: 'Flash ROM / Perbaikan Software HP', category: 'Servis HP', price: 100000 },
  { id: 'hp-water', name: 'Bongkar & Pembersihan Korosi Air', category: 'Servis HP', price: 125000 },
  // Servis Laptop
  { id: 'lt-os', name: 'Install Ulang OS, Driver & Aplikasi', category: 'Servis Laptop', price: 120000 },
  { id: 'lt-clean', name: 'Deep Cleaning Kipas & Ganti Thermal Paste', category: 'Servis Laptop', price: 150000 },
  { id: 'lt-ssd', name: 'Upgrade SSD / RAM + Migrasi Data', category: 'Servis Laptop', price: 175000 },
  { id: 'lt-kbd', name: 'Ganti Keyboard / Engsel Laptop', category: 'Servis Laptop', price: 275000 },
  { id: 'lt-mb', name: 'Servis Motherboard / IC Power Laptop', category: 'Servis Laptop', price: 450000 },
  // Elektronik & Lainnya
  { id: 'el-diag', name: 'Jasa Cek & Analisa Kerusakan', category: 'Elektronik & Lainnya', price: 50000 },
  { id: 'el-esp', name: 'Flash Firmware & Program ESP32', category: 'Elektronik & Lainnya', price: 75000 },
  { id: 'el-psu', name: 'Perbaikan Adaptor / Power Supply', category: 'Elektronik & Lainnya', price: 110000 },
];

function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

function generateInvoiceNumber(): string {
  const now = new Date();
  const y = now.getFullYear().toString().slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const seq = String(Math.floor(100 + Math.random() * 900));
  return `DC-${y}${m}${d}-${seq}`;
}

function loadTransactions(): SavedTransaction[] {
  try {
    const raw = localStorage.getItem(STORAGE_TX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedTransaction[]) : [];
  } catch {
    return [];
  }
}

interface PosTechnicianViewProps {
  onBackHome: () => void;
}

export function PosTechnicianView({ onBackHome }: PosTechnicianViewProps) {
  // Google Auth & Google Sheets state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [linkedSheet, setLinkedSheet] = useState<LinkedSpreadsheet | null>(null);
  const [hasUnsyncedChanges, setHasUnsyncedChanges] = useState(false);
  const [isSheetBusy, setIsSheetBusy] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState<PosSection>('beranda');
  const [shopSettings, setShopSettings] = useState<PosShopSettings>(loadShopSettings);

  // Catalog filter
  const [selectedCategory, setSelectedCategory] = useState<ServiceCategory>('Semua');
  const [catalogSearch, setCatalogSearch] = useState('');

  // History / Rekap filter
  const [historyPeriod, setHistoryPeriod] = useState<HistoryPeriod>('semua');
  const [historySearch, setHistorySearch] = useState('');

  // Custom item form
  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [customCategory, setCustomCategory] =
    useState<Exclude<ServiceCategory, 'Semua'>>('Servis HP');

  // Active order / ticket state
  const [invoiceNo, setInvoiceNo] = useState<string>(generateInvoiceNumber);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deviceKind, setDeviceKind] = useState<DeviceKind>('HP');
  const [deviceDetail, setDeviceDetail] = useState('');
  const [warranty, setWarranty] = useState<string>(() => loadShopSettings().defaultWarranty);
  const [cart, setCart] = useState<CartItem[]>([
    {
      id: 'init-diag',
      name: 'Jasa Cek & Analisa Kerusakan',
      category: 'Elektronik & Lainnya',
      price: 50000,
      qty: 1,
    },
  ]);

  // Payment state
  const [discountInput, setDiscountInput] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Tunai');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('Lunas');
  const [paidInput, setPaidInput] = useState('50000');

  // Intake, Stock, History & feedback
  const [intakeRecords, setIntakeRecords] = useState<IntakeRecord[]>(loadIntakeRecords);
  const [stockItems, setStockItems] = useState<StockItem[]>(loadStockItems);
  const [transactions, setTransactions] = useState<SavedTransaction[]>(loadTransactions);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = initPosAuth((nextUser, token) => {
      setUser(nextUser);
      setAccessToken(token);
      setLinkedSheet(nextUser ? loadLinkedSheet(nextUser.email) : null);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_TX_KEY, JSON.stringify(transactions));
    } catch {
      // Abaikan jika storage dibatasi
    }
  }, [transactions]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_INTAKE_KEY, JSON.stringify(intakeRecords));
    } catch {
      // Abaikan jika storage dibatasi
    }
  }, [intakeRecords]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_STOCK_KEY, JSON.stringify(stockItems));
    } catch {
      // Abaikan jika storage dibatasi
    }
  }, [stockItems]);

  const handleSaveShopSettings = (next: PosShopSettings) => {
    setShopSettings(next);
    setWarranty(next.defaultWarranty);
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // Abaikan jika storage dibatasi
    }
  };

  const handleExportBackupJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      shopSettings,
      intakeRecords,
      stockItems,
      transactions,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `delta-pos-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const showSyncNotice = (msg: string) => {
    setSyncNotice(msg);
    setTimeout(() => setSyncNotice(null), 5000);
  };

  const handleSheetsError = (err: unknown) => {
    if (err instanceof SheetsApiError && (err.status === 401 || err.needsReconsent)) {
      clearAccessToken();
      setAccessToken(null);
    }
    setSyncError(
      err instanceof Error ? err.message : 'Terjadi kendala saat mengakses Google Sheets.'
    );
  };

  const handleSignedIn = (
    signedInUser: User,
    token: string | null,
    method: 'google' | 'email-login' | 'email-signup' = 'google'
  ) => {
    setUser(signedInUser);
    setAccessToken(token);
    setLinkedSheet(loadLinkedSheet(signedInUser.email));
    setSyncError(null);
    const eventLabel =
      method === 'email-signup'
        ? 'POS Daftar Email'
        : method === 'email-login'
          ? 'POS Login Email'
          : 'POS Login Google';
    trackEvent('outbound_click', eventLabel);
  };

  const handleReconnectSheets = async () => {
    setIsSheetBusy(true);
    setSyncError(null);
    try {
      const result = await googleSignIn(getRememberMePreference(), true);
      setUser(result.user);
      setAccessToken(result.accessToken);
      setLinkedSheet(loadLinkedSheet(result.user.email));
      showSyncNotice('Koneksi Google Sheets aktif kembali.');
    } catch (err: unknown) {
      handleSheetsError(err);
    } finally {
      setIsSheetBusy(false);
    }
  };

  const handleCreateSpreadsheet = async (title: string) => {
    if (!accessToken || !user) return;
    setIsSheetBusy(true);
    setSyncError(null);
    try {
      let info = await createPosSpreadsheet(accessToken, title);
      if (intakeRecords.length > 0 || transactions.length > 0 || stockItems.length > 0) {
        info = await writePosDataToSheet(
          accessToken,
          info.id,
          intakeRecords,
          transactions,
          stockItems
        );
      }
      setLinkedSheet(info);
      saveLinkedSheet(user.email, info);
      setHasUnsyncedChanges(false);
      showSyncNotice(`Spreadsheet "${info.title}" berhasil dibuat & disinkronkan.`);
      trackEvent('outbound_click', 'POS Buat Google Sheet');
    } catch (err: unknown) {
      handleSheetsError(err);
    } finally {
      setIsSheetBusy(false);
    }
  };

  const handleConnectExistingSpreadsheet = async (spreadsheetId: string) => {
    if (!accessToken || !user) return;
    setIsSheetBusy(true);
    setSyncError(null);
    try {
      const result = await readPosDataFromSheet(accessToken, spreadsheetId);
      setLinkedSheet(result.info);
      saveLinkedSheet(user.email, result.info);
      const hasRemoteData =
        result.intakes.length > 0 ||
        result.transactions.length > 0 ||
        (result.stocks !== null && result.stocks.length > 0);
      if (hasRemoteData) {
        setIntakeRecords(result.intakes);
        setTransactions(result.transactions);
        if (result.stocks !== null) {
          setStockItems(result.stocks);
        }
        setHasUnsyncedChanges(false);
        showSyncNotice(
          `Terhubung ke "${result.info.title}" (${result.intakes.length} service, ${result.stocks?.length ?? stockItems.length} stok, ${result.transactions.length} transaksi).`
        );
      } else {
        setHasUnsyncedChanges(
          intakeRecords.length > 0 || transactions.length > 0 || stockItems.length > 0
        );
        showSyncNotice(
          `Terhubung ke "${result.info.title}". Klik "Simpan ke Sheets" untuk menulis data POS.`
        );
      }
    } catch (err: unknown) {
      handleSheetsError(err);
    } finally {
      setIsSheetBusy(false);
    }
  };

  const handlePullFromSheets = async () => {
    if (!accessToken || !user || !linkedSheet) return;
    setIsSheetBusy(true);
    setSyncError(null);
    try {
      const result = await readPosDataFromSheet(accessToken, linkedSheet.id);
      setLinkedSheet(result.info);
      saveLinkedSheet(user.email, result.info);
      setIntakeRecords(result.intakes);
      setTransactions(result.transactions);
      if (result.stocks !== null) {
        setStockItems(result.stocks);
      }
      setHasUnsyncedChanges(false);
      showSyncNotice(
        `Dimuat dari Sheets: ${result.intakes.length} service, ${result.stocks?.length ?? stockItems.length} stok, ${result.transactions.length} transaksi.`
      );
    } catch (err: unknown) {
      handleSheetsError(err);
    } finally {
      setIsSheetBusy(false);
    }
  };

  const handlePushToSheets = async () => {
    if (!accessToken || !user || !linkedSheet) return;
    setIsSheetBusy(true);
    setSyncError(null);
    try {
      const updatedInfo = await writePosDataToSheet(
        accessToken,
        linkedSheet.id,
        intakeRecords,
        transactions,
        stockItems
      );
      setLinkedSheet(updatedInfo);
      saveLinkedSheet(user.email, updatedInfo);
      setHasUnsyncedChanges(false);
      showSyncNotice(
        `Tersimpan ke "${updatedInfo.title}" (${intakeRecords.length} service, ${stockItems.length} stok, ${transactions.length} transaksi).`
      );
    } catch (err: unknown) {
      handleSheetsError(err);
    } finally {
      setIsSheetBusy(false);
    }
  };

  const handleUnlinkSheet = () => {
    if (user) {
      saveLinkedSheet(user.email, null);
    }
    setLinkedSheet(null);
    setSyncError(null);
    setSyncNotice(null);
  };

  const handleLogout = async () => {
    await logoutPos();
    setUser(null);
    setAccessToken(null);
    setLinkedSheet(null);
    setSyncError(null);
    setSyncNotice(null);
    setActiveSection('beranda');
  };

  const handleIntakeRecordsChange = (
    updater: (prev: IntakeRecord[]) => IntakeRecord[]
  ) => {
    setIntakeRecords(updater);
    if (linkedSheet) {
      setHasUnsyncedChanges(true);
    }
  };

  const handleStockItemsChange = (
    updater: (prev: StockItem[]) => StockItem[]
  ) => {
    setStockItems(updater);
    if (linkedSheet) {
      setHasUnsyncedChanges(true);
    }
  };

  const combinedCatalog = useMemo<CatalogService[]>(() => {
    const stockCatalog: CatalogService[] = stockItems.map((item) => ({
      id: `stock-${item.id}`,
      stockItemId: item.id,
      stockQty: item.quantity,
      name: item.name,
      category: 'Sparepart',
      price: item.sellPrice,
    }));
    return [...TECHNICIAN_CATALOG, ...stockCatalog];
  }, [stockItems]);

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return combinedCatalog.filter((item) => {
      const matchesCat =
        selectedCategory === 'Semua' || item.category === selectedCategory;
      const matchesQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [combinedCatalog, selectedCategory, catalogSearch]);

  const subtotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const discount = Math.min(
    subtotal,
    Math.max(0, Number(discountInput.replace(/[^0-9]/g, '')) || 0)
  );
  const total = Math.max(0, subtotal - discount);
  const paidNum = Math.max(0, Number(paidInput.replace(/[^0-9]/g, '')) || 0);
  const changeAmount = Math.max(0, paidNum - total);
  const remainingBalance = Math.max(0, total - paidNum);

  const addItemToCart = (
    name: string,
    category: string,
    price: number,
    stockItemId?: string
  ) => {
    setCart((prev) => {
      const existing = prev.find(
        (x) =>
          (stockItemId ? x.stockItemId === stockItemId : x.name === name) &&
          x.price === price
      );
      if (existing) {
        return prev.map((x) =>
          x.id === existing.id ? { ...x, qty: x.qty + 1 } : x
        );
      }
      return [
        ...prev,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          stockItemId,
          name,
          category,
          price,
          qty: 1,
        },
      ];
    });
  };

  const updateItemQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.id === id ? { ...item, qty: item.qty + delta } : item
        )
        .filter((item) => item.qty > 0)
    );
  };

  const handleAddCustomItem = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const parsedPrice = Number(customPrice.replace(/[^0-9]/g, ''));
    if (!customName.trim() || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      return;
    }
    addItemToCart(customName.trim(), customCategory, parsedPrice);
    setCustomName('');
    setCustomPrice('');
  };

  const resetActiveOrder = () => {
    setInvoiceNo(generateInvoiceNumber());
    setCustomerName('');
    setCustomerPhone('');
    setDeviceDetail('');
    setCart([]);
    setDiscountInput('0');
    setPaidInput('0');
    setPaymentStatus('Lunas');
    setSavedNotice(null);
  };

  const handleSendToCashier = (record: IntakeRecord) => {
    setInvoiceNo(record.ticketNo.replace('DC-IN-', 'DC-'));
    setCustomerName(record.customerName);
    setCustomerPhone(record.customerPhone);
    setDeviceKind(record.deviceKind);
    setDeviceDetail(`${record.deviceModel} · ${record.complaint}`);
    setCart([
      {
        id: `intake-${record.id}`,
        name: `Servis ${record.deviceKind}: ${record.deviceModel}`,
        category:
          record.deviceKind === 'HP'
            ? 'Servis HP'
            : record.deviceKind === 'Laptop'
              ? 'Servis Laptop'
              : 'Elektronik & Lainnya',
        price: record.estimatedCost > 0 ? record.estimatedCost : 50000,
        qty: 1,
      },
    ]);
    setDiscountInput('0');
    setPaidInput(String(record.deposit > 0 ? record.deposit : record.estimatedCost || 50000));
    setPaymentStatus(
      record.deposit > 0 && record.deposit < record.estimatedCost ? 'DP' : 'Lunas'
    );
    setActiveSection('kasir');
    setSavedNotice(`Data unit ${record.ticketNo} dimuat ke kasir.`);
    setTimeout(() => setSavedNotice(null), 4000);
  };

  const buildReceiptText = (tx: {
    invoiceNo: string;
    createdAt?: string;
    customerName: string;
    deviceKind: DeviceKind;
    deviceDetail: string;
    warranty: string;
    paymentMethod: PaymentMethod;
    paymentStatus: PaymentStatus;
    items: CartItem[];
    subtotal: number;
    discount: number;
    total: number;
    paidAmount: number;
    remainingBalance: number;
  }) => {
    const dateStr = new Intl.DateTimeFormat('id-ID', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(tx.createdAt ? new Date(tx.createdAt) : new Date());

    const lines = [
      `${shopSettings.shopName.toUpperCase()} — NOTA SERVIS & KASIR`,
      ...(shopSettings.address ? [shopSettings.address] : []),
      ...(shopSettings.phone ? [`WA/Telp  : ${shopSettings.phone}`] : []),
      `No. Nota : ${tx.invoiceNo}`,
      `Tanggal  : ${dateStr}`,
      `Pelanggan: ${tx.customerName.trim() || 'Umum'}`,
      `Perangkat: ${tx.deviceKind}${tx.deviceDetail.trim() ? ` — ${tx.deviceDetail.trim()}` : ''}`,
      `Garansi  : ${tx.warranty}`,
      '------------------------------------',
      ...tx.items.map(
        (item) => `${item.name} (${item.qty}x) : ${formatRupiah(item.price * item.qty)}`
      ),
      '------------------------------------',
      `Subtotal : ${formatRupiah(tx.subtotal)}`,
      ...(tx.discount > 0 ? [`Diskon   : -${formatRupiah(tx.discount)}`] : []),
      `TOTAL    : ${formatRupiah(tx.total)}`,
      `Bayar (${tx.paymentMethod}) : ${formatRupiah(tx.paidAmount)}`,
      tx.remainingBalance > 0
        ? `Status   : DP · Sisa Tagihan ${formatRupiah(tx.remainingBalance)}`
        : `Status   : LUNAS · Kembalian ${formatRupiah(Math.max(0, tx.paidAmount - tx.total))}`,
      '------------------------------------',
      shopSettings.receiptFooter,
    ];
    return lines.join('\n');
  };

  const handleSaveTransaction = () => {
    if (cart.length === 0) return;
    const effectiveStatus: PaymentStatus =
      remainingBalance > 0 ? 'DP' : paymentStatus;

    const record: SavedTransaction = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      invoiceNo,
      createdAt: new Date().toISOString(),
      customerName: customerName.trim() || 'Pelanggan Umum',
      customerPhone: customerPhone.trim(),
      deviceKind,
      deviceDetail: deviceDetail.trim() || '-',
      warranty,
      paymentMethod,
      paymentStatus: effectiveStatus,
      items: cart,
      subtotal,
      discount,
      total,
      paidAmount: paidNum,
      remainingBalance: effectiveStatus === 'DP' ? remainingBalance : 0,
    };

    // Deduct sold spareparts from Stock automatically
    const soldStockMap = new Map<string, number>();
    for (const item of cart) {
      if (item.stockItemId) {
        soldStockMap.set(
          item.stockItemId,
          (soldStockMap.get(item.stockItemId) ?? 0) + item.qty
        );
      }
    }
    if (soldStockMap.size > 0) {
      setStockItems((prev) =>
        prev.map((stock) => {
          const sold = soldStockMap.get(stock.id);
          if (!sold) return stock;
          return {
            ...stock,
            quantity: Math.max(0, stock.quantity - sold),
            updatedAt: new Date().toISOString(),
          };
        })
      );
    }

    setTransactions((prev) => [record, ...prev]);
    if (linkedSheet) setHasUnsyncedChanges(true);
    setSavedNotice(`Nota ${record.invoiceNo} berhasil disimpan ke riwayat.`);
    trackEvent('outbound_click', `POS Simpan Nota ${record.invoiceNo}`);
    setInvoiceNo(generateInvoiceNumber());
    setTimeout(() => setSavedNotice(null), 4000);
  };

  const handleMarkSettled = (txId: string) => {
    setTransactions((prev) =>
      prev.map((tx) =>
        tx.id === txId
          ? {
              ...tx,
              paymentStatus: 'Lunas',
              paidAmount: tx.total,
              remainingBalance: 0,
            }
          : tx
      )
    );
    if (linkedSheet) setHasUnsyncedChanges(true);
  };

  const handleDeleteTx = (txId: string) => {
    setTransactions((prev) => prev.filter((tx) => tx.id !== txId));
    if (linkedSheet) setHasUnsyncedChanges(true);
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Abaikan
    }
  };

  const handleExportCsv = () => {
    if (transactions.length === 0) return;
    const header = [
      'No Nota',
      'Tanggal',
      'Pelanggan',
      'Perangkat',
      'Detail',
      'Metode',
      'Status',
      'Total',
      'Dibayar',
      'Sisa',
    ];
    const rows = transactions.map((tx) => [
      tx.invoiceNo,
      new Date(tx.createdAt).toISOString(),
      `"${tx.customerName.replace(/"/g, '""')}"`,
      tx.deviceKind,
      `"${tx.deviceDetail.replace(/"/g, '""')}"`,
      tx.paymentMethod,
      tx.paymentStatus,
      tx.total,
      tx.paidAmount,
      tx.remainingBalance,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `delta-center-pos-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Summary stats for Beranda POS & History/Rekap
  const activeServiceCount = intakeRecords.filter(
    (r) => r.status !== 'Sudah Diambil'
  ).length;
  const readyServiceCount = intakeRecords.filter((r) => r.status === 'Selesai').length;
  const lowStockCount = stockItems.filter((i) => i.quantity <= i.minStock).length;

  const todayRevenue = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    return transactions
      .filter((tx) => new Date(tx.createdAt).getTime() >= startOfToday.getTime())
      .reduce((sum, tx) => sum + Math.min(tx.paidAmount, tx.total), 0);
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = startOfToday - 6 * 24 * 60 * 60 * 1000;
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const q = historySearch.trim().toLowerCase();

    return transactions.filter((tx) => {
      const ts = new Date(tx.createdAt).getTime();
      const matchesPeriod =
        historyPeriod === 'semua'
          ? true
          : historyPeriod === 'hari-ini'
            ? ts >= startOfToday
            : historyPeriod === '7-hari'
              ? ts >= sevenDaysAgo
              : ts >= startOfMonth;
      const matchesQuery =
        !q ||
        tx.invoiceNo.toLowerCase().includes(q) ||
        tx.customerName.toLowerCase().includes(q) ||
        tx.deviceDetail.toLowerCase().includes(q);
      return matchesPeriod && matchesQuery;
    });
  }, [transactions, historyPeriod, historySearch]);

  const filteredRevenue = filteredTransactions.reduce(
    (sum, tx) => sum + Math.min(tx.paidAmount, tx.total),
    0
  );
  const filteredReceivable = filteredTransactions.reduce(
    (sum, tx) => sum + tx.remainingBalance,
    0
  );
  const totalReceivable = transactions.reduce((sum, tx) => sum + tx.remainingBalance, 0);

  const methodBreakdown = useMemo(() => {
    const totals: Record<PaymentMethod, number> = { Tunai: 0, QRIS: 0, Transfer: 0 };
    for (const tx of filteredTransactions) {
      totals[tx.paymentMethod] += Math.min(tx.paidAmount, tx.total);
    }
    return totals;
  }, [filteredTransactions]);

  if (!authReady) {
    return (
      <div className="mx-auto mt-16 flex max-w-md flex-col items-center justify-center rounded-2xl border border-zinc-200 bg-white px-6 py-12 text-center dark:border-zinc-800 dark:bg-[#111114]">
        <Loader2
          className="h-6 w-6 animate-spin text-blue-600 dark:text-blue-400"
          aria-hidden="true"
        />
        <p className="mt-3 text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Memeriksa sesi login Google...
        </p>
      </div>
    );
  }

  if (!user) {
    return <PosAuthGate onSignedIn={handleSignedIn} onBackHome={onBackHome} />;
  }

  if (activeSection === 'beranda') {
    return (
      <PosBerandaView
        user={user}
        shopSettings={shopSettings}
        linkedSheet={linkedSheet}
        hasUnsyncedChanges={hasUnsyncedChanges}
        activeServiceCount={activeServiceCount}
        readyServiceCount={readyServiceCount}
        stockCount={stockItems.length}
        lowStockCount={lowStockCount}
        txCount={transactions.length}
        todayRevenue={todayRevenue}
        totalReceivable={totalReceivable}
        onBackHome={onBackHome}
        onSelectSection={setActiveSection}
        onLogout={handleLogout}
      />
    );
  }

  const sectionMeta: Record<
    Exclude<PosSection, 'beranda'>,
    { title: string; subtitle: string }
  > = {
    service: {
      title: 'Service & Penerimaan Barang',
      subtitle: 'Catat unit masuk HP, Laptop & elektronik, pantau progres, lalu proses ke kasir.',
    },
    kasir: {
      title: 'Kasir Aktif',
      subtitle: 'Buat nota servis & sparepart, atur diskon atau DP, lalu cetak atau salin nota.',
    },
    stok: {
      title: 'Stok Sparepart & Barang',
      subtitle: 'Kelola persediaan sparepart HP, Laptop, dan aksesoris yang terhubung ke Kasir.',
    },
    riwayat: {
      title: 'History & Rekap',
      subtitle: 'Pantau riwayat nota, rekap omzet per periode, pelunasan DP, dan ekspor CSV.',
    },
    pengaturan: {
      title: 'Pengaturan POS',
      subtitle: 'Atur profil toko, format nota, akun Google, dan sinkronisasi Google Sheets.',
    },
  };

  const navItems: Array<{
    id: Exclude<PosSection, 'beranda'>;
    label: string;
    icon: typeof Wrench;
  }> = [
    { id: 'service', label: 'Service', icon: Wrench },
    { id: 'kasir', label: 'Kasir', icon: Receipt },
    { id: 'stok', label: 'Stok', icon: Boxes },
    { id: 'riwayat', label: 'History / Rekap', icon: History },
    { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
  ];

  return (
    <div className="space-y-6">
      {/* Single Unified Navigation Row: Breadcrumb on Left + POS Menus on Right */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-3.5 dark:border-zinc-800">
        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setActiveSection('beranda')}
            className="inline-flex min-h-8 items-center gap-1.5 font-semibold text-zinc-700 transition-colors hover:text-blue-600 dark:text-zinc-300 dark:hover:text-blue-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Beranda POS</span>
          </button>
          <span className="text-zinc-400 dark:text-zinc-600" aria-hidden="true">
            /
          </span>
          <span className="font-medium text-zinc-500 dark:text-zinc-400">
            {navItems.find((n) => n.id === activeSection)?.label}
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Menu POS"
          className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-zinc-200/75 p-1 dark:bg-zinc-900"
        >
          {navItems.map((tab) => {
            const Icon = tab.icon;
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveSection(tab.id)}
                className={`inline-flex min-h-8 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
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

      {/* Compact Section Heading */}
      <div className="no-print">
        <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          {sectionMeta[activeSection].title}
        </h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          {sectionMeta[activeSection].subtitle}
        </p>
      </div>

      {activeSection === 'service' ? (
        <PosIntakeTab
          records={intakeRecords}
          onRecordsChange={handleIntakeRecordsChange}
          onSendToCashier={handleSendToCashier}
        />
      ) : activeSection === 'stok' ? (
        <PosStockTab
          items={stockItems}
          onItemsChange={handleStockItemsChange}
        />
      ) : activeSection === 'pengaturan' ? (
        <PosSettingsTab
          user={user}
          hasAccessToken={Boolean(accessToken)}
          linkedSheet={linkedSheet}
          hasUnsyncedChanges={hasUnsyncedChanges}
          intakeCount={intakeRecords.length}
          stockCount={stockItems.length}
          txCount={transactions.length}
          isBusy={isSheetBusy}
          syncNotice={syncNotice}
          syncError={syncError}
          shopSettings={shopSettings}
          onSaveShopSettings={handleSaveShopSettings}
          onExportBackupJson={handleExportBackupJson}
          onReconnectSheets={handleReconnectSheets}
          onCreateSpreadsheet={handleCreateSpreadsheet}
          onConnectExistingSpreadsheet={handleConnectExistingSpreadsheet}
          onPullFromSheets={handlePullFromSheets}
          onPushToSheets={handlePushToSheets}
          onUnlinkSheet={handleUnlinkSheet}
          onLogout={handleLogout}
        />
      ) : activeSection === 'kasir' ? (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* LEFT COLUMN: Service & Sparepart Catalog + Custom Item */}
          <div className="no-print space-y-6 lg:col-span-7">
            {/* Search & Category Filter */}
            <div className="space-y-3">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                  aria-hidden="true"
                />
                <label htmlFor="pos-catalog-search" className="sr-only">
                  Cari layanan servis atau sparepart
                </label>
                <input
                  id="pos-catalog-search"
                  type="search"
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder="Cari servis HP, laptop, sparepart..."
                  className="min-h-11 w-full rounded-xl border border-zinc-200 bg-white pl-10 pr-4 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100 dark:placeholder:text-zinc-500"
                />
              </div>

              <div
                role="group"
                aria-label="Filter kategori layanan"
                className="flex flex-wrap items-center gap-1.5"
              >
                {SERVICE_CATEGORIES.map((category) => {
                  const active = selectedCategory === category;
                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() => setSelectedCategory(category)}
                      aria-pressed={active}
                      className={`min-h-9 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'
                          : 'text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
                      }`}
                    >
                      {category}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Catalog Grid */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {filteredCatalog.map((service) => {
                const isOutOfStock =
                  typeof service.stockQty === 'number' && service.stockQty <= 0;
                return (
                  <button
                    key={service.id}
                    type="button"
                    disabled={isOutOfStock}
                    onClick={() =>
                      addItemToCart(
                        service.name,
                        service.category,
                        service.price,
                        service.stockItemId
                      )
                    }
                    className="group flex min-h-20 flex-col justify-between rounded-xl border border-zinc-200 bg-white p-4 text-left transition-colors hover:border-blue-600 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-blue-600 dark:border-zinc-800 dark:bg-[#111114] dark:hover:border-blue-400"
                  >
                    <div>
                      <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        {service.category}
                        {typeof service.stockQty === 'number' &&
                          ` · Stok ${service.stockQty}`}
                      </p>
                      <p className="mt-1 text-sm font-semibold text-zinc-900 transition-colors group-hover:text-blue-600 dark:text-zinc-100 dark:group-hover:text-blue-400">
                        {service.name}
                      </p>
                    </div>
                    <p className="mt-2.5 font-mono text-xs font-medium text-zinc-700 tabular-nums dark:text-zinc-300">
                      {formatRupiah(service.price)}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Custom Service / Sparepart Form */}
            <div className="border-t border-zinc-200 pt-6 dark:border-zinc-800">
              <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Tambah Jasa / Sparepart Kustom
              </p>
              <form
                onSubmit={handleAddCustomItem}
                className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-12"
              >
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Contoh: Ganti LCD MacBook Air M1"
                  className="min-h-10 rounded-lg border border-zinc-200 bg-white px-3 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none sm:col-span-5 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100"
                />
                <select
                  aria-label="Kategori item kustom"
                  value={customCategory}
                  onChange={(e) =>
                    setCustomCategory(e.target.value as Exclude<ServiceCategory, 'Semua'>)
                  }
                  className="min-h-10 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none sm:col-span-3 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100"
                >
                  <option value="Servis HP">Servis HP</option>
                  <option value="Servis Laptop">Servis Laptop</option>
                  <option value="Elektronik & Lainnya">Elektronik & Lainnya</option>
                  <option value="Sparepart">Sparepart</option>
                </select>
                <input
                  type="number"
                  min="0"
                  value={customPrice}
                  onChange={(e) => setCustomPrice(e.target.value)}
                  placeholder="Harga (Rp)"
                  className="min-h-10 rounded-lg border border-zinc-200 bg-white px-3 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none sm:col-span-2 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg bg-zinc-900 px-3 text-xs font-semibold text-white transition-colors hover:bg-blue-600 sm:col-span-2 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-blue-400"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Tambah</span>
                </button>
              </form>
            </div>
          </div>

          {/* RIGHT COLUMN: Customer / Device Info + Active Cart & Checkout */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#111114]">
              {/* Invoice Header */}
              <div className="flex items-center justify-between border-b border-zinc-200 pb-4 dark:border-zinc-800">
                <div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">Nota Transaksi</p>
                  <p className="font-mono text-sm font-semibold text-zinc-950 tabular-nums dark:text-zinc-50">
                    {invoiceNo}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetActiveOrder}
                  className="no-print inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 transition-colors hover:text-red-600 dark:text-zinc-400 dark:hover:text-red-400"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Nota Baru</span>
                </button>
              </div>

              {/* Customer & Device Ticket Metadata */}
              <div className="mt-4 space-y-3 border-b border-zinc-200 pb-5 dark:border-zinc-800">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="pos-customer-name"
                      className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
                    >
                      Nama Pelanggan
                    </label>
                    <input
                      id="pos-customer-name"
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Pelanggan Umum"
                      className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-1.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pos-customer-phone"
                      className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
                    >
                      No. WhatsApp (Opsional)
                    </label>
                    <input
                      id="pos-customer-phone"
                      type="tel"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="08xxxxxxxxxx"
                      className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-1.5 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="pos-device-kind"
                      className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
                    >
                      Jenis Perangkat
                    </label>
                    <select
                      id="pos-device-kind"
                      value={deviceKind}
                      onChange={(e) => setDeviceKind(e.target.value as DeviceKind)}
                      className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-2.5 py-1.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                    >
                      <option value="HP">HP / Smartphone</option>
                      <option value="Laptop">Laptop / Notebook</option>
                      <option value="Elektronik Lainnya">Elektronik Lainnya</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="pos-warranty"
                      className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
                    >
                      Garansi Servis
                    </label>
                    <select
                      id="pos-warranty"
                      value={warranty}
                      onChange={(e) => setWarranty(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-2.5 py-1.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                    >
                      {WARRANTY_OPTIONS.map((w) => (
                        <option key={w} value={w}>
                          {w}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="pos-device-detail"
                    className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
                  >
                    Tipe Perangkat & Keluhan
                  </label>
                  <input
                    id="pos-device-detail"
                    type="text"
                    value={deviceDetail}
                    onChange={(e) => setDeviceDetail(e.target.value)}
                    placeholder="Contoh: Asus VivoBook 14 · Tidak bisa charge / iPhone 12 · LCD retak"
                    className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-1.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                  />
                </div>
              </div>

              {/* Cart Items */}
              <div className="border-b border-zinc-200 py-4 dark:border-zinc-800">
                {cart.length === 0 ? (
                  <p className="py-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
                    Pilih layanan atau sparepart di kiri untuk menambahkan ke nota.
                  </p>
                ) : (
                  <ul className="divide-y divide-zinc-200 text-xs dark:divide-zinc-800">
                    {cart.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-zinc-900 dark:text-zinc-100">
                            {item.name}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
                            {formatRupiah(item.price)}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <div className="no-print inline-flex items-center rounded-md border border-zinc-200 dark:border-zinc-800">
                            <button
                              type="button"
                              onClick={() => updateItemQty(item.id, -1)}
                              aria-label={`Kurangi jumlah ${item.name}`}
                              className="inline-flex h-7 w-7 items-center justify-center text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="min-w-6 text-center font-mono text-xs font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                              {item.qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateItemQty(item.id, 1)}
                              aria-label={`Tambah jumlah ${item.name}`}
                              className="inline-flex h-7 w-7 items-center justify-center text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>

                          <span className="min-w-20 text-right font-mono text-xs font-semibold text-zinc-950 tabular-nums dark:text-zinc-50">
                            {formatRupiah(item.price * item.qty)}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Payment Calculation */}
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="pos-discount"
                      className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
                    >
                      Diskon (Rp)
                    </label>
                    <input
                      id="pos-discount"
                      type="number"
                      min="0"
                      value={discountInput}
                      onChange={(e) => setDiscountInput(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-1.5 font-mono text-xs text-zinc-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pos-paid-amount"
                      className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
                    >
                      Bayar / DP (Rp)
                    </label>
                    <input
                      id="pos-paid-amount"
                      type="number"
                      min="0"
                      value={paidInput}
                      onChange={(e) => setPaidInput(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-1.5 font-mono text-xs text-zinc-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                    />
                  </div>
                </div>

                {/* Quick Cash Presets */}
                <div className="no-print flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPaidInput(String(total));
                      setPaymentStatus('Lunas');
                    }}
                    className="rounded-md border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition-colors hover:border-blue-600 hover:text-blue-600 dark:border-zinc-800 dark:text-zinc-300 dark:hover:border-blue-400"
                  >
                    Uang Pas
                  </button>
                  {[50000, 100000, 200000, 500000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setPaidInput(String(amt))}
                      className="rounded-md border border-zinc-200 px-2.5 py-1 font-mono text-[11px] text-zinc-600 tabular-nums transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:border-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100"
                    >
                      {amt / 1000}rb
                    </button>
                  ))}
                </div>

                {/* Method & Status */}
                <div className="no-print grid grid-cols-2 gap-3">
                  <div>
                    <span className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                      Metode Bayar
                    </span>
                    <div className="mt-1 flex gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-900">
                      {(['Tunai', 'QRIS', 'Transfer'] as const).map((method) => (
                        <button
                          key={method}
                          type="button"
                          onClick={() => setPaymentMethod(method)}
                          className={`flex-1 rounded-md py-1 text-[11px] font-semibold transition-colors ${
                            paymentMethod === method
                              ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50'
                              : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                          }`}
                        >
                          {method}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                      Status Nota
                    </span>
                    <div className="mt-1 flex gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-900">
                      {(['Lunas', 'DP'] as const).map((status) => (
                        <button
                          key={status}
                          type="button"
                          onClick={() => setPaymentStatus(status)}
                          className={`flex-1 rounded-md py-1 text-[11px] font-semibold transition-colors ${
                            paymentStatus === status
                              ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50'
                              : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                          }`}
                        >
                          {status}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Grand Total Display */}
                <div className="flex items-baseline justify-between border-t border-zinc-200 pt-4 dark:border-zinc-800">
                  <div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">Total Tagihan</p>
                    <p className="font-display text-2xl font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
                      {formatRupiah(total)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {remainingBalance > 0 ? 'Sisa Tagihan (DP)' : 'Kembalian'}
                    </p>
                    <p
                      className={`font-display text-xl font-bold tabular-nums ${
                        remainingBalance > 0
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {formatRupiah(remainingBalance > 0 ? remainingBalance : changeAmount)}
                    </p>
                  </div>
                </div>

                {savedNotice && (
                  <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{savedNotice}</span>
                  </p>
                )}

                {/* Action Buttons */}
                <div className="no-print flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={cart.length === 0}
                    onClick={handleSaveTransaction}
                    className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>Simpan Transaksi</span>
                  </button>

                  <button
                    type="button"
                    disabled={cart.length === 0}
                    onClick={() =>
                      handleCopy(
                        'active-receipt',
                        buildReceiptText({
                          invoiceNo,
                          customerName,
                          deviceKind,
                          deviceDetail,
                          warranty,
                          paymentMethod,
                          paymentStatus: remainingBalance > 0 ? 'DP' : paymentStatus,
                          items: cart,
                          subtotal,
                          discount,
                          total,
                          paidAmount: paidNum,
                          remainingBalance,
                        })
                      )
                    }
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-zinc-800 transition-colors hover:border-zinc-400 disabled:opacity-50 whitespace-nowrap dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
                  >
                    {copiedKey === 'active-receipt' ? (
                      <>
                        <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        <span>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        <span>Salin Nota</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={cart.length === 0}
                    onClick={() => window.print()}
                    aria-label="Cetak nota"
                    className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-800 transition-colors hover:border-zinc-400 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
                  >
                    <Printer className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* RIWAYAT TRANSAKSI & REKAP KASIR */
        <div className="space-y-6">
          {/* Period Filter & Search */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div
              role="group"
              aria-label="Filter periode rekap"
              className="flex flex-wrap items-center gap-1.5"
            >
              {(
                [
                  { id: 'semua', label: 'Semua' },
                  { id: 'hari-ini', label: 'Hari Ini' },
                  { id: '7-hari', label: '7 Hari' },
                  { id: 'bulan-ini', label: 'Bulan Ini' },
                ] as const
              ).map((period) => {
                const active = historyPeriod === period.id;
                return (
                  <button
                    key={period.id}
                    type="button"
                    onClick={() => setHistoryPeriod(period.id)}
                    aria-pressed={active}
                    className={`min-h-9 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'
                        : 'text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
                    }`}
                  >
                    {period.label}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:max-w-xs">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <label htmlFor="history-search" className="sr-only">
                Cari nomor nota atau nama pelanggan
              </label>
              <input
                id="history-search"
                type="search"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Cari nota, pelanggan, perangkat..."
                className="min-h-9 w-full rounded-lg border border-zinc-200 bg-white pl-9 pr-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100"
              />
            </div>
          </div>

          {/* Summary Strip */}
          <div className="grid grid-cols-1 gap-6 border-y border-zinc-200 py-6 sm:grid-cols-4 dark:border-zinc-800">
            <div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Total Pemasukan</p>
              <p className="mt-1 font-display text-2xl font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
                {formatRupiah(filteredRevenue)}
              </p>
              <p className="mt-1 font-mono text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
                Tunai {formatRupiah(methodBreakdown.Tunai)} · QRIS {formatRupiah(methodBreakdown.QRIS)} · Transfer {formatRupiah(methodBreakdown.Transfer)}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Jumlah Transaksi</p>
              <p className="mt-1 font-display text-2xl font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
                {filteredTransactions.length}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Sisa Piutang / DP</p>
              <p className="mt-1 font-display text-2xl font-bold text-amber-600 tabular-nums dark:text-amber-400">
                {formatRupiah(filteredReceivable)}
              </p>
            </div>
            <div className="flex items-center justify-between sm:justify-end">
              <button
                type="button"
                disabled={transactions.length === 0}
                onClick={handleExportCsv}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:border-blue-600 hover:text-blue-600 disabled:opacity-50 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-200 dark:hover:border-blue-400"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Unduh CSV</span>
              </button>
            </div>
          </div>

          {filteredTransactions.length === 0 ? (
            <div className="rounded-2xl border border-zinc-200 bg-white px-6 py-14 text-center dark:border-zinc-800 dark:bg-[#111114]">
              <p className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                Belum ada transaksi pada periode ini
              </p>
              <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
                Catat dan simpan nota servis di menu Kasir untuk melihat riwayat dan rekap di sini.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-[#111114]">
              {filteredTransactions.map((tx) => {
                const formattedDate = new Intl.DateTimeFormat('id-ID', {
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                }).format(new Date(tx.createdAt));

                return (
                  <div
                    key={tx.id}
                    className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                        <span className="font-mono font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                          {tx.invoiceNo}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formattedDate}</span>
                        <span aria-hidden="true">·</span>
                        <span>{tx.paymentMethod}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            tx.paymentStatus === 'Lunas'
                              ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                              : 'font-semibold text-amber-600 dark:text-amber-400'
                          }
                        >
                          {tx.paymentStatus === 'Lunas'
                            ? 'Lunas'
                            : `DP (Sisa ${formatRupiah(tx.remainingBalance)})`}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                        {tx.customerName}
                        <span className="mx-2 font-normal text-zinc-400" aria-hidden="true">
                          —
                        </span>
                        <span className="font-normal text-zinc-600 dark:text-zinc-300">
                          {tx.deviceKind} · {tx.deviceDetail}
                        </span>
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {tx.items.map((i) => `${i.name} (${i.qty}×)`).join(' · ')}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      <span className="font-mono text-sm font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
                        {formatRupiah(tx.total)}
                      </span>

                      {tx.paymentStatus === 'DP' && (
                        <button
                          type="button"
                          onClick={() => handleMarkSettled(tx.id)}
                          className="min-h-8 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
                        >
                          Lunasi
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleCopy(tx.id, buildReceiptText(tx))}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-400 dark:border-zinc-800 dark:text-zinc-300"
                      >
                        {copiedKey === tx.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{copiedKey === tx.id ? 'Tersalin' : 'Nota'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteTx(tx.id)}
                        aria-label={`Hapus transaksi ${tx.invoiceNo}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
