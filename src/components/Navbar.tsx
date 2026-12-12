import { useState } from 'react';
import { Menu, Moon, Sun, X } from 'lucide-react';
import type { ActivePage } from '../App';
import { SITE_PROFILE } from '../data/portfolioData';

interface NavbarProps {
  theme: 'light' | 'dark';
  activePage: ActivePage;
  onToggleTheme: () => void;
  onNavigate: (page: ActivePage) => void;
  onOpenAnalyticsDrawer: () => void;
}

const NAV_ITEMS: Array<{ page: ActivePage; label: string }> = [
  { page: 'beranda', label: 'Beranda' },
  { page: 'pos', label: 'POS' },
  { page: 'analisa-hp', label: 'Analisa HP' },
  { page: 'flash-esp32', label: 'Flash ESP32' },
];

export function Navbar({
  theme,
  activePage,
  onToggleTheme,
  onNavigate,
  onOpenAnalyticsDrawer,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 h-16 border-b border-zinc-200/80 bg-[#FAFAFA]/90 backdrop-blur-md transition-colors duration-200 dark:border-zinc-800/80 dark:bg-[#09090B]/90">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('beranda')}
          className="font-display text-lg font-bold tracking-tight text-zinc-900 transition-colors hover:text-blue-600 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 whitespace-nowrap shrink-0 dark:text-zinc-100 dark:hover:text-blue-400"
        >
          {SITE_PROFILE.name}
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="Navigasi utama"
          className="hidden items-center gap-7 md:flex"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activePage === item.page;
            return (
              <button
                key={item.page}
                type="button"
                onClick={() => onNavigate(item.page)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-1 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 after:absolute after:inset-x-0 after:bottom-0 after:h-px after:origin-left after:bg-blue-600 after:transition-transform after:duration-200 whitespace-nowrap shrink-0 dark:after:bg-blue-400 ${
                  isActive
                    ? 'text-zinc-950 after:scale-x-100 dark:text-zinc-50'
                    : 'text-zinc-600 after:scale-x-0 hover:text-zinc-950 hover:after:scale-x-100 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action (desktop) / Menu button (mobile) */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenAnalyticsDrawer}
            className="hidden min-h-10 items-center justify-center rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-blue-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 whitespace-nowrap shrink-0 md:inline-flex dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-blue-500 dark:hover:text-white"
          >
            Analitik & Deploy
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-zinc-700 transition-colors hover:bg-zinc-200/70 focus-visible:outline-2 focus-visible:outline-blue-600 md:hidden dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation panel */}
      {mobileOpen && (
        <div className="border-b border-zinc-200 bg-[#FAFAFA] px-4 pb-6 pt-3 shadow-sm md:hidden dark:border-zinc-800 dark:bg-[#09090B]">
          <nav aria-label="Navigasi seluler" className="flex flex-col">
            {NAV_ITEMS.map((item) => {
              const isActive = activePage === item.page;
              return (
                <button
                  key={item.page}
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onNavigate(item.page);
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex min-h-11 items-center border-b border-zinc-200/70 text-left text-base font-medium transition-colors dark:border-zinc-800/70 ${
                    isActive
                      ? 'text-blue-600 dark:text-blue-400'
                      : 'text-zinc-800 hover:text-blue-600 dark:text-zinc-200 dark:hover:text-blue-400'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="mt-4 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-sm font-medium text-zinc-800 transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="h-4 w-4" aria-hidden="true" />
                  <span>Mode Terang</span>
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4" aria-hidden="true" />
                  <span>Mode Gelap</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenAnalyticsDrawer();
              }}
              className="inline-flex min-h-11 items-center justify-center rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700"
            >
              Analitik & Deploy
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
