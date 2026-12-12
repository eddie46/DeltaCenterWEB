/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { AnalyticsVercelDrawer } from './components/AnalyticsVercelDrawer';
import { DeltaWorkspaceView, type DeltaToolId } from './components/DeltaWorkspaceView';
import { Footer } from './components/Footer';
import { HeroSection } from './components/HeroSection';
import { Navbar } from './components/Navbar';
import {
  getIntegrationSettings,
  initializeVisitorTracking,
  saveIntegrationSettings,
  trackEvent,
} from './lib/analytics';
import type { IntegrationSettings } from './types/portfolio';

export type ActivePage = 'beranda' | DeltaToolId;

function getInitialTheme(): 'light' | 'dark' {
  if (typeof document !== 'undefined') {
    return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
  }
  return 'light';
}

function getPageFromHash(): ActivePage {
  if (typeof window === 'undefined') return 'beranda';
  const hash = window.location.hash.replace(/^#/, '');
  if (hash === 'pos' || hash === 'analisa-hp' || hash === 'flash-esp32') {
    return hash;
  }
  return 'beranda';
}

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);
  const [settings, setSettings] = useState<IntegrationSettings>(() =>
    getIntegrationSettings()
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activePage, setActivePage] = useState<ActivePage>(getPageFromHash);

  // Sync dark mode class & localStorage
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('portfolio_theme', theme);
    } catch {
      // Abaikan jika storage dibatasi
    }
  }, [theme]);

  // Initialize privacy-friendly visitor tracking & external providers once
  useEffect(() => {
    initializeVisitorTracking();
  }, []);

  // Sync browser back/forward hash navigation
  useEffect(() => {
    const onHashChange = () => {
      setActivePage(getPageFromHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigateTo = (page: ActivePage) => {
    setActivePage(page);
    const targetHash = page === 'beranda' ? '#beranda' : `#${page}`;
    if (window.location.hash !== targetHash) {
      window.history.pushState(null, '', targetHash);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    trackEvent('pageview', `Menu: ${page}`);
  };

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleSaveSettings = (next: IntegrationSettings) => {
    const updated = saveIntegrationSettings(next);
    setSettings(updated);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#FAFAFA] text-zinc-900 transition-colors duration-200 dark:bg-[#09090B] dark:text-zinc-100">
      <a
        href="#konten-utama"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-blue-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Langsung ke konten utama
      </a>

      <Navbar
        theme={theme}
        activePage={activePage}
        onToggleTheme={handleToggleTheme}
        onNavigate={navigateTo}
        onOpenAnalyticsDrawer={() => setDrawerOpen(true)}
      />

      <main
        id="konten-utama"
        className={
          activePage === 'beranda'
            ? 'flex flex-1 flex-col justify-center'
            : 'flex-1'
        }
      >
        {activePage === 'beranda' ? (
          <HeroSection
            theme={theme}
            onToggleTheme={handleToggleTheme}
            onOpenTool={(tool) => navigateTo(tool)}
            onOpenAnalyticsDrawer={() => setDrawerOpen(true)}
          />
        ) : (
          <DeltaWorkspaceView
            activeTool={activePage}
            onSelectTool={(tool) => navigateTo(tool)}
            onBackHome={() => navigateTo('beranda')}
          />
        )}
      </main>

      <Footer
        theme={theme}
        onToggleTheme={handleToggleTheme}
        customDomain={settings.customDomain}
        onNavigateHome={() => navigateTo('beranda')}
        onOpenAnalyticsDrawer={() => setDrawerOpen(true)}
      />

      <AnalyticsVercelDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        settings={settings}
        onSaveSettings={handleSaveSettings}
      />
    </div>
  );
}
