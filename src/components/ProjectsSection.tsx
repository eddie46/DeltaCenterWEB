import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  ExternalLink,
  GitFork,
  Github,
  RefreshCw,
  Star,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CURATED_PROJECTS } from '../data/portfolioData';
import { trackEvent } from '../lib/analytics';
import { fetchGitHubProjects, type GitHubSyncResult } from '../lib/github';
import type {
  ProjectCategory,
  ProjectItem,
  ProjectSourceFilter,
} from '../types/portfolio';
import { Reveal } from './Reveal';

interface ProjectsSectionProps {
  githubUsername: string;
  onChangeGitHubUsername: (username: string) => void;
}

const CATEGORIES: ProjectCategory[] = [
  'Semua',
  'Aplikasi Web',
  'Sistem Desain',
  'Open Source',
  'Backend & Edge',
];

const SOURCE_TABS: Array<{ value: ProjectSourceFilter; label: string }> = [
  { value: 'semua', label: 'Semua' },
  { value: 'kurasi', label: 'Kurasi Pilihan' },
  { value: 'github', label: 'GitHub Langsung' },
];

export function ProjectsSection({
  githubUsername,
  onChangeGitHubUsername,
}: ProjectsSectionProps) {
  const prefersReduced = useReducedMotion();
  const [selectedCategory, setSelectedCategory] = useState<ProjectCategory>('Semua');
  const [sourceFilter, setSourceFilter] = useState<ProjectSourceFilter>('semua');
  const [usernameInput, setUsernameInput] = useState(githubUsername);
  const [syncResult, setSyncResult] = useState<GitHubSyncResult | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [activeProject, setActiveProject] = useState<ProjectItem | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setUsernameInput(githubUsername);
  }, [githubUsername]);

  const runSync = useCallback(
    async (targetUsername: string, forceRefresh = false) => {
      setIsSyncing(true);
      setSyncError(null);
      try {
        const result = await fetchGitHubProjects(targetUsername, { forceRefresh });
        setSyncResult(result);
        if (forceRefresh) {
          trackEvent('github_sync', `@${result.username} (${result.repos.length} repo)`);
        }
      } catch (err) {
        setSyncError(
          err instanceof Error
            ? err.message
            : 'Tidak dapat menyambung ke GitHub API saat ini.'
        );
      } finally {
        setIsSyncing(false);
      }
    },
    []
  );

  useEffect(() => {
    runSync(githubUsername, false);
  }, [githubUsername, runSync]);

  // Close lightbox on Escape key
  useEffect(() => {
    if (!activeProject) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveProject(null);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeProject]);

  const handleConnectSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleaned = usernameInput.trim().replace(/^@/, '');
    if (!cleaned) return;
    onChangeGitHubUsername(cleaned);
    runSync(cleaned, true);
  };

  const allProjects = useMemo(() => {
    const syncedRepos = syncResult?.repos ?? [];
    return [...CURATED_PROJECTS, ...syncedRepos];
  }, [syncResult]);

  const filteredProjects = useMemo(() => {
    return allProjects.filter((project) => {
      const matchesCategory =
        selectedCategory === 'Semua' || project.category === selectedCategory;
      const matchesSource =
        sourceFilter === 'semua' ||
        (sourceFilter === 'kurasi' && project.source === 'curated') ||
        (sourceFilter === 'github' && project.source === 'github');
      return matchesCategory && matchesSource;
    });
  }, [allProjects, selectedCategory, sourceFilter]);

  const handleOpenProject = (project: ProjectItem) => {
    setActiveProject(project);
    trackEvent('project_view', project.title);
  };

  const formattedSyncTime = syncResult?.syncedAt
    ? new Intl.DateTimeFormat('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(syncResult.syncedAt))
    : null;

  return (
    <section
      id="proyek"
      className="border-t border-zinc-200 py-16 sm:py-24 dark:border-zinc-800"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          {/* Section Header */}
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                02. Portofolio Proyek
              </p>
              <h2
                className="mt-3 font-display text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl dark:text-zinc-50"
                style={{ textWrap: 'balance' }}
              >
                Karya pilihan dan repositori GitHub yang diperbarui otomatis.
              </h2>
            </div>

            {/* Source Segmented Filter */}
            <div
              role="group"
              aria-label="Filter sumber proyek"
              className="inline-flex w-fit items-center gap-1 rounded-lg bg-zinc-200/70 p-1 dark:bg-zinc-900"
            >
              {SOURCE_TABS.map((tab) => {
                const active = sourceFilter === tab.value;
                return (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => setSourceFilter(tab.value)}
                    aria-pressed={active}
                    className={`min-h-9 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                      active
                        ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50'
                        : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interactive Category Filter Bar + Live GitHub Auto-Sync Control */}
          <div className="mt-8 flex flex-col gap-4 border-y border-zinc-200 py-5 lg:flex-row lg:items-center lg:justify-between dark:border-zinc-800">
            {/* Category Filter Buttons */}
            <div
              role="group"
              aria-label="Filter kategori proyek"
              className="flex flex-wrap items-center gap-1.5"
            >
              {CATEGORIES.map((category) => {
                const active = selectedCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setSelectedCategory(category)}
                    aria-pressed={active}
                    className={`min-h-10 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                      active
                        ? 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'
                        : 'text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800/80 dark:hover:text-zinc-100'
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>

            {/* Live GitHub Username Sync Control */}
            <form
              onSubmit={handleConnectSubmit}
              className="flex flex-wrap items-center gap-2 sm:flex-nowrap"
            >
              <label htmlFor="github-sync-input" className="sr-only">
                Nama pengguna GitHub untuk sinkronisasi otomatis
              </label>
              <div className="relative flex items-center">
                <Github
                  className="pointer-events-none absolute left-3 h-4 w-4 text-zinc-400"
                  aria-hidden="true"
                />
                <input
                  id="github-sync-input"
                  type="text"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="username github"
                  className="min-h-10 w-44 rounded-lg border border-zinc-200 bg-white pl-9 pr-3 text-xs font-mono text-zinc-900 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-blue-400"
                />
              </div>
              <button
                type="submit"
                disabled={isSyncing}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:border-blue-600 hover:text-blue-600 disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-200 dark:hover:border-blue-400 dark:hover:text-blue-400"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{isSyncing ? 'Menyinkronkan...' : 'Sinkronkan'}</span>
              </button>
            </form>
          </div>

          {/* Unboxed GitHub Sync Metadata / Error Line */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-500 dark:text-zinc-400">
            {syncError ? (
              <div className="flex flex-wrap items-center gap-2 text-red-600 dark:text-red-400">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{syncError}</span>
                <button
                  type="button"
                  onClick={() => runSync(githubUsername, true)}
                  className="font-semibold underline underline-offset-4 hover:text-red-700 dark:hover:text-red-300"
                >
                  Coba Lagi
                </button>
              </div>
            ) : syncResult ? (
              <p className="tabular-nums">
                Terhubung ke GitHub{' '}
                <a
                  href={`https://github.com/${encodeURIComponent(syncResult.username)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackEvent('outbound_click', `GitHub @${syncResult.username}`)}
                  className="font-mono font-medium text-zinc-900 underline decoration-zinc-300 underline-offset-4 hover:text-blue-600 dark:text-zinc-200 dark:decoration-zinc-700 dark:hover:text-blue-400"
                >
                  @{syncResult.username}
                </a>
                <span className="mx-2" aria-hidden="true">
                  ·
                </span>
                <span>{syncResult.repos.length} repositori terbaru disinkronkan</span>
                {formattedSyncTime && (
                  <>
                    <span className="mx-2" aria-hidden="true">
                      ·
                    </span>
                    <span>
                      Diperbarui pukul {formattedSyncTime}
                      {syncResult.fromCache ? ' (cache 15 mnt)' : ''}
                    </span>
                  </>
                )}
              </p>
            ) : (
              <p>Memuat repositori publik dari GitHub REST API...</p>
            )}

            <p className="font-mono tabular-nums">
              Menampilkan {filteredProjects.length} dari {allProjects.length} proyek
            </p>
          </div>

          {/* Loading Skeleton for GitHub-Only Tab */}
          {isSyncing && sourceFilter === 'github' && !syncResult ? (
            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-56 animate-pulse rounded-2xl border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900"
                />
              ))}
            </div>
          ) : filteredProjects.length === 0 ? (
            <div className="mt-10 rounded-2xl border border-zinc-200 bg-white px-6 py-12 text-center dark:border-zinc-800 dark:bg-[#111114]">
              <p className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                Belum ada proyek untuk kombinasi filter ini
              </p>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                Pilih kategori lain atau tampilkan semua sumber proyek untuk melihat katalog lengkap.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('Semua');
                  setSourceFilter('semua');
                }}
                className="mt-5 inline-flex min-h-10 items-center rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-600 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-blue-400"
              >
                Reset Filter
              </button>
            </div>
          ) : (
            /* Dynamic Bento + Typographic Gallery */
            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-12">
              <AnimatePresence mode="popLayout">
                {filteredProjects.map((project, index) => {
                  const isVisualCard = Boolean(project.imageUrl);
                  const colSpanClass = isVisualCard
                    ? index % 4 === 0 || index % 4 === 3
                      ? 'lg:col-span-7'
                      : 'lg:col-span-5'
                    : 'lg:col-span-4';

                  return (
                    <motion.article
                      key={project.id}
                      layout={!prefersReduced}
                      initial={prefersReduced ? false : { opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReduced ? undefined : { opacity: 0, scale: 0.98 }}
                      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                      className={`group flex flex-col justify-between overflow-hidden rounded-2xl border border-zinc-200 bg-white transition-colors duration-200 hover:border-zinc-300 dark:border-zinc-800 dark:bg-[#111114] dark:hover:border-zinc-700 ${colSpanClass}`}
                    >
                      <button
                        type="button"
                        onClick={() => handleOpenProject(project)}
                        className="flex h-full w-full flex-col text-left focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-blue-600"
                      >
                        {/* Curated Project Editorial Image */}
                        {project.imageUrl && (
                          <div className="aspect-[16/10] w-full overflow-hidden border-b border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900">
                            {!brokenImages[project.id] ? (
                              <img
                                src={project.imageUrl}
                                alt={project.imageAlt ?? project.title}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setBrokenImages((prev) => ({ ...prev, [project.id]: true }))
                                }
                                className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                              />
                            ) : (
                              <div className="flex h-full w-full items-end bg-gradient-to-br from-zinc-100 to-zinc-200 p-6 dark:from-zinc-900 dark:to-zinc-800">
                                <span className="font-display text-lg font-semibold text-zinc-700 dark:text-zinc-300">
                                  {project.title}
                                </span>
                              </div>
                            )}
                          </div>
                        )}

                        <div className="flex flex-1 flex-col justify-between p-6">
                          <div>
                            {/* Clean Unboxed Metadata Row (Zero-Pill) */}
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                              <div className="flex items-center gap-2">
                                <span className="font-medium text-zinc-700 dark:text-zinc-300">
                                  {project.category}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">{project.year}</span>
                                {project.source === 'github' && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>GitHub</span>
                                  </>
                                )}
                              </div>

                              <ArrowUpRight
                                className="h-4 w-4 text-zinc-400 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-blue-600 dark:group-hover:text-blue-400"
                                aria-hidden="true"
                              />
                            </div>

                            <h3 className="mt-3 font-display text-xl font-semibold tracking-tight text-zinc-950 transition-colors group-hover:text-blue-600 dark:text-zinc-50 dark:group-hover:text-blue-400">
                              {project.title}
                            </h3>

                            <p className="mt-2.5 line-clamp-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                              {project.summary}
                            </p>
                          </div>

                          <div className="mt-6 border-t border-zinc-200/80 pt-4 dark:border-zinc-800/80">
                            {project.source === 'github' ? (
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                                <span className="font-mono text-zinc-700 dark:text-zinc-300">
                                  {project.language ?? 'Multi-bahasa'}
                                </span>
                                <div className="flex items-center gap-4">
                                  <span className="inline-flex items-center gap-1">
                                    <Star className="h-3.5 w-3.5" aria-hidden="true" />
                                    {(project.stars ?? 0).toLocaleString('id-ID')}
                                  </span>
                                  <span className="inline-flex items-center gap-1">
                                    <GitFork className="h-3.5 w-3.5" aria-hidden="true" />
                                    {(project.forks ?? 0).toLocaleString('id-ID')}
                                  </span>
                                </div>
                              </div>
                            ) : (
                              <div className="space-y-1">
                                <p className="text-xs font-medium text-zinc-900 tabular-nums dark:text-zinc-200">
                                  {project.impactMetric}
                                </p>
                                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                                  {project.technologies.join(' · ')}
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      </button>
                    </motion.article>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </Reveal>
      </div>

      {/* Unobstructed Project Lightbox / Detail Modal */}
      <AnimatePresence>
        {activeProject && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setActiveProject(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="project-modal-title"
          >
            <motion.div
              initial={prefersReduced ? false : { opacity: 0, y: 16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: 10, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-[#111114]"
            >
              <div className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-200 bg-white/95 px-6 py-4 backdrop-blur-sm dark:border-zinc-800 dark:bg-[#111114]/95">
                <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <span className="font-medium text-zinc-800 dark:text-zinc-200">
                    {activeProject.category}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{activeProject.year}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {activeProject.source === 'github' ? 'Repositori GitHub' : 'Studi Kasus Pilihan'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveProject(null)}
                  aria-label="Tutup detail proyek"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-blue-600 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {activeProject.imageUrl && !brokenImages[activeProject.id] && (
                <div className="aspect-[16/9] w-full overflow-hidden border-b border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900">
                  <img
                    src={activeProject.imageUrl}
                    alt={activeProject.imageAlt ?? activeProject.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
              )}

              <div className="p-6 sm:p-8">
                <h3
                  id="project-modal-title"
                  className="font-display text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl dark:text-zinc-50"
                >
                  {activeProject.title}
                </h3>

                <p className="mt-4 text-base leading-relaxed text-zinc-700 dark:text-zinc-300">
                  {activeProject.summary}
                </p>

                <div className="mt-6 grid grid-cols-1 gap-6 border-y border-zinc-200 py-5 sm:grid-cols-2 dark:border-zinc-800">
                  <div>
                    <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      Dampak & Metrik
                    </p>
                    <p className="mt-1.5 text-sm font-semibold text-zinc-950 tabular-nums dark:text-zinc-100">
                      {activeProject.impactMetric}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      Teknologi
                    </p>
                    <p className="mt-1.5 text-sm font-medium text-zinc-800 dark:text-zinc-200">
                      {activeProject.technologies.join(' · ')}
                    </p>
                  </div>
                </div>

                <div className="mt-6">
                  <h4 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                    Catatan Arsitektur
                  </h4>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {activeProject.architectureNotes}
                  </p>
                </div>

                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <a
                    href={activeProject.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      trackEvent('outbound_click', `GitHub: ${activeProject.title}`)
                    }
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-zinc-950 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-600 whitespace-nowrap shrink-0 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-blue-400"
                  >
                    <Github className="h-4 w-4" aria-hidden="true" />
                    <span>Lihat Kode di GitHub</span>
                  </a>

                  {activeProject.liveUrl && (
                    <a
                      href={activeProject.liveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        trackEvent('outbound_click', `Demo: ${activeProject.title}`)
                      }
                      className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-5 py-2.5 text-sm font-semibold text-zinc-800 transition-colors hover:border-blue-600 hover:text-blue-600 whitespace-nowrap shrink-0 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-blue-400 dark:hover:text-blue-400"
                    >
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                      <span>Kunjungi Pratinjau</span>
                    </a>
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
