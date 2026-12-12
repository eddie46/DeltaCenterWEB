import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  Mail,
  Send,
} from 'lucide-react';
import { SITE_PROFILE } from '../data/portfolioData';
import { trackEvent } from '../lib/analytics';
import { Reveal } from './Reveal';

interface ContactSectionProps {
  githubUsername: string;
  customDomain: string;
  onOpenAnalyticsDrawer: () => void;
}

interface FormState {
  name: string;
  email: string;
  topic: string;
  message: string;
}

interface FormErrors {
  name?: string;
  email?: string;
  message?: string;
}

const TOPICS = [
  'Layanan POS & Kasir',
  'Analisa & Servis HP',
  'Flash & Firmware ESP32',
  'Konsultasi Lainnya',
];

export function ContactSection({
  githubUsername,
  customDomain,
  onOpenAnalyticsDrawer,
}: ContactSectionProps) {
  const [form, setForm] = useState<FormState>({
    name: '',
    email: '',
    topic: TOPICS[0],
    message: '',
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(SITE_PROFILE.email);
      setCopiedEmail(true);
      trackEvent('outbound_click', 'Salin Email Kontak');
      setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      // Fallback jika clipboard tidak tersedia
    }
  };

  const validate = (): FormErrors => {
    const next: FormErrors = {};
    if (form.name.trim().length < 2) {
      next.name = 'Masukkan nama lengkap minimal 2 karakter.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = 'Masukkan alamat email yang valid.';
    }
    if (form.message.trim().length < 15) {
      next.message = 'Tuliskan ringkasan singkat minimal 15 karakter agar mudah kami pahami.';
    }
    return next;
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validationErrors = validate();
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setSubmitted(true);
    trackEvent('contact_submit', form.topic);
  };

  const mailtoHref = `mailto:${SITE_PROFILE.email}?subject=${encodeURIComponent(
    `[${form.topic}] Pesan dari ${form.name || 'Pengunjung'}`
  )}&body=${encodeURIComponent(form.message)}`;

  return (
    <section
      id="kontak"
      className="border-t border-zinc-200 py-16 sm:py-24 dark:border-zinc-800"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-16">
            {/* Left Direct Channels */}
            <div className="flex flex-col justify-between lg:col-span-5">
              <div>
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Kontak Delta Center
                </p>
                <h2
                  className="mt-3 font-display text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl dark:text-zinc-50"
                  style={{ textWrap: 'balance' }}
                >
                  Hubungi tim Delta Center.
                </h2>
                <p className="mt-4 text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
                  Kirimkan pertanyaan mengenai layanan POS, analisa perangkat HP, maupun kebutuhan
                  flashing ESP32. Kami siap merespons pada jam operasional ({SITE_PROFILE.timezone}).
                </p>

                <div className="mt-8 space-y-5 border-t border-zinc-200 pt-6 dark:border-zinc-800">
                  <div>
                    <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      Email Langsung
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-3">
                      <a
                        href={`mailto:${SITE_PROFILE.email}`}
                        onClick={() => trackEvent('outbound_click', 'Email Langsung')}
                        className="font-mono text-sm font-medium text-zinc-900 underline decoration-zinc-300 underline-offset-4 transition-colors hover:text-blue-600 dark:text-zinc-100 dark:decoration-zinc-700 dark:hover:text-blue-400"
                      >
                        {SITE_PROFILE.email}
                      </a>
                      <button
                        type="button"
                        onClick={handleCopyEmail}
                        className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-blue-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:text-zinc-100"
                      >
                        {copiedEmail ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>Tersalin</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Salin</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      Tautan Publik
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-5 text-sm font-medium text-zinc-800 dark:text-zinc-200">
                      <a
                        href={`https://github.com/${encodeURIComponent(githubUsername)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackEvent('outbound_click', `GitHub @${githubUsername}`)}
                        className="inline-flex items-center gap-1 transition-colors hover:text-blue-600 dark:hover:text-blue-400"
                      >
                        <span>GitHub (@{githubUsername})</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                      <a
                        href={SITE_PROFILE.social.linkedin}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackEvent('outbound_click', 'LinkedIn')}
                        className="inline-flex items-center gap-1 transition-colors hover:text-blue-600 dark:hover:text-blue-400"
                      >
                        <span>LinkedIn</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                </div>
              </div>

              {/* Clean shortcut to Analytics & Vercel Deployment Panel */}
              <div className="mt-10 border-t border-zinc-200 pt-6 dark:border-zinc-800">
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Domain kustom aktif:{' '}
                  <span className="font-mono text-zinc-800 dark:text-zinc-200">{customDomain}</span>
                </p>
                <button
                  type="button"
                  onClick={onOpenAnalyticsDrawer}
                  className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:border-blue-600 hover:text-blue-600 focus-visible:outline-2 focus-visible:outline-blue-600 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-200 dark:hover:border-blue-400 dark:hover:text-blue-400"
                >
                  <BarChart3 className="h-4 w-4" aria-hidden="true" />
                  <span>Buka Analitik & Panduan Deploy Vercel</span>
                </button>
              </div>
            </div>

            {/* Right Contact Form */}
            <div className="lg:col-span-7">
              <div className="rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8 dark:border-zinc-800 dark:bg-[#111114]">
                {submitted ? (
                  <div className="py-6">
                    <div className="flex items-center gap-2.5 text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                      <h3 className="font-display text-xl font-semibold text-zinc-950 dark:text-zinc-50">
                        Pesan Anda telah dicatat
                      </h3>
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                      Terima kasih, <strong className="font-semibold text-zinc-900 dark:text-zinc-100">{form.name}</strong>.
                      Ringkasan mengenai <strong className="font-semibold text-zinc-900 dark:text-zinc-100">{form.topic}</strong> telah
                      siap ditindaklanjuti melalui <span className="font-mono">{form.email}</span>.
                    </p>

                    <div className="mt-6 flex flex-wrap items-center gap-3">
                      <a
                        href={mailtoHref}
                        className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
                      >
                        <Mail className="h-4 w-4" aria-hidden="true" />
                        <span>Kirim via Aplikasi Email</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setSubmitted(false);
                          setForm({ name: '', email: '', topic: TOPICS[0], message: '' });
                          setErrors({});
                        }}
                        className="inline-flex min-h-11 items-center rounded-lg border border-zinc-200 px-4 py-2.5 text-sm font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:border-zinc-800 dark:text-zinc-300 dark:hover:text-zinc-100"
                      >
                        Tulis Pesan Lain
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} noValidate className="space-y-6">
                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="contact-name"
                          className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                        >
                          Nama Lengkap
                        </label>
                        <input
                          id="contact-name"
                          type="text"
                          value={form.name}
                          onChange={(e) => {
                            setForm((prev) => ({ ...prev, name: e.target.value }));
                            if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                          }}
                          placeholder="Nama Anda"
                          aria-invalid={Boolean(errors.name)}
                          className="mt-2 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-blue-400"
                        />
                        {errors.name && (
                          <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{errors.name}</span>
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="contact-email"
                          className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                        >
                          Alamat Email
                        </label>
                        <input
                          id="contact-email"
                          type="email"
                          value={form.email}
                          onChange={(e) => {
                            setForm((prev) => ({ ...prev, email: e.target.value }));
                            if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                          }}
                          placeholder="nama@perusahaan.com"
                          aria-invalid={Boolean(errors.email)}
                          className="mt-2 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-blue-400"
                        />
                        {errors.email && (
                          <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{errors.email}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                        Topik Diskusi
                      </span>
                      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {TOPICS.map((topic) => {
                          const active = form.topic === topic;
                          return (
                            <button
                              key={topic}
                              type="button"
                              onClick={() => setForm((prev) => ({ ...prev, topic }))}
                              aria-pressed={active}
                              className={`min-h-10 rounded-lg border px-3.5 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
                                active
                                  ? 'border-blue-600 bg-blue-600/8 text-blue-700 dark:border-blue-400 dark:bg-blue-500/15 dark:text-blue-300'
                                  : 'border-zinc-200 bg-[#FAFAFA] text-zinc-700 hover:border-zinc-300 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-300 dark:hover:border-zinc-700'
                              }`}
                            >
                              {topic}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="contact-message"
                        className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                      >
                        Pesan
                      </label>
                      <textarea
                        id="contact-message"
                        rows={4}
                        value={form.message}
                        onChange={(e) => {
                          setForm((prev) => ({ ...prev, message: e.target.value }));
                          if (errors.message) setErrors((prev) => ({ ...prev, message: undefined }));
                        }}
                        placeholder="Ceritakan singkat mengenai proyek, target peluncuran, atau ruang lingkup yang ingin Anda bahas..."
                        aria-invalid={Boolean(errors.message)}
                        className="mt-2 block w-full resize-y rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-blue-400"
                      />
                      {errors.message && (
                        <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{errors.message}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Data formulir hanya digunakan untuk membalas pesan Anda.
                      </p>
                      <button
                        type="submit"
                        className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 whitespace-nowrap shrink-0 dark:bg-blue-500 dark:text-zinc-950 dark:hover:bg-blue-400"
                      >
                        <Send className="h-4 w-4" aria-hidden="true" />
                        <span>Kirim Pesan</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
