import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Boxes,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Copy,
  FileSpreadsheet,
  FileText,
  History,
  Loader2,
  Minus,
  Monitor,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  Settings,
  Smartphone,
  Tablet,
  Trash2,
  UtensilsCrossed,
  Wrench,
} from 'lucide-react';
import { getBusinessPreset } from '../lib/businessPresets';
import { trackEvent } from '../lib/analytics';
import {
  auth,
  resolvePosAccount,
  saveStoreAppsScriptConfig,
  saveStoreProfileSettings,
  saveStoreSheetLink,
  signOutPos,
  subscribePosAuth,
  type DbStore,
  type ResolvedAccountState,
} from '../lib/firebaseDb';
import {
  clearAccessToken,
  getAccessToken,
  getRememberMePreference,
  googleSignIn,
} from '../lib/googleAuth';
import {
  createPosSpreadsheet,
  readPosDataFromSheet,
  SheetsApiError,
  writePosDataToSheet,
} from '../lib/googleSheets';
import {
  pingAppsScript,
  readPosDataFromAppsScript,
  writePosDataToAppsScript,
  type AppsScriptConfig,
} from '../lib/appsScriptSheets';
import type {
  CartItem,
  DeviceKind,
  IntakeRecord,
  LinkedSpreadsheet,
  PaymentMethod,
  PaymentStatus,
  PosActiveUser,
  PosShopSettings,
  PurchaseOrder,
  SavedTransaction,
  StockCategory,
  StockItem,
} from '../types/pos';
import { PosAuthGate } from './PosAuthGate';
import { PosDeviceLayoutPicker } from './PosDeviceLayoutPicker';
import {
  DEVICE_LAYOUT_OPTIONS,
  loadDeviceLayout,
  saveDeviceLayout,
  type DeviceLayoutMode,
} from '../lib/deviceLayout';
import { PosThermalReceipt } from './PosThermalReceipt';
import {
  buildSampleReceipt,
  loadPrinterSettings,
  printEscPosReceipt,
  savePrinterSettings,
  triggerBrowserThermalPrint,
  type ThermalPrinterSettings,
  type ThermalReceiptData,
} from '../lib/thermalPrinter';
import { PosBerandaView, type PosSection } from './PosBerandaView';
import { PosIntakeTab } from './PosIntakeTab';
import { PosPurchaseOrderTab } from './PosPurchaseOrderTab';
import { PosSettingsTab } from './PosSettingsTab';
import { PosStockTab } from './PosStockTab';
import {
  exportPosReportToExcel,
  exportPosReportToPdf,
} from '../lib/reportExport';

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
  category: string;
  price: number;
}

const STORAGE_TX_KEY = 'delta_pos_transactions_v1';
const STORAGE_INTAKE_KEY = 'delta_pos_intake_v1';
const STORAGE_STOCK_KEY = 'delta_pos_stock_v1';
const STORAGE_PO_KEY = 'delta_pos_po_v1';
const STORAGE_SETTINGS_KEY = 'delta_pos_settings_v1';

function getBranchStorageScope(user: PosActiveUser | null): string {
  if (!user || user.authType === 'admin') return 'default';
  const raw = (user.branch || user.username || user.email || 'default').toLowerCase();
  const slug = raw.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return slug || 'default';
}

function getScopedKey(baseKey: string, scope: string): string {
  return scope === 'default' ? baseKey : `${baseKey}__${scope}`;
}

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

function parseReadableCloudError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err);
  let detail = raw;
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed?.error) detail = parsed.error;
  } catch {
    // Plain error message
  }
  const lower = detail.toLowerCase();
  if (lower.includes('permission') || lower.includes('missing or insufficient')) {
    return 'Akses ditolak. Hanya Admin Toko yang dapat menghapus atau mengubah data terkunci.';
  }
  if (lower.includes('quota') || lower.includes('resource-exhausted')) {
    return 'Batas kuota harian database cloud tercapai sementara. Coba lagi nanti.';
  }
  return fallback;
}

function storeToLinkedSheet(store: DbStore | null): LinkedSpreadsheet | null {
  if (!store?.sheetId) return null;
  return {
    id: store.sheetId,
    title: store.sheetTitle || 'Google Sheets Toko',
    url:
      store.sheetUrl ||
      `https://docs.google.com/spreadsheets/d/${store.sheetId}/edit`,
    lastSyncedAt: store.sheetLastSyncedAt || undefined,
  };
}

function storeToShopSettings(store: DbStore): PosShopSettings {
  return {
    shopName: store.name || DEFAULT_SHOP_SETTINGS.shopName,
    tagline: store.tagline || DEFAULT_SHOP_SETTINGS.tagline,
    phone: store.phone || '',
    address: store.address || '',
    defaultWarranty: store.defaultWarranty || DEFAULT_SHOP_SETTINGS.defaultWarranty,
    receiptFooter:
      store.receiptFooter || DEFAULT_SHOP_SETTINGS.receiptFooter,
  };
}

function loadIntakeRecords(scope = 'default'): IntakeRecord[] {
  try {
    const raw = localStorage.getItem(getScopedKey(STORAGE_INTAKE_KEY, scope));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as IntakeRecord[]) : [];
  } catch {
    return [];
  }
}

function loadStockItems(scope = 'default'): StockItem[] {
  try {
    const raw = localStorage.getItem(getScopedKey(STORAGE_STOCK_KEY, scope));
    if (!raw) return scope === 'default' ? DEFAULT_STOCK_ITEMS : [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? (parsed as StockItem[])
      : scope === 'default'
        ? DEFAULT_STOCK_ITEMS
        : [];
  } catch {
    return scope === 'default' ? DEFAULT_STOCK_ITEMS : [];
  }
}

function loadPurchaseOrders(scope = 'default'): PurchaseOrder[] {
  try {
    const raw = localStorage.getItem(getScopedKey(STORAGE_PO_KEY, scope));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PurchaseOrder[]) : [];
  } catch {
    return [];
  }
}

function generateAutoSku(
  category: StockCategory,
  prefixes?: Partial<Record<StockCategory, string>>
): string {
  const prefix =
    prefixes?.[category] ??
    (category === 'Sparepart HP'
      ? 'HP'
      : category === 'Sparepart Laptop'
        ? 'LT'
        : category === 'Aksesoris'
          ? 'AKS'
          : 'ELK');
  const seq = String(Math.floor(100 + Math.random() * 900));
  return `${prefix}-${seq}`;
}

