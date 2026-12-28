import { Monitor, Smartphone, Tablet } from 'lucide-react';
import {
  DEVICE_LAYOUT_OPTIONS,
  type DeviceLayoutMode,
} from '../lib/deviceLayout';

interface PosDeviceLayoutPickerProps {
  storeName: string;
  lastSavedMode: DeviceLayoutMode | null;
  onSelect: (mode: DeviceLayoutMode) => void;
}

const ICONS: Record<DeviceLayoutMode, typeof Monitor> = {
  hp: Smartphone,
  tab: Tablet,
  pc: Monitor,
};

export function PosDeviceLayoutPicker({
  storeName,
  lastSavedMode,
  onSelect,
}: PosDeviceLayoutPickerProps) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-3xl flex-col justify-center py-8">
      <div className="rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8 dark:border-zinc-800 dark:bg-[#111114]">
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-wide text-blue-600 dark:text-blue-400">
            {storeName}
          </p>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Pilih Tampilan Perangkat
          </h1>
          <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-sm">
            Sesuaikan tata letak POS dengan perangkat yang sedang Anda gunakan. Anda bisa mengubahnya kapan saja dari bar atas atau menu Pengaturan.
          </p>
        </div>

        <div className="mt-7 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          {DEVICE_LAYOUT_OPTIONS.map((opt) => {
            const Icon = ICONS[opt.id];
            const isLast = lastSavedMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSelect(opt.id)}
                className={`group flex flex-col items-center rounded-2xl border px-5 py-6 text-center transition-all hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                  isLast
                    ? 'border-blue-600 bg-blue-50/50 dark:border-blue-500 dark:bg-blue-950/25'
                    : 'border-zinc-200 bg-[#FAFAFA] hover:border-blue-600 hover:bg-white dark:border-zinc-800 dark:bg-[#09090B] dark:hover:border-blue-400 dark:hover:bg-zinc-900'
                }`}
              >
                <span
                  className={`flex h-14 w-14 items-center justify-center rounded-2xl border transition-colors ${
                    isLast
                      ? 'border-blue-600/30 bg-blue-600 text-white'
                      : 'border-zinc-200 bg-white text-zinc-800 group-hover:border-blue-600/30 group-hover:bg-blue-600 group-hover:text-white dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200'
                  }`}
                >
                  <Icon className="h-7 w-7" aria-hidden="true" />
                </span>

                <span className="mt-4 font-display text-base font-bold text-zinc-950 dark:text-zinc-50">
                  {opt.label}
                </span>

                <span className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {opt.description}
                </span>

                {isLast && (
                  <span className="mt-3 rounded bg-blue-600/10 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">
                    Terakhir dipakai
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
