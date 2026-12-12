import { useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, RotateCcw, Save, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  getAnalyticsSnapshot,
  resetLocalAnalytics,
  subscribeAnalytics,
} from '../lib/analytics';
import type { AnalyticsSnapshot, IntegrationSettings } from '../types/portfolio';

interface AnalyticsVercelDrawerProps {
  open: boolean;
  onClose: () => void;
  settings: IntegrationSettings;
  onSaveSettings: (next: IntegrationSettings) => void;
}

type DrawerTab = 'analitik' | 'vercel';

const EVENT_TYPE_LABELS: Record<string, string> = {
  pageview: 'Kunjungan Halaman',
  project_view: 'Buka Proyek',
  article_view: 'Baca Artikel',
  outbound_click: 'Klik Tautan',
  contact_submit: 'Kirim Kontak',
  github_sync: 'Sinkronisasi GitHub',
};

export function AnalyticsVercelDrawer({
  open,
  onClose,
  settings,
  onSaveSettings,
}: AnalyticsVercelDrawerProps) {
  const prefersReduced = useReducedMotion();
  const [activeTab, setActiveTab] = useState<DrawerTab>('analitik');
  const [snapshot, setSnapshot] = useState<AnalyticsSnapshot>(() =>
    getAnalyticsSnapshot()
  );
  const [draft, setDraft] = useState<IntegrationSettings>(settings);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  useEffect(() => {
    setSnapshot(getAnalyticsSnapshot());
    return subscribeAnalytics(() => {
      setSnapshot(getAnalyticsSnapshot());
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const handleSave = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onSaveSettings(draft);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleCopy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Abaikan
    }
  };

  const domainDisplay = draft.customDomain.trim() || 'domainanda.com';
  const envPreview = [
    `VITE_GITHUB_USERNAME=${draft.githubUsername || 'username'}`,
    `VITE_CUSTOM_DOMAIN=${domainDisplay}`,
    `VITE_GA_MEASUREMENT_ID=${draft.gaMeasurementId || ''}`,
    `VITE_PLAUSIBLE_DOMAIN=${draft.plausibleDomain || ''}`,
  ].join('\n');

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="analytics-drawer-title"
        >
          <motion.div
            initial={prefersReduced ? false : { x: '100%' }}
            animate={{ x: 0 }}
            exit={prefersReduced ? undefined : { x: '100%' }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="h-full w-full max-w-xl overflow-y-auto border-l border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-[#0D0D10]"
          >
            {/* Header */}
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-200 bg-white/95 px-6 py-4 backdrop-blur-sm dark:border-zinc-800 dark:bg-[#0D0D10]/95">
              <div>
                <h2
                  id="analytics-drawer-title"
                  className="font-display text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50"
                >
                  Analitik & Konfigurasi Vercel
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Pelacakan kunjungan nyata dan panduan domain kustom
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup panel analitik dan deploy"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-blue-600 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6">
              {/* Segmented Tab Control */}
              <div
                role="tablist"
                aria-label="Pilih tab pengaturan"
                className="grid grid-cols-2 gap-1 rounded-lg bg-zinc-200/75 p-1 dark:bg-zinc-900"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'analitik'}
                  onClick={() => setActiveTab('analitik')}
                  className={`min-h-10 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeTab === 'analitik'
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50'
                      : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
                  }`}
                >
                  Analitik Pengunjung
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'vercel'}
                  onClick={() => setActiveTab('vercel')}
                  className={`min-h-10 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeTab === 'vercel'
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50'
                      : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
                  }`}
                >
                  Deploy Vercel & Domain
                </button>
              </div>

              {activeTab === 'analitik' ? (
                <div className="mt-6 space-y-8">
                  {/* Real Tracked Metrics */}
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                        Ringkasan Kunjungan Peramban Ini
                      </h3>
                      <button
                        type="button"
                        onClick={resetLocalAnalytics}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 transition-colors hover:text-red-600 dark:text-zinc-400 dark:hover:text-red-400"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Reset Data Lokal</span>
                      </button>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-4 border-y border-zinc-200 py-5 sm:grid-cols-4 dark:border-zinc-800">
                      <div>
                        <p className="font-display text-2xl font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
                          {snapshot.totalPageviews}
                        </p>
                        <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                          Pageview
                        </p>
                      </div>
                      <div>
                        <p className="font-display text-2xl font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
                          {snapshot.totalSessions}
                        </p>
                        <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                          Sesi
                        </p>
                      </div>
                      <div>
                        <p className="font-display text-2xl font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
                          {snapshot.projectViews}
                        </p>
                        <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                          Proyek Dibuka
                        </p>
                      </div>
                      <div>
                        <p className="font-display text-2xl font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
                          {snapshot.articleViews}
                        </p>
                        <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                          Artikel Dibaca
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Top Interactions */}
                  <div>
                    <h3 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                      Konten Paling Banyak Diinteraksi
                    </h3>
                    {snapshot.topItems.length === 0 ? (
                      <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                        Buka detail proyek atau baca artikel blog untuk melihat statistik interaksi di sini.
                      </p>
                    ) : (
                      <ul className="mt-3 divide-y divide-zinc-200 border-y border-zinc-200 text-xs dark:divide-zinc-800 dark:border-zinc-800">
                        {snapshot.topItems.map((item) => (
                          <li
                            key={`${item.type}-${item.label}`}
                            className="flex items-center justify-between gap-4 py-2.5"
                          >
                            <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                              {item.label}
                            </span>
                            <span className="font-mono text-zinc-500 tabular-nums shrink-0 dark:text-zinc-400">
                              {item.count}×
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Recent Events */}
                  <div>
                    <h3 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                      Riwayat Aktivitas Terkini
                    </h3>
                    <ul className="mt-3 divide-y divide-zinc-200 border-y border-zinc-200 text-xs dark:divide-zinc-800 dark:border-zinc-800">
                      {snapshot.recentEvents.slice(0, 6).map((ev) => {
                        const time = new Intl.DateTimeFormat('id-ID', {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        }).format(new Date(ev.timestamp));

                        return (
                          <li
                            key={ev.id}
                            className="flex items-center justify-between gap-4 py-2.5"
                          >
                            <div className="min-w-0">
                              <span className="font-medium text-zinc-900 dark:text-zinc-100">
                                {EVENT_TYPE_LABELS[ev.type] ?? ev.type}
                              </span>
                              <span className="mx-1.5 text-zinc-400" aria-hidden="true">
                                ·
                              </span>
                              <span className="truncate text-zinc-600 dark:text-zinc-400">
                                {ev.label}
                              </span>
                            </div>
                            <span className="font-mono text-zinc-500 tabular-nums shrink-0 dark:text-zinc-500">
                              {time}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  {/* External Analytics Provider Form */}
                  <form onSubmit={handleSave} className="space-y-4 border-t border-zinc-200 pt-6 dark:border-zinc-800">
                    <h3 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                      Integrasi Penyedia Analitik Eksternal
                    </h3>
                    <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                      Hubungkan ke Google Analytics 4, Plausible, atau aktifkan penerusan event ke Vercel Web Analytics.
                    </p>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="ga-id-input"
                          className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                        >
                          Google Analytics 4 ID
                        </label>
                        <input
                          id="ga-id-input"
                          type="text"
                          value={draft.gaMeasurementId}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              gaMeasurementId: e.target.value,
                            }))
                          }
                          placeholder="G-XXXXXXXXXX"
                          className="mt-1.5 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="plausible-domain-input"
                          className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                        >
                          Domain Plausible
                        </label>
                        <input
                          id="plausible-domain-input"
                          type="text"
                          value={draft.plausibleDomain}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              plausibleDomain: e.target.value,
                            }))
                          }
                          placeholder={domainDisplay}
                          className="mt-1.5 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100"
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      <input
                        type="checkbox"
                        checked={draft.enableVercelAnalytics}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            enableVercelAnalytics: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded border-zinc-300 text-blue-600 focus:ring-blue-600"
                      />
                      <span>Teruskan event ke Vercel Web Analytics (window.va) saat deploy</span>
                    </label>

                    <div className="flex items-center gap-3 pt-1">
                      <button
                        type="submit"
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
                      >
                        <Save className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Simpan Pengaturan</span>
                      </button>
                      {savedNotice && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                          <Check className="h-3.5 w-3.5" />
                          <span>Pengaturan disimpan</span>
                        </span>
                      )}
                    </div>
                  </form>
                </div>
              ) : (
                <div className="mt-6 space-y-7">
                  {/* Custom Domain & GitHub Form */}
                  <form onSubmit={handleSave} className="space-y-4">
                    <h3 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                      Identitas Domain Kustom & GitHub
                    </h3>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="custom-domain-input"
                          className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                        >
                          Domain Kustom Anda
                        </label>
                        <input
                          id="custom-domain-input"
                          type="text"
                          value={draft.customDomain}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              customDomain: e.target.value,
                            }))
                          }
                          placeholder="namadomain.com"
                          className="mt-1.5 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="drawer-gh-input"
                          className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                        >
                          Username GitHub Utama
                        </label>
                        <input
                          id="drawer-gh-input"
                          type="text"
                          value={draft.githubUsername}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              githubUsername: e.target.value,
                            }))
                          }
                          placeholder="username"
                          className="mt-1.5 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        type="submit"
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
                      >
                        <Save className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Perbarui Domain & GitHub</span>
                      </button>
                      {savedNotice && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                          <Check className="h-3.5 w-3.5" />
                          <span>Tersimpan</span>
                        </span>
                      )}
                    </div>
                  </form>

                  {/* DNS Records Table for Custom Domain on Vercel */}
                  <div className="border-t border-zinc-200 pt-6 dark:border-zinc-800">
                    <h3 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                      Rekaman DNS untuk {domainDisplay} di Vercel
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                      Tambahkan dua rekaman berikut di registrar domain Anda setelah menambahkan domain di Project Settings → Domains pada Vercel.
                    </p>

                    <div className="mt-4 overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400">
                          <tr>
                            <th className="px-3 py-2.5 font-medium">Tipe</th>
                            <th className="px-3 py-2.5 font-medium">Nama</th>
                            <th className="px-3 py-2.5 font-medium">Nilai Target</th>
                            <th className="px-3 py-2.5 text-right font-medium">Salin</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-200 font-mono dark:divide-zinc-800">
                          <tr>
                            <td className="px-3 py-2.5 font-semibold text-zinc-900 dark:text-zinc-100">
                              A
                            </td>
                            <td className="px-3 py-2.5 text-zinc-600 dark:text-zinc-400">@</td>
                            <td className="px-3 py-2.5 text-zinc-900 tabular-nums dark:text-zinc-100">
                              76.76.21.21
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => handleCopy('dns-a', '76.76.21.21')}
                                className="inline-flex items-center gap-1 font-sans text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                              >
                                {copiedId === 'dns-a' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                                <span>{copiedId === 'dns-a' ? 'Tersalin' : 'Salin'}</span>
                              </button>
                            </td>
                          </tr>
                          <tr>
                            <td className="px-3 py-2.5 font-semibold text-zinc-900 dark:text-zinc-100">
                              CNAME
                            </td>
                            <td className="px-3 py-2.5 text-zinc-600 dark:text-zinc-400">www</td>
                            <td className="px-3 py-2.5 text-zinc-900 dark:text-zinc-100">
                              cname.vercel-dns.com
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => handleCopy('dns-cname', 'cname.vercel-dns.com')}
                                className="inline-flex items-center gap-1 font-sans text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                              >
                                {copiedId === 'dns-cname' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                                <span>{copiedId === 'dns-cname' ? 'Tersalin' : 'Salin'}</span>
                              </button>
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Vercel Env Vars Snippet */}
                  <div className="border-t border-zinc-200 pt-6 dark:border-zinc-800">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                        Variabel Lingkungan Vercel (.env)
                      </h3>
                      <button
                        type="button"
                        onClick={() => handleCopy('env-snippet', envPreview)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                      >
                        {copiedId === 'env-snippet' ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            <span>Tersalin</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Salin Semua</span>
                          </>
                        )}
                      </button>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                      Berkas <span className="font-mono">vercel.json</span> dengan header caching aset immutable sudah siap di root proyek ini.
                    </p>
                    <pre className="mt-3 overflow-x-auto rounded-xl border border-zinc-200 bg-zinc-950 p-4 font-mono text-xs leading-relaxed text-zinc-200 dark:border-zinc-800">
                      <code>{envPreview}</code>
                    </pre>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
