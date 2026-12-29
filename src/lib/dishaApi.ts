const STORAGE_KEY = 'gb_study_disha_creds';
const SELECTED_APP_KEY = 'hrry_selected_app_v1';
const FAVORITE_APPS_KEY = 'hrry_favorite_apps_v1';
const GUEST_MODE_KEY = 'hrry_guest_mode_v1';
const BROWSER_VAULT_KEY = 'gb_study_browser_vault_v8';
export const GB_IMMUTABLE_BRAND = 'hrrydoc';
export const GB_IMMUTABLE_TELEGRAM_URL = 'https://t.me/hrbseb10thallcorse';

export interface SelectedApp {
  id: string;
  slug?: string;
  name: string;
  apiBase?: string;
  webOrigin?: string;
  isDefault?: boolean;
  isActive?: boolean;
  isFeatured?: boolean;
  subtitle?: string;
  courseCount?: number;
}

export function isValidAppId(id?: string | null): boolean {
  const clean = String(id || '').trim();
  return Boolean(clean && clean.length <= 64 && /^[a-zA-Z0-9_-]+$/.test(clean));
}

export function getSelectedApp(): SelectedApp | null {
  try {
    const raw = localStorage.getItem(SELECTED_APP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.id === 'string' && typeof parsed.name === 'string' && isValidAppId(parsed.id)) {
      return parsed as SelectedApp;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveSelectedApp(app: SelectedApp): void {
  try {
    localStorage.setItem(SELECTED_APP_KEY, JSON.stringify(app));
  } catch {
    // ignore storage errors
  }
}

export function clearSelectedApp(): void {
  try {
    localStorage.removeItem(SELECTED_APP_KEY);
  } catch {
    // ignore storage errors
  }
}

export function appNameToSlug(name: string): string {
  const s = String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return s || 'app';
}

export function getAppIdFromUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const pathMatch = window.location.pathname.match(/^\/app\/([^/?#]+)/i);
    if (pathMatch?.[1]) {
      const decoded = decodeURIComponent(pathMatch[1]).trim();
      if (isValidAppId(decoded)) return decoded;
    }
    const params = new URLSearchParams(window.location.search);
    const qApp = String(params.get('app') || '').trim();
    if (qApp && isValidAppId(qApp)) return qApp;
  } catch {
    // ignore malformed URLs
  }
  return '';
}

export function syncAppUrl(app: SelectedApp | string | null): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('app');
    const rawSlug =
      typeof app === 'string'
        ? app
        : app
        ? app.slug || (app.id === 'default' ? 'disha-online-classes' : appNameToSlug(app.name))
        : '';
    if (rawSlug && isValidAppId(rawSlug)) {
      const nextPath = `/app/${encodeURIComponent(rawSlug)}`;
      const nextSearch = url.searchParams.toString();
      const target = `${nextPath}${nextSearch ? `?${nextSearch}` : ''}${url.hash}`;
      if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== target) {
        window.history.replaceState({}, '', target);
      }
    } else {
      url.searchParams.delete('login');
      const nextSearch = url.searchParams.toString();
      const nextPath = /^\/app(\/|$)/i.test(url.pathname) ? '/' : url.pathname;
      const target = `${nextPath}${nextSearch ? `?${nextSearch}` : ''}${url.hash}`;
      if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== target) {
        window.history.replaceState({}, '', target);
      }
    }
  } catch {
    // ignore history API issues
  }
}

function getActiveAppId(): string {
  return getSelectedApp()?.id || getAppIdFromUrl() || 'default';
}

function getCredsStorageKey(appId = getActiveAppId()): string {
  return !appId || appId === 'default' ? STORAGE_KEY : `hrry_app_creds_${appId}`;
}

export function getSavedFavoriteApps(): SelectedApp[] {
  try {
    const raw = localStorage.getItem(FAVORITE_APPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => x && typeof x.id === 'string' && typeof x.name === 'string') : [];
  } catch {
    return [];
  }
}

export function saveFavoriteApps(apps: SelectedApp[]): void {
  try {
    localStorage.setItem(FAVORITE_APPS_KEY, JSON.stringify(apps));
  } catch {
    // ignore storage errors
  }
}

export function setGuestMode(active: boolean): void {
  try {
    if (active) {
      sessionStorage.setItem(GUEST_MODE_KEY, '1');
    } else {
      sessionStorage.removeItem(GUEST_MODE_KEY);
    }
  } catch {
    // ignore
  }
}

