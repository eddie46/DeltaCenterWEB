export type DeviceKind = 'HP' | 'Laptop' | 'Elektronik Lainnya';
export type PaymentMethod = 'Tunai' | 'QRIS' | 'Transfer';
export type PaymentStatus = 'Lunas' | 'DP';

export type RepairStatus =
  | 'Antri Cek'
  | 'Sedang Dikerjakan'
  | 'Menunggu Sparepart'
  | 'Selesai'
  | 'Sudah Diambil';

export type StockCategory =
  | 'Sparepart HP'
  | 'Sparepart Laptop'
  | 'Aksesoris'
  | 'Elektronik & Lainnya';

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
