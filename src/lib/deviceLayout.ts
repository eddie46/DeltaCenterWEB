export type DeviceLayoutMode = 'hp' | 'tab' | 'pc';

export const DEVICE_LAYOUT_STORAGE_KEY = 'delta_pos_device_layout_v1';

export interface DeviceLayoutOption {
  id: DeviceLayoutMode;
  label: string;
  shortLabel: string;
  description: string;
}

export const DEVICE_LAYOUT_OPTIONS: DeviceLayoutOption[] = [
  {
    id: 'hp',
    label: 'HP (Smartphone)',
    shortLabel: 'HP',
    description: 'Ringkas 1 kolom, tab Katalog & Keranjang, tombol ramah jempol.',
  },
  {
    id: 'tab',
    label: 'TAB (Tablet / iPad)',
    shortLabel: 'TAB',
    description: 'Seimbang 2 kolom berdampingan, pas untuk meja kasir sentuh.',
  },
  {
    id: 'pc',
    label: 'PC (Laptop / Desktop)',
    shortLabel: 'PC',
    description: 'Layar lebar penuh multi-kolom dengan katalog dan rekap lega.',
  },
];

export function loadDeviceLayout(): DeviceLayoutMode | null {
  try {
    const raw = localStorage.getItem(DEVICE_LAYOUT_STORAGE_KEY);
    if (raw === 'hp' || raw === 'tab' || raw === 'pc') {
      return raw;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveDeviceLayout(mode: DeviceLayoutMode): void {
  try {
    localStorage.setItem(DEVICE_LAYOUT_STORAGE_KEY, mode);
  } catch {
    // Ignore storage quota errors
  }
}