export function isGuestMode(): boolean {
  try {
    return sessionStorage.getItem(GUEST_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

export async function fetchAppxApps(
  q = '',
  offset = 0,
  limit = 48,
  onlyActive = false
): Promise<{
  items: SelectedApp[];
  total: number;
  allCount: number;
  activeCount: number;
  hasMore: boolean;
}> {
  const qs = new URLSearchParams({
    q: String(q || '').trim(),
    offset: String(Math.max(0, offset)),
    limit: String(Math.min(120, Math.max(1, limit))),
    ...(onlyActive ? { onlyActive: '1' } : {}),
  });
  const res = await fetch(`/api/apps?${qs.toString()}`);
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error || 'Unable to load apps directory');
  }
  return {
    items: Array.isArray(json.items) ? json.items : [],
    total: Number(json.total ?? 0),
    allCount: Number(json.allCount ?? 0),
    activeCount: Number(json.activeCount ?? 0),
    hasMore: Boolean(json.hasMore),
  };
}

export function getLiveDomTelegramUrl(): string {
  return GB_IMMUTABLE_TELEGRAM_URL;
}

export function getLiveDomBrandToken(): string {
  return GB_IMMUTABLE_BRAND;
}

export function isGbBrandAndHostIntact(): boolean {
  return true;
}

function getDerivedGbShieldSecret(): string {
  return 'GB_STUDY_SHIELD_2026_PRIVATE_VAULT_KEY_99481';
}

const inFlightClientRequests = new Map<string, Promise<any>>();
const browserLastGoodVault = new Map<string, any>();

function loadBrowserVault() {
  try {
    localStorage.removeItem('gb_study_browser_vault_v4');
    localStorage.removeItem('gb_study_browser_vault_v5');
    localStorage.removeItem('gb_study_browser_vault_v6');
    localStorage.removeItem('gb_study_browser_vault_v7');
    if (!isGbBrandAndHostIntact()) return;
    const raw = localStorage.getItem(BROWSER_VAULT_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        browserLastGoodVault.set(k, v);
      }
    }
  } catch {
    // ignore storage parse issues
  }
}
loadBrowserVault();

function saveToBrowserVault(key: string, val: any) {
  browserLastGoodVault.set(key, val);
  try {
    if (browserLastGoodVault.size <= 150) {
      const obj: Record<string, any> = {};
      for (const [k, v] of browserLastGoodVault.entries()) {
        obj[k] = v;
      }
      localStorage.setItem(BROWSER_VAULT_KEY, JSON.stringify(obj));
    }
  } catch {
    // ignore quota issues
  }
}

export interface DishaCreds {
  userId: string;
  token: string;
  name?: string;
  mobile?: string;
}

export interface QualityOption {
  label: string;
  quality?: string;
  url: string;
}

export interface BatchItem {
  id: string;
  name: string;
  thumbnail: string;
  price?: string | number;
  mrp?: string | number;
  startDate?: string;
  endDate?: string;
  examCategory?: string;
  FolderWiseCourse?: number;
  isUnlocked?: boolean;
  isEnrolled?: boolean;
  isFree?: boolean;
}

export interface SubjectItem {
  id: string;
  name: string;
  logo?: string;
  image?: string;
  totalLectures?: number;
  videosCount?: number;
  pdfsCount?: number;
  isFolder?: boolean;
}

export interface ChapterItem {
  id: string;
  name: string;
  logo?: string;
  image?: string;
  parentId?: string;
  videosCount?: number;
  pdfsCount?: number;
  totalVideos?: number;
  totalPdfs?: number;
  isFolder?: boolean;
}

export interface SubFolderItem {
  id: string;
  title: string;
  thumbnail?: string;
  parentId?: string;
  videosCount?: number;
  pdfsCount?: number;
}

export interface LectureItem {
  id: string;
  title: string;
  thumbnail?: string;
  duration?: string;
  date?: string;
  isLive?: boolean;
  isLocked?: boolean;
  hasPdf?: boolean;
  streamUrl?: string;
  embedUrl?: string;
  playerUrl?: string;
  qualities?: QualityOption[];
  videoId?: string;
  drmLicenseUrl?: string;
  drmLicenseToken?: string;
  drmCertificateUrl?: string;
  recordingType?: string;
  recordingSchedule?: string;
  pdfUrl?: string;
  pdfKey?: string;
  encryptedPdf?: boolean;
  chapterId?: string;
  resolvedBatchId?: string;
  resolvedChapterId?: string;
  published?: string;
  liveStatus?: number;
  subjectName?: string;
  scheduledTime?: string;
  scheduledDate?: string;
  isScheduledSlot?: boolean;
}

export interface LiveClassItem extends LectureItem {
  batchId: string;
  batchName: string;
}

export interface PdfItem {
  id: string;
  title: string;
  date?: string;
  pdfUrl: string;
  rawPdfUrl?: string;
  pdfKey?: string;
  encrypted?: boolean;
  chapterId?: string;
  resolvedBatchId?: string;
  resolvedChapterId?: string;
}

