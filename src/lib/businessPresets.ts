import type {
  DeviceKind,
  RepairStatus,
  StockCategory,
  StoreBusinessType,
} from '../types/pos';

export interface BusinessPreset {
  id: StoreBusinessType;
  label: string;
  shortLabel: string;
  description: string;
  storeNamePlaceholder: string;
  defaultTagline: string;
  defaultWarranty: string;
  defaultReceiptFooter: (shopName: string) => string;

  // Navigation & menu behavior
  showIntakeTab: boolean;
  showWarrantyField: boolean;
  intakeTabLabel: string;
  intakeNavSubtitle: string;
  intakeHeading: string;
  intakeSubheading: string;
  intakeCardSubtitle: string;
  intakeReadyLabel: string;
  intakeActiveLabel: string;

  // Intake / Order form copy & options
  ticketPrefix: string;
  ticketLabel: string;
  formTitle: string;
  formSubtitle: string;
  submitLabel: string;
  kindLabel: string;
  kindOptions: DeviceKind[];
  modelLabel: string;
  modelPlaceholder: string;
  serialLabel: string;
  serialPlaceholder: string;
  showSerialField: boolean;
  detailLabel: string;
  detailPlaceholder: string;
  conditionLabel: string;
  conditionPlaceholder: string;
  showConditionField: boolean;
  tagsLabel: string;
  tagOptions: string[];
  estimateCostLabel: string;
  estimateDoneLabel: string;
  estimateDoneDefault: string;
  statusOptions: RepairStatus[];
  readyStatus: RepairStatus;
  completedStatuses: RepairStatus[];
  sendToCashierLabel: string;
  slipTitle: string;
  slipFooter: string;

  // Stock / Product / Menu catalog copy & categories
  stockTabLabel: string;
  stockHeading: string;
  stockSubheading: string;
  stockCardSubtitle: string;
  stockCardSubtitleEmployee: string;
  stockFormTitle: string;
  stockEditTitle: string;
  stockNameLabel: string;
  stockNamePlaceholder: string;
  stockCategoryLabel: string;
  stockCategories: StockCategory[];
  stockDefaultCategory: StockCategory;
  stockItemUnitLabel: string;
  stockSkuPrefixes: Partial<Record<StockCategory, string>>;

  // Cashier copy
  cashierTitle: string;
  cashierSubtitle: string;
  cashierDetailLabel: string;
  cashierDetailPlaceholder: string;
  cashierDefaultCustomer: string;
  cashierItemLabel: string;
  receiptTitle: string;
}

export const STORE_BUSINESS_OPTIONS: Array<{
  value: StoreBusinessType;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    value: 'service',
    label: 'Toko Service & Elektronik',
    shortLabel: 'Service',
    description: 'Servis HP, laptop, elektronik, IMEI/SN, garansi & sparepart.',
  },
  {
    value: 'fnb',
    label: 'Restoran / Cafe',
    shortLabel: 'Restoran/Cafe',
    description: 'Menu makanan & minuman, nomor meja, dine-in/takeaway & dapur.',
  },
  {
    value: 'retail',
    label: 'Retail / Toko Umum',
    shortLabel: 'Retail',
    description: 'Kasir cepat, katalog produk, stok SKU & purchase order.',
  },
];

