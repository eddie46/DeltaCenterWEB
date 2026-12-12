import type {
  BlogArticle,
  ExperienceItem,
  ProjectItem,
  SkillGroup,
} from '../types/portfolio';

export const SITE_PROFILE = {
  name: 'Delta Center Web',
  role: 'Delta Center · Portal Digital & Portofolio',
  location: 'Jakarta, Indonesia',
  timezone: 'WIB (UTC+7)',
  email: 'halo@deltacenter.web.id',
  heroImage: '/src/assets/images/hero_workspace_portrait_1797049095075.jpg',
  heroImageAlt: 'Ruang kerja digital Delta Center dengan pencahayaan alami yang tenang',
  defaultGitHubUsername: import.meta.env.VITE_GITHUB_USERNAME || 'vercel',
  defaultCustomDomain: import.meta.env.VITE_CUSTOM_DOMAIN || 'deltacenter.web.id',
  social: {
    github: 'https://github.com/vercel',
    linkedin: 'https://linkedin.com',
    x: 'https://x.com',
  },
  proofMetrics: [
    {
      value: '6+ Tahun',
      label: 'Pengalaman rekayasa antarmuka & sistem web produksi',
    },
    {
      value: '34 Rilis',
      label: 'Produk web & pustaka komponen aktif (2020–2026)',
    },
    {
      value: '99 / 100',
      label: 'Skor rata-rata Lighthouse Performance di Vercel Edge',
    },
    {
      value: '< 120ms',
      label: 'Median Time to First Byte pada domain kustom global',
    },
  ],
};

export const EXPERIENCES: ExperienceItem[] = [
  {
    period: '2024 — Sekarang',
    role: 'Principal Frontend Architect',
    organization: 'Aruna Digital Labs',
    location: 'Jakarta · Hibrida',
    summary:
      'Memimpin arsitektur sistem desain lintas 6 produk SaaS dan mengoptimalkan pipeline build serta Edge caching untuk menurunkan beban JS awal sebesar 42%.',
  },
  {
    period: '2022 — 2024',
    role: 'Senior Full-Stack Engineer',
    organization: 'Karsa Commerce',
    location: 'Jakarta · Penuh Waktu',
    summary:
      'Merancang storefront headless berbasis React, TypeScript, dan Edge API dengan tingkat konversi checkout naik 18% dalam 9 bulan pertama.',
  },
  {
    period: '2020 — 2022',
    role: 'UI Engineer',
    organization: 'Studio Selaras',
    location: 'Bandung · Penuh Waktu',
    summary:
      'Membangun situs editorial berkecepatan tinggi, dokumentasi interaktif, dan komponen aksesibel sesuai standar WCAG 2.1 AA untuk klien regional.',
  },
];