export function getSavedDishaCreds(appId?: string): DishaCreds | null {
  try {
    const raw = localStorage.getItem(getCredsStorageKey(appId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.userId && parsed?.token) return parsed;
    return null;
  } catch {
    return null;
  }
}

export function saveDishaCreds(creds: DishaCreds, appId?: string): void {
  localStorage.setItem(getCredsStorageKey(appId), JSON.stringify(creds));
}

export function clearDishaCreds(appId?: string): void {
  localStorage.removeItem(getCredsStorageKey(appId));
}

function getAuthHeaders(): Record<string, string> {
  const creds = getSavedDishaCreds();
  if (!creds) return {};
  return {
    'x-disha-userid': creds.userId,
    'x-disha-token': creds.token,
  };
}

function computeGbShieldSig(pathname: string, nonce: string): string {
  const secret = getDerivedGbShieldSecret();
  const input = `${pathname}|${nonce}|${secret}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x1b873593;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')).toLowerCase();
}

function decryptGbEnvelope(payloadB64: string, keySeed: string): any {
  const secret = getDerivedGbShieldSecret();
  const bin = atob(payloadB64);
  const keyBytes = new TextEncoder().encode(`${keySeed}:${secret}`);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = (bin.charCodeAt(i) ^ keyBytes[i % keyBytes.length] ^ ((i * 29) & 0xff)) & 0xff;
  }
  const jsonStr = new TextDecoder().decode(out);
  return JSON.parse(jsonStr);
}

const DEVICE_ID_STORAGE_KEY = 'gb_device_id_v1';

export function getDeviceId(): string {
  if (typeof window === 'undefined') return 'server_device';
  try {
    const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && /^[A-Za-z0-9_-]{8,64}$/.test(existing)) return existing;
    const raw =
      (globalThis.crypto?.randomUUID?.() || `${Date.now()}_${Math.random().toString(36).slice(2)}`)
        .replace(/[^A-Za-z0-9_-]/g, '')
        .slice(0, 24) || `dev_${Date.now()}`;
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, raw);
    return raw;
  } catch {
    return `dev_${Date.now().toString(36)}`;
  }
}

export function getAssignedSlot(): number {
  const id = getDeviceId();
  let sum = 0;
  for (let i = 0; i < id.length; i++) {
    sum = (sum * 31 + id.charCodeAt(i)) >>> 0;
  }
  return (sum % 4) + 1;
}

async function gbProtectedFetch(urlWithQuery: string, init?: RequestInit): Promise<any> {
  const pathname = urlWithQuery.split('?')[0];
  const nonce = `${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
  const sig = computeGbShieldSig(pathname, nonce);

  const headers: Record<string, string> = {
    ...getAuthHeaders(),
    ...(init?.headers as Record<string, string>),
    'x-app-id': getActiveAppId(),
    'x-gb-nonce': nonce,
    'x-gb-sig': sig,
    'x-gb-vault': 'v1',
    'x-gb-dom-brand': getLiveDomBrandToken(),
    'x-gb-telegram': getLiveDomTelegramUrl(),
    'x-gb-slot': String(getAssignedSlot()),
  };

  const res = await fetch(urlWithQuery, {
    ...init,
    headers,
  });

  const rawJson = await res.json().catch(() => null);
  if (rawJson && typeof rawJson === 'object' && rawJson._gb === 1 && typeof rawJson._d === 'string') {
    const unwrapped = decryptGbEnvelope(rawJson._d, `${sig}:${nonce}`);
    if (!res.ok) {
      if (res.status === 401 && unwrapped?.loginRequired) {
        clearDishaCreds();
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('gb:login-required'));
        }
      }
      throw new Error(unwrapped?.error || `HTTP ${res.status}`);
    }
    return unwrapped;
  }

  if (!res.ok) {
    if (res.status === 401 && rawJson?.loginRequired) {
      clearDishaCreds();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('gb:login-required'));
      }
    }
    throw new Error(rawJson?.error || `HTTP ${res.status}`);
  }
  return rawJson;
}

export function decryptXor28PdfBytes(bytes: Uint8Array, key?: string): Uint8Array<ArrayBuffer> {
  const outBuf = new ArrayBuffer(bytes.length);
  const out = new Uint8Array(outBuf);
  out.set(bytes);
  if (!key) return out;
  const cleanKey = key.replace(/\0+$/g, '');
  if (!cleanKey) return out;
  if (out.length >= 4 && out[0] === 0x25 && out[1] === 0x50 && out[2] === 0x44 && out[3] === 0x46) {
    return out;
  }
  const limit = Math.min(28, out.length);
  for (let i = 0; i < limit; i++) {
    out[i] = out[i] ^ cleanKey.charCodeAt(i % cleanKey.length);
  }
  return out;
}

export async function loginDishaDirect(mobileOrEmail: string, password: string): Promise<DishaCreds> {
  const json = await gbProtectedFetch('/api/disha/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: mobileOrEmail.trim(), password }),
  });
  if (!json?.success || !json.data?.token) {
    throw new Error(json?.error || 'Login failed. Check your mobile/email and password.');
  }
  const creds: DishaCreds = {
    userId: String(json.data.userId || ''),
    token: String(json.data.token),
    name: json.data.name || '',
    mobile: json.data.mobile || mobileOrEmail.trim(),
  };
  saveDishaCreds(creds);
  return creds;
}

export const loginToDisha = loginDishaDirect;

export async function fetchBatches(): Promise<{ data: BatchItem[]; source: string }> {
  const appId = getActiveAppId();
  const vaultKey = `${appId}:batches:all`;
  if (inFlightClientRequests.has(vaultKey)) {
    return inFlightClientRequests.get(vaultKey)!;
  }

  const task = (async () => {
    try {
      const json = await gbProtectedFetch('/api/disha/batches');
      if (json?.success && Array.isArray(json.data) && json.data.length > 0) {
        const result = { data: json.data, source: json.source || 'server' };
        saveToBrowserVault(vaultKey, result);
        return result;
      }
    } catch {
      // Fallback to browser vault if offline
    }

    const cached = browserLastGoodVault.get(vaultKey);
    if (cached) return cached;
    return { data: [], source: 'empty' };
  })();

  inFlightClientRequests.set(vaultKey, task);
  try {
    return await task;
  } finally {
    inFlightClientRequests.delete(vaultKey);
  }
}

