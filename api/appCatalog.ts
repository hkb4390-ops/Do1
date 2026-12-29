import fs from 'fs';
import path from 'path';
import { AsyncLocalStorage } from 'node:async_hooks';

export interface AppCatalogEntry {
  id: string;
  slug: string;
  name: string;
  apiBase: string;
  apiHost: string;
  webOrigin: string;
  isDefault: boolean;
  isActive: boolean;
  isFeatured: boolean;
  subtitle?: string;
}

export const DEFAULT_APP_ENTRY: AppCatalogEntry = Object.freeze({
  id: 'default',
  slug: 'disha-online-classes',
  name: 'Disha Online Classes',
  apiBase: 'https://dishaonlineclassesapi.classx.co.in',
  apiHost: 'dishaonlineclassesapi.classx.co.in',
  webOrigin: 'https://dishaonlineclasses.classx.co.in',
  isDefault: true,
  isActive: true,
  isFeatured: true,
  subtitle: 'Class 9th – 12th Board',
});

export const EDUTERIA_APP_ENTRY: AppCatalogEntry = Object.freeze({
  id: 'eduteria',
  slug: 'edu-teria',
  name: 'Edu Teria',
  apiBase: 'https://gbstudyeduteriya.pages.dev/eduteria',
  apiHost: 'gbstudyeduteriya.pages.dev',
  webOrigin: 'https://eduteria.com',
  isDefault: false,
  isActive: true,
  isFeatured: true,
  subtitle: 'BPSC · UPSC · Bihar Exams',
});

export const FUTUREKUL_APP_ENTRY: AppCatalogEntry = Object.freeze({
  id: 'futurekul',
  slug: 'futurekul',
  name: 'Futurekul',
  apiBase: 'https://www.futurekul.com/admin/api',
  apiHost: 'www.futurekul.com',
  webOrigin: 'https://www.futurekul.com',
  isDefault: false,
  isActive: true,
  isFeatured: true,
  subtitle: 'Railway · SSC · Science & Maths',
});

const ALLOWED_APP_API_SUFFIXES = [
  '.classx.co.in',
  '.appx.co.in',
  '.akamai.net.in',
  '.teachx.in',
  '.cloudfront.net',
  '.cloud-front.in',
  '.kaxa.in',
];

function isValidApiHost(rawHost: string): boolean {
  const host = String(rawHost || '').trim().toLowerCase();
  if (!host || host.length > 180) return false;
  if (!/^[a-z0-9.-]+$/.test(host)) return false;
  if (
    host === 'localhost' ||
    host.startsWith('127.') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    host === '0.0.0.0'
  ) {
    return false;
  }
  return ALLOWED_APP_API_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

function cleanHostString(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      return new URL(trimmed).hostname.toLowerCase();
    }
  } catch {
    return '';
  }
  return trimmed.replace(/^\/+|\/+$/g, '').split('/')[0].toLowerCase();
}

function deriveWebOriginFromApiHost(apiHost: string): string {
  const parts = apiHost.split('.');
  if (parts.length >= 3 && parts[0].endsWith('api') && parts[0].length > 3) {
    const webLabel = parts[0].slice(0, -3);
    if (webLabel) {
      return `https://${webLabel}.${parts.slice(1).join('.')}`;
    }
  }
  return `https://${apiHost}`;
}

function deriveSubtitleFromHost(apiHost: string): string {
  if (apiHost.endsWith('.classx.co.in')) return 'ClassX Coaching Portal';
  if (apiHost.endsWith('.appx.co.in')) return 'Appx Learning Portal';
  if (apiHost.endsWith('.akamai.net.in')) return 'Live & Recorded Classes';
  if (apiHost.endsWith('.teachx.in')) return 'TeachX Learning Portal';
  return 'All Batches & Tests';
}

function toSlug(input: string): string {
  const s = String(input || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return s || 'app';
}

const FEATURED_HOSTS = new Set([
  'dishaonlineclassesapi.classx.co.in',
  'gyanbinduapi.appx.co.in',
  'ankushmathematicsapi.appx.co.in',
  'munilsirapi.akamai.net.in',
  'zonetechdigitalapi.akamai.net.in',
  'successclassesproapi.akamai.net.in',
]);

function locateCatalogFile(): string | null {
  const cwd = process.cwd();
  const candidates = [
    path.join(cwd, 'public', 'assets', 'aistudio', 'appx_all_app_names_api_urls__1__bf1d57e9.txt'),
    path.join(cwd, 'assets', 'aistudio', 'appx_all_app_names_api_urls__1__bf1d57e9.txt'),
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) return p;
    } catch {
      // ignore
    }
  }
  return null;
}

