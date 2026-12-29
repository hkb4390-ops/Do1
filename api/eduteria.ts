const EDUTERIA_BASE = 'https://gbstudyeduteriya.pages.dev/eduteria';
const EDUTERIA_PAGES_BASE = 'https://gbstudyeduteriya.pages.dev';
const EDUTERIA_DIRECT_BASE = 'https://eduteria-studyapkmod.ai.studio';
const PALLYCON_LICENSE_URL = 'https://license-global.pallycon.com/ri/licenseManager.do';
const STREAM_BUCKET_COUNT = 64;
const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const jsonCache = new Map<string, { data: any; expiresAt: number }>();
const videoCache = new Map<string, any>();
const pdfCache = new Map<string, any>();
const streamCache = new Map<string, { data: ResolvedEduTeriaStream | null; expiresAt: number }>();

interface ResolvedEduTeriaStream {
  streamUrl: string;
  drmLicenseUrl: string;
  drmLicenseToken: string;
  isDash: boolean;
}

function setBounded<T>(map: Map<string, T>, key: string, value: T, maxSize = 6000) {
  if (map.size > maxSize) {
    let removed = 0;
    for (const k of map.keys()) {
      map.delete(k);
      if (++removed >= 500) break;
    }
  }
  map.set(key, value);
}

function getStreamBucket(vdcId: string): string {
  let hash = 0;
  for (let i = 0; i < vdcId.length; i += 1) {
    hash = ((hash * 31) + vdcId.charCodeAt(i)) >>> 0;
  }
  return String(hash % STREAM_BUCKET_COUNT).padStart(2, '0');
}

function parseEduTeriaStreamPayload(raw: any): { fileUrl: string; token: string } | null {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.fileUrl === 'string' && raw.fileUrl.trim() !== '') {
    return {
      fileUrl: raw.fileUrl.trim(),
      token: typeof raw.token === 'string' ? raw.token.trim() : '',
    };
  }
  if (raw.status === false) return null;
  const link = raw.data?.link;
  const fileUrl = typeof link?.file_url === 'string' ? link.file_url.trim() : '';
  if (!fileUrl) return null;
  return {
    fileUrl,
    token: typeof link?.token === 'string' ? link.token.trim() : '',
  };
}