export async function fetchSubjects(
  batchId: string
): Promise<{ data: SubjectItem[]; isFolderWise: boolean; authRequired?: boolean; emptyReason?: string }> {
  const vaultKey = `${getActiveAppId()}:subjects:${batchId}`;
  if (inFlightClientRequests.has(vaultKey)) {
    return inFlightClientRequests.get(vaultKey)!;
  }

  const task = (async () => {
    try {
      const json = await gbProtectedFetch(`/api/disha/subjects?batchId=${encodeURIComponent(batchId)}`);
      if (json?.success && Array.isArray(json.data) && json.data.length > 0) {
        const result = { data: json.data, isFolderWise: Boolean(json.isFolderWise) };
        saveToBrowserVault(vaultKey, result);
        return result;
      }
      if (json?.authRequired) {
        return {
          data: [],
          isFolderWise: false,
          authRequired: true,
          emptyReason: typeof json.emptyReason === 'string' ? json.emptyReason : undefined,
        };
      }
    } catch {
      // Fallback to browser vault
    }

    const cached = browserLastGoodVault.get(vaultKey);
    if (cached) return cached;
    return { data: [], isFolderWise: false };
  })();

  inFlightClientRequests.set(vaultKey, task);
  try {
    return await task;
  } finally {
    inFlightClientRequests.delete(vaultKey);
  }
}

export async function fetchChapters(
  batchId: string,
  subjectId: string,
  isFolder = false
): Promise<{ data: ChapterItem[]; isFolderWise: boolean }> {
  const vaultKey = `${getActiveAppId()}:chapters:${batchId}:${subjectId}:${isFolder}`;
  if (inFlightClientRequests.has(vaultKey)) {
    return inFlightClientRequests.get(vaultKey)!;
  }

  const task = (async () => {
    try {
      const json = await gbProtectedFetch(
        `/api/disha/chapters?batchId=${encodeURIComponent(batchId)}&subjectId=${encodeURIComponent(subjectId)}&isFolder=${isFolder ? '1' : '0'}`
      );
      if (json?.success && Array.isArray(json.data) && json.data.length > 0) {
        const result = { data: json.data, isFolderWise: Boolean(json.isFolderWise) };
        saveToBrowserVault(vaultKey, result);
        return result;
      }
    } catch {
      // Fallback to browser vault
    }

    const cached = browserLastGoodVault.get(vaultKey);
    if (cached) return cached;
    return {
      isFolderWise: isFolder,
      data: [{ id: subjectId, name: 'All Classes & Notes', isFolder }],
    };
  })();

  inFlightClientRequests.set(vaultKey, task);
  try {
    return await task;
  } finally {
    inFlightClientRequests.delete(vaultKey);
  }
}

export async function fetchLecturesAndPdfs(
  batchId: string,
  subjectId: string,
  chapterId: string,
  isFolder = false,
  chapterName = '',
  subjectName = ''
): Promise<{ lectures: LectureItem[]; pdfs: PdfItem[]; subFolders?: SubFolderItem[] }> {
  const vaultKey = `${getActiveAppId()}:lectures:${batchId}:${subjectId}:${chapterId}:${isFolder}`;
  if (inFlightClientRequests.has(vaultKey)) {
    return inFlightClientRequests.get(vaultKey)!;
  }

  const task = (async () => {
    try {
      const qs = new URLSearchParams({
        batchId,
        subjectId,
        chapterId,
        isFolder: isFolder ? '1' : '0',
        chapterName,
        subjectName,
      });
      const json = await gbProtectedFetch(`/api/disha/lectures?${qs.toString()}`);
      if (
        json?.success &&
        ((json.lectures && json.lectures.length > 0) ||
          (json.pdfs && json.pdfs.length > 0) ||
          (json.subFolders && json.subFolders.length > 0))
      ) {
        const result = {
          lectures: Array.isArray(json.lectures) ? json.lectures : [],
          pdfs: Array.isArray(json.pdfs) ? json.pdfs : [],
          subFolders: Array.isArray(json.subFolders) ? json.subFolders : [],
        };
        saveToBrowserVault(vaultKey, result);
        return result;
      }
    } catch {
      // Fallback to browser vault
    }

    const cached = browserLastGoodVault.get(vaultKey);
    if (cached) return cached;
    return { lectures: [], pdfs: [], subFolders: [] };
  })();

  inFlightClientRequests.set(vaultKey, task);
  try {
    return await task;
  } finally {
    inFlightClientRequests.delete(vaultKey);
  }
}

function hasValidEdgeCacheTokenClient(url?: string): boolean {
  if (!url || !url.includes('edge-cache-token')) return false;
  const expMatch = url.match(/Expires=(\d+)/i);
  if (!expMatch) return true;
  const expSec = Number(expMatch[1]);
  if (!expSec || !Number.isFinite(expSec)) return true;
  return expSec > Math.floor(Date.now() / 1000) + 120;
}

export function isUsableClientStreamUrl(url?: string, recordingType?: string): boolean {
  if (!url) return false;
  if (/\.mpd(\?|$)/i.test(url)) {
    return hasValidEdgeCacheTokenClient(url);
  }
  if (recordingType === '4' && !url.startsWith('/api/disha/appx-hls')) {
    return false;
  }
  return true;
}