function loadAppCatalog(): {
  list: AppCatalogEntry[];
  byId: Map<string, AppCatalogEntry>;
  bySlug: Map<string, AppCatalogEntry>;
  allowedApiHosts: Set<string>;
} {
  const list: AppCatalogEntry[] = [DEFAULT_APP_ENTRY, EDUTERIA_APP_ENTRY, FUTUREKUL_APP_ENTRY];
  const byId = new Map<string, AppCatalogEntry>([
    [DEFAULT_APP_ENTRY.id, DEFAULT_APP_ENTRY],
    [EDUTERIA_APP_ENTRY.id, EDUTERIA_APP_ENTRY],
    [FUTUREKUL_APP_ENTRY.id, FUTUREKUL_APP_ENTRY],
  ]);
  const bySlug = new Map<string, AppCatalogEntry>([
    [DEFAULT_APP_ENTRY.slug, DEFAULT_APP_ENTRY],
    [EDUTERIA_APP_ENTRY.slug, EDUTERIA_APP_ENTRY],
    [FUTUREKUL_APP_ENTRY.slug, FUTUREKUL_APP_ENTRY],
  ]);
  const seenHosts = new Set<string>([
    DEFAULT_APP_ENTRY.apiHost,
    EDUTERIA_APP_ENTRY.apiHost,
    FUTUREKUL_APP_ENTRY.apiHost,
  ]);
  const allowedApiHosts = new Set<string>([
    DEFAULT_APP_ENTRY.apiHost,
    EDUTERIA_APP_ENTRY.apiHost,
    FUTUREKUL_APP_ENTRY.apiHost,
  ]);

  const filePath = locateCatalogFile();
  if (!filePath) {
    return { list, byId, bySlug, allowedApiHosts };
  }

  try {
    const rawText = fs.readFileSync(filePath, 'utf8');
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => Boolean(l) && !/^total\s+apps\s*:/i.test(l));

    const usedIds = new Set<string>([
      DEFAULT_APP_ENTRY.id,
      EDUTERIA_APP_ENTRY.id,
      FUTUREKUL_APP_ENTRY.id,
    ]);
    const usedSlugs = new Set<string>([
      DEFAULT_APP_ENTRY.slug,
      EDUTERIA_APP_ENTRY.slug,
      FUTUREKUL_APP_ENTRY.slug,
    ]);

    for (let i = 0; i < lines.length - 1; i++) {
      const name = lines[i];
      const possibleDomain = lines[i + 1];
      const host = cleanHostString(possibleDomain);

      // Pair must look like [display name, valid domain]
      if (!host.includes('.') || !isValidApiHost(host)) {
        continue;
      }
      // Consume pair
      i += 1;

      // Never duplicate Disha Online Classes — id: 'default' preserves native Disha logic
      if (
        host === DEFAULT_APP_ENTRY.apiHost ||
        host.includes('dishaonlineclassesapi.') ||
        seenHosts.has(host)
      ) {
        continue;
      }

      const cleanName = name.replace(/\s+/g, ' ').trim();
      if (!cleanName || cleanName.includes('.') && !cleanName.includes(' ') && cleanName === host) {
        continue;
      }

      seenHosts.add(host);
      allowedApiHosts.add(host);

      const baseSlug = toSlug(host.split('.')[0] || cleanName);
      let id = baseSlug;
      if (usedIds.has(id)) {
        let suffix = 2;
        while (usedIds.has(`${baseSlug}-${suffix}`)) suffix++;
        id = `${baseSlug}-${suffix}`;
      }
      usedIds.add(id);

      const nameSlugBase = toSlug(cleanName);
      let slug = nameSlugBase;
      if (usedSlugs.has(slug)) {
        let sfx = 2;
        while (usedSlugs.has(`${nameSlugBase}-${sfx}`)) sfx++;
        slug = `${nameSlugBase}-${sfx}`;
      }
      usedSlugs.add(slug);

      const entry: AppCatalogEntry = {
        id,
        slug,
        name: cleanName,
        apiBase: `https://${host}`,
        apiHost: host,
        webOrigin: deriveWebOriginFromApiHost(host),
        isDefault: false,
        isActive: true,
        isFeatured: FEATURED_HOSTS.has(host),
        subtitle: deriveSubtitleFromHost(host),
      };

      list.push(entry);
      byId.set(entry.id, entry);
      bySlug.set(entry.slug, entry);
    }
  } catch (err) {
    console.warn('[AppCatalog] Failed to parse catalog file:', err);
  }

  return { list, byId, bySlug, allowedApiHosts };
}

