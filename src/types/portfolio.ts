export type ProjectCategory =
  | 'Semua'
  | 'Aplikasi Web'
  | 'Sistem Desain'
  | 'Open Source'
  | 'Backend & Edge';

export type ProjectSourceFilter = 'semua' | 'kurasi' | 'github';

export interface ProjectItem {
  id: string;
  title: string;
  category: Exclude<ProjectCategory, 'Semua'>;
  year: string;
  summary: string;
  architectureNotes: string;
  impactMetric: string;
  technologies: string[];
  imageUrl?: string;
  imageAlt?: string;
  liveUrl?: string;
  githubUrl: string;
  featured?: boolean;
  source: 'curated' | 'github';
  stars?: number;
  forks?: number;
  language?: string | null;
  updatedAt?: string;
}

export type BlogCategory = 'Semua' | 'Tutorial' | 'Arsitektur' | 'Performa';

export interface BlogCodeBlock {
  language: string;
  filename: string;
  code: string;
}

export interface BlogSection {
  heading: string;
  paragraphs: string[];
  codeBlock?: BlogCodeBlock;
}

export interface BlogArticle {
  id: string;
  slug: string;
  title: string;
  category: Exclude<BlogCategory, 'Semua'>;
  publishedAt: string;
  readTime: string;
  summary: string;
  tags: string[];
  sections: BlogSection[];
}

export interface SkillGroup {
  id: string;
  index: string;
  title: string;
  summary: string;
  tools: string[];
  practices: string[];
}

export interface ExperienceItem {
  period: string;
  role: string;
  organization: string;
  location: string;
  summary: string;
}

export interface AnalyticsEvent {
  id: string;
  type: 'pageview' | 'project_view' | 'article_view' | 'outbound_click' | 'contact_submit' | 'github_sync';
  label: string;
  timestamp: string;
  path: string;
}

export interface AnalyticsSnapshot {
  totalPageviews: number;
  totalSessions: number;
  projectViews: number;
  articleViews: number;
  outboundClicks: number;
  topItems: Array<{ label: string; count: number; type: AnalyticsEvent['type'] }>;
  recentEvents: AnalyticsEvent[];
  lastUpdated: string;
}

export interface IntegrationSettings {
  githubUsername: string;
  customDomain: string;
  gaMeasurementId: string;
  plausibleDomain: string;
  enableVercelAnalytics: boolean;
}
