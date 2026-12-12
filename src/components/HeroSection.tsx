import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Cpu,
  Moon,
  Receipt,
  Search,
  Smartphone,
  Sun,
  X,
} from 'lucide-react';
import { trackEvent } from '../lib/analytics';
import type { DeltaToolId } from './DeltaWorkspaceView';

interface HeroSectionProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenTool: (tool: DeltaToolId) => void;
  onOpenAnalyticsDrawer: () => void;
}

interface SearchHit {
  id: string;
  title: string;
  sectionLabel: string;
  keywords: string;
  action:
    | { type: 'tool'; tool: DeltaToolId }
    | { type: 'scroll'; href: string }
    | { type: 'analytics' };
}

const DELTA_MENU_ITEMS: Array<{
  id: DeltaToolId;
  label: string;
  caption: string;
  keywords: string;
  icon: typeof Receipt;
}> = [
  {
    id: 'pos',
    label: 'POS',
    caption: 'Penerimaan & Kasir Teknisi',
    keywords: 'pos kasir penerimaan barang tanda terima masuk teknisi hp laptop komputer servis sparepart nota struk dp lunas',
    icon: Receipt,
  },
  {
    id: 'analisa-hp',
    label: 'Analisa HP',
    caption: 'Cek & diagnostik HP',
    keywords: 'analisa untuk hp ponsel smartphone layar baterai kamera sinyal diagnosa',
    icon: Smartphone,
  },
  {
    id: 'flash-esp32',
    label: 'Flash ESP32',
    caption: 'Firmware & USB serial',
    keywords: 'flash esp32 firmware bin esptool serial usb mikrokontroler devkit s3 c3 cam',
    icon: Cpu,
  },
];

const EXTRA_SEARCH_ITEMS: SearchHit[] = [
  {
    id: 'drawer-analitik',
    title: 'Analitik & Deploy Vercel',
    sectionLabel: 'Pengaturan · Domain Kustom & Statistik',
    keywords: 'analitik statistik pengunjung vercel domain dns ga4 plausible',
    action: { type: 'analytics' },
  },
];

export function HeroSection({
  theme,
  onToggleTheme,
  onOpenTool,
  onOpenAnalyticsDrawer,
}: HeroSectionProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  const searchResults = useMemo<SearchHit[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];

    const allHits: SearchHit[] = [
      ...DELTA_MENU_ITEMS.map((item) => ({
        id: `tool-${item.id}`,
        title: item.label,
        sectionLabel: `Menu Cepat · ${item.caption}`,
        keywords: `${item.label} ${item.caption} ${item.keywords}`.toLowerCase(),
        action: { type: 'tool' as const, tool: item.id },
      })),
      ...EXTRA_SEARCH_ITEMS,
    ];

    return allHits.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.sectionLabel.toLowerCase().includes(q) ||
        item.keywords.includes(q)
    );
  }, [searchQuery]);

  const handleSearchSelect = (hit: SearchHit) => {
    setSearchQuery('');
    setSearchFocused(false);
    trackEvent('outbound_click', `Pencarian: ${hit.title}`);

    if (hit.action.type === 'tool') {
      onOpenTool(hit.action.tool);
      return;
    }

    if (hit.action.type === 'analytics') {
      onOpenAnalyticsDrawer();
      return;
    }

    const target = document.querySelector(hit.action.href);
    target?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <section
      id="beranda"
      className="flex min-h-[76vh] flex-col justify-center py-16 sm:py-24"
    >
      <div className="mx-auto w-full max-w-3xl px-4 sm:px-6 lg:px-8">
        {/* Quiet Theme Switcher */}
        <div className="mb-10 flex justify-center">
          <div
            role="group"
            aria-label="Pilih mode tampilan"
            className="inline-flex items-center rounded-lg bg-zinc-200/75 p-1 dark:bg-zinc-900"
          >
            <button
              type="button"
              onClick={() => theme === 'dark' && onToggleTheme()}
              aria-pressed={theme === 'light'}
              className={`inline-flex min-h-8 items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                theme === 'light'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              <Sun className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Terang</span>
            </button>
            <button
              type="button"
              onClick={() => theme === 'light' && onToggleTheme()}
              aria-pressed={theme === 'dark'}
              className={`inline-flex min-h-8 items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                theme === 'dark'
                  ? 'bg-zinc-800 text-zinc-100 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Gelap</span>
            </button>
          </div>
        </div>

        {/* Clean Centered Welcome Heading */}
        <div className="text-center">
          <h1
            className="mx-auto font-display font-bold tracking-tight text-zinc-950 dark:text-zinc-50"
            style={{
              fontSize: 'clamp(2.25rem, 4.8vw, 3.75rem)',
              lineHeight: 1.08,
              textWrap: 'balance',
            }}
          >
            Selamat datang di Delta Center.
          </h1>
        </div>

        {/* Kolom Pencarian */}
        <div className="relative mx-auto mt-9 max-w-xl">
          <label htmlFor="beranda-search" className="sr-only">
            Cari POS, Analisa HP, Flash ESP32, atau Analitik
          </label>
          <div className="relative flex items-center">
            <Search
              className="pointer-events-none absolute left-4 h-4 w-4 text-zinc-400"
              aria-hidden="true"
            />
            <input
              id="beranda-search"
              type="search"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 160)}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchResults.length > 0) {
                  e.preventDefault();
                  handleSearchSelect(searchResults[0]);
                }
              }}
              placeholder="Cari POS, Analisa HP, Flash ESP32, atau Analitik..."
              className="min-h-13 w-full rounded-xl border border-zinc-200 bg-white pl-11 pr-11 text-sm text-zinc-900 shadow-xs placeholder:text-zinc-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-blue-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus kata kunci pencarian"
                className="absolute right-2.5 inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {searchFocused && searchQuery.trim().length > 0 && (
            <div className="absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-lg dark:border-zinc-800 dark:bg-[#111114]">
              {searchResults.length === 0 ? (
                <p className="px-4 py-3 text-xs text-zinc-500 dark:text-zinc-400">
                  Tidak ditemukan hasil untuk "{searchQuery}".
                </p>
              ) : (
                <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {searchResults.map((hit) => (
                    <li key={hit.id}>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleSearchSelect(hit)}
                        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                            {hit.title}
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            {hit.sectionLabel}
                          </p>
                        </div>
                        <ArrowUpRight
                          className="h-4 w-4 shrink-0 text-zinc-400"
                          aria-hidden="true"
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Icon Menu: POS, Analisa HP, Flash ESP32 */}
        <nav
          aria-label="Menu utama Delta Center"
          className="mx-auto mt-7 grid max-w-xl grid-cols-1 gap-3 sm:grid-cols-3"
        >
          {DELTA_MENU_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  trackEvent('outbound_click', `Menu: ${item.label}`);
                  onOpenTool(item.id);
                }}
                className="group flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border border-zinc-200 bg-white px-4 py-5 text-center transition-colors duration-150 hover:border-blue-600 focus-visible:outline-2 focus-visible:outline-blue-600 dark:border-zinc-800 dark:bg-[#111114] dark:hover:border-blue-400"
              >
                <Icon
                  className="h-6 w-6 text-zinc-800 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:text-blue-600 dark:text-zinc-200 dark:group-hover:text-blue-400"
                  aria-hidden="true"
                />
                <span className="font-display text-sm font-semibold text-zinc-950 whitespace-nowrap dark:text-zinc-50">
                  {item.label}
                </span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  {item.caption}
                </span>
              </button>
            );
          })}
        </nav>
      </div>
    </section>
  );
}