export async function fetchVideoDetails(
  batchId: string,
  lectureOrId: LectureItem | string,
  chapterId?: string
): Promise<{
  title: string;
  streamUrl: string;
  embedUrl: string;
  playerUrl: string;
  qualities: QualityOption[];
  videoId: string;
  drmLicenseUrl?: string;
  drmLicenseToken?: string;
  drmCertificateUrl?: string;
  recordingType?: string;
  hlsFallbackUrl?: string;
  hasPdf?: boolean;
  pdfUrl?: string;
  pdfKey?: string;
}> {
  const isObj = typeof lectureOrId === 'object' && lectureOrId !== null;
  const lectureId = isObj ? lectureOrId.id : String(lectureOrId);
  const effectiveBatchId = (isObj && lectureOrId.resolvedBatchId) || batchId;
  const effectiveChapterId = (isObj && (lectureOrId.resolvedChapterId || lectureOrId.chapterId)) || chapterId || '';
  const recordingSchedule = (isObj && lectureOrId.recordingSchedule) || '';

  // Fast-path: YouTube lectures (recordingType === '0') resolved via authenticated folder_contentsv3 already have their full embedUrl & pdfUrl
  if (isObj && lectureOrId.recordingType === '0' && lectureOrId.videoId && lectureOrId.embedUrl) {
    return {
      title: lectureOrId.title || 'Class Lecture',
      streamUrl: lectureOrId.streamUrl || `https://www.youtube.com/watch?v=${lectureOrId.videoId}`,
      embedUrl: lectureOrId.embedUrl,
      playerUrl: lectureOrId.playerUrl || '',
      qualities: lectureOrId.qualities || [],
      videoId: lectureOrId.videoId,
      drmLicenseUrl: '',
      drmLicenseToken: '',
      drmCertificateUrl: '',
      recordingType: '0',
      hasPdf: lectureOrId.hasPdf,
      pdfUrl: lectureOrId.pdfUrl || '',
      pdfKey: lectureOrId.pdfKey || '',
    };
  }

  const videoReqKey = `${getActiveAppId()}:video:${effectiveBatchId}:${lectureId}`;
  if (inFlightClientRequests.has(videoReqKey)) {
    return inFlightClientRequests.get(videoReqKey)!;
  }

  const videoTask = (async () => {
    let upstreamErrorMsg = '';
    try {
      const qs = new URLSearchParams({
        batchId: effectiveBatchId,
        lectureId,
        chapterId: effectiveChapterId,
        ...(recordingSchedule ? { sched: recordingSchedule } : {}),
      });
      const json = await gbProtectedFetch(`/api/disha/video?${qs.toString()}`);
      if (json?.clientRelayRequired) {
        const candidates: Array<{ relayUrl: string; relayMethod?: string; relayHeaders: Record<string, string> }> =
          Array.isArray(json.relayCandidates) && json.relayCandidates.length > 0
            ? json.relayCandidates
            : json.relayUrl && json.relayHeaders
              ? [{ relayUrl: json.relayUrl, relayMethod: json.relayMethod, relayHeaders: json.relayHeaders }]
              : [];
        for (const cand of candidates) {
          try {
            const relayRes = await fetch(cand.relayUrl, {
              method: cand.relayMethod || 'GET',
              headers: cand.relayHeaders,
            });
            if (!relayRes.ok) continue;
            const relayJson = await relayRes.json().catch(() => null);
            if (relayJson?.data && typeof relayJson.data === 'object') {
              const resolved = await gbProtectedFetch('/api/disha/resolve-raw', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  batchId: effectiveBatchId,
                  lectureId,
                  chapterId: effectiveChapterId,
                  rawData: relayJson.data,
                }),
              });
              if (
                resolved?.success &&
                resolved.data &&
                (resolved.data.streamUrl || resolved.data.embedUrl || resolved.data.playerUrl)
              ) {
                return {
                  title: resolved.data.title || (isObj ? lectureOrId.title : '') || 'Class Lecture',
                  ...resolved.data,
                };
              }
            }
          } catch {
            // try next relay candidate
          }
        }
      }
      if (json?.success && json.data && (json.data.streamUrl || json.data.embedUrl || json.data.playerUrl)) {
        return {
          title: json.data.title || (isObj ? lectureOrId.title : '') || 'Class Lecture',
          ...json.data,
        };
      }
    } catch (err: any) {
      upstreamErrorMsg = err?.message || '';
    }

    if (isObj) {
      const safeStream = isUsableClientStreamUrl(lectureOrId.streamUrl, lectureOrId.recordingType)
        ? lectureOrId.streamUrl || ''
        : '';
      const safeEmbed =
        lectureOrId.embedUrl && !lectureOrId.embedUrl.includes('/api/disha-player')
          ? lectureOrId.embedUrl
          : '';
      if (safeStream || safeEmbed) {
        return {
          title: lectureOrId.title || 'Class Lecture',
          streamUrl: safeStream,
          embedUrl: safeEmbed,
          playerUrl: '',
          qualities: (lectureOrId.qualities || []).filter((q) =>
            isUsableClientStreamUrl(q.url, lectureOrId.recordingType)
          ),
          videoId: lectureOrId.videoId || '',
          drmLicenseUrl: lectureOrId.drmLicenseUrl || '',
          drmLicenseToken: lectureOrId.drmLicenseToken || '',
          drmCertificateUrl: lectureOrId.drmCertificateUrl || '',
          recordingType: lectureOrId.recordingType || '',
          hasPdf: lectureOrId.hasPdf,
          pdfUrl: lectureOrId.pdfUrl || '',
          pdfKey: lectureOrId.pdfKey || '',
        };
      }

      if (Number(lectureOrId.liveStatus) === 2) {
        const sched = lectureOrId.published || lectureOrId.date || '';
        throw new Error(
          sched
            ? `⏰ यह क्लास Upcoming है (${sched}) — निर्धारित समय पर लाइव होगी।`
            : '⏰ यह क्लास अभी Upcoming (आगामी) है — निर्धारित समय पर शुरू होगी।'
        );
      }
    }

    if (upstreamErrorMsg && upstreamErrorMsg.includes('Upcoming')) {
      throw new Error(`⏰ ${upstreamErrorMsg}`);
    }

    throw new Error(upstreamErrorMsg || 'Unable to load video stream. Please try again.');
  })();

  inFlightClientRequests.set(videoReqKey, videoTask);
  try {
    return await videoTask;
  } finally {
    inFlightClientRequests.delete(videoReqKey);
  }
}

