const FUTUREKUL_API_BASE = 'https://www.futurekul.com/admin/api';
const FUTUREKUL_ASSET_BASE = 'https://www.futurekul.com/admin/';
const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const jsonCache = new Map<string, { data: any; expiresAt: number }>();
const videoCache = new Map<string, any>();
const pdfCache = new Map<string, any>();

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

async function futurekulFetchJson(relPath: string, ttlMs = 120000): Promise<any> {
  const cached = jsonCache.get(relPath);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }
  const res = await fetch(`${FUTUREKUL_API_BASE}${relPath}`, {
    headers: {
      'User-Agent': BROWSER_UA,
      Accept: 'application/json, text/plain, */*',
      Referer: 'https://www.futurekul.com/',
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    throw new Error(`Futurekul API HTTP ${res.status}`);
  }
  const text = await res.text();
  if (!text || text.trimStart().startsWith('<')) {
    throw new Error('Futurekul API returned non-JSON response');
  }
  const data = JSON.parse(text);
  if (ttlMs > 0) {
    setBounded(jsonCache, relPath, { data, expiresAt: Date.now() + ttlMs }, 400);
  }
  return data;
}

function stripHtml(raw: any): string {
  return String(raw || '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function resolveAssetUrl(raw: any): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (s.startsWith('//')) return `https:${s}`;
  try {
    return new URL(s.replace(/^\/+/, ''), FUTUREKUL_ASSET_BASE).toString();
  } catch {
    return '';
  }
}

function extractYoutubeId(rawUrl: string): string {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  try {
    const parsed = new URL(s);
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'youtu.be' ||
      host === 'youtube.com' ||
      host.endsWith('.youtube.com') ||
      host === 'youtube-nocookie.com' ||
      host.endsWith('.youtube-nocookie.com')
    ) {
      const m = s.match(/(?:v=|youtu\.be\/|embed\/|live\/|shorts\/)([A-Za-z0-9_-]{11})/);
      return m?.[1] || '';
    }
  } catch {
    // ignore
  }
  return '';
}

function formatDateLabel(raw: any): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const iso = s.includes('T') ? s : s.replace(' ', 'T');
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return s.split(' ')[0] || s;
  try {
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return s.split(' ')[0] || s;
  }
}

function toSubjectKey(label: string): string {
  const slug = String(label || 'all-classes')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return slug || 'all-classes';
}

function cleanSubjectId(raw: string): string {
  return String(raw || '').replace(/^fk:/, '').trim();
}

export async function getFuturekulBatches() {
  const [r0, r1] = await Promise.all([
    futurekulFetchJson('/course/135/0/', 180000).catch(() => null),
    futurekulFetchJson('/course/135/1/', 180000).catch(() => null),
  ]);

  const list0 = Array.isArray(r0?.data) ? r0.data : [];
  const list1 = Array.isArray(r1?.data) ? r1.data : [];
  const merged = [...list0, ...list1];
  if (merged.length === 0) {
    throw new Error('Unable to load Futurekul courses');
  }

  const seen = new Set<string>();
  const batches: any[] = [];
  for (const c of merged) {
    const id = String(c?.id || '').trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);

    const price = Number(c?.price ?? 0) || 0;
    const thumb = resolveAssetUrl(c?.banner || c?.image2 || '');
    const title = stripHtml(c?.title || 'Futurekul Batch') || 'Futurekul Batch';
    const desc = stripHtml(c?.short_description || c?.description || '').slice(0, 160);
    const examName = String(c?.header_name || c?.main_cat_name || 'Railway & SSC').trim();

    batches.push({
      id,
      name: title,
      title,
      description: desc || examName,
      image: thumb,
      thumbnail: thumb,
      logo: thumb,
      price,
      offerPrice: price,
      mrp: price,
      discount: '0',
      validity: '365 Days',
      startDate: formatDateLabel(c?.start_date),
      endDate: formatDateLabel(c?.end_date),
      examName,
      isFree: price === 0,
      isEnrolled: true,
      isUnlocked: true,
      folderWiseCourse: false,
    });
  }

  return batches;
}

interface ParsedFuturekulCourse {
  subjects: Array<{
    key: string;
    id: string;
    name: string;
    lectures: any[];
    pdfs: any[];
  }>;
  byKey: Map<string, { key: string; id: string; name: string; lectures: any[]; pdfs: any[] }>;
}

function collectClassItems(rawSection: any): Array<{ item: any; topicName: string }> {
  if (!Array.isArray(rawSection)) return [];
  const out: Array<{ item: any; topicName: string }> = [];
  for (const entry of rawSection) {
    if (!entry || typeof entry !== 'object') continue;
    if (Array.isArray(entry.class)) {
      const topicName = stripHtml(entry.topic || entry.topic_name || '');
      for (const cls of entry.class) {
        if (cls && typeof cls === 'object') {
          out.push({ item: cls, topicName });
        }
      }
    } else if (entry.class_id || entry.link || entry.class_name) {
      out.push({ item: entry, topicName: '' });
    }
  }
  return out;
}