export const CURATED_PROJECTS: ProjectItem[] = [
  {
    id: 'curated-aksara-ui',
    title: 'Aksara Design System',
    category: 'Sistem Desain',
    year: '2026',
    summary:
      'Sistem komponen aksesibel berbasis token semantik untuk aplikasi web dual-theme dengan jejak bundle kurang dari 18 kB gzipped.',
    architectureNotes:
      'Dirancang menggunakan CSS custom properties dan Tailwind v4 tanpa runtime CSS-in-JS. Setiap primitif diuji navigasi papan ketik penuh, kontras WCAG AA pada mode terang maupun gelap, serta dokumentasi interaktif yang dipublikasikan ke npm.',
    impactMetric: 'Digunakan 14 tim produk · Pengurangan inkonsistensi UI 64%',
    technologies: ['TypeScript', 'React 19', 'Tailwind CSS v4', 'Radix Primitives'],
    imageUrl: '/src/assets/images/project_design_system_1797049096532.jpg',
    imageAlt: 'Buku panduan grid tipografi Swiss dan trackpad aluminium di meja batu minimalis',
    liveUrl: 'https://nadiakusuma.dev/projects/aksara-ui',
    githubUrl: 'https://github.com/vercel/next.js',
    featured: true,
    source: 'curated',
  },
  {
    id: 'curated-ruang-karya',
    title: 'Ruang Karya Headless Commerce',
    category: 'Aplikasi Web',
    year: '2025',
    summary:
      'Platform kurasi arsitektur dan furnitur minimalis dengan katalog pencarian instan, pratinjau cepat, dan optimasi gambar otomatis di Edge.',
    architectureNotes:
      'Menggabungkan Incremental Static Regeneration dengan optimasi aset statis ber-cache immutable di Vercel. Memisahkan state keranjang secara lokal agar interaksi tetap responsif di jaringan seluler lambat.',
    impactMetric: 'LCP 0,9 detik · +24% retensi sesi seluler dalam 6 bulan',
    technologies: ['React', 'TypeScript', 'Vite', 'Vercel Edge'],
    imageUrl: '/src/assets/images/project_commerce_platform_1797049097468.jpg',
    imageAlt: 'Monitor minimalis menampilkan antarmuka galeri arsitektur modern di meja beton',
    liveUrl: 'https://nadiakusuma.dev/projects/ruang-karya',
    githubUrl: 'https://github.com/vercel/commerce',
    featured: true,
    source: 'curated',
  },
  {
    id: 'curated-jejak-analytics',
    title: 'Jejak Privacy Analytics',
    category: 'Open Source',
    year: '2025',
    summary:
      'Skrip pelacakan kunjungan ringan (< 1,4 kB) tanpa cookie pihak ketiga untuk situs pribadi, blog teknis, dan dokumentasi open source.',
    architectureNotes:
      'Mengumpulkan metrik pageview, kedalaman gulir, dan klik tautan keluar dengan pendekatan bebas PII. Mendukung pengiriman beacon asinkron menggunakan navigator.sendBeacon agar tidak menghambat main thread browser.',
    impactMetric: '1,4 kB minified · Zero cookie banner required',
    technologies: ['TypeScript', 'Web Beacon API', 'Cloudflare / Vercel Edge'],
    imageUrl: '/src/assets/images/project_analytics_engine_1797049097405.jpg',
    imageAlt: 'Jangka sorong presisi dan kertas grafik arsitektur di permukaan beton abu-abu terang',
    liveUrl: 'https://nadiakusuma.dev/projects/jejak-analytics',
    githubUrl: 'https://github.com/vercel/analytics',
    featured: false,
    source: 'curated',
  },
  {
    id: 'curated-kilat-gateway',
    title: 'Kilat Edge API Gateway',
    category: 'Backend & Edge',
    year: '2024',
    summary:
      'Lapisan agregasi API berlatensi rendah untuk sinkronisasi repositori GitHub, cache webhook terdistribusi, dan pembatasan laju adaptif.',
    architectureNotes:
      'Menerapkan strategi Stale-While-Revalidate di node Edge Asia Tenggara (sin1) untuk melayani respons JSON terkompresi dalam hitungan milidetik sekaligus melindungi kuota API hulu.',
    impactMetric: '99,98% uptime · P95 latensi 48ms di wilayah Asia Tenggara',
    technologies: ['Node.js', 'TypeScript', 'Edge Middleware', 'Redis Cache'],
    imageUrl: '/src/assets/images/project_edge_api_1797049099274.jpg',
    imageAlt: 'Fasad gedung kaca dan baja geometris menghadap langit biru kobalt senja',
    liveUrl: 'https://nadiakusuma.dev/projects/kilat-gateway',
    githubUrl: 'https://github.com/vercel/examples',
    featured: false,
    source: 'curated',
  },
];

export const SKILL_GROUPS: SkillGroup[] = [
  {
    id: 'frontend',
    index: '01',
    title: 'Antarmuka & Sistem Desain',
    summary:
      'Membangun antarmuka yang tenang, cepat dipahami, dan konsisten di seluruh ukuran layar dengan disiplin tipografi serta aksesibilitas.',
    tools: ['React 19', 'TypeScript', 'Tailwind CSS v4', 'Next.js', 'Motion', 'HTML Semantik'],
    practices: [
      'Arsitektur token warna terang/gelap tanpa flicker',
      'Kepatuhan kontras WCAG AA & navigasi keyboard penuh',
      'Animasi compositor-only (transform & opacity) dengan prefers-reduced-motion',
    ],
  },
  {
    id: 'backend',
    index: '02',
    title: 'Backend, API & Sinkronisasi Data',
    summary:
      'Merancang lapisan data yang terstruktur, tahan terhadap batas laju eksternal, dan mudah diintegrasikan dengan ekosistem GitHub.',
    tools: ['Node.js', 'REST API', 'PostgreSQL', 'Edge Functions', 'GitHub API', 'Webhook CI'],
    practices: [
      'Caching klien & server dengan strategi stale-while-revalidate',
      'Validasi skema input ketat & penanganan error ramah pengguna',
      'Otomatisasi pembaruan katalog proyek dari repositori publik GitHub',
    ],
  },
  {
    id: 'performance',
    index: '03',
    title: 'Performa Web, Analitik & Vercel',
    summary:
      'Memastikan setiap halaman termuat hampir instan melalui konfigurasi CDN, caching aset immutable, dan pengukuran lalu lintas yang akurat.',
    tools: ['Vercel Edge Network', 'Custom DNS', 'Vite Bundling', 'Core Web Vitals', 'GA4 / Plausible'],
    practices: [
      'Header Cache-Control immutable untuk aset statis ber-hash',
      'Konfigurasi domain kustom apex (A Record) & subdomain (CNAME) dengan SSL otomatis',
      'Pelacakan kunjungan halaman & interaksi konten tanpa mengganggu main thread',
    ],
  },
];

