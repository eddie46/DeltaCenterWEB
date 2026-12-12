import { SITE_PROFILE } from '../data/portfolioData';
import type {
  AnalyticsEvent,
  AnalyticsSnapshot,
  IntegrationSettings,
} from '../types/portfolio';

declare global {
  interface Window {
    va?: (command: 'event' | 'pageview', payload?: Record<string, unknown>) => void;
    gtag?: (...args: unknown[]) => void;
    plausible?: (eventName: string, options?: { props?: Record<string, unknown> }) => void;
    dataLayer?: unknown[];
  }
}

const STORAGE_EVENTS_KEY = 'portfolio_analytics_events_v1';
const STORAGE_SESSIONS_KEY = 'portfolio_analytics_sessions_v1';
const SESSION_FLAG_KEY = 'portfolio_session_counted_v1';
const SETTINGS_KEY = 'portfolio_integration_settings_v1';
const MAX_STORED_EVENTS = 120;

const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((listener) => listener());
}

export function subscribeAnalytics(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getIntegrationSettings(): IntegrationSettings {
  const defaults: IntegrationSettings = {
    githubUsername: SITE_PROFILE.defaultGitHubUsername,
    customDomain: SITE_PROFILE.defaultCustomDomain,
    gaMeasurementId: import.meta.env.VITE_GA_MEASUREMENT_ID || '',
    plausibleDomain: import.meta.env.VITE_PLAUSIBLE_DOMAIN || '',
    enableVercelAnalytics: true,
  };

  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<IntegrationSettings>;
    return {
      githubUsername: parsed.githubUsername?.trim() || defaults.githubUsername,
      customDomain: parsed.customDomain?.trim() || defaults.customDomain,
      gaMeasurementId: parsed.gaMeasurementId?.trim() ?? defaults.gaMeasurementId,
      plausibleDomain: parsed.plausibleDomain?.trim() ?? defaults.plausibleDomain,
      enableVercelAnalytics:
        typeof parsed.enableVercelAnalytics === 'boolean'
          ? parsed.enableVercelAnalytics
          : defaults.enableVercelAnalytics,
    };
  } catch {
    return defaults;
  }
}

export function saveIntegrationSettings(next: IntegrationSettings): IntegrationSettings {
  const sanitized: IntegrationSettings = {
    githubUsername: next.githubUsername.trim().replace(/^@/, '') || SITE_PROFILE.defaultGitHubUsername,
    customDomain: next.customDomain.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '') || SITE_PROFILE.defaultCustomDomain,
    gaMeasurementId: next.gaMeasurementId.trim(),
    plausibleDomain: next.plausibleDomain.trim().replace(/^https?:\/\//, '').replace(/\/+$/, ''),
    enableVercelAnalytics: Boolean(next.enableVercelAnalytics),
  };

  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(sanitized));
  } catch {
    // Abaikan jika storage dibatasi
  }

  injectExternalAnalyticsScripts(sanitized);
  notifyListeners();
  return sanitized;
}

