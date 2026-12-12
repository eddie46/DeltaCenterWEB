import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { EXPERIENCES, SKILL_GROUPS } from '../data/portfolioData';
import { Reveal } from './Reveal';

export function AboutSection() {
  return (
    <section id="tentang" className="py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-16">
            {/* Left Narrative Column */}
            <div className="lg:col-span-5">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                01. Tentang Saya
              </p>
              <h2
                className="mt-3 font-display text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl dark:text-zinc-50"
                style={{ textWrap: 'balance' }}
              >
                Kejelasan visual lahir dari rekayasa yang disiplin.
              </h2>

              <div className="mt-6 space-y-4 text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
                <p>
                  Selama lebih dari enam tahun membangun produk digital dari Jakarta, saya
                  percaya bahwa situs web terbaik terasa tenang saat digunakan—cepat terbuka di
                  jaringan apa pun, mudah dibaca di mode terang maupun gelap, dan tidak dibebani
                  elemen hiasan yang mengganggu fokus.
                </p>
                <p>
                  Pendekatan kerja saya menggabungkan ketelitian tipografi editorial dengan standar
                  performa modern: pemisahan kode yang rapi, caching agresif di Vercel Edge, serta
                  otomasi publikasi langsung dari repositori GitHub.
                </p>
              </div>

              <div className="mt-8 border-t border-zinc-200 pt-6 dark:border-zinc-800">
                <dl className="grid grid-cols-2 gap-6 text-sm">
                  <div>
                    <dt className="text-zinc-500 dark:text-zinc-400">Basis Kerja</dt>
                    <dd className="mt-1 font-medium text-zinc-900 dark:text-zinc-100">
                      Jakarta, Indonesia
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500 dark:text-zinc-400">Fokus Utama</dt>
                    <dd className="mt-1 font-medium text-zinc-900 dark:text-zinc-100">
                      Sistem Desain & Performa Web
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* Right Experience Timeline Column */}
            <div className="lg:col-span-7">
              <div className="flex items-baseline justify-between border-b border-zinc-200 pb-4 dark:border-zinc-800">
                <h3 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-100">
                  Perjalanan Karier
                </h3>
                <span className="font-mono text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                  2020 — 2026
                </span>
              </div>

              <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {EXPERIENCES.map((item) => (
                  <article key={`${item.organization}-${item.period}`} className="py-7 first:pt-6">
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                      <h4 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                        {item.role}
                      </h4>
                      <span className="font-mono text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                        {item.period}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-medium text-zinc-700 dark:text-zinc-300">
                      <span>{item.organization}</span>
                      <span className="mx-2 text-zinc-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-normal text-zinc-500 dark:text-zinc-400">
                        {item.location}
                      </span>
                    </p>
                    <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                      {item.summary}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export function SkillsSection() {
  const [expandedId, setExpandedId] = useState<string>('frontend');

  return (
    <section
      id="keahlian"
      className="border-t border-zinc-200 py-16 sm:py-24 dark:border-zinc-800"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              03. Keahlian & Arsitektur
            </p>
            <h2
              className="mt-3 font-display text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl dark:text-zinc-50"
              style={{ textWrap: 'balance' }}
            >
              Perangkat kerja dan standar rekayasa yang saya terapkan setiap hari.
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-3">
            {SKILL_GROUPS.map((group) => {
              const isExpanded = expandedId === group.id;
              return (
                <div
                  key={group.id}
                  className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-7 transition-colors duration-200 dark:border-zinc-800 dark:bg-[#111114]"
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-4">
                      <span className="font-mono text-xs font-medium text-blue-600 tabular-nums dark:text-blue-400">
                        {group.index}
                      </span>
                      <span className="text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                        {group.tools.length} teknologi inti
                      </span>
                    </div>

                    <h3 className="mt-4 font-display text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
                      {group.title}
                    </h3>

                    <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                      {group.summary}
                    </p>

                    {/* Unboxed tool list with typographic separators (Zero-Pill Discipline) */}
                    <div className="mt-6 border-t border-zinc-200/80 pt-5 dark:border-zinc-800/80">
                      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                        Teknologi Utama
                      </p>
                      <p className="mt-2 text-sm leading-relaxed font-medium text-zinc-900 dark:text-zinc-200">
                        {group.tools.join(' · ')}
                      </p>
                    </div>
                  </div>

                  <div className="mt-6 border-t border-zinc-200/80 pt-4 dark:border-zinc-800/80">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? '' : group.id)}
                      aria-expanded={isExpanded}
                      className="flex min-h-10 w-full items-center justify-between text-left text-xs font-semibold text-zinc-700 transition-colors hover:text-blue-600 focus-visible:outline-2 focus-visible:outline-blue-600 dark:text-zinc-300 dark:hover:text-blue-400"
                    >
                      <span>{isExpanded ? 'Sembunyikan praktik kunci' : 'Lihat praktik kunci'}</span>
                      <ChevronDown
                        className={`h-4 w-4 transition-transform duration-200 ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>

                    {isExpanded && (
                      <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                        {group.practices.map((practice) => (
                          <li key={practice} className="flex gap-2.5">
                            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-zinc-400 dark:bg-zinc-500" />
                            <span>{practice}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