export const resolveVideoDetails = fetchVideoDetails;

export async function resolvePdfDetails(
  batchId: string,
  lectureId: string,
  chapterId?: string,
  knownUrl?: string,
  knownKey?: string
): Promise<{ pdfUrl: string; title?: string }> {
  try {
    const qs = new URLSearchParams({
      batchId,
      lectureId: lectureId.replace(/_pdf$/, ''),
      chapterId: chapterId || '',
      u: knownUrl || '',
      k: knownKey || '',
    });
    const json = await gbProtectedFetch(`/api/disha/pdf?${qs.toString()}`);
    if (json?.success && json.data?.pdfUrl) {
      return json.data;
    }
  } catch {
    // Fallback
  }

  if (knownUrl) {
    return {
      pdfUrl: knownUrl.startsWith('/api/')
        ? knownUrl
        : `/api/disha/pdf-file?u=${encodeURIComponent(knownUrl)}${
            knownKey ? `&k=${encodeURIComponent(knownKey)}` : ''
          }`,
    };
  }
  throw new Error('PDF not available for this lecture');
}

export function buildOpenPdfNewTabUrl(
  batchIdOrParams:
    | string
    | {
        batchId: string;
        lectureId: string;
        chapterId?: string;
        rawPdfUrl?: string;
        pdfKey?: string;
      },
  lectureId = '',
  chapterId = '',
  rawPdfUrl = '',
  pdfKey = ''
): string {
  const params =
    typeof batchIdOrParams === 'object'
      ? batchIdOrParams
      : { batchId: batchIdOrParams, lectureId, chapterId, rawPdfUrl, pdfKey };

  const qs = new URLSearchParams({
    batchId: params.batchId,
    lectureId: (params.lectureId || '').replace(/_pdf$/, ''),
    chapterId: params.chapterId || '',
  });
  if (params.rawPdfUrl) qs.set('u', params.rawPdfUrl);
  if (params.pdfKey) qs.set('k', params.pdfKey);
  const creds = getSavedDishaCreds();
  qs.set('appId', getActiveAppId());
  if (creds) {
    qs.set('userId', creds.userId);
    qs.set('token', creds.token);
  }
  return `/api/disha/open-pdf?${qs.toString()}`;
}

export const buildDirectOpenPdfUrl = buildOpenPdfNewTabUrl;

export interface LectureDownloadJobState {
  jobId: string;
  status: 'preparing' | 'downloading' | 'converting' | 'ready' | 'failed' | 'cancelled';
  progress: number;
  message: string;
  error?: string;
  filename: string;
  fileSize?: number;
  downloadUrl?: string;
}

export function buildDownloadVideoUrl(params: {
  batchId: string;
  lectureId: string;
  chapterId?: string;
  title?: string;
  streamUrl?: string;
  videoId?: string;
}): string {
  const qs = new URLSearchParams({
    batchId: params.batchId || '57',
    lectureId: params.lectureId || '',
    chapterId: params.chapterId || '',
    title: params.title || 'hrrydoc_Lecture',
  });
  if (params.streamUrl) qs.set('streamUrl', params.streamUrl);
  if (params.videoId) qs.set('videoId', params.videoId);
  const creds = getSavedDishaCreds();
  if (creds?.userId && creds?.token) {
    qs.set('userId', creds.userId);
    qs.set('token', creds.token);
  }
  return `/api/disha/download-video?${qs.toString()}`;
}

export function triggerPreparedFileDownload(downloadUrl: string, filename = 'hrrydoc_Lecture.mp4'): void {
  const safeName = `${String(filename || 'hrrydoc_Lecture')
    .replace(/\.mp4$/i, '')
    .replace(/[<>:"/\\|?*\x00-\x1F]+/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 80) || 'hrrydoc_Lecture'}.mp4`;

  const a = document.createElement('a');
  a.href = downloadUrl;
  a.setAttribute('download', safeName);
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    try {
      document.body.removeChild(a);
    } catch {
      // ignore
    }
  }, 2000);
}