export function injectExternalAnalyticsScripts(settings: IntegrationSettings): void {
  if (typeof document === 'undefined') return;

  // Google Analytics 4 (hanya dimuat jika ID valid seperti G-XXXXXXXXXX)
  if (settings.gaMeasurementId && /^G-[A-Z0-9]+$/i.test(settings.gaMeasurementId)) {
    const existingGa = document.getElementById('ga4-script-tag');
    if (!existingGa) {
      const script = document.createElement('script');
      script.id = 'ga4-script-tag';
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(settings.gaMeasurementId)}`;
      document.head.appendChild(script);

      window.dataLayer = window.dataLayer || [];
      window.gtag = function gtag(...args: unknown[]) {
        window.dataLayer?.push(args);
      };
      window.gtag('js', new Date());
      window.gtag('config', settings.gaMeasurementId, { anonymize_ip: true });
    }
  }

  // Plausible Analytics (privacy-first)
  if (settings.plausibleDomain && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(settings.plausibleDomain)) {
    const existingPlausible = document.getElementById('plausible-script-tag');
    if (!existingPlausible) {
      const script = document.createElement('script');
      script.id = 'plausible-script-tag';
      script.defer = true;
      script.setAttribute('data-domain', settings.plausibleDomain);
      script.src = 'https://plausible.io/js/script.js';
      document.head.appendChild(script);
    }
  }
}

function readStoredEvents(): AnalyticsEvent[] {
  try {
    const raw = localStorage.getItem(STORAGE_EVENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AnalyticsEvent[]) : [];
  } catch {
    return [];
  }
}

function readSessionCount(): number {
  try {
    const raw = localStorage.getItem(STORAGE_SESSIONS_KEY);
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : 0;
  } catch {
    return 0;
  }
}

export function initializeVisitorTracking(): void {
  if (typeof window === 'undefined') return;
  const settings = getIntegrationSettings();
  injectExternalAnalyticsScripts(settings);

  try {
    if (!sessionStorage.getItem(SESSION_FLAG_KEY)) {
      sessionStorage.setItem(SESSION_FLAG_KEY, '1');
      const nextSessions = readSessionCount() + 1;
      localStorage.setItem(STORAGE_SESSIONS_KEY, String(nextSessions));
      trackEvent('pageview', 'Beranda Portofolio');
    }
  } catch {
    trackEvent('pageview', 'Beranda Portofolio');
  }
}

export function trackEvent(type: AnalyticsEvent['type'], label: string): void {
  if (typeof window === 'undefined') return;

  const event: AnalyticsEvent = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    label,
    timestamp: new Date().toISOString(),
    path: window.location.hash || window.location.pathname || '/',
  };

  try {
    const current = readStoredEvents();
    const updated = [event, ...current].slice(0, MAX_STORED_EVENTS);
    localStorage.setItem(STORAGE_EVENTS_KEY, JSON.stringify(updated));
  } catch {
    // Abaikan jika storage penuh
  }

  // Kirim sinyal non-blocking ke penyedia eksternal jika tersedia
  const settings = getIntegrationSettings();
  if (settings.enableVercelAnalytics && typeof window.va === 'function') {
    window.va('event', { name: type, label });
  }
  if (typeof window.gtag === 'function') {
    window.gtag('event', type, { event_label: label });
  }
  if (typeof window.plausible === 'function') {
    window.plausible(type, { props: { label } });
  }

  notifyListeners();
}

export function getAnalyticsSnapshot(): AnalyticsSnapshot {
  const events = readStoredEvents();
  const totalSessions = Math.max(readSessionCount(), events.length > 0 ? 1 : 0);

  let totalPageviews = 0;
  let projectViews = 0;
  let articleViews = 0;
  let outboundClicks = 0;

  const countsMap = new Map<string, { label: string; count: number; type: AnalyticsEvent['type'] }>();

  for (const ev of events) {
    if (ev.type === 'pageview') totalPageviews += 1;
    if (ev.type === 'project_view') projectViews += 1;
    if (ev.type === 'article_view') articleViews += 1;
    if (ev.type === 'outbound_click') outboundClicks += 1;

    if (ev.type === 'project_view' || ev.type === 'article_view' || ev.type === 'outbound_click') {
      const key = `${ev.type}:${ev.label}`;
      const existing = countsMap.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        countsMap.set(key, { label: ev.label, count: 1, type: ev.type });
      }
    }
  }

  const topItems = Array.from(countsMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  return {
    totalPageviews,
    totalSessions,
    projectViews,
    articleViews,
    outboundClicks,
    topItems,
    recentEvents: events.slice(0, 10),
    lastUpdated: events[0]?.timestamp ?? new Date().toISOString(),
  };
}

export function resetLocalAnalytics(): void {
  try {
    localStorage.removeItem(STORAGE_EVENTS_KEY);
    localStorage.setItem(STORAGE_SESSIONS_KEY, '1');
    sessionStorage.setItem(SESSION_FLAG_KEY, '1');
  } catch {
    // Abaikan
  }
  notifyListeners();
}