export const BLOG_ARTICLES: BlogArticle[] = [
  {
    id: 'blog-dark-mode-tailwind-v4',
    slug: 'arsitektur-mode-gelap-tanpa-flicker-tailwind-v4',
    title: 'Arsitektur Mode Gelap Tanpa Flicker di Tailwind CSS v4',
    category: 'Tutorial',
    publishedAt: '18 November 2026',
    readTime: '6 menit baca',
    summary:
      'Panduan praktis mengonfigurasi @custom-variant dark di Tailwind CSS v4 serta menyinkronkan preferensi tema sebelum React melakukan hidrasi.',
    tags: ['Tailwind CSS v4', 'Mode Gelap', 'UX'],
    sections: [
      {
        heading: 'Mengapa Flash of Unstyled Theme Terjadi',
        paragraphs: [
          'Ketika pergantian mode gelap sepenuhnya dikendalikan di dalam useEffect React, browser akan merender tampilan mode terang terlebih dahulu sebelum JavaScript selesai dieksekusi. Hasilnya adalah kilatan putih singkat yang cukup mengganggu di malam hari.',
          'Pada Tailwind CSS v4, utilitas dark:* secara bawaan mengikuti media query prefers-color-scheme sistem operasi. Jika Anda ingin pengguna dapat mengganti tema secara manual melalui kelas .dark pada elemen html, Anda wajib mendeklarasikan @custom-variant dark secara eksplisit.',
        ],
        codeBlock: {
          language: 'css',
          filename: 'src/index.css',
          code: `@import "tailwindcss";
@custom-variant dark (&:where(.dark, .dark *));

/* Kompensasi optik halus agar teks terang tetap tajam di latar gelap */
.dark body {
  letter-spacing: 0.006em;
}`,
        },
      },
      {
        heading: 'Inisialisasi Sinkron di Head Dokumen',
        paragraphs: [
          'Tambahkan skrip inline kecil di dalam tag <head> sebelum stylesheet selesai memblokir render. Skrip ini membaca kunci localStorage dan menerapkan kelas .dark sebelum piksel pertama digambar oleh browser.',
          'Dengan pendekatan ini, pergantian antara halaman atau reload penuh di Vercel akan langsung menampilkan tema pilihan pengguna tanpa pergeseran warna sekecil apa pun.',
        ],
        codeBlock: {
          language: 'html',
          filename: 'index.html',
          code: `<script>
  (function () {
    var saved = localStorage.getItem('portfolio_theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (saved === 'dark' || (!saved && prefersDark)) {
      document.documentElement.classList.add('dark');
    }
  })();
</script>`,
        },
      },
    ],
  },
  {
    id: 'blog-github-auto-sync',
    slug: 'sinkronisasi-portofolio-otomatis-github-api',
    title: 'Sinkronisasi Galeri Portofolio Otomatis via GitHub REST API',
    category: 'Tutorial',
    publishedAt: '4 November 2026',
    readTime: '7 menit baca',
    summary:
      'Cara menghubungkan portofolio Anda ke GitHub REST API dengan caching cerdas dan pengelompokan kategori otomatis agar proyek terbaru selalu tampil.',
    tags: ['GitHub API', 'TypeScript', 'Caching'],
    sections: [
      {
        heading: 'Menghindari Batas Laju API Tanpa Server Tambahan',
        paragraphs: [
          'GitHub menyediakan endpoint publik /users/{username}/repos yang dapat diakses langsung dari browser dengan kuota 60 permintaan per jam per alamat IP. Agar pengunjung tidak pernah terkena error rate limit saat berpindah tab, simpan hasil respons di localStorage bersama stempel waktu kedaluwarsa (TTL 15 menit).',
          'Pendekatan ini sangat cocok untuk situs statis di Vercel karena tidak memerlukan token rahasia di sisi klien sekaligus tetap menjaga data repositori tetap segar.',
        ],
        codeBlock: {
          language: 'typescript',
          filename: 'src/lib/github.ts',
          code: `export async function fetchLatestRepos(username: string) {
  const endpoint = \`https://api.github.com/users/\${encodeURIComponent(username)}/repos?sort=updated&per_page=10&type=owner\`;
  const response = await fetch(endpoint, {
    headers: { Accept: 'application/vnd.github+json' },
  });

  if (!response.ok) {
    throw new Error(\`Gagal memuat repositori (\${response.status})\`);
  }

  const repos = await response.json();
  return repos.filter((repo: { fork: boolean }) => !repo.fork);
}`,
        },
      },
      {
        heading: 'Pemetaan Kategori Otomatis dari Topik Repositori',
        paragraphs: [
          'Agar filter kategori galeri tetap rapi, manfaatkan properti topics dan language bawaan GitHub. Misalnya, repositori bertopik design-system atau tailwind otomatis masuk ke kategori Sistem Desain, sementara repositori Go, Rust, atau API masuk ke Backend & Edge.',
          'Dengan menggabungkan studi kasus kurasi manual bersama repositori GitHub langsung, Anda mendapatkan visual editorial yang kuat sekaligus bukti aktivitas pengkodean nyata.',
        ],
      },
    ],
  },
  {
    id: 'blog-vercel-performance',
    slug: 'optimasi-performa-core-web-vitals-vercel-edge',
    title: 'Menjaga Core Web Vitals di Angka 99 pada Vercel Edge Network',
    category: 'Performa',
    publishedAt: '19 Oktober 2026',
    readTime: '5 menit baca',
    summary:
      'Checklist konfigurasi vercel.json, header Cache-Control immutable, dan pengaturan DNS domain kustom agar situs SPA termuat dalam hitungan milidetik.',
    tags: ['Vercel', 'Core Web Vitals', 'Domain Kustom'],
    sections: [
      {
        heading: 'Konfigurasi Header Caching Aset Immutable',
        paragraphs: [
          'Vite secara otomatis menambahkan hash unik pada setiap berkas JavaScript dan CSS di dalam direktori /assets/. Artinya, browser dan node CDN Vercel dapat menyimpan berkas tersebut hingga satu tahun penuh tanpa perlu validasi ulang.',
          'Pastikan berkas index.html tidak diberi header immutable agar pembaruan rilis terbaru selalu diterima pengunjung secara instan.',
        ],
        codeBlock: {
          language: 'json',
          filename: 'vercel.json',
          code: `{
  "framework": "vite",
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "headers": [
    {
      "source": "/assets/(.*)",
      "headers": [
        { "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }
      ]
    }
  ]
}`,
        },
      },
      {
        heading: 'Menghubungkan Domain Kustom dengan SSL Otomatis',
        paragraphs: [
          'Untuk domain apex (contoh: nadiakusuma.dev), arahkan A Record pada penyedia DNS Anda ke 76.76.21.21. Untuk subdomain www, gunakan CNAME Record yang mengarah ke cname.vercel-dns.com.',
          'Setelah propagasi DNS selesai—biasanya di bawah 10 menit—Vercel otomatis menerbitkan sertifikat TLS dan mengaktifkan kompresi Brotli serta HTTP/3 di seluruh node Edge global.',
        ],
      },
    ],
  },
  {
    id: 'blog-privacy-analytics',
    slug: 'sistem-analitik-ringan-ramah-privasi',
    title: 'Merancang Sistem Analitik Ringan yang Ramah Privasi Pengunjung',
    category: 'Arsitektur',
    publishedAt: '2 Oktober 2026',
    readTime: '5 menit baca',
    summary:
      'Cara melacak kunjungan halaman, artikel populer, dan klik proyek secara akurat tanpa memperlambat muat halaman atau melanggar privasi pengguna.',
    tags: ['Analitik', 'Privasi', 'Arsitektur Web'],
    sections: [
      {
        heading: 'Abstraksi Lapisan Pelacakan Event',
        paragraphs: [
          'Jangan pernah menyebar panggilan langsung ke SDK pihak ketiga di seluruh komponen React Anda. Bungkus pelacakan ke dalam satu fungsi trackEvent() terpusat yang dapat meneruskan sinyal ke Vercel Web Analytics, Plausible, maupun Google Analytics 4 secara opsional.',
          'Dengan pola adaptor ini, Anda bisa mengganti penyedia analitik kapan saja cukup lewat variabel lingkungan di dasbor Vercel tanpa menyentuh ulang kode komponen UI.',
        ],
        codeBlock: {
          language: 'typescript',
          filename: 'src/lib/analytics.ts',
          code: `export function trackEvent(type: string, label: string) {
  // Teruskan ke Vercel Web Analytics jika aktif
  if (typeof window !== 'undefined' && typeof window.va === 'function') {
    window.va('event', { name: type, label });
  }
  // Teruskan ke Plausible atau GA4 secara non-blocking
  if (typeof window !== 'undefined' && typeof window.plausible === 'function') {
    window.plausible(type, { props: { label } });
  }
}`,
        },
      },
      {
        heading: 'Metrik yang Benar-Benar Berguna untuk Portofolio',
        paragraphs: [
          'Untuk situs profil pribadi, fokuslah pada empat sinyal utama: kunjungan halaman unik, proyek mana yang paling sering dibuka detailnya, artikel tutorial dengan pembacaan tertinggi, serta klik menuju GitHub atau formulir kontak.',
          'Hindari skrip perekam layar berat yang dapat menurunkan skor Total Blocking Time (TBT) dan menguras baterai perangkat pengunjung.',
        ],
      },
    ],
  },
];