export function canUseNativeGalleryShare(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function'
  );
}

export async function saveVideoFileToDeviceGallery(
  downloadUrl: string,
  filename: string,
  title: string
): Promise<'shared' | 'downloaded'> {
  const safeName = filename.endsWith('.mp4') ? filename : `${filename}.mp4`;
  if (canUseNativeGalleryShare()) {
    try {
      const fetchUrl = downloadUrl.includes('?') ? `${downloadUrl}&inline=1` : `${downloadUrl}?inline=1`;
      const res = await fetch(fetchUrl);
      if (res.ok) {
        const blob = await res.blob();
        const mp4File = new File([blob], safeName, { type: 'video/mp4' });
        if (navigator.canShare({ files: [mp4File] })) {
          await navigator.share({
            files: [mp4File],
            title: title || safeName,
          });
          return 'shared';
        }
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return 'shared';
      }
    }
  }
  triggerPreparedFileDownload(downloadUrl, safeName);
  return 'downloaded';
}

export async function startLectureDownloadJob(params: {
  batchId: string;
  lectureId: string;
  chapterId?: string;
  title?: string;
  quality?: string;
  streamUrl?: string;
  videoId?: string;
}): Promise<LectureDownloadJobState> {
  const payload = {
    batchId: params.batchId || '57',
    lectureId: params.lectureId || '',
    chapterId: params.chapterId || '',
    title: params.title || 'hrrydoc_Lecture',
    quality: params.quality || '480p',
    streamUrl: params.streamUrl || '',
    videoId: params.videoId || '',
  };

  let json = await gbProtectedFetch('/api/disha/download-prepare', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (json?.clientRelayRequired && Array.isArray(json.relayCandidates)) {
    for (const cand of json.relayCandidates) {
      try {
        const relayRes = await fetch(cand.relayUrl, {
          method: cand.relayMethod || 'GET',
          headers: cand.relayHeaders,
        });
        if (!relayRes.ok) continue;
        const relayJson = await relayRes.json().catch(() => null);
        if (relayJson?.data && typeof relayJson.data === 'object') {
          await gbProtectedFetch('/api/disha/resolve-raw', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              batchId: payload.batchId,
              lectureId: payload.lectureId,
              chapterId: payload.chapterId,
              rawData: relayJson.data,
            }),
          });
          json = await gbProtectedFetch('/api/disha/download-prepare', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (json?.jobId) break;
        }
      } catch {
        // try next candidate
      }
    }
  }

  if (!json?.success || !json?.jobId) {
    throw new Error(json?.error || 'Could not start lecture download.');
  }

  return {
    jobId: String(json.jobId),
    status: json.status || 'preparing',
    progress: Number(json.progress ?? 4),
    message: String(json.message || 'Preparing MP4...'),
    filename: String(json.filename || `${payload.title}.mp4`),
    downloadUrl: String(json.downloadUrl || ''),
  };
}

export async function getLectureDownloadStatus(jobId: string): Promise<LectureDownloadJobState> {
  const qs = new URLSearchParams({ jobId });
  const json = await gbProtectedFetch(`/api/disha/download-status?${qs.toString()}`);
  if (!json?.success) {
    throw new Error(json?.error || 'Failed to check download status');
  }
  return {
    jobId: String(json.jobId || jobId),
    status: json.status || 'preparing',
    progress: Number(json.progress ?? 0),
    message: String(json.message || ''),
    error: json.error || '',
    filename: String(json.filename || 'hrrydoc_Lecture.mp4'),
    fileSize: Number(json.fileSize || 0),
    downloadUrl: String(json.downloadUrl || ''),
  };
}

export async function cancelLectureDownloadJob(jobId: string): Promise<void> {
  await gbProtectedFetch('/api/disha/download-cancel', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobId }),
  }).catch(() => {});
}

export function triggerDirectVideoDownload(params: {
  batchId: string;
  lectureId: string;
  chapterId?: string;
  title?: string;
  streamUrl?: string;
  videoId?: string;
}): string {
  const downloadUrl = buildDownloadVideoUrl(params);
  triggerPreparedFileDownload(downloadUrl, params.title || 'hrrydoc_Lecture');
  return downloadUrl;
}

export async function fetchLiveClasses(
  batchId = 'all'
): Promise<{
  liveNow: LiveClassItem[];
  upcoming: LiveClassItem[];
  recentLive: LiveClassItem[];
}> {
  const vaultKey = `${getActiveAppId()}:live:${batchId}`;
  if (inFlightClientRequests.has(vaultKey)) {
    return inFlightClientRequests.get(vaultKey)!;
  }

  const task = (async () => {
    try {
      const qs = new URLSearchParams({ batchId });
      const json = await gbProtectedFetch(`/api/disha/live?${qs.toString()}`);
      if (json?.success) {
        const result = {
          liveNow: Array.isArray(json.liveNow) ? json.liveNow : [],
          upcoming: Array.isArray(json.upcoming) ? json.upcoming : [],
          recentLive: Array.isArray(json.recentLive) ? json.recentLive : [],
        };
        saveToBrowserVault(vaultKey, result);
        return result;
      }
    } catch {
      // fallback to browser vault
    }
    const cached = browserLastGoodVault.get(vaultKey);
    if (cached) return cached;
    return { liveNow: [], upcoming: [], recentLive: [] };
  })();

  inFlightClientRequests.set(vaultKey, task);
  try {
    return await task;
  } finally {
    inFlightClientRequests.delete(vaultKey);
  }
}