export const BUSINESS_PRESETS: Record<StoreBusinessType, BusinessPreset> = {
  service: {
    id: 'service',
    label: 'Toko Service & Elektronik',
    shortLabel: 'Service',
    description: 'Servis HP, laptop, elektronik, IMEI/SN, garansi & sparepart.',
    storeNamePlaceholder: 'Contoh: Berkah Cell Purwokerto',
    defaultTagline: 'Servis HP, Laptop & Elektronik',
    defaultWarranty: '30 Hari',
    defaultReceiptFooter: (name) =>
      `Terima kasih telah mempercayakan servis di ${name}.`,

    showIntakeTab: true,
    showWarrantyField: true,
    intakeTabLabel: 'Service',
    intakeNavSubtitle: 'Penerimaan barang & status perbaikan',
    intakeHeading: 'Service & Penerimaan Barang',
    intakeSubheading:
      'Catat unit masuk HP, Laptop & elektronik, pantau progres, lalu proses ke kasir.',
    intakeCardSubtitle: 'Penerimaan barang & status perbaikan',
    intakeReadyLabel: 'siap diambil',
    intakeActiveLabel: 'Servis Aktif',

    ticketPrefix: 'DC-IN',
    ticketLabel: 'No. Servis',
    formTitle: 'Tanda Terima Unit Masuk',
    formSubtitle: 'Catat data pelanggan, perangkat, keluhan, dan kelengkapan.',
    submitLabel: 'Simpan Tanda Terima',
    kindLabel: 'Jenis Perangkat',
    kindOptions: ['HP', 'Laptop', 'Elektronik Lainnya'],
    modelLabel: 'Merek & Tipe',
    modelPlaceholder: 'iPhone 13 / Asus ROG / TV LED',
    serialLabel: 'IMEI / No. Seri',
    serialPlaceholder: 'Opsional',
    showSerialField: true,
    detailLabel: 'Keluhan / Kerusakan',
    detailPlaceholder: 'Layar retak, mati total, tidak bisa cas...',
    conditionLabel: 'Kondisi Fisik Saat Masuk',
    conditionPlaceholder: 'Lecet halus di bezel, baut lengkap...',
    showConditionField: true,
    tagsLabel: 'Kelengkapan',
    tagOptions: [
      'Unit Saja',
      'Charger / Adaptor',
      'Kabel Data',
      'Kartu SIM / MicroSD',
      'Tas / Sarung Laptop',
      'Dus / Kotak',
    ],
    estimateCostLabel: 'Estimasi Biaya (Rp)',
    estimateDoneLabel: 'Estimasi Selesai',
    estimateDoneDefault: '1–2 Hari Kerja',
    statusOptions: [
      'Antri Cek',
      'Sedang Dikerjakan',
      'Menunggu Sparepart',
      'Selesai',
      'Sudah Diambil',
    ],
    readyStatus: 'Selesai',
    completedStatuses: ['Sudah Diambil'],
    sendToCashierLabel: 'Proses ke Kasir',
    slipTitle: 'TANDA TERIMA BARANG SERVIS',
    slipFooter: 'Harap simpan tanda terima ini saat pengambilan unit.',

    stockTabLabel: 'Stok',
    stockHeading: 'Stok Sparepart & Barang',
    stockSubheading:
      'Kelola persediaan sparepart HP, Laptop, dan aksesoris yang terhubung ke Kasir.',
    stockCardSubtitle: 'Sparepart HP, laptop & aksesoris',
    stockCardSubtitleEmployee: 'Lihat ketersediaan & harga jual',
    stockFormTitle: 'Tambah Barang / Sparepart',
    stockEditTitle: 'Edit Barang Stok',
    stockNameLabel: 'Nama Barang / Sparepart',
    stockNamePlaceholder: 'LCD iPhone 13 OLED / Baterai Asus',
    stockCategoryLabel: 'Kategori',
    stockCategories: [
      'Sparepart HP',
      'Sparepart Laptop',
      'Aksesoris',
      'Elektronik & Lainnya',
    ],
    stockDefaultCategory: 'Sparepart HP',
    stockItemUnitLabel: 'item',
    stockSkuPrefixes: {
      'Sparepart HP': 'HP',
      'Sparepart Laptop': 'LT',
      Aksesoris: 'AKS',
      'Elektronik & Lainnya': 'ELK',
    },

    cashierTitle: 'Kasir Aktif',
    cashierSubtitle:
      'Buat nota servis & sparepart, atur diskon atau DP, lalu cetak atau salin nota.',
    cashierDetailLabel: 'Detail Perangkat',
    cashierDetailPlaceholder: 'Contoh: Samsung A54 — Ganti LCD',
    cashierDefaultCustomer: 'Pelanggan Umum',
    cashierItemLabel: 'Servis',
    receiptTitle: 'NOTA PEMBAYARAN SERVIS',
  },

  fnb: {
    id: 'fnb',
    label: 'Restoran / Cafe',
    shortLabel: 'Restoran/Cafe',
    description: 'Menu makanan & minuman, nomor meja, dine-in/takeaway & dapur.',
    storeNamePlaceholder: 'Contoh: Kopi Senja & Eatery',
    defaultTagline: 'Makanan, Minuman & Kopi',
    defaultWarranty: 'Tanpa Garansi',
    defaultReceiptFooter: (name) =>
      `Terima kasih telah berkunjung ke ${name}. Selamat menikmati!`,

    showIntakeTab: true,
    showWarrantyField: false,
    intakeTabLabel: 'Pesanan',
    intakeNavSubtitle: 'Antrean meja, dine-in & status dapur',
    intakeHeading: 'Pesanan Meja & Dapur',
    intakeSubheading:
      'Catat pesanan Dine-in, Takeaway, atau Delivery, pantau status dapur, lalu lanjut bayar ke Kasir.',
    intakeCardSubtitle: 'Meja, dine-in & status dapur',
    intakeReadyLabel: 'siap saji',
    intakeActiveLabel: 'Pesanan Aktif',

    ticketPrefix: 'ORD',
    ticketLabel: 'No. Pesanan',
    formTitle: 'Catat Pesanan Baru',
    formSubtitle: 'Isi nomor meja/pelanggan, tipe layanan, dan catatan pesanan.',
    submitLabel: 'Simpan Pesanan',
    kindLabel: 'Tipe Layanan',
    kindOptions: ['Dine-in', 'Takeaway', 'Delivery'],
    modelLabel: 'Nomor Meja / Antrean',
    modelPlaceholder: 'Meja 04 / Grab / Takeaway A2',
    serialLabel: 'Jumlah Tamu',
    serialPlaceholder: 'Opsional (mis. 2 orang)',
    showSerialField: false,
    detailLabel: 'Ringkasan Pesanan / Menu',
    detailPlaceholder: '2x Kopi Susu (Less Sugar), 1x Nasi Goreng Pedas...',
    conditionLabel: 'Catatan Dapur / Alergi',
    conditionPlaceholder: 'Tanpa es, tidak pedas, pisah sambal...',
    showConditionField: true,
    tagsLabel: 'Opsi Penyajian',
    tagOptions: [
      'Normal',
      'Less Sugar',
      'No Sugar',
      'Less Ice',
      'Hot / Hangat',
      'Pedas',
      'Bungkus Pisah',
    ],
    estimateCostLabel: 'Estimasi Total (Rp)',
    estimateDoneLabel: 'Estimasi Saji',
    estimateDoneDefault: '10–15 Menit',
    statusOptions: [
      'Menunggu Diproses',
      'Sedang Disiapkan',
      'Siap Saji',
      'Selesai',
    ],
    readyStatus: 'Siap Saji',
    completedStatuses: ['Selesai'],
    sendToCashierLabel: 'Bayar di Kasir',
    slipTitle: 'TIKET PESANAN DAPUR',
    slipFooter: 'Mohon tunggu pesanan dipanggil atau diantar ke meja.',

    stockTabLabel: 'Menu & Stok',
    stockHeading: 'Daftar Menu & Stok',
    stockSubheading:
      'Kelola menu makanan, minuman, snack, dan ketersediaan porsi yang otomatis tampil di Kasir.',
    stockCardSubtitle: 'Makanan, minuman, snack & paket',
    stockCardSubtitleEmployee: 'Lihat ketersediaan menu & harga',
    stockFormTitle: 'Tambah Menu / Item',
    stockEditTitle: 'Edit Menu',
    stockNameLabel: 'Nama Menu',
    stockNamePlaceholder: 'Kopi Susu Gula Aren / Nasi Goreng Spesial',
    stockCategoryLabel: 'Kategori Menu',
    stockCategories: [
      'Makanan',
      'Minuman',
      'Snack & Dessert',
      'Paket / Combo',
    ],
    stockDefaultCategory: 'Makanan',
    stockItemUnitLabel: 'menu',
    stockSkuPrefixes: {
      Makanan: 'MKN',
      Minuman: 'MNM',
      'Snack & Dessert': 'SNK',
      'Paket / Combo': 'PKT',
    },

    cashierTitle: 'Kasir Resto / Cafe',
    cashierSubtitle:
      'Pilih menu, atur diskon atau catatan meja, lalu cetak atau salin struk pembayaran.',
    cashierDetailLabel: 'Meja / Catatan Pesanan',
    cashierDetailPlaceholder: 'Contoh: Meja 05 · Less Sugar / Takeaway',
    cashierDefaultCustomer: 'Tamu Walk-in',
    cashierItemLabel: 'Menu',
    receiptTitle: 'STRUK PEMBAYARAN',
  },

  retail: {
    id: 'retail',
    label: 'Retail / Toko Umum',
    shortLabel: 'Retail',
    description: 'Kasir cepat, katalog produk, stok SKU & purchase order.',
    storeNamePlaceholder: 'Contoh: Toko Maju Jaya',
    defaultTagline: 'Belanja Harian & Kebutuhan Umum',
    defaultWarranty: 'Tanpa Garansi',
    defaultReceiptFooter: (name) =>
      `Terima kasih telah berbelanja di ${name}. Barang yang sudah dibeli dapat dicek sebelum meninggalkan kasir.`,

    showIntakeTab: false,
    showWarrantyField: false,
    intakeTabLabel: 'Order',
    intakeNavSubtitle: 'Catatan pesanan pelanggan',
    intakeHeading: 'Pesanan Pelanggan',
    intakeSubheading: 'Catat pesanan pelanggan.',
    intakeCardSubtitle: 'Pesanan pelanggan',
    intakeReadyLabel: 'siap diambil',
    intakeActiveLabel: 'Order Aktif',

    ticketPrefix: 'ORD',
    ticketLabel: 'No. Order',
    formTitle: 'Pesanan Baru',
    formSubtitle: 'Catat pesanan pelanggan.',
    submitLabel: 'Simpan Order',
    kindLabel: 'Saluran Penjualan',
    kindOptions: ['Penjualan Langsung', 'Takeaway', 'Delivery'],
    modelLabel: 'Referensi Order',
    modelPlaceholder: 'Pelanggan / Kode Order',
    serialLabel: 'Catatan Tambahan',
    serialPlaceholder: 'Opsional',
    showSerialField: false,
    detailLabel: 'Catatan Pesanan',
    detailPlaceholder: 'Rincian produk yang dipesan...',
    conditionLabel: 'Catatan',
    conditionPlaceholder: 'Opsional',
    showConditionField: false,
    tagsLabel: 'Opsi Pengambilan',
    tagOptions: ['Ambil di Toko', 'Antar / Kurir'],
    estimateCostLabel: 'Total (Rp)',
    estimateDoneLabel: 'Estimasi',
    estimateDoneDefault: 'Hari Ini',
    statusOptions: ['Menunggu Diproses', 'Sedang Disiapkan', 'Selesai'],
    readyStatus: 'Selesai',
    completedStatuses: ['Selesai'],
    sendToCashierLabel: 'Proses ke Kasir',
    slipTitle: 'BUKTI PESANAN TOKO',
    slipFooter: 'Terima kasih telah berbelanja.',

    stockTabLabel: 'Produk & Stok',
    stockHeading: 'Katalog Produk & Stok',
    stockSubheading:
      'Kelola daftar produk, SKU, harga modal, harga jual, dan stok minimum toko.',
    stockCardSubtitle: 'Produk utama, SKU & perlengkapan',
    stockCardSubtitleEmployee: 'Lihat stok & harga jual produk',
    stockFormTitle: 'Tambah Produk Baru',
    stockEditTitle: 'Edit Produk',
    stockNameLabel: 'Nama Produk',
    stockNamePlaceholder: 'Kabel Data Type-C / Minyak Goreng 1L',
    stockCategoryLabel: 'Kategori Produk',
    stockCategories: [
      'Produk Utama',
      'Kebutuhan Harian',
      'Perlengkapan',
      'Lainnya',
    ],
    stockDefaultCategory: 'Produk Utama',
    stockItemUnitLabel: 'produk',
    stockSkuPrefixes: {
      'Produk Utama': 'PRD',
      'Kebutuhan Harian': 'KBH',
      Perlengkapan: 'PLP',
      Lainnya: 'LYN',
    },

    cashierTitle: 'Kasir Penjualan',
    cashierSubtitle:
      'Pilih produk, atur diskon atau metode bayar, lalu cetak atau salin struk belanja.',
    cashierDetailLabel: 'Catatan Transaksi',
    cashierDetailPlaceholder: 'Opsional: Kurir / Member / Catatan',
    cashierDefaultCustomer: 'Pelanggan Umum',
    cashierItemLabel: 'Produk',
    receiptTitle: 'STRUK BELANJA',
  },
};

export function normalizeBusinessType(val: unknown): StoreBusinessType {
  if (val === 'fnb' || val === 'retail' || val === 'service') return val;
  return 'service';
}

export function getBusinessPreset(type?: StoreBusinessType | null): BusinessPreset {
  return BUSINESS_PRESETS[normalizeBusinessType(type)];
}
