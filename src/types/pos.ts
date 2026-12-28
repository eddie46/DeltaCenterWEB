export type StoreBusinessType = 'service' | 'fnb' | 'retail';

export type DeviceKind =
  | 'HP'
  | 'Laptop'
  | 'Elektronik Lainnya'
  | 'Dine-in'
  | 'Takeaway'
  | 'Delivery'
  | 'Penjualan Langsung';
export type PaymentMethod = 'Tunai' | 'QRIS' | 'Transfer';
export type PaymentStatus = 'Lunas' | 'DP';

export type RepairStatus =
  | 'Antri Cek'
  | 'Sedang Dikerjakan'
  | 'Menunggu Sparepart'
  | 'Menunggu Diproses'
  | 'Sedang Disiapkan'
  | 'Siap Saji'
  | 'Selesai'
  | 'Sudah Diambil';

export type StockCategory =
  | 'Sparepart HP'
  | 'Sparepart Laptop'
  | 'Aksesoris'
  | 'Elektronik & Lainnya'
  | 'Makanan'
  | 'Minuman'
  | 'Snack & Dessert'
  | 'Paket / Combo'
  | 'Produk Utama'
  | 'Kebutuhan Harian'
  | 'Perlengkapan'
  | 'Lainnya';

export interface StockItem {
  id: string;
  sku: string;
  name: string;
  category: StockCategory;
  buyPrice: number;
  sellPrice: number;
  quantity: number;
  minStock: number;
  updatedAt: string;
}

export interface CartItem {
  id: string;
  stockItemId?: string;
  name: string;
  category: string;
  price: number;
  qty: number;
}

export interface SavedTransaction {
  id: string;
  invoiceNo: string;
  createdAt: string;
  customerName: string;
  customerPhone: string;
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
}

export interface IntakeRecord {
  id: string;
  ticketNo: string;
  receivedAt: string;
  customerName: string;
  customerPhone: string;
  deviceKind: DeviceKind;
  deviceModel: string;
  serialOrImei: string;
  complaint: string;
  physicalCondition: string;
  accessories: string[];
  estimatedCost: number;
  deposit: number;
  estimatedDone: string;
  status: RepairStatus;
}

export interface PosShopSettings {
  shopName: string;
  tagline: string;
  phone: string;
  address: string;
  defaultWarranty: string;
  receiptFooter: string;
}

export interface LinkedSpreadsheet {
  id: string;
  title: string;
  url: string;
  lastSyncedAt?: string;
}

export type PurchaseOrderStatus =
  | 'Draft'
  | 'Dipesan'
  | 'Diterima Sebagian'
  | 'Selesai'
  | 'Dibatalkan';

export interface PurchaseOrderItem {
  id: string;
  stockItemId?: string;
  sku?: string;
  name: string;
  category: StockCategory;
  qty: number;
  receivedQty: number;
  unitCost: number;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  createdAt: string;
  supplierName: string;
  supplierPhone: string;
  expectedDate: string;
  status: PurchaseOrderStatus;
  notes: string;
  items: PurchaseOrderItem[];
  totalCost: number;
  receivedAt?: string;
}

export type UserRole = 'super_admin' | 'admin_toko' | 'pengguna';
export type AccountStatus = 'Menunggu' | 'Aktif' | 'Diblokir';
export type StorePlanType =
  | '7_days'
  | '1_month'
  | '3_months'
  | '6_months'
  | '12_months'
  | 'unlimited';

export interface PosActiveUser {
  uid?: string;
  storeId?: string;
  displayName: string | null;
  username?: string | null;
  email: string | null;
  whatsapp?: string | null;
  branch?: string | null;
  role?: UserRole;
  photoURL: string | null;
  authType: 'admin' | 'user' | 'firebase';
}
