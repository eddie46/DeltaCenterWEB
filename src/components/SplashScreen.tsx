import { useCallback, useEffect, useRef, useState } from 'react';
import { SplashWaveCanvas } from './SplashWaveCanvas';

interface SplashScreenProps {
  onFinish: () => void;
  theme?: 'light' | 'dark';
}

const SPLASH_DURATION_MS = 2200;
const SPLASH_REDUCED_DURATION_MS = 900;
const FADE_OUT_MS = 450;

export function SplashScreen({ onFinish, theme = 'light' }: SplashScreenProps) {
  const [prefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [isLeaving, setIsLeaving] = useState(false);
  const dismissedRef = useRef(false);
  const finishTimerRef = useRef<number | null>(null);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const isDark = theme === 'dark';

  const effectiveDuration = prefersReducedMotion
    ? SPLASH_REDUCED_DURATION_MS
    : SPLASH_DURATION_MS;

  const dismiss = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    setIsLeaving(true);
    finishTimerRef.current = window.setTimeout(() => {
      onFinishRef.current();
    }, FADE_OUT_MS);
  }, []);

  useEffect(() => {
    const autoTimer = window.setTimeout(() => {
      dismiss();
    }, effectiveDuration);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        dismiss();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(autoTimer);
      if (finishTimerRef.current !== null) {
        window.clearTimeout(finishTimerRef.current);
      }
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [dismiss, effectiveDuration]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Layar pembuka Delta Center"
      onClick={dismiss}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-white text-zinc-950 transition-[opacity,transform] duration-[450ms] ease-[cubic-bezier(0.16,1,0.3,1)] dark:bg-[#09090B] dark:text-white ${
        isLeaving
          ? 'pointer-events-none scale-[1.015] opacity-0'
          : 'scale-100 opacity-100'
      }`}
    >
      {/* Lapisan PCB Wave Canvas monokrom */}
      <div className="pointer-events-none absolute inset-0">
        <SplashWaveCanvas
          variant={isDark ? 'dark' : 'light'}
          paused={prefersReducedMotion}
        />
      </div>

      {/* Vignette halus agar wordmark tetap tajam */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.9)_0%,rgba(255,255,255,0.45)_50%,rgba(255,255,255,0.78)_100%)] dark:bg-[radial-gradient(circle_at_center,rgba(9,9,11,0.88)_0%,rgba(9,9,11,0.42)_50%,rgba(9,9,11,0.76)_100%)]"
      />

      {/* Brand Lockup Tengah */}
      <div className="relative z-10 flex select-none flex-col items-center px-6 text-center">
        <div
          aria-hidden="true"
          className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-white/20 dark:bg-zinc-950/90"
        >
          <svg
            viewBox="0 0 40 40"
            className="h-9 w-9 text-zinc-900 dark:text-white"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M20 6L34 31H6L20 6Z"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <path
              d="M20 15.5L26.5 27H13.5L20 15.5Z"
              fill="currentColor"
              fillOpacity="0.14"
            />
          </svg>
        </div>

        <p className="font-display text-4xl font-bold tracking-tight text-zinc-950 sm:text-5xl dark:text-white">
          Delta Center
        </p>

        <p className="mt-2.5 text-sm font-medium tracking-wide text-zinc-600 dark:text-zinc-300">
          POS · Analisa HP · Flash ESP32
        </p>

        {/* Hairline loading bar monokrom */}
        <div
          aria-hidden="true"
          className="mt-8 h-0.5 w-40 overflow-hidden rounded-full bg-zinc-200 dark:bg-white/15"
        >
          <div
            className={`h-full w-full origin-left bg-zinc-900 dark:bg-white ${
              prefersReducedMotion
                ? 'animate-splash-progress-reduced'
                : 'animate-splash-progress'
            }`}
          />
        </div>
      </div>

      {/* Tombol Lewati */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          dismiss();
        }}
        className="absolute bottom-6 right-6 z-10 inline-flex min-h-11 items-center rounded-lg border border-zinc-200 bg-white/90 px-4 py-2 text-xs font-medium text-zinc-700 shadow-xs transition-colors hover:border-zinc-400 hover:bg-zinc-50 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 whitespace-nowrap dark:border-white/15 dark:bg-white/5 dark:text-zinc-200 dark:hover:border-white/40 dark:hover:bg-white/10 dark:hover:text-white dark:focus-visible:outline-white"
      >
        Lewati
      </button>
    </div>
  );
}