function collectPdfItems(rawSection: any): Array<{ item: any; topicName: string }> {
  if (!Array.isArray(rawSection)) return [];
  const out: Array<{ item: any; topicName: string }> = [];
  for (const entry of rawSection) {
    if (!entry || typeof entry !== 'object') continue;
    if (Array.isArray(entry.pdf)) {
      const topicName = stripHtml(entry.topic_name || entry.topic || '');
      for (const p of entry.pdf) {
        if (p && typeof p === 'object') {
          out.push({ item: p, topicName });
        }
      }
    } else if (entry.pdf_id || entry.pdf_mobile || entry.pdf_url) {
      out.push({ item: entry, topicName: '' });
    }
  }
  return out;
}

async function loadFuturekulCourse(
  batchId: string,
  isAllowedMediaUrl: (u: string) => boolean
): Promise<ParsedFuturekulCourse> {
  const json = await futurekulFetchJson(
    `/getCourseDataByTopic-v2/${encodeURIComponent(batchId)}/`,
    120000
  );
  const data = json?.data && typeof json.data === 'object' ? json.data : {};

  const byKey = new Map<
    string,
    { key: string; id: string; name: string; lectures: any[]; pdfs: any[] }
  >();
  const seenLecIds = new Set<string>();
  const seenPdfIds = new Set<string>();

  const getBucket = (rawLabel: string) => {
    const cleanLabel = stripHtml(rawLabel) || 'All Classes';
    const key = toSubjectKey(cleanLabel);
    let bucket = byKey.get(key);
    if (!bucket) {
      bucket = {
        key,
        id: `fk:${key}`,
        name: cleanLabel,
        lectures: [],
        pdfs: [],
      };
      byKey.set(key, bucket);
    }
    return bucket;
  };

  const allClasses = [
    ...collectClassItems(data.paid_class),
    ...collectClassItems(data.free_class),
  ];

  for (const { item, topicName } of allClasses) {
    const id = String(item?.class_id || item?.id || '').trim();
    const rawLink = String(item?.link || '').trim();
    if (!id || !rawLink) continue;

    const dedupeKey = `${id}:${rawLink}`;
    if (seenLecIds.has(dedupeKey)) continue;
    seenLecIds.add(dedupeKey);

    const ytId = extractYoutubeId(rawLink);
    const isHttpUrl = /^https?:\/\//i.test(rawLink);
    if (!ytId && (!isHttpUrl || !isAllowedMediaUrl(rawLink))) continue;

    const rawTag = stripHtml(item?.custom_tag_1 || '');
    const subjectLabel =
      rawTag || (topicName && topicName.toLowerCase() !== 'all classes' ? topicName : 'All Classes');
    const bucket = getBucket(subjectLabel);

    const title = stripHtml(item?.class_name || item?.title || 'Class Lecture') || 'Class Lecture';
    const teacher = stripHtml(item?.teacher_name || '');
    const thumb =
      resolveAssetUrl(item?.banner) || (ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : '');
    const date = formatDateLabel(item?.start_date);
    const isLive = String(item?.is_live || '0') === '1';
    const embedUrl = ytId
      ? `https://www.youtube.com/embed/${ytId}?autoplay=1&playsinline=1&rel=0`
      : '';

    const lectureObj = {
      id,
      title: teacher ? `${title} (${teacher})` : title,
      thumbnail: thumb,
      duration: '',
      date,
      published: date,
      isLive,
      isLocked: false,
      hasPdf: false,
      videoId: ytId || id,
      embedUrl,
      streamUrl: ytId ? `https://www.youtube.com/watch?v=${ytId}` : rawLink,
      qualities: [] as Array<{ quality: string; url: string }>,
      recordingType: ytId ? '0' : 'futurekul',
      chapterId: bucket.id,
      resolvedBatchId: batchId,
      resolvedChapterId: bucket.id,
      _priority: Number(item?.priority || 0) || 0,
    };

    bucket.lectures.push(lectureObj);
    setBounded(videoCache, `${batchId}:${id}`, lectureObj);
    setBounded(videoCache, id, lectureObj);
  }

  // Sort lectures inside each subject by priority if present
  for (const bucket of byKey.values()) {
    if (bucket.lectures.some((l) => l._priority > 0)) {
      bucket.lectures.sort((a, b) => a._priority - b._priority);
    }
    bucket.lectures = bucket.lectures.map(({ _priority, ...rest }) => rest);
  }

  const allPdfs = [
    ...collectPdfItems(data.pdf),
    ...collectPdfItems(data.ebook),
  ];

  for (const { item, topicName } of allPdfs) {
    const id = String(item?.pdf_id || item?.id || '').trim();
    const rawPdfUrl = resolveAssetUrl(item?.pdf_mobile || item?.pdf_url || '');
    if (!id || !rawPdfUrl || !isAllowedMediaUrl(rawPdfUrl)) continue;
    if (seenPdfIds.has(id)) continue;
    seenPdfIds.add(id);

    const rawTag = stripHtml(item?.custom_tag_1 || '');
    const subjectLabel =
      rawTag || (topicName && topicName.toLowerCase() !== 'all notes' ? topicName : 'Class Notes PDF');
    const bucket = getBucket(subjectLabel);

    const title = stripHtml(item?.pdf_name || item?.title || 'Notes PDF') || 'Notes PDF';
    const teacher = stripHtml(item?.teacher_name || '');
    const date = formatDateLabel(item?.start_date);
    const proxyUrl = `/api/disha/pdf-file?u=${encodeURIComponent(rawPdfUrl)}`;

    const pdfObj = {
      id,
      title: teacher ? `${title} (${teacher})` : title,
      date,
      pdfUrl: proxyUrl,
      rawPdfUrl,
      pdfKey: '',
      encrypted: false,
      chapterId: bucket.id,
      resolvedBatchId: batchId,
      resolvedChapterId: bucket.id,
    };

    bucket.pdfs.push(pdfObj);
    setBounded(pdfCache, `${batchId}:${id}`, pdfObj);
    setBounded(pdfCache, id, pdfObj);
  }

  const subjects = Array.from(byKey.values()).sort(
    (a, b) => b.lectures.length + b.pdfs.length - (a.lectures.length + a.pdfs.length)
  );
  return { subjects, byKey };
}