function loadShopSettings(scope = 'default', branchLabel?: string | null): PosShopSettings {
  const fallback: PosShopSettings =
    scope === 'default' || !branchLabel
      ? DEFAULT_SHOP_SETTINGS
      : { ...DEFAULT_SHOP_SETTINGS, shopName: branchLabel };
  try {
    const raw = localStorage.getItem(getScopedKey(STORAGE_SETTINGS_KEY, scope));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PosShopSettings>;
    return { ...fallback, ...parsed };
  } catch {
    return fallback;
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

function loadTransactions(scope = 'default'): SavedTransaction[] {
  try {
    const raw = localStorage.getItem(getScopedKey(STORAGE_TX_KEY, scope));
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
  // Firebase Auth & Store Registry state
  const [authReady, setAuthReady] = useState(false);
  const [accountState, setAccountState] = useState<ResolvedAccountState>({
    kind: 'signed_out',
  });
  const [activeStore, setActiveStore] = useState<DbStore | null>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const resolveSeqRef = useRef(0);

  // Per-store Google Sheets OAuth state (token is strictly IN-MEMORY only)
  const [accessToken, setAccessToken] = useState<string | null>(() => getAccessToken());
  const [linkedSheet, setLinkedSheet] = useState<LinkedSpreadsheet | null>(null);
  const [hasUnsyncedChanges, setHasUnsyncedChanges] = useState(false);
  const [isSheetBusy, setIsSheetBusy] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const user = useMemo<PosActiveUser | null>(() => {
    if (accountState.kind !== 'ready') return null;
    const { user: fbUser, profile, store } = accountState;
    return {
      uid: fbUser.uid,
      storeId: store?.id ?? profile.storeId,
      displayName: profile.displayName || fbUser.displayName,
      email: profile.email || fbUser.email,
      photoURL: fbUser.photoURL,
      role: profile.role,
      status: profile.status,
      branch: store?.name ?? (profile.role === 'super_admin' ? 'Pusat (Penyedia POS)' : profile.storeName),
      authType: 'firebase',
    };
  }, [accountState]);

  const activeStoreId = activeStore?.id ?? null;
  const businessType = activeStore?.businessType ?? 'service';
  const preset = getBusinessPreset(businessType);

  const cashierCategories = useMemo<string[]>(() => {
    if (businessType === 'service') return SERVICE_CATEGORIES;
    return ['Semua', ...preset.stockCategories];
  }, [businessType, preset.stockCategories]);

  const [activeSection, setActiveSection] = useState<PosSection>('beranda');
  const [shopSettings, setShopSettings] = useState<PosShopSettings>(loadShopSettings);

  // Catalog filter
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');
  const [catalogSearch, setCatalogSearch] = useState('');

  // History / Rekap filter
  const [historyPeriod, setHistoryPeriod] = useState<HistoryPeriod>('semua');
  const [historySearch, setHistorySearch] = useState('');

  // Custom item form
  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [customCategory, setCustomCategory] = useState<string>('Servis HP');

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

  // Intake, Stock, PO, History & feedback
  const [intakeRecords, setIntakeRecords] = useState<IntakeRecord[]>([]);
  const [stockItems, setStockItems] = useState<StockItem[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [transactions, setTransactions] = useState<SavedTransaction[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [printNotice, setPrintNotice] = useState<string | null>(null);
  const [printError, setPrintError] = useState<string | null>(null);
  const [printerSettings, setPrinterSettings] = useState<ThermalPrinterSettings>(
    () => loadPrinterSettings()
  );
  const [printingReceipt, setPrintingReceipt] =
    useState<ThermalReceiptData | null>(null);
  const [showCustomItem, setShowCustomItem] = useState(false);
  const [showOrderExtra, setShowOrderExtra] = useState(false);
  const [showDiscountAndDp, setShowDiscountAndDp] = useState(false);
  const [lastSavedLayout, setLastSavedLayout] = useState<DeviceLayoutMode | null>(
    () => loadDeviceLayout()
  );
  const [deviceLayout, setDeviceLayout] = useState<DeviceLayoutMode>(
    () => loadDeviceLayout() ?? 'pc'
  );
  const [showLayoutPicker, setShowLayoutPicker] = useState(false);
  const [hpCashierPane, setHpCashierPane] = useState<'catalog' | 'cart'>('catalog');
  const [showHpCustomerMeta, setShowHpCustomerMeta] = useState(false);
  const [expandedHpTxId, setExpandedHpTxId] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<'excel' | 'pdf' | null>(null);
  const needsLayoutAfterLoginRef = useRef(false);

  const handleChangeDeviceLayout = (mode: DeviceLayoutMode) => {
    setDeviceLayout(mode);
    setLastSavedLayout(mode);
    saveDeviceLayout(mode);
    setShowLayoutPicker(false);
  };

  const isSimpleMode = businessType !== 'service';

  // Refs keep synchronous snapshots for StrictMode-safe cloud diff writes
  const intakeRef = useRef<IntakeRecord[]>(intakeRecords);
  const stockRef = useRef<StockItem[]>(stockItems);
  const poRef = useRef<PurchaseOrder[]>(purchaseOrders);
  const txRef = useRef<SavedTransaction[]>(transactions);
  const autoPulledStoreRef = useRef<string | null>(null);
  const autoSaveTimerRef = useRef<number | null>(null);
  const autoSaveInFlightRef = useRef(false);
  const autoSavePendingRef = useRef(false);

  const appsScriptConfig: AppsScriptConfig | null =
    activeStore?.appsScriptUrl && activeStore?.appsScriptSecret
      ? {
          url: activeStore.appsScriptUrl,
          secret: activeStore.appsScriptSecret,
        }
      : null;
  const isAppsScriptActive = Boolean(appsScriptConfig);

  const appsScriptConfigRef = useRef<AppsScriptConfig | null>(appsScriptConfig);
  const accessTokenRef = useRef<string | null>(accessToken);
  const linkedSheetRef = useRef<LinkedSpreadsheet | null>(linkedSheet);
  appsScriptConfigRef.current = appsScriptConfig;
  accessTokenRef.current = accessToken;
  linkedSheetRef.current = linkedSheet;

  useEffect(() => {
    intakeRef.current = intakeRecords;
  }, [intakeRecords]);
  useEffect(() => {
    stockRef.current = stockItems;
  }, [stockItems]);
  useEffect(() => {
    poRef.current = purchaseOrders;
  }, [purchaseOrders]);
  useEffect(() => {
    txRef.current = transactions;
  }, [transactions]);

  // Auto-load latest store data once per session when Apps Script bridge is configured
  useEffect(() => {
    if (!activeStoreId || !appsScriptConfig || user?.role === 'super_admin') return;
    const key = `${activeStoreId}|${appsScriptConfig.url}`;
    if (autoPulledStoreRef.current === key) return;
    autoPulledStoreRef.current = key;

    let cancelled = false;
    setIsSheetBusy(true);
    readPosDataFromAppsScript(appsScriptConfig)
      .then((result) => {
        if (cancelled) return;
        setLinkedSheet(result.info);
        if (
          result.intakes.length > 0 ||
          result.transactions.length > 0 ||
          (result.stocks !== null && result.stocks.length > 0) ||
          (result.purchaseOrders !== null && result.purchaseOrders.length > 0)
        ) {
          setIntakeRecords(result.intakes);
          setTransactions(result.transactions);
          intakeRef.current = result.intakes;
          txRef.current = result.transactions;
          if (result.stocks !== null) {
            setStockItems(result.stocks);
            stockRef.current = result.stocks;
          }
          if (result.purchaseOrders !== null) {
            setPurchaseOrders(result.purchaseOrders);
            poRef.current = result.purchaseOrders;
          }
          setHasUnsyncedChanges(false);
        }
      })
      .catch(() => {
        // Keep local cache silently if offline or temporarily unreachable
      })
      .finally(() => {
        if (!cancelled) setIsSheetBusy(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeStoreId, appsScriptConfig?.url, appsScriptConfig?.secret, user?.role]);

  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, []);

  const applyResolvedState = (next: ResolvedAccountState) => {
    setAccountState(next);
    if (next.kind === 'ready') {
      setActiveStore(next.store);
      setCloudError(null);
      if (next.profile.role === 'super_admin') {
        setLinkedSheet(null);
        setShowLayoutPicker(false);
        setActiveSection('pengaturan');
      } else if (next.store) {
        if (needsLayoutAfterLoginRef.current || loadDeviceLayout() === null) {
          needsLayoutAfterLoginRef.current = false;
          setShowLayoutPicker(true);
        }
        const mapped = storeToShopSettings(next.store);
        const nextPreset = getBusinessPreset(next.store.businessType);
        setShopSettings(mapped);
        setWarranty(mapped.defaultWarranty);
        setLinkedSheet(storeToLinkedSheet(next.store));
        setDeviceKind(nextPreset.kindOptions[0]);
        setSelectedCategory('Semua');
        setCustomCategory(
          nextPreset.id === 'service' ? 'Servis HP' : nextPreset.stockDefaultCategory
        );
        if (!nextPreset.showIntakeTab) {
          setActiveSection((cur) => (cur === 'service' ? 'beranda' : cur));
        }
        if (nextPreset.id !== 'service') {
          setCart((cur) =>
            cur.length === 1 && cur[0].id === 'init-diag' ? [] : cur
          );
          setPaidInput((cur) => (cur === '50000' ? '0' : cur));
        }
      }
      setAccessToken(getAccessToken());
      trackEvent(
        'outbound_click',
        next.profile.role === 'super_admin'
          ? 'POS Login Super Admin'
          : next.profile.role === 'admin_toko'
            ? 'POS Login Admin Toko'
            : 'POS Login Karyawan'
      );
    } else {
      setActiveStore(null);
      setLinkedSheet(null);
      if (next.kind === 'signed_out') {
        needsLayoutAfterLoginRef.current = true;
        setShowLayoutPicker(false);
        clearAccessToken();
        setAccessToken(null);
        setCloudError(null);
      }
    }
  };

  const refreshAccount = async () => {
    const seq = ++resolveSeqRef.current;
    const fbUser = auth.currentUser;
    if (!fbUser) {
      if (seq === resolveSeqRef.current) {
        applyResolvedState({ kind: 'signed_out' });
        setAuthReady(true);
      }
      return;
    }
    try {
      const next = await resolvePosAccount(fbUser);
      if (seq === resolveSeqRef.current) {
        applyResolvedState(next);
      }
    } catch (err: unknown) {
      if (seq === resolveSeqRef.current) {
        setCloudError(
          parseReadableCloudError(
            err,
            'Gagal memuat data akun dari database cloud.'
          )
        );
      }
    } finally {
      if (seq === resolveSeqRef.current) {
        setAuthReady(true);
      }
    }
  };

  useEffect(() => {
    const unsubscribe = subscribePosAuth((fbUser) => {
      const seq = ++resolveSeqRef.current;
      if (!fbUser) {
        needsLayoutAfterLoginRef.current = true;
        setShowLayoutPicker(false);
        setAccountState({ kind: 'signed_out' });
        setActiveStore(null);
        setAuthReady(true);
        return;
      }
      void (async () => {
        try {
          const next = await resolvePosAccount(fbUser);
          if (seq === resolveSeqRef.current) {
            applyResolvedState(next);
          }
        } catch (err: unknown) {
          if (seq === resolveSeqRef.current) {
            setCloudError(
              parseReadableCloudError(
                err,
                'Gagal memverifikasi akun di database cloud.'
              )
            );
          }
        } finally {
          if (seq === resolveSeqRef.current) {
            setAuthReady(true);
          }
        }
      })();
    });
    return unsubscribe;
  }, []);

  const loadedScopeRef = useRef<string | null>(null);
  const localScopeKey =
    accountState.kind === 'ready' && accountState.profile.role !== 'super_admin' && activeStoreId
      ? `store_${activeStoreId}`
      : null;

  // Load cached store POS data from localStorage (primary store backup lives in store's own Google Sheet)
  useEffect(() => {
    if (!localScopeKey) {
      loadedScopeRef.current = null;
      return;
    }
    if (loadedScopeRef.current === localScopeKey) return;

    const localTx = loadTransactions(localScopeKey);
    const localIn = loadIntakeRecords(localScopeKey);
    const localSt = loadStockItems(localScopeKey);
    const localPo = loadPurchaseOrders(localScopeKey);
    setTransactions(localTx);
    setIntakeRecords(localIn);
    setStockItems(localSt);
    setPurchaseOrders(localPo);
    intakeRef.current = localIn;
    stockRef.current = localSt;
    poRef.current = localPo;
    txRef.current = localTx;
    setHasUnsyncedChanges(false);
    loadedScopeRef.current = localScopeKey;
  }, [localScopeKey]);

  // Persist local browser cache per storeId (zero operational writes to provider Firestore)
  useEffect(() => {
    if (!localScopeKey || loadedScopeRef.current !== localScopeKey) return;
    try {
      localStorage.setItem(getScopedKey(STORAGE_TX_KEY, localScopeKey), JSON.stringify(transactions));
    } catch {
      // Abaikan jika storage dibatasi
    }
  }, [transactions, localScopeKey]);

  useEffect(() => {
    if (!localScopeKey || loadedScopeRef.current !== localScopeKey) return;
    try {
      localStorage.setItem(getScopedKey(STORAGE_INTAKE_KEY, localScopeKey), JSON.stringify(intakeRecords));
    } catch {
      // Abaikan jika storage dibatasi
    }
  }, [intakeRecords, localScopeKey]);

  useEffect(() => {
    if (!localScopeKey || loadedScopeRef.current !== localScopeKey) return;
    try {
      localStorage.setItem(getScopedKey(STORAGE_STOCK_KEY, localScopeKey), JSON.stringify(stockItems));
    } catch {
      // Abaikan jika storage dibatasi
    }
  }, [stockItems, localScopeKey]);

  useEffect(() => {
    if (!localScopeKey || loadedScopeRef.current !== localScopeKey) return;
    try {
      localStorage.setItem(getScopedKey(STORAGE_PO_KEY, localScopeKey), JSON.stringify(purchaseOrders));
    } catch {
      // Abaikan jika storage dibatasi
    }
  }, [purchaseOrders, localScopeKey]);

  const handleAccountUpdated = (next: ResolvedAccountState) => {
    resolveSeqRef.current += 1;
    applyResolvedState(next);
    setAuthReady(true);
  };

  const handleSaveShopSettings = (next: PosShopSettings) => {
    setShopSettings(next);
    setWarranty(next.defaultWarranty);
    if (activeStoreId) {
      setActiveStore((prev) =>
        prev
          ? {
              ...prev,
              name: next.shopName,
              tagline: next.tagline,
              phone: next.phone,
              address: next.address,
              defaultWarranty: next.defaultWarranty,
              receiptFooter: next.receiptFooter,
            }
          : prev
      );
      setCloudError(null);
      void saveStoreProfileSettings(activeStoreId, next).catch((err: unknown) => {
        setCloudError(
          parseReadableCloudError(
            err,
            'Gagal menyimpan pengaturan toko ke database cloud.'
          )
        );
      });
      return;
    }
    try {
      localStorage.setItem(getScopedKey(STORAGE_SETTINGS_KEY, 'default'), JSON.stringify(next));
    } catch {
      // Abaikan jika storage dibatasi
    }
  };

  const handleExportBackupJson = () => {
    if (user?.role !== 'admin_toko') return;
    const payload = {
      exportedAt: new Date().toISOString(),
      businessType,
      shopSettings,
      intakeRecords,
      stockItems,
      purchaseOrders,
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

  const persistStoreSheetMeta = async (sheet: LinkedSpreadsheet | null) => {
    if (!activeStoreId || user?.role !== 'admin_toko') return;
    try {
      await saveStoreSheetLink(activeStoreId, sheet);
      setActiveStore((prev) =>
        prev
          ? {
              ...prev,
              sheetId: sheet?.id ?? '',
              sheetTitle: sheet?.title ?? '',
              sheetUrl: sheet?.url ?? '',
              sheetLastSyncedAt: sheet?.lastSyncedAt ?? '',
            }
          : prev
      );
    } catch (err: unknown) {
      setCloudError(
        parseReadableCloudError(
          err,
          'Sheet terhubung, tetapi gagal menyimpan tautan Sheet ke profil toko.'
        )
      );
    }
  };

  const handleReconnectSheets = async (forceConsent = false) => {
    setIsSheetBusy(true);
    setSyncError(null);
    try {
      const result = await googleSignIn(
        getRememberMePreference(),
        forceConsent,
        user?.email || undefined
      );
      setAccessToken(result.accessToken);
      showSyncNotice('Koneksi Google Sheets aktif. Anda siap memuat atau menyimpan data toko.');
    } catch (err: unknown) {
      handleSheetsError(err);
    } finally {
      setIsSheetBusy(false);
    }
  };

  const handleCreateSpreadsheet = async (title: string) => {
    if (!accessToken || !user || user.role !== 'admin_toko') return;
    setIsSheetBusy(true);
    setSyncError(null);
    try {
      const sheetTitle = shopSettings.shopName
        ? `${shopSettings.shopName} — Data POS`
        : title;
      let info = await createPosSpreadsheet(accessToken, sheetTitle);
      if (
        intakeRef.current.length > 0 ||
        txRef.current.length > 0 ||
        stockRef.current.length > 0 ||
        poRef.current.length > 0
      ) {
        info = await writePosDataToSheet(
          accessToken,
          info.id,
          intakeRef.current,
          txRef.current,
          stockRef.current,
          poRef.current
        );
      }
      setLinkedSheet(info);
      setHasUnsyncedChanges(false);
      await persistStoreSheetMeta(info);
      showSyncNotice(`Spreadsheet "${info.title}" berhasil dibuat & terhubung ke toko Anda.`);
      trackEvent('outbound_click', 'POS Buat Google Sheet');
    } catch (err: unknown) {
      handleSheetsError(err);
    } finally {
      setIsSheetBusy(false);
    }
  };

  const handleConnectExistingSpreadsheet = async (spreadsheetId: string) => {
    if (!accessToken || !user || user.role !== 'admin_toko') return;
    setIsSheetBusy(true);
    setSyncError(null);
    try {
      const result = await readPosDataFromSheet(accessToken, spreadsheetId);
      setLinkedSheet(result.info);
      await persistStoreSheetMeta(result.info);

      const hasRemoteData =
        result.intakes.length > 0 ||
        result.transactions.length > 0 ||
        (result.stocks !== null && result.stocks.length > 0) ||
        (result.purchaseOrders !== null && result.purchaseOrders.length > 0);
      if (hasRemoteData) {
        setIntakeRecords(result.intakes);
        setTransactions(result.transactions);
        intakeRef.current = result.intakes;
        txRef.current = result.transactions;
        if (result.stocks !== null) {
          setStockItems(result.stocks);
          stockRef.current = result.stocks;
        }
        if (result.purchaseOrders !== null) {
          setPurchaseOrders(result.purchaseOrders);
          poRef.current = result.purchaseOrders;
        }
        setHasUnsyncedChanges(false);
        showSyncNotice(
          `Terhubung ke "${result.info.title}" (${result.intakes.length} service, ${result.stocks?.length ?? stockRef.current.length} stok, ${result.purchaseOrders?.length ?? poRef.current.length} PO, ${result.transactions.length} transaksi).`
        );
      } else {
        setHasUnsyncedChanges(
          intakeRef.current.length > 0 ||
            txRef.current.length > 0 ||
            stockRef.current.length > 0 ||
            poRef.current.length > 0
        );
        showSyncNotice(
          `Terhubung ke "${result.info.title}". Klik "Simpan ke Sheets" untuk menulis data POS toko.`
        );
      }
    } catch (err: unknown) {
      handleSheetsError(err);
    } finally {
      setIsSheetBusy(false);
    }
  };

  const handleConnectAppsScript = async (config: AppsScriptConfig) => {
    if (!activeStoreId || user?.role !== 'admin_toko') return;
    setIsSheetBusy(true);
    setSyncError(null);
    try {
      const info = await pingAppsScript(config);
      await saveStoreAppsScriptConfig(activeStoreId, config, info);
      setActiveStore((prev) =>
        prev
          ? {
              ...prev,
              appsScriptUrl: config.url,
              appsScriptSecret: config.secret,
              sheetId: info.id,
              sheetTitle: info.title,
              sheetUrl: info.url,
              sheetLastSyncedAt: info.lastSyncedAt ?? '',
            }
          : prev
      );
      setLinkedSheet(info);
      autoPulledStoreRef.current = `${activeStoreId}|${config.url}`;

      const result = await readPosDataFromAppsScript(config);
      const hasSheetData =
        result.intakes.length > 0 ||
        result.transactions.length > 0 ||
        (result.stocks !== null && result.stocks.length > 0) ||
        (result.purchaseOrders !== null && result.purchaseOrders.length > 0);
      if (hasSheetData) {
        setIntakeRecords(result.intakes);
        setTransactions(result.transactions);
        intakeRef.current = result.intakes;
        txRef.current = result.transactions;
        if (result.stocks !== null) {
          setStockItems(result.stocks);
          stockRef.current = result.stocks;
        }
        if (result.purchaseOrders !== null) {
          setPurchaseOrders(result.purchaseOrders);
          poRef.current = result.purchaseOrders;
        }
        setHasUnsyncedChanges(false);
        showSyncNotice(
          `Apps Script terhubung ke "${info.title}" dan data berhasil dimuat.`
        );
      } else {
        setHasUnsyncedChanges(
          intakeRef.current.length > 0 ||
            txRef.current.length > 0 ||
            stockRef.current.length > 0 ||
            poRef.current.length > 0
        );
        showSyncNotice(
          `Apps Script terhubung ke "${info.title}". Klik "Simpan ke Sheets" untuk menulis data awal.`
        );
      }
    } catch (err: unknown) {
      handleSheetsError(err);
    } finally {
      setIsSheetBusy(false);
    }
  };

  const handleDisconnectAppsScript = async () => {
    if (!activeStoreId || user?.role !== 'admin_toko') return;
    setIsSheetBusy(true);
    setSyncError(null);
    try {
      await saveStoreAppsScriptConfig(activeStoreId, null, null);
      setActiveStore((prev) =>
        prev
          ? {
              ...prev,
              appsScriptUrl: '',
              appsScriptSecret: '',
              sheetId: '',
              sheetTitle: '',
              sheetUrl: '',
              sheetLastSyncedAt: '',
            }
          : prev
      );
      setLinkedSheet(null);
      setHasUnsyncedChanges(false);
      autoPulledStoreRef.current = null;
      showSyncNotice('Koneksi Apps Script diputuskan.');
    } catch (err: unknown) {
      handleSheetsError(err);
    } finally {
      setIsSheetBusy(false);
    }
  };

  const handlePullFromSheets = async () => {
    if (!user || (!isAppsScriptActive && (!accessToken || !linkedSheet))) return;
    setIsSheetBusy(true);
    setSyncError(null);
    try {
      const result =
        isAppsScriptActive && appsScriptConfig
          ? await readPosDataFromAppsScript(appsScriptConfig)
          : await readPosDataFromSheet(accessToken!, linkedSheet!.id);
      setLinkedSheet(result.info);
      await persistStoreSheetMeta(result.info);
      setIntakeRecords(result.intakes);
      setTransactions(result.transactions);
      intakeRef.current = result.intakes;
      txRef.current = result.transactions;
      if (result.stocks !== null) {
        setStockItems(result.stocks);
        stockRef.current = result.stocks;
      }
      if (result.purchaseOrders !== null) {
        setPurchaseOrders(result.purchaseOrders);
        poRef.current = result.purchaseOrders;
      }
      setHasUnsyncedChanges(false);
      showSyncNotice(
        `Dimuat dari Sheets: ${result.intakes.length} service, ${result.stocks?.length ?? stockRef.current.length} stok, ${result.purchaseOrders?.length ?? poRef.current.length} PO, ${result.transactions.length} transaksi.`
      );
    } catch (err: unknown) {
      handleSheetsError(err);
    } finally {
      setIsSheetBusy(false);
    }
  };

  const handlePushToSheets = async () => {
    if (!user || (!isAppsScriptActive && (!accessToken || !linkedSheet))) return;
    setIsSheetBusy(true);
    setSyncError(null);
    try {
      const updatedInfo =
        isAppsScriptActive && appsScriptConfig
          ? await writePosDataToAppsScript(
              appsScriptConfig,
              intakeRef.current,
              txRef.current,
              stockRef.current,
              poRef.current
            )
          : await writePosDataToSheet(
              accessToken!,
              linkedSheet!.id,
              intakeRef.current,
              txRef.current,
              stockRef.current,
              poRef.current
            );
      setLinkedSheet(updatedInfo);
      setHasUnsyncedChanges(false);
      await persistStoreSheetMeta(updatedInfo);
      showSyncNotice(
        `Tersimpan ke "${updatedInfo.title}" (${intakeRef.current.length} service, ${stockRef.current.length} stok, ${poRef.current.length} PO, ${txRef.current.length} transaksi).`
      );
    } catch (err: unknown) {
      handleSheetsError(err);
    } finally {
      setIsSheetBusy(false);
    }
  };

  const handleUnlinkSheet = () => {
    if (user?.role !== 'admin_toko') return;
    setLinkedSheet(null);
    setHasUnsyncedChanges(false);
    setSyncError(null);
    setSyncNotice(null);
    void persistStoreSheetMeta(null);
  };

  const handleLogout = async () => {
    resolveSeqRef.current += 1;
    clearAccessToken();
    await signOutPos();
    setAccountState({ kind: 'signed_out' });
    setActiveStore(null);
    setAccessToken(null);
    setLinkedSheet(null);
    setHasUnsyncedChanges(false);
    setSyncNotice(null);
    setSyncError(null);
    setIntakeRecords([]);
    setStockItems([]);
    setPurchaseOrders([]);
    setTransactions([]);
    intakeRef.current = [];
    stockRef.current = [];
    poRef.current = [];
    txRef.current = [];
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    autoSavePendingRef.current = false;
    needsLayoutAfterLoginRef.current = true;
    setShowLayoutPicker(false);
    loadedScopeRef.current = null;
    autoPulledStoreRef.current = null;
    setCloudError(null);
    setActiveSection('beranda');
  };

  const runAutoSaveToSheets = async () => {
    const scriptCfg = appsScriptConfigRef.current;
    const token = accessTokenRef.current;
    const sheet = linkedSheetRef.current;
    const canSave = Boolean(scriptCfg || (token && sheet));
    if (!canSave) return;

    if (autoSaveInFlightRef.current) {
      autoSavePendingRef.current = true;
      return;
    }

    autoSaveInFlightRef.current = true;
    autoSavePendingRef.current = false;
    setSyncError(null);
    try {
      const updatedInfo = scriptCfg
        ? await writePosDataToAppsScript(
            scriptCfg,
            intakeRef.current,
            txRef.current,
            stockRef.current,
            poRef.current
          )
        : await writePosDataToSheet(
            token!,
            sheet!.id,
            intakeRef.current,
            txRef.current,
            stockRef.current,
            poRef.current
          );
      setLinkedSheet(updatedInfo);
      if (!autoSavePendingRef.current) {
        setHasUnsyncedChanges(false);
        showSyncNotice('Tersimpan otomatis ke Google Sheets.');
      }
      await persistStoreSheetMeta(updatedInfo);
    } catch (err: unknown) {
      handleSheetsError(err);
    } finally {
      autoSaveInFlightRef.current = false;
      if (autoSavePendingRef.current) {
        autoSavePendingRef.current = false;
        void runAutoSaveToSheets();
      }
    }
  };

  const markDirtyAndAutoSave = () => {
    if (!linkedSheetRef.current && !appsScriptConfigRef.current) return;
    setHasUnsyncedChanges(true);

    // Only auto-push when Apps Script is configured or OAuth token is active
    if (!appsScriptConfigRef.current && !accessTokenRef.current) return;

    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = window.setTimeout(() => {
      autoSaveTimerRef.current = null;
      void runAutoSaveToSheets();
    }, 600);
  };

  const handleIntakeRecordsChange = (
    updater: (prev: IntakeRecord[]) => IntakeRecord[]
  ) => {
    const prev = intakeRef.current;
    const next = updater(prev);
    intakeRef.current = next;
    setIntakeRecords(next);
    markDirtyAndAutoSave();
  };

  const handleStockItemsChange = (
    updater: (prev: StockItem[]) => StockItem[]
  ) => {
    if (user?.role !== 'admin_toko') return;
    const prev = stockRef.current;
    const next = updater(prev);
    stockRef.current = next;
    setStockItems(next);
    markDirtyAndAutoSave();
  };

  const handlePurchaseOrdersChange = (
    updater: (prev: PurchaseOrder[]) => PurchaseOrder[]
  ) => {
    if (user?.role !== 'admin_toko') return;
    const prev = poRef.current;
    const next = updater(prev);
    poRef.current = next;
    setPurchaseOrders(next);
    markDirtyAndAutoSave();
  };

  const handleReceivePoItems = ({
    orderId,
    receivedMap,
    addMissingToStock,
  }: {
    orderId: string;
    receivedMap: Record<string, number>;
    addMissingToStock: boolean;
  }) => {
    if (user?.role !== 'admin_toko') return;
    const targetPo = poRef.current.find((o) => o.id === orderId);
    if (!targetPo) return;

    const nowIso = new Date().toISOString();
    const updatedItems = targetPo.items.map((item) => {
      const remaining = Math.max(0, item.qty - item.receivedQty);
      const incoming = Math.min(remaining, Math.max(0, receivedMap[item.id] ?? 0));
      return {
        ...item,
        receivedQty: item.receivedQty + incoming,
        _incoming: incoming,
      };
    });

    const allDone = updatedItems.every((i) => i.receivedQty >= i.qty);
    const anyReceived = updatedItems.some((i) => i.receivedQty > 0);
    const nextStatus = allDone
      ? 'Selesai'
      : anyReceived
        ? 'Diterima Sebagian'
        : targetPo.status;

    const nextStock = stockRef.current.map((s) => ({ ...s }));
    for (const item of updatedItems) {
      if (item._incoming <= 0) continue;
      const matchIdx = nextStock.findIndex((s) =>
        item.stockItemId
          ? s.id === item.stockItemId
          : s.name.toLowerCase() === item.name.toLowerCase()
      );
      if (matchIdx >= 0) {
        nextStock[matchIdx].quantity += item._incoming;
        if (item.unitCost > 0) {
          nextStock[matchIdx].buyPrice = item.unitCost;
        }
        nextStock[matchIdx].updatedAt = nowIso;
      } else if (addMissingToStock) {
        nextStock.unshift({
          id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sku: item.sku || generateAutoSku(item.category, preset.stockSkuPrefixes),
          name: item.name,
          category: item.category,
          buyPrice: item.unitCost,
          sellPrice: item.unitCost > 0 ? Math.round(item.unitCost * 1.25) : 0,
          quantity: item._incoming,
          minStock: 2,
          updatedAt: nowIso,
        });
      }
    }

    const updatedOrder: PurchaseOrder = {
      ...targetPo,
      status: nextStatus,
      ...(allDone ? { receivedAt: nowIso } : targetPo.receivedAt ? { receivedAt: targetPo.receivedAt } : {}),
      items: updatedItems.map(({ _incoming: _ignored, ...clean }) => clean),
    };

    const nextOrders = poRef.current.map((order) =>
      order.id === orderId ? updatedOrder : order
    );

    stockRef.current = nextStock;
    poRef.current = nextOrders;
    setStockItems(nextStock);
    setPurchaseOrders(nextOrders);
    markDirtyAndAutoSave();
  };

  const combinedCatalog = useMemo<CatalogService[]>(() => {
    const stockCatalog: CatalogService[] = stockItems.map((item) => ({
      id: `stock-${item.id}`,
      stockItemId: item.id,
      stockQty: item.quantity,
      name: item.name,
      category: businessType === 'service' ? 'Sparepart' : item.category,
      price: item.sellPrice,
    }));
    return businessType === 'service'
      ? [...TECHNICIAN_CATALOG, ...stockCatalog]
      : stockCatalog;
  }, [stockItems, businessType]);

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
    const invPrefix = preset.ticketPrefix === 'DC-IN' ? 'DC-' : 'ORD-';
    setInvoiceNo(record.ticketNo.replace(`${preset.ticketPrefix}-`, invPrefix));
    setCustomerName(record.customerName);
    setCustomerPhone(record.customerPhone);
    setDeviceKind(record.deviceKind);
    setDeviceDetail(`${record.deviceModel} · ${record.complaint}`);
    setCart([
      {
        id: `intake-${record.id}`,
        name:
          businessType === 'fnb'
            ? `${record.deviceKind} (${record.deviceModel}): ${record.complaint}`
            : `Servis ${record.deviceKind}: ${record.deviceModel}`,
        category:
          businessType === 'fnb'
            ? preset.stockDefaultCategory
            : record.deviceKind === 'HP'
              ? 'Servis HP'
              : record.deviceKind === 'Laptop'
                ? 'Servis Laptop'
                : 'Elektronik & Lainnya',
        price: record.estimatedCost > 0 ? record.estimatedCost : businessType === 'fnb' ? 0 : 50000,
        qty: 1,
      },
    ]);
    setDiscountInput('0');
    setPaidInput(
      String(
        record.deposit > 0
          ? record.deposit
          : record.estimatedCost > 0
            ? record.estimatedCost
            : 0
      )
    );
    setPaymentStatus(
      record.deposit > 0 && record.deposit < record.estimatedCost ? 'DP' : 'Lunas'
    );
    setActiveSection('kasir');
    setSavedNotice(`Data ${record.ticketNo} dimuat ke kasir.`);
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
      `${shopSettings.shopName.toUpperCase()} — ${preset.receiptTitle}`,
      ...(shopSettings.address ? [shopSettings.address] : []),
      ...(shopSettings.phone ? [`WA/Telp  : ${shopSettings.phone}`] : []),
      `No. Nota : ${tx.invoiceNo}`,
      `Tanggal  : ${dateStr}`,
      `Pelanggan: ${tx.customerName.trim() || preset.cashierDefaultCustomer}`,
      `${preset.kindLabel}: ${tx.deviceKind}${tx.deviceDetail.trim() && tx.deviceDetail.trim() !== '-' ? ` — ${tx.deviceDetail.trim()}` : ''}`,
      ...(preset.showWarrantyField ? [`Garansi  : ${tx.warranty}`] : []),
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

  const handleChangePrinterSettings = (next: ThermalPrinterSettings) => {
    setPrinterSettings(next);
    savePrinterSettings(next);
  };

  const buildThermalReceiptData = (tx: {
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
  }): ThermalReceiptData => {
    const detail = tx.deviceDetail.trim();
    const metaValue =
      detail && detail !== '-' ? `${tx.deviceKind} - ${detail}` : tx.deviceKind;
    return {
      shopName: shopSettings.shopName,
      receiptTitle: preset.receiptTitle,
      address: shopSettings.address,
      phone: shopSettings.phone,
      invoiceNo: tx.invoiceNo,
      createdAt: tx.createdAt,
      customerName: tx.customerName.trim() || preset.cashierDefaultCustomer,
      metaLabel: preset.kindLabel,
      metaValue,
      warrantyLabel: preset.showWarrantyField ? tx.warranty : undefined,
      paymentMethod: tx.paymentMethod,
      paymentStatus: tx.paymentStatus,
      items: tx.items,
      subtotal: tx.subtotal,
      discount: tx.discount,
      total: tx.total,
      paidAmount: tx.paidAmount,
      remainingBalance: tx.remainingBalance,
      footer: shopSettings.receiptFooter,
    };
  };

  const triggerPrintReceipt = async (
    data: ThermalReceiptData,
    options?: { throwOnError?: boolean }
  ) => {
    setPrintError(null);
    setPrintNotice(null);
    setPrintingReceipt(data);

    if (printerSettings.mode === 'bluetooth' || printerSettings.mode === 'usb') {
      try {
        await printEscPosReceipt(data, printerSettings);
        setPrintNotice(
          `Struk ${data.invoiceNo} dikirim ke printer ${
            printerSettings.mode === 'bluetooth' ? 'Bluetooth' : 'USB'
          }.`
        );
        setTimeout(() => setPrintNotice(null), 4000);
        return;
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Gagal mencetak langsung ke printer thermal.';
        if (options?.throwOnError) {
          throw new Error(msg);
        }
        setPrintError(`${msg} Gunakan mode Browser atau hubungkan ulang di Pengaturan.`);
        setTimeout(() => setPrintError(null), 6000);
        return;
      }
    }

    triggerBrowserThermalPrint(printerSettings.paperWidth);
  };

  const handleTestPrint = async () => {
    const sample = buildSampleReceipt(
      shopSettings.shopName,
      shopSettings.phone,
      shopSettings.address,
      shopSettings.receiptFooter,
      preset.receiptTitle
    );
    await triggerPrintReceipt(sample, { throwOnError: true });
  };

  const handleSaveTransaction = () => {
    if (cart.length === 0) return;
    const autoFullPaid = isSimpleMode && paymentStatus === 'Lunas' && paidNum === 0;
    const effectivePaid = autoFullPaid ? total : paidNum;
    const effectiveRemaining = Math.max(0, total - effectivePaid);
    const effectiveStatus: PaymentStatus =
      effectiveRemaining > 0 ? 'DP' : paymentStatus;

    const record: SavedTransaction = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      invoiceNo,
      createdAt: new Date().toISOString(),
      customerName: customerName.trim() || preset.cashierDefaultCustomer,
      customerPhone: customerPhone.trim(),
      deviceKind,
      deviceDetail: deviceDetail.trim() || '-',
      warranty: preset.showWarrantyField ? warranty : 'Tanpa Garansi',
      paymentMethod,
      paymentStatus: effectiveStatus,
      items: cart,
      subtotal,
      discount,
      total,
      paidAmount: effectivePaid,
      remainingBalance: effectiveStatus === 'DP' ? effectiveRemaining : 0,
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
      const updatedStocks: StockItem[] = [];
      const nextStocks = stockRef.current.map((stock) => {
        const sold = soldStockMap.get(stock.id);
        if (!sold) return stock;
        const updated: StockItem = {
          ...stock,
          quantity: Math.max(0, stock.quantity - sold),
          updatedAt: new Date().toISOString(),
        };
        updatedStocks.push(updated);
        return updated;
      });
      stockRef.current = nextStocks;
      setStockItems(nextStocks);
    }

    const nextTransactions = [record, ...txRef.current];
    txRef.current = nextTransactions;
    setTransactions(nextTransactions);
    markDirtyAndAutoSave();
    setSavedNotice(`Nota ${record.invoiceNo} berhasil disimpan ke riwayat.`);
    trackEvent('outbound_click', `POS Simpan Nota ${record.invoiceNo}`);
    if (printerSettings.autoPrintAfterSave) {
      void triggerPrintReceipt(buildThermalReceiptData(record));
    }
    setInvoiceNo(generateInvoiceNumber());
    setTimeout(() => setSavedNotice(null), 4000);
  };

  const handleMarkSettled = (txId: string) => {
    const target = txRef.current.find((tx) => tx.id === txId);
    if (!target) return;
    const updated: SavedTransaction = {
      ...target,
      paymentStatus: 'Lunas',
      paidAmount: target.total,
      remainingBalance: 0,
    };
    const nextTransactions = txRef.current.map((tx) =>
      tx.id === txId ? updated : tx
    );
    txRef.current = nextTransactions;
    setTransactions(nextTransactions);
    markDirtyAndAutoSave();
  };

  const handleDeleteTx = (txId: string) => {
    if (user?.role !== 'admin_toko') return;
    const nextTransactions = txRef.current.filter((tx) => tx.id !== txId);
    txRef.current = nextTransactions;
    setTransactions(nextTransactions);
    markDirtyAndAutoSave();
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

  // Export handlers defined after summary memos below

  // Summary stats for Beranda POS & History/Rekap
  const activeServiceCount = intakeRecords.filter(
    (r) => !preset.completedStatuses.includes(r.status)
  ).length;
  const readyServiceCount = intakeRecords.filter(
    (r) => r.status === preset.readyStatus
  ).length;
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
  const activePurchaseOrders = purchaseOrders.filter(
    (o) =>
      o.status === 'Draft' ||
      o.status === 'Dipesan' ||
      o.status === 'Diterima Sebagian'
  );
  const poPendingUnits = activePurchaseOrders.reduce(
    (sum, o) =>
      sum +
      o.items.reduce(
        (itemSum, item) => itemSum + Math.max(0, item.qty - item.receivedQty),
        0
      ),
    0
  );

  const methodBreakdown = useMemo(() => {
    const totals: Record<PaymentMethod, number> = { Tunai: 0, QRIS: 0, Transfer: 0 };
    for (const tx of filteredTransactions) {
      totals[tx.paymentMethod] += Math.min(tx.paidAmount, tx.total);
    }
    return totals;
  }, [filteredTransactions]);

  const handleExportReport = async (format: 'excel' | 'pdf') => {
    if (user?.role !== 'admin_toko' || filteredTransactions.length === 0 || exportingFormat) {
      return;
    }
    setExportingFormat(format);
    try {
      const payload = {
        shopSettings,
        businessType,
        period: historyPeriod,
        transactions: filteredTransactions,
        stockItems,
        totalRevenue: filteredRevenue,
        totalReceivable: filteredReceivable,
        methodBreakdown,
      };
      if (format === 'excel') {
        await exportPosReportToExcel(payload);
      } else {
        await exportPosReportToPdf(payload);
      }
      trackEvent('outbound_click', `POS Export ${format.toUpperCase()} (${historyPeriod})`);
    } finally {
      setExportingFormat(null);
    }
  };

  if (!authReady) {
    return (
      <div className="mx-auto mt-16 flex max-w-md flex-col items-center justify-center rounded-2xl border border-zinc-200 bg-white px-6 py-12 text-center dark:border-zinc-800 dark:bg-[#111114]">
        <Loader2
          className="h-6 w-6 animate-spin text-blue-600 dark:text-blue-400"
          aria-hidden="true"
        />
        <p className="mt-3 text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Memeriksa sesi login...
        </p>
      </div>
    );
  }

  if (!user || accountState.kind !== 'ready') {
    return (
      <PosAuthGate
        accountState={accountState}
        onRefreshAccount={refreshAccount}
        onAccountUpdated={handleAccountUpdated}
        onBackHome={onBackHome}
      />
    );
  }

  const isSuperAdmin = user.role === 'super_admin';
  const isStoreAdmin = user.role === 'admin_toko';
  const isEmployee = user.role === 'pengguna';
  const canChooseDeviceLayout = isStoreAdmin || isEmployee;
  const needsReconnect = !isAppsScriptActive && Boolean(linkedSheet) && !accessToken;
  const showSheetsBanner =
    isStoreAdmin &&
    activeSection !== 'pengaturan' &&
    ((!linkedSheet && !isAppsScriptActive) ||
      needsReconnect ||
      ((Boolean(linkedSheet) || isAppsScriptActive) && hasUnsyncedChanges));

  const showSyncFeedback =
    isStoreAdmin &&
    activeSection !== 'pengaturan' &&
    Boolean(syncError || syncNotice);

  const statusBanner = (cloudError || showSyncFeedback || showSheetsBanner) && (
    <div className="no-print space-y-2">
      {cloudError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs leading-relaxed text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{cloudError}</span>
          </div>
          <button
            type="button"
            onClick={() => setCloudError(null)}
            className="shrink-0 font-semibold text-red-700 hover:underline dark:text-red-300"
          >
            Tutup
          </button>
        </div>
      )}
      {isStoreAdmin && activeSection !== 'pengaturan' && syncError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs leading-relaxed text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{syncError}</span>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            {!isAppsScriptActive && linkedSheet && !accessToken && (
              <button
                type="button"
                disabled={isSheetBusy}
                onClick={() => void handleReconnectSheets(true)}
                className="font-semibold text-red-800 underline hover:no-underline dark:text-red-200"
              >
                Berikan Ulang Izin
              </button>
            )}
            <button
              type="button"
              onClick={() => setSyncError(null)}
              className="font-semibold text-red-700 hover:underline dark:text-red-300"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
      {isStoreAdmin && activeSection !== 'pengaturan' && syncNotice && !syncError && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <span>{syncNotice}</span>
        </div>
      )}
      {showSheetsBanner && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
            <span>
              {!linkedSheet && !isAppsScriptActive
                ? 'Hubungkan Google Sheets toko Anda agar data servis, stok, PO, dan nota tersimpan di Drive toko sendiri.'
                : needsReconnect
                  ? hasUnsyncedChanges
                    ? `Ada perubahan belum tersimpan. Aktifkan ulang koneksi ke "${linkedSheet?.title || 'Google Sheets Toko'}".`
                    : `Google Sheets "${linkedSheet?.title || 'Google Sheets Toko'}" belum aktif di sesi ini.`
                  : `Ada perubahan lokal yang belum disimpan ke Google Sheets "${linkedSheet?.title || 'Google Sheets Toko'}".`}
            </span>
          </div>
          {!linkedSheet && !isAppsScriptActive ? (
            <button
              type="button"
              onClick={() => setActiveSection('pengaturan')}
              className="shrink-0 font-semibold text-blue-700 hover:underline dark:text-blue-300"
            >
              Hubungkan Sheets
            </button>
          ) : needsReconnect ? (
            <button
              type="button"
              disabled={isSheetBusy}
              onClick={() => void handleReconnectSheets(false)}
              className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
            >
              {isSheetBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Sambungkan Sheets</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isSheetBusy}
              onClick={() => void handlePushToSheets()}
              className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
            >
              {isSheetBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Simpan ke Sheets</span>
            </button>
          )}
        </div>
      )}
    </div>
  );

  // Super Admin dedicated provider console (zero POS operational clutter)
  if (isSuperAdmin) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-3.5 dark:border-zinc-800">
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex min-h-8 items-center gap-1.5 font-semibold text-zinc-700 transition-colors hover:text-blue-600 dark:text-zinc-300 dark:hover:text-blue-400"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Beranda</span>
            </button>
            <span className="text-zinc-400 dark:text-zinc-600" aria-hidden="true">/</span>
            <span className="font-medium text-zinc-500 dark:text-zinc-400">
              Panel Super Admin
            </span>
          </div>
        </div>

        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Manajemen Toko POS
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Kelola pendaftar toko, atur tempo masa aktif (7 hari, 1/3/6/12 bulan, unlimited), blokir, atau hapus toko.
          </p>
        </div>

        {statusBanner}

        <PosSettingsTab
          user={user}
          storeOwnerUid={null}
          hasAccessToken={false}
          linkedSheet={null}
          hasUnsyncedChanges={false}
          isSheetBusy={false}
          syncNotice={null}
          syncError={null}
          intakeCount={0}
          stockCount={0}
          poCount={0}
          txCount={0}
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
      </div>
    );
  }

  if (canChooseDeviceLayout && showLayoutPicker) {
    return (
      <PosDeviceLayoutPicker
        storeName={shopSettings.shopName}
        lastSavedMode={lastSavedLayout}
        onSelect={handleChangeDeviceLayout}
      />
    );
  }

  const activeLayout: DeviceLayoutMode = canChooseDeviceLayout ? deviceLayout : 'pc';
  const isHpLayout = activeLayout === 'hp';
  const isTabLayout = activeLayout === 'tab';
  const layoutWrapperClass = isHpLayout
    ? 'mx-auto w-full max-w-md'
    : isTabLayout
      ? 'mx-auto w-full max-w-4xl'
      : 'w-full';
  const LAYOUT_ICONS: Record<DeviceLayoutMode, typeof Monitor> = {
    hp: Smartphone,
    tab: Tablet,
    pc: Monitor,
  };

  if (activeSection === 'beranda') {
    return (
      <div className={`${layoutWrapperClass} space-y-4`}>
        {statusBanner}
        <PosBerandaView
          user={user}
          businessType={businessType}
          shopSettings={shopSettings}
          linkedSheet={linkedSheet}
          hasUnsyncedChanges={hasUnsyncedChanges}
          activeServiceCount={activeServiceCount}
          readyServiceCount={readyServiceCount}
          stockCount={stockItems.length}
          lowStockCount={lowStockCount}
          poActiveCount={activePurchaseOrders.length}
          poPendingUnits={poPendingUnits}
          txCount={transactions.length}
          todayRevenue={todayRevenue}
          totalReceivable={totalReceivable}
          onBackHome={onBackHome}
          onSelectSection={setActiveSection}
          onLogout={handleLogout}
          deviceLayout={activeLayout}
          onChangeDeviceLayout={canChooseDeviceLayout ? handleChangeDeviceLayout : undefined}
        />
      </div>
    );
  }

  const sectionMeta: Record<
    Exclude<PosSection, 'beranda'>,
    { title: string; subtitle: string }
  > = {
    service: {
      title: preset.intakeHeading,
      subtitle: preset.intakeSubheading,
    },
    kasir: {
      title: preset.cashierTitle,
      subtitle: preset.cashierSubtitle,
    },
    stok: {
      title: preset.stockHeading,
      subtitle: preset.stockSubheading,
    },
    po: {
      title: 'Purchase Order (PO)',
      subtitle: 'Buat pesanan restock ke supplier, kirim daftar PO, dan terima barang langsung ke Stok.',
    },
    riwayat: {
      title: 'History & Rekap',
      subtitle: 'Pantau riwayat nota, rekap omzet per periode, pelunasan DP, dan ekspor CSV.',
    },
    pengaturan: {
      title: 'Pengaturan POS',
      subtitle:
        user.role === 'super_admin'
          ? 'Kelola toko terdaftar, mode persetujuan, dan profil nota.'
          : user.role === 'admin_toko'
            ? 'Kelola karyawan toko, profil toko, format nota, dan cadangan data.'
            : 'Lihat informasi akun dan profil toko.',
    },
  };

  const IntakeIcon = businessType === 'fnb' ? UtensilsCrossed : Wrench;
  const stockNavLabel =
    businessType === 'fnb'
      ? 'Menu'
      : businessType === 'retail'
        ? 'Produk'
        : preset.stockTabLabel;
  const allNavItems: Array<{
    id: Exclude<PosSection, 'beranda'>;
    label: string;
    icon: typeof Wrench;
  }> = isSimpleMode
    ? [
        { id: 'kasir', label: 'Kasir', icon: Receipt },
        ...(preset.showIntakeTab
          ? [{ id: 'service' as const, label: preset.intakeTabLabel, icon: IntakeIcon }]
          : []),
        { id: 'stok', label: stockNavLabel, icon: Boxes },
        { id: 'riwayat', label: 'Riwayat', icon: History },
        { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
      ]
    : [
        ...(preset.showIntakeTab
          ? [{ id: 'service' as const, label: preset.intakeTabLabel, icon: IntakeIcon }]
          : []),
        { id: 'kasir', label: 'Kasir', icon: Receipt },
        { id: 'stok', label: stockNavLabel, icon: Boxes },
        { id: 'po', label: 'PO', icon: ClipboardList },
        { id: 'riwayat', label: 'History / Rekap', icon: History },
        { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
      ];
  const navItems = isEmployee
    ? allNavItems.filter((item) => item.id !== 'po')
    : allNavItems;

  return (
    <div className={`${layoutWrapperClass} ${isHpLayout ? 'space-y-4' : isTabLayout ? 'space-y-5' : 'space-y-6'}`}>
      {/* Single Unified Navigation Row: Breadcrumb on Left + Layout Switcher + POS Menus on Right */}
      <div
        className={`no-print border-b border-zinc-200 dark:border-zinc-800 ${
          isHpLayout
            ? 'space-y-2 pb-2.5'
            : 'flex flex-wrap items-center justify-between gap-2.5 pb-3'
        }`}
      >
        <div className={`flex items-center justify-between gap-2 text-xs ${isHpLayout ? 'w-full' : ''}`}>
          <div className="flex min-w-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveSection('beranda')}
              className="inline-flex min-h-8 shrink-0 items-center gap-1.5 font-semibold text-zinc-700 transition-colors hover:text-blue-600 dark:text-zinc-300 dark:hover:text-blue-400"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isHpLayout ? 'Beranda' : 'Beranda POS'}</span>
            </button>
            <span className="text-zinc-400 dark:text-zinc-600" aria-hidden="true">
              /
            </span>
            <span className="truncate font-medium text-zinc-500 dark:text-zinc-400">
              {navItems.find((n) => n.id === activeSection)?.label}
            </span>
            {user.branch && !isHpLayout && (
              <span className="ml-1 rounded-md border border-zinc-200 bg-[#FAFAFA] px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-300">
                {user.branch}
              </span>
            )}
          </div>

          {isHpLayout && canChooseDeviceLayout && (
            <div
              role="group"
              aria-label="Mode tampilan perangkat"
              className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-zinc-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-[#111114]"
            >
              {DEVICE_LAYOUT_OPTIONS.map((opt) => {
                const Icon = LAYOUT_ICONS[opt.id];
                const active = deviceLayout === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleChangeDeviceLayout(opt.id)}
                    title={`Tampilan ${opt.label}`}
                    className={`inline-flex min-h-7 items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold transition-colors ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
                    }`}
                  >
                    <Icon className="h-3 w-3" aria-hidden="true" />
                    <span>{opt.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className={`flex items-center gap-2 ${isHpLayout ? 'w-full' : 'flex-wrap'}`}>
          {!isHpLayout && canChooseDeviceLayout && (
            <div
              role="group"
              aria-label="Mode tampilan perangkat"
              className="inline-flex items-center gap-0.5 rounded-lg border border-zinc-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-[#111114]"
            >
              {DEVICE_LAYOUT_OPTIONS.map((opt) => {
                const Icon = LAYOUT_ICONS[opt.id];
                const active = deviceLayout === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleChangeDeviceLayout(opt.id)}
                    title={`Tampilan ${opt.label}`}
                    className={`inline-flex min-h-7 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
                    }`}
                  >
                    <Icon className="h-3 w-3" aria-hidden="true" />
                    <span>{opt.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div
            role="tablist"
            aria-label="Menu POS"
            className={`inline-flex items-center gap-1 rounded-lg bg-zinc-200/75 p-1 dark:bg-zinc-900 ${
              isHpLayout ? 'w-full overflow-x-auto flex-nowrap' : 'flex-wrap'
            }`}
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
                  className={`inline-flex min-h-8 items-center gap-1.5 rounded-md font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    isHpLayout ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
                  } ${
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
      </div>

      {/* Compact Section Heading */}
      <div className="no-print">
        <h1
          className={`font-display font-bold tracking-tight text-zinc-950 dark:text-zinc-50 ${
            isHpLayout ? 'text-xl' : 'text-2xl'
          }`}
        >
          {sectionMeta[activeSection].title}
        </h1>
        {!isHpLayout && (
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            {sectionMeta[activeSection].subtitle}
          </p>
        )}
      </div>

      {statusBanner}

      {activeSection === 'service' && preset.showIntakeTab ? (
        <PosIntakeTab
          records={intakeRecords}
          businessType={businessType}
          shopName={shopSettings.shopName}
          canDelete={!isEmployee}
          onRecordsChange={handleIntakeRecordsChange}
          onSendToCashier={handleSendToCashier}
          deviceLayout={activeLayout}
        />
      ) : activeSection === 'stok' ? (
        <PosStockTab
          items={stockItems}
          businessType={businessType}
          canManage={isStoreAdmin}
          deviceLayout={activeLayout}
          onItemsChange={handleStockItemsChange}
          onOpenPo={isStoreAdmin ? () => setActiveSection('po') : undefined}
        />
      ) : activeSection === 'po' && isStoreAdmin ? (
        <PosPurchaseOrderTab
          orders={purchaseOrders}
          stockItems={stockItems}
          shopSettings={shopSettings}
          businessType={businessType}
          onOrdersChange={handlePurchaseOrdersChange}
          onReceiveOrderItems={handleReceivePoItems}
          deviceLayout={activeLayout}
        />
      ) : activeSection === 'pengaturan' ? (
        <PosSettingsTab
          user={user}
          businessType={businessType}
          storeOwnerUid={activeStore?.ownerUid ?? null}
          storePlanType={activeStore?.planType ?? null}
          storeExpiresAt={activeStore?.expiresAt ?? null}
          hasAccessToken={Boolean(accessToken)}
          linkedSheet={linkedSheet}
          hasUnsyncedChanges={hasUnsyncedChanges}
          isSheetBusy={isSheetBusy}
          syncNotice={syncNotice}
          syncError={syncError}
          intakeCount={intakeRecords.length}
          stockCount={stockItems.length}
          poCount={purchaseOrders.length}
          txCount={transactions.length}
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
          printerSettings={printerSettings}
          onChangePrinterSettings={handleChangePrinterSettings}
          onTestPrint={handleTestPrint}
          appsScriptConfig={appsScriptConfig}
          onConnectAppsScript={handleConnectAppsScript}
          onDisconnectAppsScript={handleDisconnectAppsScript}
          deviceLayout={activeLayout}
          onChangeDeviceLayout={canChooseDeviceLayout ? handleChangeDeviceLayout : undefined}
        />
      ) : activeSection === 'kasir' ? (
        <div className="space-y-4">
          {isHpLayout && (
            <div className="no-print grid grid-cols-2 gap-1.5 rounded-xl bg-zinc-200/80 p-1 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => setHpCashierPane('catalog')}
                aria-pressed={hpCashierPane === 'catalog'}
                className={`min-h-10 rounded-lg text-xs font-semibold transition-colors ${
                  hpCashierPane === 'catalog'
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                Katalog ({filteredCatalog.length})
              </button>
              <button
                type="button"
                onClick={() => setHpCashierPane('cart')}
                aria-pressed={hpCashierPane === 'cart'}
                className={`min-h-10 rounded-lg text-xs font-semibold transition-colors ${
                  hpCashierPane === 'cart'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-zinc-700 dark:text-zinc-300'
                }`}
              >
                Keranjang ({cart.reduce((sum, i) => sum + i.qty, 0)})
              </button>
            </div>
          )}

          <div
            className={
              isHpLayout
                ? 'grid grid-cols-1 gap-4'
                : isTabLayout
                  ? 'grid grid-cols-1 gap-5 md:grid-cols-12'
                  : 'grid grid-cols-1 gap-8 lg:grid-cols-12'
            }
          >
            {/* LEFT COLUMN: Service & Sparepart Catalog + Custom Item */}
            <div
              className={`no-print space-y-5 ${
                isHpLayout
                  ? hpCashierPane === 'cart'
                    ? 'hidden'
                    : 'block'
                  : isTabLayout
                    ? 'md:col-span-6'
                    : 'lg:col-span-7'
              }`}
            >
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
                  placeholder={
                    businessType === 'fnb'
                      ? 'Cari menu makanan, minuman, snack...'
                      : businessType === 'retail'
                        ? 'Cari nama produk atau kategori...'
                        : 'Cari servis HP, laptop, sparepart...'
                  }
                  className="min-h-11 w-full rounded-xl border border-zinc-200 bg-white pl-10 pr-4 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100 dark:placeholder:text-zinc-500"
                />
              </div>

              <div
                role="group"
                aria-label="Filter kategori"
                className={`flex items-center gap-1.5 ${
                  isHpLayout
                    ? 'flex-nowrap overflow-x-auto pb-1 -mx-1 px-1'
                    : 'flex-wrap'
                }`}
              >
                {cashierCategories.map((category) => {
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
            {filteredCatalog.length === 0 ? (
              <div className="rounded-2xl border border-zinc-200 bg-white px-6 py-12 text-center dark:border-zinc-800 dark:bg-[#111114]">
                <p className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  {stockItems.length === 0 && isSimpleMode
                    ? `Belum ada ${preset.stockItemUnitLabel} di katalog`
                    : `Tidak ada ${preset.stockItemUnitLabel} yang cocok`}
                </p>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  {stockItems.length === 0 && isSimpleMode
                    ? isStoreAdmin
                      ? `Tambahkan ${preset.stockItemUnitLabel} dulu agar bisa langsung dipilih di kasir.`
                      : `Minta pemilik toko menambahkan daftar ${preset.stockItemUnitLabel}.`
                    : 'Coba ubah kata kunci pencarian atau pilih kategori lain.'}
                </p>
                {stockItems.length === 0 && isSimpleMode && isStoreAdmin && (
                  <button
                    type="button"
                    onClick={() => setActiveSection('stok')}
                    className="mt-4 inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Tambah {businessType === 'fnb' ? 'Menu' : 'Produk'}</span>
                  </button>
                )}
              </div>
            ) : (
              <div
                className={
                  isHpLayout
                    ? 'grid grid-cols-1 gap-2'
                    : isTabLayout
                      ? 'grid grid-cols-1 gap-2.5 sm:grid-cols-2'
                      : 'grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3'
                }
              >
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
                      className={
                        isHpLayout
                          ? 'group flex min-h-13 w-full items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-left transition-colors hover:border-blue-600 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-blue-600 dark:border-zinc-800 dark:bg-[#111114] dark:hover:border-blue-400'
                          : 'group flex min-h-22 flex-col justify-between rounded-xl border border-zinc-200 bg-white p-4 text-left transition-colors hover:border-blue-600 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-blue-600 dark:border-zinc-800 dark:bg-[#111114] dark:hover:border-blue-400'
                      }
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                          {service.category}
                          {typeof service.stockQty === 'number' &&
                            ` · Sisa ${service.stockQty}`}
                        </p>
                        <p
                          className={`truncate font-semibold text-zinc-900 transition-colors group-hover:text-blue-600 dark:text-zinc-100 dark:group-hover:text-blue-400 ${
                            isHpLayout ? 'text-xs' : 'mt-1 text-sm'
                          }`}
                        >
                          {service.name}
                        </p>
                      </div>
                      <p
                        className={`shrink-0 font-mono font-semibold text-zinc-900 tabular-nums dark:text-zinc-100 ${
                          isHpLayout ? 'text-xs' : 'mt-2.5 text-sm'
                        }`}
                      >
                        {formatRupiah(service.price)}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Custom Item Form (collapsible in simple mode or HP layout) */}
            <div className={`border-t border-zinc-200 dark:border-zinc-800 ${isHpLayout ? 'pt-3.5' : 'pt-5'}`}>
              {isSimpleMode || isHpLayout ? (
                <button
                  type="button"
                  onClick={() => setShowCustomItem((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                >
                  {showCustomItem ? (
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {showCustomItem
                      ? `Tutup item manual`
                      : `Tambah ${isSimpleMode ? preset.cashierItemLabel.toLowerCase() : 'jasa / sparepart'} manual`}
                  </span>
                </button>
              ) : (
                <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Tambah Jasa / Sparepart Kustom
                </p>
              )}

              {(!(isSimpleMode || isHpLayout) || showCustomItem) && (
                <form
                  onSubmit={handleAddCustomItem}
                  className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-12"
                >
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder={
                      businessType === 'fnb'
                        ? 'Contoh: Kopi Tubruk / Extra Topping'
                        : businessType === 'retail'
                          ? 'Contoh: Kantong Belanja / Produk Custom'
                          : 'Contoh: Ganti LCD MacBook Air M1'
                    }
                    className="min-h-10 rounded-lg border border-zinc-200 bg-white px-3 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none sm:col-span-5 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100"
                  />
                  <select
                    aria-label="Kategori item kustom"
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    className="min-h-10 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none sm:col-span-3 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100"
                  >
                    {cashierCategories
                      .filter((cat) => cat !== 'Semua')
                      .map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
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
              )}
            </div>

            {isHpLayout && cart.length > 0 && (
              <div className="no-print sticky bottom-3 z-20 pt-1">
                <button
                  type="button"
                  onClick={() => setHpCashierPane('cart')}
                  className="flex min-h-11 w-full items-center justify-between rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg transition-colors hover:bg-blue-700"
                >
                  <span>
                    {cart.reduce((sum, i) => sum + i.qty, 0)} item · Lihat Keranjang
                  </span>
                  <span className="font-mono tabular-nums">{formatRupiah(total)}</span>
                </button>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: Customer / Device Info + Active Cart & Checkout */}
          <div
            className={
              isHpLayout
                ? hpCashierPane === 'catalog'
                  ? 'hidden'
                  : 'block'
                : isTabLayout
                  ? 'md:col-span-6'
                  : 'lg:col-span-5'
            }
          >
            <div
              className={`rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#111114] ${
                isHpLayout ? 'p-4' : 'p-6'
              }`}
            >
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
              {isSimpleMode ? (
                <div className="mt-4 space-y-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
                  {businessType === 'fnb' && (
                    <div className="grid grid-cols-3 gap-1.5">
                      {preset.kindOptions.map((opt) => {
                        const active = deviceKind === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setDeviceKind(opt)}
                            aria-pressed={active}
                            className={`min-h-9 rounded-lg border px-2 py-1.5 text-xs font-semibold transition-colors ${
                              active
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-zinc-200 bg-[#FAFAFA] text-zinc-700 hover:border-zinc-300 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-300'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <input
                    id="pos-customer-name"
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder={
                      businessType === 'fnb'
                        ? 'No. Meja / Nama Tamu (opsional)'
                        : 'Nama Pelanggan (opsional)'
                    }
                    className="block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                  />

                  <button
                    type="button"
                    onClick={() => setShowOrderExtra((prev) => !prev)}
                    className="no-print inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                  >
                    {showOrderExtra ? (
                      <ChevronUp className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3 w-3" aria-hidden="true" />
                    )}
                    <span>
                      {showOrderExtra
                        ? 'Sembunyikan catatan'
                        : businessType === 'fnb'
                          ? 'Catatan dapur / WhatsApp'
                          : 'Catatan / WhatsApp / saluran'}
                    </span>
                  </button>

                  {showOrderExtra && (
                    <div className="space-y-2.5 pt-1">
                      <input
                        id="pos-device-detail"
                        type="text"
                        value={deviceDetail}
                        onChange={(e) => setDeviceDetail(e.target.value)}
                        placeholder={preset.cashierDetailPlaceholder}
                        className="block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-1.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                      />
                      <div
                        className={`grid grid-cols-1 gap-2.5 ${
                          businessType === 'retail' ? 'sm:grid-cols-2' : ''
                        }`}
                      >
                        <input
                          id="pos-customer-phone"
                          type="tel"
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          placeholder="No. WhatsApp (opsional)"
                          className="block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-1.5 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                        />
                        {businessType === 'retail' && (
                          <select
                            id="pos-device-kind"
                            aria-label={preset.kindLabel}
                            value={deviceKind}
                            onChange={(e) => setDeviceKind(e.target.value as DeviceKind)}
                            className="block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-2.5 py-1.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                          >
                            {preset.kindOptions.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className={`border-b border-zinc-200 dark:border-zinc-800 ${isHpLayout ? 'mt-3 pb-3' : 'mt-4 space-y-3 pb-5'}`}>
                  {isHpLayout && (
                    <button
                      type="button"
                      onClick={() => setShowHpCustomerMeta((prev) => !prev)}
                      className="no-print flex w-full items-center justify-between rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-left text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-300"
                    >
                      <span className="truncate">
                        {customerName.trim()
                          ? `${customerName.trim()} · ${deviceKind}`
                          : `Info Pelanggan & ${preset.kindLabel}`}
                      </span>
                      {showHpCustomerMeta ? (
                        <ChevronUp className="h-3.5 w-3.5 shrink-0 text-zinc-400" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-zinc-400" aria-hidden="true" />
                      )}
                    </button>
                  )}
                  {(!isHpLayout || showHpCustomerMeta) && (
                    <div className={`space-y-3 ${isHpLayout ? 'mt-2.5' : ''}`}>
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
                        placeholder={preset.cashierDefaultCustomer}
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

                  <div
                    className={`grid grid-cols-1 gap-2.5 ${
                      preset.showWarrantyField ? 'sm:grid-cols-2' : ''
                    }`}
                  >
                    <div>
                      <label
                        htmlFor="pos-device-kind"
                        className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
                      >
                        {preset.kindLabel}
                      </label>
                      <select
                        id="pos-device-kind"
                        value={deviceKind}
                        onChange={(e) => setDeviceKind(e.target.value as DeviceKind)}
                        className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-2.5 py-1.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                      >
                        {preset.kindOptions.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                    {preset.showWarrantyField && (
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
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="pos-device-detail"
                      className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
                    >
                      {preset.cashierDetailLabel}
                    </label>
                    <input
                      id="pos-device-detail"
                      type="text"
                      value={deviceDetail}
                      onChange={(e) => setDeviceDetail(e.target.value)}
                      placeholder={preset.cashierDetailPlaceholder}
                      className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-1.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                    />
                  </div>
                    </div>
                  )}
                </div>
              )}

              {/* Cart Items */}
              <div className="border-b border-zinc-200 py-4 dark:border-zinc-800">
                {cart.length === 0 ? (
                  <p className="py-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
                    {businessType === 'fnb'
                      ? 'Ketuk menu di sebelah kiri untuk mulai pesanan.'
                      : businessType === 'retail'
                        ? 'Ketuk produk di sebelah kiri untuk menambahkan ke keranjang.'
                        : 'Pilih layanan atau sparepart di kiri untuk menambahkan ke nota.'}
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
                              className="inline-flex h-8 w-8 items-center justify-center text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="min-w-6 text-center font-mono text-xs font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                              {item.qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateItemQty(item.id, 1)}
                              aria-label={`Tambah jumlah ${item.name}`}
                              className="inline-flex h-8 w-8 items-center justify-center text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                            >
                              <Plus className="h-3.5 w-3.5" />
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
                {isSimpleMode ? (
                  <>
                    {/* Payment Method Buttons */}
                    <div className="no-print">
                      <span className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        Metode Bayar
                      </span>
                      <div className="mt-1.5 flex gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-900">
                        {(['Tunai', 'QRIS', 'Transfer'] as const).map((method) => (
                          <button
                            key={method}
                            type="button"
                            onClick={() => {
                              setPaymentMethod(method);
                              if (method !== 'Tunai') {
                                setPaidInput(String(total));
                                setPaymentStatus('Lunas');
                              }
                            }}
                            className={`min-h-9 flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors ${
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

                    {/* Cash received + quick amounts (only for Tunai) */}
                    {paymentMethod === 'Tunai' && (
                      <div className="space-y-2">
                        <label
                          htmlFor="pos-paid-amount"
                          className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
                        >
                          Uang Diterima (Rp)
                        </label>
                        <input
                          id="pos-paid-amount"
                          type="number"
                          min="0"
                          value={paidInput}
                          onChange={(e) => setPaidInput(e.target.value)}
                          placeholder="Kosongkan untuk uang pas"
                          className="block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-sm text-zinc-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                        />
                        <div className="no-print flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setPaidInput(String(total));
                              setPaymentStatus('Lunas');
                            }}
                            className="min-h-8 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 transition-colors hover:bg-blue-100 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300"
                          >
                            Uang Pas
                          </button>
                          {[20000, 50000, 100000, 200000].map((amt) => (
                            <button
                              key={amt}
                              type="button"
                              onClick={() => setPaidInput(String(amt))}
                              className="min-h-8 rounded-md border border-zinc-200 px-2.5 py-1 font-mono text-[11px] text-zinc-700 tabular-nums transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:border-zinc-800 dark:text-zinc-300 dark:hover:text-zinc-100"
                            >
                              {amt / 1000}rb
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Collapsible Discount / DP */}
                    <div className="no-print">
                      <button
                        type="button"
                        onClick={() => setShowDiscountAndDp((prev) => !prev)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                      >
                        {showDiscountAndDp ? (
                          <ChevronUp className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-3 w-3" aria-hidden="true" />
                        )}
                        <span>
                          {showDiscountAndDp
                            ? 'Sembunyikan diskon / DP'
                            : 'Tambah diskon atau DP'}
                        </span>
                      </button>

                      {showDiscountAndDp && (
                        <div className="mt-2.5 grid grid-cols-2 gap-3">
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
                      )}
                    </div>
                  </>
                ) : (
                  <>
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
                  </>
                )}

                {/* Grand Total Display */}
                <div className="flex items-baseline justify-between border-t border-zinc-200 pt-4 dark:border-zinc-800">
                  <div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">Total Tagihan</p>
                    <p className="font-display text-2xl font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
                      {formatRupiah(total)}
                    </p>
                  </div>
                  {(!isSimpleMode || paidNum > 0) && (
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
                  )}
                </div>

                {savedNotice && (
                  <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{savedNotice}</span>
                  </p>
                )}

                {printNotice && (
                  <p className="no-print flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    <Printer className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{printNotice}</span>
                  </p>
                )}

                {printError && (
                  <p className="no-print flex items-start gap-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{printError}</span>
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
                    <span>{isSimpleMode ? 'Bayar & Simpan' : 'Simpan Transaksi'}</span>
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
                    onClick={() => {
                      const autoFullPaid =
                        isSimpleMode && paymentStatus === 'Lunas' && paidNum === 0;
                      const effectivePaid = autoFullPaid ? total : paidNum;
                      const effectiveRemaining = Math.max(0, total - effectivePaid);
                      void triggerPrintReceipt(
                        buildThermalReceiptData({
                          invoiceNo,
                          customerName,
                          deviceKind,
                          deviceDetail,
                          warranty,
                          paymentMethod,
                          paymentStatus:
                            effectiveRemaining > 0 ? 'DP' : paymentStatus,
                          items: cart,
                          subtotal,
                          discount,
                          total,
                          paidAmount: effectivePaid,
                          remainingBalance: effectiveRemaining,
                        })
                      );
                    }}
                    title={`Cetak struk ${printerSettings.paperWidth} (${
                      printerSettings.mode === 'bluetooth'
                        ? 'Bluetooth'
                        : printerSettings.mode === 'usb'
                          ? 'USB'
                          : 'Browser'
                    })`}
                    aria-label="Cetak struk thermal"
                    className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-800 transition-colors hover:border-blue-600 hover:text-blue-600 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
                  >
                    <Printer className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
          </div>
        </div>
      ) : (
        /* RIWAYAT TRANSAKSI & REKAP KASIR */
        <div className={isHpLayout ? 'space-y-3.5' : 'space-y-6'}>
          {/* Period Filter & Search */}
          <div className={`flex flex-col ${isHpLayout ? 'gap-2.5' : 'gap-3 sm:flex-row sm:items-center sm:justify-between'}`}>
            <div className="flex items-center justify-between gap-2">
              <div
                role="group"
                aria-label="Filter periode rekap"
                className={`flex items-center gap-1.5 ${
                  isHpLayout ? 'flex-nowrap overflow-x-auto pb-0.5 -mx-1 px-1' : 'flex-wrap'
                }`}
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
                      className={`rounded-lg font-medium transition-colors whitespace-nowrap shrink-0 ${
                        isHpLayout ? 'min-h-8 px-2.5 py-1 text-[11px]' : 'min-h-9 px-3 py-1.5 text-xs'
                      } ${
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
            </div>

            <div className={`relative w-full ${isHpLayout ? '' : 'sm:max-w-xs'}`}>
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
                placeholder={isHpLayout ? 'Cari nota atau pelanggan...' : 'Cari nota, pelanggan, perangkat...'}
                className="min-h-9 w-full rounded-lg border border-zinc-200 bg-white pl-9 pr-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100"
              />
            </div>
          </div>

          {/* Summary Strip */}
          {isEmployee ? (
            <div
              className={`flex flex-wrap items-center justify-between gap-3 border-y border-zinc-200 dark:border-zinc-800 ${
                isHpLayout ? 'py-2.5' : 'py-5'
              }`}
            >
              <div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Transaksi</p>
                <p className={`font-display font-bold text-zinc-950 tabular-nums dark:text-zinc-50 ${isHpLayout ? 'text-lg' : 'mt-1 text-2xl'}`}>
                  {filteredTransactions.length}
                </p>
              </div>
              {!isHpLayout && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Rekap omzet, ekspor laporan, dan hapus nota hanya tersedia untuk pemilik toko.
                </p>
              )}
            </div>
          ) : isHpLayout ? (
            <div className="space-y-2 rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 dark:border-zinc-800 dark:bg-[#111114]">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Pemasukan</p>
                  <p className="font-display text-lg font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
                    {formatRupiah(filteredRevenue)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Transaksi</p>
                  <p className="font-display text-lg font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
                    {filteredTransactions.length}
                  </p>
                </div>
              </div>
              <p className="font-mono text-[10px] text-zinc-500 tabular-nums dark:text-zinc-400">
                Tunai {formatRupiah(methodBreakdown.Tunai)} · QRIS {formatRupiah(methodBreakdown.QRIS)} · Tf {formatRupiah(methodBreakdown.Transfer)}
                {filteredReceivable > 0 && (
                  <span className="font-semibold text-amber-600 dark:text-amber-400">
                    {' '}· DP {formatRupiah(filteredReceivable)}
                  </span>
                )}
              </p>
              <div className="grid grid-cols-2 gap-1.5 border-t border-zinc-100 pt-2 dark:border-zinc-800/80">
                <button
                  type="button"
                  disabled={filteredTransactions.length === 0 || Boolean(exportingFormat)}
                  onClick={() => void handleExportReport('excel')}
                  className="inline-flex min-h-8 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-[#FAFAFA] px-2.5 py-1 text-[11px] font-semibold text-zinc-800 transition-colors hover:border-emerald-600 hover:text-emerald-700 disabled:opacity-50 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-200"
                >
                  {exportingFormat === 'excel' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  )}
                  <span>Excel</span>
                </button>
                <button
                  type="button"
                  disabled={filteredTransactions.length === 0 || Boolean(exportingFormat)}
                  onClick={() => void handleExportReport('pdf')}
                  className="inline-flex min-h-8 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-[#FAFAFA] px-2.5 py-1 text-[11px] font-semibold text-zinc-800 transition-colors hover:border-red-600 hover:text-red-700 disabled:opacity-50 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-200"
                >
                  {exportingFormat === 'pdf' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <FileText className="h-3.5 w-3.5 text-red-600 dark:text-red-400" aria-hidden="true" />
                  )}
                  <span>PDF</span>
                </button>
              </div>
            </div>
          ) : (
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
              <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                <button
                  type="button"
                  disabled={filteredTransactions.length === 0 || Boolean(exportingFormat)}
                  onClick={() => void handleExportReport('excel')}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:border-emerald-600 hover:text-emerald-700 disabled:opacity-50 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-200 dark:hover:border-emerald-400"
                >
                  {exportingFormat === 'excel' ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  )}
                  <span>Excel</span>
                </button>
                <button
                  type="button"
                  disabled={filteredTransactions.length === 0 || Boolean(exportingFormat)}
                  onClick={() => void handleExportReport('pdf')}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:border-red-600 hover:text-red-700 disabled:opacity-50 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-200 dark:hover:border-red-400"
                >
                  {exportingFormat === 'pdf' ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <FileText className="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />
                  )}
                  <span>PDF</span>
                </button>
              </div>
            </div>
          )}

          {filteredTransactions.length === 0 ? (
            <div className={`rounded-2xl border border-zinc-200 bg-white text-center dark:border-zinc-800 dark:bg-[#111114] ${isHpLayout ? 'px-4 py-10' : 'px-6 py-14'}`}>
              <p className={`font-display font-semibold text-zinc-900 dark:text-zinc-100 ${isHpLayout ? 'text-sm' : 'text-lg'}`}>
                Belum ada transaksi pada periode ini
              </p>
              {!isHpLayout && (
                <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
                  Catat dan simpan transaksi di menu Kasir untuk melihat riwayat dan rekap di sini.
                </p>
              )}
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

                if (isHpLayout) {
                  const isOpen = expandedHpTxId === tx.id;
                  const totalQty = tx.items.reduce((sum, i) => sum + i.qty, 0);
                  return (
                    <div key={tx.id}>
                      <button
                        type="button"
                        onClick={() => setExpandedHpTxId(isOpen ? null : tx.id)}
                        aria-expanded={isOpen}
                        className="flex w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/60"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-xs font-semibold text-zinc-950 dark:text-zinc-50">
                              {tx.customerName}
                            </p>
                            <span className="shrink-0 font-mono text-xs font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
                              {formatRupiah(tx.total)}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                            <span className="truncate tabular-nums">
                              {formattedDate} · {tx.paymentMethod} · {totalQty} item
                            </span>
                            <span
                              className={`shrink-0 font-semibold ${
                                tx.paymentStatus === 'Lunas'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {tx.paymentStatus === 'Lunas' ? 'Lunas' : 'DP'}
                            </span>
                          </div>
                        </div>
                        {isOpen ? (
                          <ChevronUp className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
                        )}
                      </button>

                      {isOpen && (
                        <div className="space-y-2.5 border-t border-zinc-100 bg-[#FAFAFA] px-3.5 py-2.5 text-xs dark:border-zinc-800/80 dark:bg-[#09090B]">
                          <p className="font-mono text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
                            {tx.invoiceNo}
                            {tx.deviceDetail && tx.deviceDetail !== '-' ? ` · ${tx.deviceDetail}` : ''}
                            {tx.paymentStatus === 'DP' && (
                              <span className="font-semibold text-amber-600 dark:text-amber-400">
                                {' '}· Sisa {formatRupiah(tx.remainingBalance)}
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-zinc-700 dark:text-zinc-300">
                            {tx.items.map((i) => `${i.name} (${i.qty}×)`).join(' · ')}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {tx.paymentStatus === 'DP' && (
                              <button
                                type="button"
                                onClick={() => handleMarkSettled(tx.id)}
                                className="min-h-8 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                              >
                                Lunasi
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleCopy(tx.id, buildReceiptText(tx))}
                              className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-300"
                            >
                              {copiedKey === tx.id ? (
                                <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              <span>{copiedKey === tx.id ? 'Tersalin' : 'Nota'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void triggerPrintReceipt(buildThermalReceiptData(tx))
                              }
                              className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-300"
                            >
                              <Printer className="h-3 w-3" aria-hidden="true" />
                              <span>Cetak</span>
                            </button>
                            {isStoreAdmin && (
                              <button
                                type="button"
                                onClick={() => handleDeleteTx(tx.id)}
                                aria-label={`Hapus transaksi ${tx.invoiceNo}`}
                                className="ml-auto inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                }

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
                        onClick={() =>
                          void triggerPrintReceipt(buildThermalReceiptData(tx))
                        }
                        title={`Cetak ulang struk ${printerSettings.paperWidth}`}
                        aria-label={`Cetak ulang nota ${tx.invoiceNo}`}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:border-blue-600 hover:text-blue-600 dark:border-zinc-800 dark:text-zinc-300"
                      >
                        <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Cetak</span>
                      </button>

                      {isStoreAdmin && (
                        <button
                          type="button"
                          onClick={() => handleDeleteTx(tx.id)}
                          aria-label={`Hapus transaksi ${tx.invoiceNo}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {printNotice && (
            <p className="no-print flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <Printer className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{printNotice}</span>
            </p>
          )}
          {printError && (
            <p className="no-print flex items-start gap-1.5 text-xs font-medium text-red-600 dark:text-red-400">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{printError}</span>
            </p>
          )}
        </div>
      )}

      <PosThermalReceipt
        receipt={printingReceipt}
        paperWidth={printerSettings.paperWidth}
      />
    </div>
  );
}
