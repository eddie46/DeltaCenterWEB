import { Moon, Sun } from 'lucide-react';
import { SITE_PROFILE } from '../data/portfolioData';

interface FooterProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  customDomain: string;
  onNavigateHome: () => void;
  onOpenAnalyticsDrawer: () => void;
}

export function Footer({
  theme,
  onToggleTheme,
  customDomain,
  onNavigateHome,
  onOpenAnalyticsDrawer,
}: FooterProps) {
  return (
    <footer className="border-t border-zinc-200 py-10 dark:border-zinc-800">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="text-xs text-zinc-500 dark:text-zinc-400">
          <p className="font-medium text-zinc-800 dark:text-zinc-200">
            © {new Date().getFullYear()} {SITE_PROFILE.name}
            <span className="mx-2 text-zinc-400" aria-hidden="true">
              ·
            </span>
            <span className="font-mono">{customDomain}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-zinc-600 dark:text-zinc-400">
          <button
            type="button"
            onClick={onNavigateHome}
            className="transition-colors hover:text-zinc-950 dark:hover:text-zinc-100"
          >
            Beranda
          </button>
          <button
            type="button"
            onClick={onOpenAnalyticsDrawer}
            className="transition-colors hover:text-blue-600 dark:hover:text-blue-400"
          >
            Analitik & Deploy
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-1.5 text-zinc-700 transition-colors hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-zinc-100"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mode Terang</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mode Gelap</span>
              </>
            )}
          </button>
        </div>
      </div>
    </footer>
  );
}