export async function getFuturekulSubjects(
  batchId: string,
  isAllowedMediaUrl: (u: string) => boolean
) {
  const course = await loadFuturekulCourse(batchId, isAllowedMediaUrl);
  const subjects = course.subjects.map((s) => ({
    id: s.id,
    title: s.name,
    name: s.name,
    image: '',
    parentId: '-1',
    isFolder: false,
    videosCount: s.lectures.length,
    pdfsCount: s.pdfs.length,
  }));

  return {
    subjects,
    emptyReason:
      subjects.length === 0
        ? 'No classes or PDF notes have been uploaded to this Futurekul batch yet.'
        : undefined,
  };
}

export async function getFuturekulChapters(
  batchId: string,
  subjectId: string,
  isAllowedMediaUrl: (u: string) => boolean
) {
  const key = cleanSubjectId(subjectId);
  const course = await loadFuturekulCourse(batchId, isAllowedMediaUrl).catch(() => null);
  const bucket = course?.byKey.get(key);
  const title = bucket?.name || 'All Classes & Notes';
  return [
    {
      id: `fk:${key}`,
      title,
      name: title,
      image: '',
      parentId: `fk:${key}`,
      videosCount: bucket?.lectures.length || 0,
      pdfsCount: bucket?.pdfs.length || 0,
    },
  ];
}

export async function getFuturekulLectures(
  batchId: string,
  subjectId: string,
  isAllowedMediaUrl: (u: string) => boolean
) {
  const key = cleanSubjectId(subjectId);
  const course = await loadFuturekulCourse(batchId, isAllowedMediaUrl);
  const bucket = course.byKey.get(key);
  return {
    lectures: bucket?.lectures || [],
    pdfs: bucket?.pdfs || [],
    subFolders: [] as any[],
  };
}

export async function getFuturekulVideoById(
  batchId: string,
  lectureId: string,
  chapterId: string,
  isAllowedMediaUrl: (u: string) => boolean
) {
  let item = videoCache.get(`${batchId}:${lectureId}`) || videoCache.get(lectureId) || null;
  if (!item && batchId) {
    await getFuturekulLectures(batchId, chapterId || 'all-classes', isAllowedMediaUrl).catch(
      () => null
    );
    item = videoCache.get(`${batchId}:${lectureId}`) || videoCache.get(lectureId) || null;
  }
  return item;
}

export async function getFuturekulPdfById(
  batchId: string,
  lectureId: string,
  chapterId: string,
  isAllowedMediaUrl: (u: string) => boolean
) {
  let item = pdfCache.get(`${batchId}:${lectureId}`) || pdfCache.get(lectureId) || null;
  if (!item && batchId) {
    await getFuturekulLectures(batchId, chapterId || 'all-classes', isAllowedMediaUrl).catch(
      () => null
    );
    item = pdfCache.get(`${batchId}:${lectureId}`) || pdfCache.get(lectureId) || null;
  }
  return item;
}