async function fetchJsonStrict(url: string, timeoutMs = 10000): Promise<any> {
  const res = await fetch(url, {
    headers: {
      'User-Agent': BROWSER_UA,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const text = await res.text();
  if (!text || text.trimStart().startsWith('<')) {
    throw new Error('Unexpected HTML response');
  }
  return JSON.parse(text);
}

async function resolveEduTeriaStream(
  rawVideoId: string,
  isAllowedMediaUrl: (u: string) => boolean
): Promise<ResolvedEduTeriaStream | null> {
  const cleanId = String(rawVideoId || '').trim();
  if (!cleanId) return null;

  const cached = streamCache.get(cleanId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const candidates = [
    `${EDUTERIA_PAGES_BASE}/api.php?vdc_id=${encodeURIComponent(cleanId)}`,
    `${EDUTERIA_DIRECT_BASE}/api.php?vdc_id=${encodeURIComponent(cleanId)}`,
  ];

  let parsed: { fileUrl: string; token: string } | null = null;
  for (const url of candidates) {
    try {
      const json = await fetchJsonStrict(url, 10000);
      const out = parseEduTeriaStreamPayload(json);
      if (out && out.fileUrl && isAllowedMediaUrl(out.fileUrl)) {
        parsed = out;
        break;
      }
    } catch {
      // try next upstream endpoint
    }
  }

  if (!parsed) {
    try {
      const bucket = getStreamBucket(cleanId);
      const bucketJson = await fetchJsonStrict(
        `${EDUTERIA_PAGES_BASE}/snapshot/streams/b${bucket}.json`,
        8000
      );
      if (bucketJson && typeof bucketJson === 'object' && bucketJson[cleanId]) {
        const out = parseEduTeriaStreamPayload(bucketJson[cleanId]);
        if (out && out.fileUrl && isAllowedMediaUrl(out.fileUrl)) {
          parsed = out;
        }
      }
    } catch {
      // snapshot bucket unavailable
    }
  }

  if (!parsed) {
    setBounded(streamCache, cleanId, { data: null, expiresAt: Date.now() + 60_000 }, 2000);
    return null;
  }

  const isDash = /\.mpd(?:\?|$)/i.test(parsed.fileUrl);
  const resolved: ResolvedEduTeriaStream = {
    streamUrl: parsed.fileUrl,
    drmLicenseUrl: isDash && parsed.token ? PALLYCON_LICENSE_URL : '',
    drmLicenseToken: parsed.token,
    isDash,
  };
  setBounded(streamCache, cleanId, { data: resolved, expiresAt: Date.now() + 10 * 60_000 }, 2000);
  return resolved;
}

async function eduteriaFetchJson(relPath: string, ttlMs = 120000): Promise<any> {
  const cached = jsonCache.get(relPath);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }
  const res = await fetch(`${EDUTERIA_BASE}${relPath}`, {
    headers: {
      'User-Agent': BROWSER_UA,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    throw new Error(`Edu Teria API HTTP ${res.status}`);
  }
  const data = await res.json();
  if (ttlMs > 0) {
    setBounded(jsonCache, relPath, { data, expiresAt: Date.now() + ttlMs }, 400);
  }
  return data;
}

function cleanSubjectId(raw: string): string {
  return String(raw || '').replace(/^et:/, '').trim();
}

function extractYoutubeId(item: any): string {
  const direct = String(item?.videoId || '').trim();
  if (item?.isYouTube && /^[A-Za-z0-9_-]{11}$/.test(direct)) {
    return direct;
  }
  const thumb = String(item?.thumbnail || '').trim();
  const match = thumb.match(/(?:img\.youtube\.com|i\.ytimg\.com)\/vi\/([A-Za-z0-9_-]{11})/i);
  if (match?.[1]) {
    return match[1];
  }
  if (/^[A-Za-z0-9_-]{11}$/.test(direct)) {
    return direct;
  }
  return '';
}

function formatUnixDate(raw: any): string {
  if (!raw) return '';
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return String(raw).trim();
  const ms = n > 1e12 ? n : n * 1000;
  try {
    return new Date(ms).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

export async function getEduTeriaBatches() {
  const json = await eduteriaFetchJson('/batches', 180000);
  const rawList = Array.isArray(json?.batches) ? json.batches : [];
  return rawList
    .filter((b: any) => b?.id)
    .map((b: any) => {
      const id = String(b.id);
      const price = Number(b.price ?? 0) || 0;
      const mrp = Number(b.mrp ?? price) || price;
      const isFree = price === 0;
      const thumb = String(b.thumbnail || '').trim();
      const title = String(b.title || 'Edu Teria Batch').trim();
      return {
        id,
        name: title,
        title,
        description: String(b.category || 'BPSC & Bihar Exams').trim(),
        image: thumb,
        thumbnail: thumb,
        logo: thumb,
        price,
        offerPrice: price,
        mrp,
        discount: String(b.discount || '0'),
        validity: String(b.validity || '180 Days').trim(),
        startDate: formatUnixDate(b.startDate),
        endDate: '',
        examName: String(b.category || 'BPSC').trim(),
        isFree,
        isEnrolled: true,
        isUnlocked: true,
        folderWiseCourse: false,
        rating: b.rating ? String(b.rating) : undefined,
        reviews: typeof b.reviews === 'number' ? b.reviews : undefined,
      };
    });
}

function inferSubjectCounts(tabKind: string, countRaw: any): { videosCount: number; pdfsCount: number } {
  const count = Number(countRaw || 0) || 0;
  const k = String(tabKind || '').toLowerCase();
  if (k === 'pdf' || k === 'planner' || k === 'notes' || k === 'ebook') {
    return { videosCount: 0, pdfsCount: count };
  }
  if (k === 'video' || k === 'live') {
    return { videosCount: count, pdfsCount: 0 };
  }
  return { videosCount: 0, pdfsCount: 0 };
}

export async function getEduTeriaSubjects(batchId: string) {
  const json = await eduteriaFetchJson(`/batches/${encodeURIComponent(batchId)}/subjects`, 120000);
  const tabs = Array.isArray(json?.tabs) ? json.tabs : [];
  const subjects: any[] = [];
  let hasOverviewOnly = false;

  for (const tab of tabs) {
    const kind = String(tab?.kind || tab?.tileType || '').toLowerCase();
    const tabTitle = String(tab?.title || '').trim();
    const tabSubjects = Array.isArray(tab?.subjects) ? tab.subjects : [];
    if (kind === 'overview') {
      if (tab?.descriptionEn || tab?.descriptionHi) hasOverviewOnly = true;
      continue;
    }
    if (kind === 'test' && tabSubjects.every((s: any) => !s?.id)) {
      continue;
    }

    for (const s of tabSubjects) {
      const rawSid = String(s?.id || '').trim();
      if (!rawSid) continue;
      const baseName = String(s?.name || 'Subject').trim();
      const label =
        tabTitle && !['VIDEO', 'CONTENT'].includes(tabTitle.toUpperCase())
          ? `${baseName} (${tabTitle})`
          : baseName;
      const counts = inferSubjectCounts(kind, s?.count);
      subjects.push({
        id: `et:${rawSid}`,
        title: label,
        name: label,
        image: String(s?.icon || '').trim(),
        parentId: '-1',
        isFolder: false,
        videosCount: counts.videosCount,
        pdfsCount: counts.pdfsCount,
        tabKind: kind,
      });
    }
  }

  return {
    subjects,
    emptyReason:
      subjects.length === 0 && hasOverviewOnly
        ? 'This Edu Teria listing is an overview/announcement batch without downloadable videos or PDFs yet.'
        : undefined,
  };
}

export async function getEduTeriaChapters(batchId: string, subjectId: string) {
  const cleanId = cleanSubjectId(subjectId);
  let title = 'All Classes & Notes';
  let videosCount = 0;
  let pdfsCount = 0;

  try {
    const { subjects } = await getEduTeriaSubjects(batchId);
    const match = subjects.find((s) => cleanSubjectId(s.id) === cleanId);
    if (match) {
      title = match.name || title;
      videosCount = match.videosCount || 0;
      pdfsCount = match.pdfsCount || 0;
    }
  } catch {
    // use defaults
  }

  return [
    {
      id: `et:${cleanId}`,
      title,
      name: title,
      image: '',
      parentId: `et:${cleanId}`,
      videosCount,
      pdfsCount,
    },
  ];
}

export async function getEduTeriaLectures(
  batchId: string,
  subjectId: string,
  isAllowedMediaUrl: (u: string) => boolean
) {
  const cleanId = cleanSubjectId(subjectId);
  const json = await eduteriaFetchJson(
    `/batches/${encodeURIComponent(batchId)}/subjects/${encodeURIComponent(cleanId)}/contents`,
    120000
  );
  const rawItems = Array.isArray(json?.contents) ? json.contents : [];
  const lectures: any[] = [];
  const pdfs: any[] = [];

  for (const item of rawItems) {
    const id = String(item?.id || '').trim();
    if (!id) continue;
    const title = String(item?.title || 'Untitled').trim();
    const type = String(item?.type || '').toLowerCase();
    const date = String(item?.dateFormatted || '').trim();
    const duration = String(item?.durationFormatted || '').trim();
    const thumbnail = String(item?.thumbnail || '').trim();
    const isLive = String(item?.liveStatus || '0') === '1';

    if (type === 'pdf' || item?.pdfUrl) {
      const rawPdfUrl = String(item?.pdfUrl || '').trim();
      if (rawPdfUrl && isAllowedMediaUrl(rawPdfUrl)) {
        const proxyUrl = `/api/disha/pdf-file?u=${encodeURIComponent(rawPdfUrl)}`;
        const pdfObj = {
          id,
          title,
          date,
          pdfUrl: proxyUrl,
          rawPdfUrl,
          pdfKey: '',
          encrypted: false,
          chapterId: `et:${cleanId}`,
          resolvedBatchId: batchId,
          resolvedChapterId: `et:${cleanId}`,
        };
        pdfs.push(pdfObj);
        setBounded(pdfCache, `${batchId}:${id}`, pdfObj);
        setBounded(pdfCache, id, pdfObj);
      }
      continue;
    }

    if (type === 'video' || item?.videoId || (Array.isArray(item?.bitrateUrls) && item.bitrateUrls.length > 0)) {
      const ytId = extractYoutubeId(item);
      const rawVideoId = String(item?.videoId || '').trim();

      // Skip empty placeholders with neither a YouTube ID nor a VideoCrypt vdc_id
      if (!ytId && !rawVideoId) continue;

      const embedUrl = ytId
        ? `https://www.youtube.com/embed/${ytId}?autoplay=1&playsinline=1&rel=0`
        : '';

      // Note: Do NOT pass raw VideoCrypt bitrateUrls (file_library/videos/download/...) to <video>;
      // those files are encrypted ciphertext. Real playable HLS (.m3u8) / DRM DASH (.mpd) streams
      // are resolved on-demand in getEduTeriaVideoById via api.php?vdc_id=<rawVideoId>.
      const lectureObj = {
        id,
        title,
        thumbnail: thumbnail || (ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : ''),
        duration,
        date,
        isLive,
        isLocked: false,
        hasPdf: false,
        videoId: ytId || rawVideoId,
        embedUrl,
        streamUrl: ytId ? `https://www.youtube.com/watch?v=${ytId}` : '',
        qualities: [] as Array<{ quality: string; url: string }>,
        recordingType: ytId ? '0' : 'eduteria',
        chapterId: `et:${cleanId}`,
        resolvedBatchId: batchId,
        resolvedChapterId: `et:${cleanId}`,
      };
      lectures.push(lectureObj);
      setBounded(videoCache, `${batchId}:${id}`, lectureObj);
      setBounded(videoCache, id, lectureObj);
    }
  }

  return { lectures, pdfs, subFolders: [] as any[] };
}

export async function getEduTeriaVideoById(
  batchId: string,
  lectureId: string,
  chapterId: string,
  isAllowedMediaUrl: (u: string) => boolean
) {
  let base = videoCache.get(`${batchId}:${lectureId}`) || videoCache.get(lectureId) || null;
  if (!base && batchId && chapterId) {
    await getEduTeriaLectures(batchId, chapterId, isAllowedMediaUrl).catch(() => null);
    base = videoCache.get(`${batchId}:${lectureId}`) || videoCache.get(lectureId) || null;
  }
  if (!base) return null;

  // YouTube lectures play directly via embedUrl
  if (base.recordingType === '0' && base.embedUrl) {
    return {
      ...base,
      drmLicenseUrl: '',
      drmLicenseToken: '',
    };
  }

  // Resolve real playable HLS (.m3u8) or Widevine DASH (.mpd + PallyCon token) via api.php?vdc_id=
  const resolved = await resolveEduTeriaStream(base.videoId, isAllowedMediaUrl);
  if (!resolved) {
    return null;
  }

  return {
    ...base,
    streamUrl: resolved.streamUrl,
    embedUrl: '',
    qualities: [],
    drmLicenseUrl: resolved.drmLicenseUrl,
    drmLicenseToken: resolved.drmLicenseToken,
  };
}

export async function getEduTeriaPdfById(
  batchId: string,
  lectureId: string,
  chapterId: string,
  isAllowedMediaUrl: (u: string) => boolean
) {
  const cached = pdfCache.get(`${batchId}:${lectureId}`) || pdfCache.get(lectureId);
  if (cached) return cached;
  if (batchId && chapterId) {
    await getEduTeriaLectures(batchId, chapterId, isAllowedMediaUrl).catch(() => null);
    const after = pdfCache.get(`${batchId}:${lectureId}`) || pdfCache.get(lectureId);
    if (after) return after;
  }
  return null;
}
