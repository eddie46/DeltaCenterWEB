import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Check, Copy, Search, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { BLOG_ARTICLES } from '../data/portfolioData';
import { trackEvent } from '../lib/analytics';
import type { BlogArticle, BlogCategory } from '../types/portfolio';
import { Reveal } from './Reveal';

const BLOG_CATEGORIES: BlogCategory[] = ['Semua', 'Tutorial', 'Arsitektur', 'Performa'];

export function BlogSection() {
  const prefersReduced = useReducedMotion();
  const [selectedCategory, setSelectedCategory] = useState<BlogCategory>('Semua');
  const [query, setQuery] = useState('');
  const [activeArticle, setActiveArticle] = useState<BlogArticle | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!activeArticle) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveArticle(null);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeArticle]);

  const filteredArticles = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return BLOG_ARTICLES.filter((article) => {
      const matchesCategory =
        selectedCategory === 'Semua' || article.category === selectedCategory;
      const matchesQuery =
        !normalized ||
        article.title.toLowerCase().includes(normalized) ||
        article.summary.toLowerCase().includes(normalized) ||
        article.tags.some((t) => t.toLowerCase().includes(normalized));
      return matchesCategory && matchesQuery;
    });
  }, [selectedCategory, query]);

  const handleOpenArticle = (article: BlogArticle) => {
    setActiveArticle(article);
    trackEvent('article_view', article.title);
  };

  const handleCopyCode = async (key: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Abaikan jika clipboard dibatasi
    }
  };

  return (
    <section
      id="blog"
      className="border-t border-zinc-200 py-16 sm:py-24 dark:border-zinc-800"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                04. Blog & Tutorial
              </p>
              <h2
                className="mt-3 font-display text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl dark:text-zinc-50"
                style={{ textWrap: 'balance' }}
              >
                Catatan teknis mengenai arsitektur frontend, GitHub API, dan Vercel.
              </h2>
            </div>

            {/* Search & Category Filter */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                  aria-hidden="true"
                />
                <label htmlFor="blog-search" className="sr-only">
                  Cari artikel atau tutorial
                </label>
                <input
                  id="blog-search"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari artikel..."
                  className="min-h-10 w-full rounded-lg border border-zinc-200 bg-white pl-9 pr-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 sm:w-52 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-blue-400"
                />
              </div>

              <div
                role="group"
                aria-label="Filter kategori blog"
                className="inline-flex w-fit items-center gap-1 rounded-lg bg-zinc-200/70 p-1 dark:bg-zinc-900"
              >
                {BLOG_CATEGORIES.map((category) => {
                  const active = selectedCategory === category;
                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() => setSelectedCategory(category)}
                      aria-pressed={active}
                      className={`min-h-9 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                        active
                          ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50'
                          : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
                      }`}
                    >
                      {category}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Editorial Article Index */}
          {filteredArticles.length === 0 ? (
            <div className="mt-10 rounded-2xl border border-zinc-200 bg-white px-6 py-12 text-center dark:border-zinc-800 dark:bg-[#111114]">
              <p className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                Tidak ada artikel yang cocok dengan pencarian Anda
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setSelectedCategory('Semua');
                }}
                className="mt-4 inline-flex min-h-10 items-center rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-600 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-blue-400"
              >
                Tampilkan Semua Artikel
              </button>
            </div>
          ) : (
            <div className="mt-10 divide-y divide-zinc-200 border-y border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
              {filteredArticles.map((article) => (
                <article key={article.id}>
                  <button
                    type="button"
                    onClick={() => handleOpenArticle(article)}
                    className="group grid w-full grid-cols-1 gap-4 py-7 text-left transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 lg:grid-cols-12 lg:items-baseline lg:gap-8"
                  >
                    {/* Left Unboxed Metadata */}
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 lg:col-span-3 lg:flex-col lg:items-start lg:gap-1 dark:text-zinc-400">
                      <span className="font-mono tabular-nums">{article.publishedAt}</span>
                      <span className="lg:hidden" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-medium text-zinc-700 dark:text-zinc-300">
                        {article.category} · {article.readTime}
                      </span>
                    </div>

                    {/* Center Title & Summary */}
                    <div className="lg:col-span-7">
                      <h3 className="font-display text-xl font-semibold tracking-tight text-zinc-950 transition-colors group-hover:text-blue-600 sm:text-2xl dark:text-zinc-50 dark:group-hover:text-blue-400">
                        {article.title}
                      </h3>
                      <p className="mt-2.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                        {article.summary}
                      </p>
                      <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-500">
                        {article.tags.join(' · ')}
                      </p>
                    </div>

                    {/* Right Read Affordance */}
                    <div className="flex items-center lg:col-span-2 lg:justify-end">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-800 transition-colors group-hover:text-blue-600 whitespace-nowrap dark:text-zinc-200 dark:group-hover:text-blue-400">
                        <span>Baca Artikel</span>
                        <ArrowUpRight
                          className="h-4 w-4 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </span>
                    </div>
                  </button>
                </article>
              ))}
            </div>
          )}
        </Reveal>
      </div>

      {/* Distraction-Free Article Reader Modal */}
      <AnimatePresence>
        {activeArticle && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setActiveArticle(null)}
            className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="article-reader-title"
          >
            <motion.div
              initial={prefersReduced ? false : { x: '100%' }}
              animate={{ x: 0 }}
              exit={prefersReduced ? undefined : { x: '100%' }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="h-full w-full max-w-2xl overflow-y-auto border-l border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-[#0D0D10]"
            >
              <div className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-200 bg-white/95 px-6 py-4 backdrop-blur-sm dark:border-zinc-800 dark:bg-[#0D0D10]/95">
                <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <span className="font-medium text-zinc-800 dark:text-zinc-200">
                    {activeArticle.category}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{activeArticle.readTime}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{activeArticle.publishedAt}</span>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveArticle(null)}
                  aria-label="Tutup pembaca artikel"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-blue-600 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mx-auto max-w-[68ch] px-6 py-8 sm:px-8 sm:py-10">
                <h3
                  id="article-reader-title"
                  className="font-display text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl dark:text-zinc-50"
                  style={{ textWrap: 'balance' }}
                >
                  {activeArticle.title}
                </h3>

                <p className="mt-4 text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {activeArticle.summary}
                </p>

                <p className="mt-4 border-b border-zinc-200 pb-6 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-500">
                  Topik: {activeArticle.tags.join(' · ')}
                </p>

                <div className="mt-8 space-y-9">
                  {activeArticle.sections.map((section, idx) => {
                    const codeKey = `${activeArticle.id}-${idx}`;
                    return (
                      <section key={section.heading}>
                        <h4 className="font-display text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-100">
                          {section.heading}
                        </h4>
                        <div className="mt-3 space-y-4 text-[15px] leading-[1.75] text-zinc-700 dark:text-zinc-300">
                          {section.paragraphs.map((paragraph, pIdx) => (
                            <p key={pIdx}>{paragraph}</p>
                          ))}
                        </div>

                        {section.codeBlock && (
                          <div className="mt-5 overflow-hidden rounded-xl border border-zinc-200 bg-zinc-950 text-zinc-100 dark:border-zinc-800">
                            <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-2.5 text-xs">
                              <span className="font-mono text-zinc-400">
                                {section.codeBlock.filename}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyCode(codeKey, section.codeBlock!.code)
                                }
                                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white"
                              >
                                {copiedKey === codeKey ? (
                                  <>
                                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                                    <span>Tersalin</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3.5 w-3.5" />
                                    <span>Salin Kode</span>
                                  </>
                                )}
                              </button>
                            </div>
                            <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-zinc-200">
                              <code>{section.codeBlock.code}</code>
                            </pre>
                          </div>
                        )}
                      </section>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