const CATALOG = loadAppCatalog();

export function getAppEntryById(rawId?: string | null): AppCatalogEntry | null {
  const id = String(rawId || '').trim().toLowerCase();
  if (!id || id === 'default' || id === 'disha' || id === DEFAULT_APP_ENTRY.slug) {
    return DEFAULT_APP_ENTRY;
  }
  if (id === 'eduteria' || id === 'eduteriya' || id === EDUTERIA_APP_ENTRY.slug) {
    return EDUTERIA_APP_ENTRY;
  }
  if (id === 'futurekul' || id === 'featurkul' || id === FUTUREKUL_APP_ENTRY.slug) {
    return FUTUREKUL_APP_ENTRY;
  }
  return CATALOG.bySlug.get(id) || CATALOG.byId.get(id) || null;
}

export function isValidAppId(rawId?: string | null): boolean {
  return Boolean(getAppEntryById(rawId));
}

export function isAllowedCatalogHost(rawHost: string): boolean {
  return CATALOG.allowedApiHosts.has(String(rawHost || '').trim().toLowerCase());
}

export function searchAppCatalog(params: {
  q?: string;
  offset?: number;
  limit?: number;
  onlyActive?: boolean;
}) {
  const query = String(params.q || '').trim().toLowerCase();
  const offset = Math.max(0, Number.isFinite(params.offset) ? Math.floor(params.offset!) : 0);
  const limit = Math.min(120, Math.max(1, Number.isFinite(params.limit) ? Math.floor(params.limit!) : 48));
  const onlyActive = Boolean(params.onlyActive);

  const allItems = CATALOG.list;
  const activeCount = allItems.filter((item) => item.isActive).length;

  let filtered = onlyActive ? allItems.filter((item) => item.isActive) : allItems;

  if (query) {
    const exactPrefix: AppCatalogEntry[] = [];
    const contains: AppCatalogEntry[] = [];
    for (const item of filtered) {
      const lowerName = item.name.toLowerCase();
      const lowerHost = item.apiHost.toLowerCase();
      if (lowerName.startsWith(query)) {
        exactPrefix.push(item);
      } else if (
        lowerName.includes(query) ||
        lowerHost.includes(query) ||
        item.id.includes(query) ||
        item.slug.includes(query)
      ) {
        contains.push(item);
      }
    }
    filtered = [...exactPrefix, ...contains];
  }

  const sliced = filtered.slice(offset, offset + limit).map((item) => ({
    id: item.id,
    slug: item.slug,
    name: item.name,
    apiBase: item.apiBase,
    webOrigin: item.webOrigin,
    isDefault: item.isDefault,
    isActive: item.isActive,
    isFeatured: item.isFeatured,
    subtitle: item.subtitle,
  }));

  return {
    success: true,
    items: sliced,
    total: filtered.length,
    allCount: allItems.length,
    activeCount,
    hasMore: offset + sliced.length < filtered.length,
  };
}

export function formatPublicAppItem(entry: AppCatalogEntry) {
  return {
    id: entry.id,
    slug: entry.slug,
    name: entry.name,
    apiBase: entry.apiBase,
    webOrigin: entry.webOrigin,
    isDefault: entry.isDefault,
    isActive: entry.isActive,
    isFeatured: entry.isFeatured,
    subtitle: entry.subtitle,
  };
}

export const appContextStorage = new AsyncLocalStorage<AppCatalogEntry>();

export function getActiveAppContext(): AppCatalogEntry {
  return appContextStorage.getStore() || DEFAULT_APP_ENTRY;
}

export function isDefaultApp(): boolean {
  return getActiveAppContext().isDefault;
}

export function isEduTeriaApp(): boolean {
  return getActiveAppContext().id === EDUTERIA_APP_ENTRY.id;
}

export function isFuturekulApp(): boolean {
  return getActiveAppContext().id === FUTUREKUL_APP_ENTRY.id;
}

export function runWithAppContext<T>(entry: AppCatalogEntry, fn: () => T): T {
  return appContextStorage.run(entry, fn);
}