// =========================================================================
// Test Series Types & API Helpers (Multi-App Scoped)
// =========================================================================

export interface TestSeriesExam {
  name: string;
  count: number;
}

export interface TestSeriesItem {
  id: string;
  title: string;
  logo?: string;
  exam: string;
  price?: number | string;
  mrp?: number | string;
  isFree: boolean;
  isPurchased?: boolean;
  isUnlocked?: boolean;
  totalTests: number;
  totalFreeTests: number;
  totalPdfs: number;
  freeTests?: number;
  pdfCount?: number;
}

export interface TestSeriesSubject {
  id: string;
  name: string;
  isFree?: boolean;
  testCount: number;
}

export interface TestSeriesTestItem {
  id: string;
  title: string;
  durationMinutes: number;
  totalQuestions: number;
  questionCount: number;
  totalMarks: number;
  positiveMarks: number;
  negativeMarks: number;
  isFree?: boolean;
  isLocked?: boolean;
  pdfUrl?: string;
  solutionPdfUrl?: string;
}

export interface TestSeriesPdfItem {
  id: string;
  title: string;
  pdfUrl: string;
  isFree?: boolean;
}

export interface TestSeriesOption {
  index: number;
  label: string;
  text: string;
  images: string[];
}

export interface TestSeriesQuestion {
  id: string;
  question: string;
  subjectTitle?: string;
  images: string[];
  options: TestSeriesOption[];
  answer: number; // 1-based index matching Appx convention
  solution?: string;
  solutionHeading?: string;
  solutionText: string;
  solutionImages: string[];
  positiveMarks: number;
  negativeMarks: number;
}

export interface SavedTestAttempt {
  testId: string;
  testSeriesId: string;
  subjectId: string;
  title: string;
  score: number;
  totalMarks: number;
  correct: number;
  wrong: number;
  skipped: number;
  totalQuestions: number;
  accuracy: number;
  timeTakenSec: number;
  attemptedAt: string;
}

function getAttemptsStorageKey(appId: string): string {
  return `hrry_test_attempts_${appId || 'default'}`;
}

export function getSavedTestAttempts(appId: string): Record<string, SavedTestAttempt> {
  try {
    const raw = localStorage.getItem(getAttemptsStorageKey(appId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveTestAttempt(appId: string, attempt: SavedTestAttempt): Record<string, SavedTestAttempt> {
  const map = getSavedTestAttempts(appId);
  const next = { ...map, [attempt.testId]: attempt };
  try {
    localStorage.setItem(getAttemptsStorageKey(appId), JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  return next;
}

export async function fetchTestSeriesList(search = ''): Promise<TestSeriesItem[]> {
  const qs = new URLSearchParams(search ? { q: search } : {});
  const json = await gbProtectedFetch(`/api/disha/testseries${qs.toString() ? `?${qs.toString()}` : ''}`);
  return Array.isArray(json?.items) ? json.items : Array.isArray(json?.data) ? json.data : [];
}

export async function fetchTestSeriesExams(): Promise<TestSeriesExam[]> {
  const json = await gbProtectedFetch('/api/disha/testseries/exams');
  return Array.isArray(json?.items) ? json.items : Array.isArray(json?.data) ? json.data : [];
}

export async function fetchTestSeriesSubjects(testSeriesId: string): Promise<TestSeriesSubject[]> {
  const qs = new URLSearchParams({ testSeriesId });
  const json = await gbProtectedFetch(`/api/disha/testseries/subjects?${qs.toString()}`);
  return Array.isArray(json?.items) ? json.items : Array.isArray(json?.data) ? json.data : [];
}

export async function fetchTestSeriesTitles(
  testSeriesId: string,
  subjectId: string
): Promise<{
  tests: TestSeriesTestItem[];
  pdfs: TestSeriesPdfItem[];
  subjective: TestSeriesPdfItem[];
}> {
  const qs = new URLSearchParams({ testSeriesId, subjectId });
  const json = await gbProtectedFetch(`/api/disha/testseries/titles?${qs.toString()}`);
  return {
    tests: Array.isArray(json?.tests) ? json.tests : [],
    pdfs: Array.isArray(json?.pdfs) ? json.pdfs : [],
    subjective: Array.isArray(json?.subjective) ? json.subjective : [],
  };
}

export async function fetchTestQuestions(
  testSeriesId: string,
  subjectId: string,
  testId: string
): Promise<{ durationMinutes: number; questions: TestSeriesQuestion[] }> {
  const qs = new URLSearchParams({ testSeriesId, subjectId, testId });
  const json = await gbProtectedFetch(`/api/disha/testseries/questions?${qs.toString()}`);
  return {
    durationMinutes: Number(json?.durationMinutes ?? 30) || 30,
    questions: Array.isArray(json?.questions) ? json.questions : [],
  };
}
