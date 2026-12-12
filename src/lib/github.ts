import type { ProjectCategory, ProjectItem } from '../types/portfolio';

interface GitHubApiRepo {
  id: number;
  name: string;
  full_name: string;
  description: string | null;
  html_url: string;
  homepage: string | null;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  topics?: string[];
  updated_at: string;
  fork: boolean;
  archived: boolean;
}

export interface GitHubProfileSummary {
  login: string;
  name: string | null;
  publicRepos: number;
  followers: number;
  htmlUrl: string;
}

export interface GitHubSyncResult {
  username: string;
  repos: ProjectItem[];
  profile: GitHubProfileSummary | null;
  syncedAt: string;
  fromCache: boolean;
}

const CACHE_PREFIX = 'portfolio_gh_cache_v1_';
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 menit

function inferCategory(repo: GitHubApiRepo): Exclude<ProjectCategory, 'Semua'> {
  const haystack = [
    repo.name,
    repo.description ?? '',
    repo.language ?? '',
    ...(repo.topics ?? []),
  ]
    .join(' ')
    .toLowerCase();

  if (
    haystack.includes('design') ||
    haystack.includes('ui') ||
    haystack.includes('tailwind') ||
    haystack.includes('css') ||
    haystack.includes('component') ||
    haystack.includes('theme')
  ) {
    return 'Sistem Desain';
  }

  if (
    haystack.includes('api') ||
    haystack.includes('edge') ||
    haystack.includes('server') ||
    haystack.includes('backend') ||
    haystack.includes('cli') ||
    haystack.includes('proxy') ||
    haystack.includes('go') ||
    haystack.includes('rust') ||
    haystack.includes('python')
  ) {
    return 'Backend & Edge';
  }

  if (
    haystack.includes('app') ||
    haystack.includes('web') ||
    haystack.includes('next') ||
    haystack.includes('react') ||
    haystack.includes('vite') ||
    haystack.includes('commerce') ||
    haystack.includes('dashboard')
  ) {
    return 'Aplikasi Web';
  }

  return 'Open Source';
}

function formatRepoTitle(rawName: string): string {
  return rawName
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatIndonesianDate(isoDate: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(isoDate));
  } catch {
    return isoDate.slice(0, 10);
  }
}

function mapRepoToProject(repo: GitHubApiRepo): ProjectItem {
  const category = inferCategory(repo);
  const year = new Date(repo.updated_at).getFullYear().toString();
  const techs = new Set<string>();
  if (repo.language) techs.add(repo.language);
  (repo.topics ?? []).slice(0, 3).forEach((topic) => techs.add(topic));
  if (techs.size === 0) techs.add('Open Source');

  const safeLiveUrl =
    repo.homepage && /^https?:\/\//i.test(repo.homepage.trim())
      ? repo.homepage.trim()
      : undefined;

  return {
    id: `gh-${repo.id}`,
    title: formatRepoTitle(repo.name),
    category,
    year,
    summary:
      repo.description?.trim() ||
      `Repositori publik ${repo.full_name} yang disinkronkan secara otomatis dari GitHub.`,
    architectureNotes: `Repositori ini diambil langsung dari GitHub (${repo.full_name}) dan diperbarui terakhir pada ${formatIndonesianDate(repo.updated_at)}. Bahasa utama: ${repo.language ?? 'Multi-bahasa'}.`,
    impactMetric: `${repo.stargazers_count.toLocaleString('id-ID')} bintang · ${repo.forks_count.toLocaleString('id-ID')} fork`,
    technologies: Array.from(techs),
    liveUrl: safeLiveUrl,
    githubUrl: repo.html_url,
    source: 'github',
    stars: repo.stargazers_count,
    forks: repo.forks_count,
    language: repo.language,
    updatedAt: formatIndonesianDate(repo.updated_at),
  };
}

export async function fetchGitHubProjects(
  rawUsername: string,
  options?: { forceRefresh?: boolean }
): Promise<GitHubSyncResult> {
  const username = rawUsername.trim().replace(/^@/, '');
  if (!username || !/^[a-zA-Z0-9-]+$/.test(username)) {
    throw new Error('Nama pengguna GitHub hanya boleh berisi huruf, angka, atau tanda hubung.');
  }

  const cacheKey = `${CACHE_PREFIX}${username.toLowerCase()}`;

  if (!options?.forceRefresh) {
    try {
      const cachedRaw = localStorage.getItem(cacheKey);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw) as { expiresAt: number; payload: GitHubSyncResult };
        if (parsed.expiresAt > Date.now() && Array.isArray(parsed.payload.repos)) {
          return { ...parsed.payload, fromCache: true };
        }
      }
    } catch {
      // Abaikan error cache localStorage
    }
  }

  const headers = {
    Accept: 'application/vnd.github+json',
  };

  const [reposRes, profileRes] = await Promise.all([
    fetch(
      `https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=10&type=owner`,
      { headers }
    ),
    fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, { headers }),
  ]);

  if (reposRes.status === 404) {
    throw new Error(`Akun GitHub "@${username}" tidak ditemukan.`);
  }

  if (reposRes.status === 403) {
    throw new Error(
      'Batas permintaan publik GitHub tercapai sementara. Coba lagi dalam beberapa menit.'
    );
  }

  if (!reposRes.ok) {
    throw new Error(`Gagal menyinkronkan GitHub (kode ${reposRes.status}).`);
  }

  const rawRepos = (await reposRes.json()) as GitHubApiRepo[];
  const filteredRepos = rawRepos
    .filter((repo) => !repo.archived)
    .slice(0, 6)
    .map(mapRepoToProject);

  let profile: GitHubProfileSummary | null = null;
  if (profileRes.ok) {
    const profileJson = await profileRes.json();
    profile = {
      login: profileJson.login,
      name: profileJson.name ?? null,
      publicRepos: Number(profileJson.public_repos ?? 0),
      followers: Number(profileJson.followers ?? 0),
      htmlUrl: profileJson.html_url,
    };
  }

  const payload: GitHubSyncResult = {
    username,
    repos: filteredRepos,
    profile,
    syncedAt: new Date().toISOString(),
    fromCache: false,
  };

  try {
    localStorage.setItem(
      cacheKey,
      JSON.stringify({
        expiresAt: Date.now() + CACHE_TTL_MS,
        payload,
      })
    );
  } catch {
    // Abaikan jika penyimpanan browser penuh
  }

  return payload;
}
