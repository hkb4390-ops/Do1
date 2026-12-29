import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ArrowLeft,
  Atom,
  Bell,
  BookMarked,
  BookOpen,
  Calculator,
  Calendar,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  ExternalLink,
  FileText,
  FlaskConical,
  FolderOpen,
  Heart,
  History as HistoryIcon,
  Home,
  Languages,
  Leaf,
  Loader2,
  Lock,
  LogOut,
  Megaphone,
  Play,
  RefreshCw,
  Search,
  Send,
  Share2,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {
  BatchItem,
  SubjectItem,
  ChapterItem,
  LectureItem,
  PdfItem,
  SubFolderItem,
  QualityOption,
  LiveClassItem,
  fetchBatches,
  fetchSubjects,
  fetchChapters,
  fetchLecturesAndPdfs,
  fetchVideoDetails,
  fetchLiveClasses,
  loginDishaDirect,
  getSavedDishaCreds,
  saveDishaCreds,
  clearDishaCreds,
  setGuestMode,
  SelectedApp,
  getSelectedApp,
  saveSelectedApp,
  clearSelectedApp,
  getAppIdFromUrl,
  syncAppUrl,
  buildOpenPdfNewTabUrl,
} from './lib/dishaApi';
import {
  OfflineItem,
  deleteOfflineDownload,
  getOfflineDownloads,
} from './lib/storage';
import { VideoPlayerView, PdfViewerView } from './components/VideoModalAndPdfViewer';
import { AppSelectorModal } from './components/AppSelectorModal';
import { DishaLoginGateModal } from './components/DishaLoginGateModal';
import { HumanVerificationGate } from './components/HumanVerificationGate';
import { SplashScreen } from './components/SplashScreen';
import { TestSeriesSection } from './components/TestSeriesSection';

const LOGO_URL = '/assets/aistudio/hrry-logo_20a2e5c1.png';
const FALLBACK_IMAGE = '/assets/aistudio/hrry-logo_20a2e5c1.png';
const TELEGRAM_URL = 'https://t.me/hrbseb10thallcorse';

type ViewState =
  | { type: 'study_dashboard' }
  | { type: 'home' }
  | { type: 'testseries' }
  | { type: 'live' }
  | { type: 'wishlist' }
  | { type: 'download' }
  | { type: 'subjects'; batch: BatchItem }
  | { type: 'chapters'; batch: BatchItem; subject: SubjectItem }
  | { type: 'lectures'; batch: BatchItem; subject: SubjectItem; chapter: ChapterItem };

interface SavedOfflineItem {
  id: string;
  title: string;
  batchTitle: string;
  subjectTitle: string;
  type: 'pdf' | 'video';
  url: string;
  savedAt: string;
  batchId?: string;
  chapterId?: string;
  lectureId?: string;
  fileSize?: number;
}

type AccessFilter = 'all' | 'unlocked' | 'locked' | 'free';

function formatReadableDate(rawDate?: string, fallback = '30 May 2027'): string {
  if (!rawDate) return fallback;
  const d = new Date(rawDate);
  if (Number.isNaN(d.getTime())) return rawDate;
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getBatchLanguageBadge(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes('english medium')) return 'English';
  if (lower.includes('hindi medium')) return 'Hindi';
  return 'Hinglish';
}

function renderSubjectIcon(subjectName: string) {
  const lower = subjectName.toLowerCase();
  if (lower.includes('notice') || lower.includes('info') || lower.includes('demo') || lower.includes('syllabus')) {
    return <Megaphone className="w-6 h-6" />;
  }
  if (lower.includes('physics') || lower.includes('भौतिक')) {
    return <span className="text-[11px] font-black tracking-tight">E=mc²</span>;
  }
  if (lower.includes('chemistry') || lower.includes('रसायन')) {
    return <Atom className="w-6 h-6" />;
  }
  if (lower.includes('bio') || lower.includes('botany') || lower.includes('zoology') || lower.includes('जीव')) {
    return <Leaf className="w-6 h-6" />;
  }
  if (lower.includes('math') || lower.includes('गणित')) {
    return <Calculator className="w-6 h-6" />;
  }
  if (lower.includes('hindi') || lower.includes('english') || lower.includes('sanskrit') || lower.includes('urdu')) {
    return <Languages className="w-6 h-6" />;
  }
  if (lower.includes('note') || lower.includes('pdf') || lower.includes('test')) {
    return <ClipboardList className="w-6 h-6" />;
  }
  return <FlaskConical className="w-6 h-6" />;
}

export function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [humanVerified, setHumanVerified] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('hrry_human_verified_v1') === '1';
    } catch {
      return false;
    }
  });
  const [tgGateDone, setTgGateDone] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('hrry_tg_popup_done_v1') === '1';
    } catch {
      return false;
    }
  });
  const [showSubPopup, setShowSubPopup] = useState(false);
  const [subClosing, setSubClosing] = useState(false);
  const [subLockSeconds, setSubLockSeconds] = useState<number>(() => {
    try {
      return sessionStorage.getItem('hrry_tg_popup_done_v1') === '1' ? 0 : 5;
    } catch {
      return 5;
    }
  });

  const [view, setView] = useState<ViewState>({ type: 'study_dashboard' });
  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [accessFilter, setAccessFilter] = useState<AccessFilter>('all');
  const [loadingBatches, setLoadingBatches] = useState(true);
  const [visibleBatchCount, setVisibleBatchCount] = useState(24);

  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [subjectsAuthReason, setSubjectsAuthReason] = useState<string>('');
  const [loadingSubjects, setLoadingSubjects] = useState(false);
  const [subjectTab, setSubjectTab] = useState<'subjects' | 'live' | 'overview'>('subjects');

  const [chapters, setChapters] = useState<ChapterItem[]>([]);
  const [loadingChapters, setLoadingChapters] = useState(false);

  const [lectures, setLectures] = useState<LectureItem[]>([]);
  const [pdfs, setPdfs] = useState<PdfItem[]>([]);
  const [subFolders, setSubFolders] = useState<SubFolderItem[]>([]);
  const [folderHistory, setFolderHistory] = useState<ChapterItem[]>([]);
  const [loadingLectures, setLoadingLectures] = useState(false);
  const [lectureTab, setLectureTab] = useState<'all' | 'lectures' | 'pdfs'>('all');
  const [lectureSearch, setLectureSearch] = useState('');

  const [selectedApp, setSelectedApp] = useState<SelectedApp | null>(() => {
    const urlAppParam = getAppIdFromUrl();
    const saved = getSelectedApp();
    if (urlAppParam) {
      if (saved && (saved.id === urlAppParam || saved.slug === urlAppParam)) return saved;
      if (urlAppParam === 'default' || urlAppParam === 'disha-online-classes') {
        return {
          id: 'default',
          slug: 'disha-online-classes',
          name: 'Disha Online Classes',
          courseCount: 0,
          isActive: true,
          subtitle: 'Class 9th – 12th Board',
          isFeatured: true,
        };
      }
      if (urlAppParam === 'eduteria' || urlAppParam === 'edu-teria') {
        return {
          id: 'eduteria',
          slug: 'edu-teria',
          name: 'Edu Teria',
          courseCount: 0,
          isActive: true,
          subtitle: 'BPSC · UPSC · Bihar Exams',
          isFeatured: true,
        };
      }
      if (urlAppParam === 'futurekul' || urlAppParam === 'featurkul') {
        return {
          id: 'futurekul',
          slug: 'futurekul',
          name: 'Futurekul',
          courseCount: 0,
          isActive: true,
          subtitle: 'Railway · SSC · Science & Maths',
          isFeatured: true,
        };
      }
      return null;
    }
    return saved;
  });
  const activeAppName = selectedApp?.name || 'App';

  const [wishlistIds, setWishlistIds] = useState<string[]>(() => {
    try {
      const app = getSelectedApp();
      const key = app ? `gb_study_wishlist_ids_${app.id}` : 'gb_study_wishlist_ids_v2';
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [downloads, setDownloads] = useState<SavedOfflineItem[]>(() => {
    try {
      const raw = localStorage.getItem('gb_study_downloads_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [offlineItems, setOfflineItems] = useState<OfflineItem[]>([]);

  const [activeVideo, setActiveVideo] = useState<{
    title: string;
    batchId: string;
    batchName: string;
    subjectName: string;
    chapterId: string;
    streamUrl: string;
    embedUrl: string;
    qualities: QualityOption[];
    hasPdf: boolean;
    pdfHref?: string;
    pdfKey?: string;
    lectureId: string;
    videoId?: string;
    drmLicenseUrl?: string;
    drmLicenseToken?: string;
    drmCertificateUrl?: string;
    batchObj: BatchItem;
  } | null>(null);
  const [loadingVideoId, setLoadingVideoId] = useState<string | null>(null);

  const [liveNowList, setLiveNowList] = useState<LiveClassItem[]>([]);
  const [recentLiveList, setRecentLiveList] = useState<LiveClassItem[]>([]);
  const [loadingLive, setLoadingLive] = useState(false);
  const [liveSectionFilter, setLiveSectionFilter] = useState<'all' | 'live' | 'recent'>('all');

  const [activePdf, setActivePdf] = useState<{
    title: string;
    pdfUrl: string;
    pdfKey?: string;
    batchName?: string;
    subjectName?: string;
  } | null>(null);

  const [toast, setToast] = useState<string | null>(null);

  // Disha Account / Token Sheet State
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<'credentials' | 'token'>('credentials');
  const [phoneInput, setPhoneInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [userIdInput, setUserIdInput] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [hasCustomToken, setHasCustomToken] = useState<boolean>(() => Boolean(getSavedDishaCreds()));
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  const [loginPromptMsg, setLoginPromptMsg] = useState<string | null>(null);
  const [deepLinkLoading, setDeepLinkLoading] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const onOnline = () => showToast('You are back online');
    const onOffline = () => showToast('You are offline');
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [showToast]);

  const isTelegramModalVisible = (!showSplash && humanVerified && !tgGateDone) || showSubPopup;

  useEffect(() => {
    if (!isTelegramModalVisible || subLockSeconds <= 0) return;
    const t = window.setInterval(() => {
      setSubLockSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [isTelegramModalVisible, subLockSeconds]);

  const closeSubPopup = useCallback(() => {
    if (subLockSeconds > 0) return;
    setSubClosing(true);
    window.setTimeout(() => {
      setShowSubPopup(false);
      setSubClosing(false);
      if (!tgGateDone) {
        try {
          sessionStorage.setItem('hrry_tg_popup_done_v1', '1');
        } catch {
          // ignore
        }
        setTgGateDone(true);
      }
    }, 320);
  }, [subLockSeconds, tgGateDone]);

  const loadOfflineList = useCallback(async () => {
    const items = await getOfflineDownloads();
    setOfflineItems(items);
  }, []);

  useEffect(() => {
    if (view.type === 'download') {
      loadOfflineList();
    }
  }, [view.type, loadOfflineList]);

  const loadBatches = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingBatches(true);
      try {
        const res = await fetchBatches();
        if (res.data && res.data.length > 0) {
          setBatches(res.data);
        }
      } catch (e: any) {
        if (!silent) showToast(e?.message || 'Unable to load batches');
      } finally {
        if (!silent) setLoadingBatches(false);
      }
    },
    [showToast]
  );

  const loadLiveClasses = useCallback(async (batchId = 'all', silent = false) => {
    if (!silent) setLoadingLive(true);
    try {
      const res = await fetchLiveClasses(batchId);
      setLiveNowList(res.liveNow);
      setRecentLiveList(res.recentLive);
    } catch {
      // silent
    } finally {
      if (!silent) setLoadingLive(false);
    }
  }, []);

  useEffect(() => {
    const onLoginRequired = () => {
      if (selectedApp?.id === 'eduteria' || selectedApp?.id === 'futurekul') return;
      setHasCustomToken(false);
      setActiveVideo(null);
      setActivePdf(null);
      showToast(`Please sign in with your ${activeAppName} account.`);
    };
    const onLoginPrompt = (ev: Event) => {
      if (selectedApp?.id === 'eduteria' || selectedApp?.id === 'futurekul') return;
      const detail = (ev as CustomEvent)?.detail;
      const msg = detail?.message || `Sign in with your ${activeAppName} account to unlock this content.`;
      setLoginPromptMsg(msg);
      setShowLoginPrompt(true);
    };
    window.addEventListener('gb:login-required', onLoginRequired);
    window.addEventListener('gb:login-prompt', onLoginPrompt);
    return () => {
      window.removeEventListener('gb:login-required', onLoginRequired);
      window.removeEventListener('gb:login-prompt', onLoginPrompt);
    };
  }, [showToast, activeAppName, selectedApp]);

  useEffect(() => {
    if (!selectedApp || (!hasCustomToken && selectedApp.id !== 'eduteria' && selectedApp.id !== 'futurekul')) {
      setLoadingBatches(false);
      return;
    }
    loadBatches(false);
    loadLiveClasses('all', true);
    const interval = window.setInterval(() => {
      loadBatches(true);
    }, 45000);
    return () => window.clearInterval(interval);
  }, [selectedApp, hasCustomToken, loadBatches, loadLiveClasses]);

  useEffect(() => {
    try {
      const key = selectedApp ? `gb_study_wishlist_ids_${selectedApp.id}` : 'gb_study_wishlist_ids_v2';
      localStorage.setItem(key, JSON.stringify(wishlistIds));
    } catch {
      // ignore
    }
  }, [wishlistIds, selectedApp]);

  useEffect(() => {
    try {
      localStorage.setItem('gb_study_downloads_v1', JSON.stringify(downloads));
    } catch {
      // ignore
    }
  }, [downloads]);

  const toggleWishlist = (batchId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setWishlistIds((prev) => {
      const exists = prev.includes(batchId);
      if (exists) {
        showToast('Removed from My Batches');
        return prev.filter((id) => id !== batchId);
      }
      showToast('Added to My Batches');
      return [...prev, batchId];
    });
  };

  const saveToOfflineList = (item: Omit<SavedOfflineItem, 'savedAt'>) => {
    setDownloads((prev) => {
      const filtered = prev.filter((d) => d.id !== item.id);
      return [
        {
          ...item,
          savedAt: new Date().toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          }),
        },
        ...filtered,
      ];
    });
  };

  const removeDownloadItem = (id: string) => {
    setDownloads((prev) => prev.filter((d) => d.id !== id));
    showToast('Removed from Saved List');
  };

  const getFormattedClassSchedule = useCallback((lec: LiveClassItem | LectureItem) => {
    const raw = String(lec.published || lec.date || '').trim();
    let timeLabel = lec.scheduledTime || '';
    let dateLabel = lec.scheduledDate || '';

    if (raw) {
      if (!timeLabel) {
        const ampmMatch = raw.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)/i);
        if (ampmMatch) {
          timeLabel = `${String(Number(ampmMatch[1])).padStart(2, '0')}:${ampmMatch[2]} ${ampmMatch[3].toUpperCase()}`;
        } else {
          const t24 = raw.match(/(?:T|\s|^)(\d{1,2}):(\d{2})(?::(\d{2}))?/);
          if (t24) {
            const h24 = Number(t24[1]);
            const mm = t24[2];
            if (h24 >= 0 && h24 < 24) {
              const ap = h24 >= 12 ? 'PM' : 'AM';
              const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
              timeLabel = `${String(h12).padStart(2, '0')}:${mm} ${ap}`;
            }
          }
        }
      }
      if (!dateLabel) {
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const ymd = raw.match(/(\d{4})-(\d{2})-(\d{2})/);
        if (ymd) {
          const mo = Number(ymd[2]);
          const da = Number(ymd[3]);
          if (mo >= 1 && mo <= 12) {
            dateLabel = `${String(da).padStart(2, '0')} ${months[mo - 1]} ${ymd[1]}`;
          }
        } else {
          dateLabel = raw.split(' ')[0] || '';
        }
      }
    }

    return {
      timeLabel: timeLabel || '06:30 PM',
      dateLabel: dateLabel || 'Daily Schedule',
    };
  }, []);

  const handleOpenPdf = (params: {
    batchId: string;
    batchName: string;
    subjectName: string;
    chapterId: string;
    lectureId: string;
    title: string;
    rawPdfUrl?: string;
    pdfKey?: string;
  }) => {
    const pdfUrl = buildOpenPdfNewTabUrl(
      params.batchId,
      params.lectureId,
      params.chapterId,
      params.rawPdfUrl,
      params.pdfKey
    );
    saveToOfflineList({
      id: `pdf-${params.lectureId}`,
      title: params.title,
      batchTitle: params.batchName,
      subjectTitle: params.subjectName,
      type: 'pdf',
      url: pdfUrl,
      batchId: params.batchId,
      chapterId: params.chapterId,
      lectureId: params.lectureId,
    });
    setActivePdf({
      title: params.title,
      pdfUrl,
      pdfKey: params.pdfKey,
      batchName: params.batchName,
      subjectName: params.subjectName,
    });
  };

  const openBatch = async (batch: BatchItem) => {
    setActiveVideo(null);
    setView({ type: 'subjects', batch });
    setSubjectTab('subjects');
    setLoadingSubjects(true);
    setSubjects([]);
    setSubjectsAuthReason('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    try {
      const res = await fetchSubjects(batch.id);
      setSubjects(res.data);
      if (res.authRequired && res.data.length === 0) {
        setSubjectsAuthReason(
          res.emptyReason || `Sign in with your enrolled ${activeAppName} account to view subjects and lectures.`
        );
      }
    } catch (e: any) {
      showToast(e?.message || 'Failed to load subjects');
    } finally {
      setLoadingSubjects(false);
    }
  };

  const openSubject = async (batch: BatchItem, subject: SubjectItem) => {
    setActiveVideo(null);
    setView({ type: 'chapters', batch, subject });
    setLoadingChapters(true);
    setChapters([]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    try {
      const res = await fetchChapters(batch.id, subject.id);
      setChapters(res.data);
    } catch (e: any) {
      showToast(e?.message || 'Failed to load chapters');
    } finally {
      setLoadingChapters(false);
    }
  };

  const openChapter = async (
    batch: BatchItem,
    subject: SubjectItem,
    chapter: ChapterItem,
    isSubFolder = false
  ) => {
    setActiveVideo(null);
    if (!isSubFolder) {
      setFolderHistory([]);
    }
    setView({ type: 'lectures', batch, subject, chapter });
    setLectureTab('all');
    setLectureSearch('');
    setLoadingLectures(true);
    setLectures([]);
    setPdfs([]);
    setSubFolders([]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    try {
      const res = await fetchLecturesAndPdfs(batch.id, subject.id, chapter.id);
      setLectures(res.lectures);
      setPdfs(res.pdfs);
      setSubFolders(res.subFolders || []);
      if (res.lectures.length === 0 && res.pdfs.length > 0 && (res.subFolders || []).length === 0) {
        setLectureTab('pdfs');
      }
    } catch (e: any) {
      showToast(e?.message || 'Failed to load lectures');
    } finally {
      setLoadingLectures(false);
    }
  };

  const viewRef = useRef<ViewState>(view);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  useEffect(() => {
    if (!hasCustomToken) return;
    const syncCurrentView = async () => {
      const current = viewRef.current;
      try {
        if (current.type === 'subjects') {
          const res = await fetchSubjects(current.batch.id);
          if (res.data.length > 0) setSubjects(res.data);
        } else if (current.type === 'chapters') {
          const res = await fetchChapters(current.batch.id, current.subject.id);
          if (res.data.length > 0) setChapters(res.data);
        } else if (current.type === 'lectures') {
          const res = await fetchLecturesAndPdfs(
            current.batch.id,
            current.subject.id,
            current.chapter.id
          );
          if (
            res.lectures.length > 0 ||
            res.pdfs.length > 0 ||
            (res.subFolders && res.subFolders.length > 0)
          ) {
            setLectures(res.lectures);
            setPdfs(res.pdfs);
            setSubFolders(res.subFolders || []);
          }
        } else if (current.type === 'live' || current.type === 'study_dashboard') {
          loadLiveClasses('all', true);
        }
      } catch {
        // silent background sync
      }
    };

    const interval = window.setInterval(syncCurrentView, 30000);
    return () => window.clearInterval(interval);
  }, [hasCustomToken, loadLiveClasses]);

  const handlePlayLecture = async (
    batch: BatchItem,
    subjectName: string,
    chapterId: string,
    lec: LectureItem
  ) => {
    const effectiveBatchId = lec.resolvedBatchId || batch.id;
    const effectiveChapterId = lec.resolvedChapterId || lec.chapterId || chapterId;
    setLoadingVideoId(lec.id);

    const isSafeFallbackStream = (u?: string) =>
      Boolean(
        u &&
          (!/\.mpd(\?|$)/i.test(u) || u.includes('edge-cache-token')) &&
          (lec.recordingType !== '4' || u.startsWith('/api/disha/appx-hls'))
      );

    try {
      const details = await fetchVideoDetails(effectiveBatchId, lec, effectiveChapterId);
      const openPdfUrl = buildOpenPdfNewTabUrl(
        effectiveBatchId,
        lec.id,
        effectiveChapterId,
        lec.pdfUrl || details.pdfUrl,
        lec.pdfKey || details.pdfKey
      );
      const resolvedStreamUrl =
        details.streamUrl || (isSafeFallbackStream(lec.streamUrl) ? lec.streamUrl : '') || '';
      const resolvedEmbedUrl =
        details.embedUrl ||
        details.playerUrl ||
        (lec.embedUrl && !lec.embedUrl.includes('/api/disha-player') ? lec.embedUrl : '') ||
        '';
      const resolvedVideoId = details.videoId || lec.videoId || '';

      saveToOfflineList({
        id: `video-${lec.id}`,
        title: lec.title || details.title,
        batchTitle: batch.name,
        subjectTitle: subjectName,
        type: 'video',
        url: '',
        batchId: effectiveBatchId,
        chapterId: effectiveChapterId,
        lectureId: lec.id,
      });

      setActiveVideo({
        title: lec.title || details.title,
        batchId: effectiveBatchId,
        batchName: batch.name,
        subjectName,
        chapterId: effectiveChapterId,
        streamUrl: resolvedStreamUrl,
        embedUrl: resolvedEmbedUrl,
        qualities: details.qualities?.length
          ? details.qualities
          : (lec.qualities || []).filter((q) => isSafeFallbackStream(q.url)),
        hasPdf: Boolean(lec.hasPdf || details.hasPdf || lec.pdfUrl || details.pdfUrl),
        pdfHref: openPdfUrl,
        pdfKey: lec.pdfKey || details.pdfKey || '',
        lectureId: lec.id,
        videoId: resolvedVideoId,
        drmLicenseUrl: details.drmLicenseUrl || lec.drmLicenseUrl || '',
        drmLicenseToken: details.drmLicenseToken || lec.drmLicenseToken || '',
        drmCertificateUrl: details.drmCertificateUrl || lec.drmCertificateUrl || '',
        batchObj: batch,
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e: any) {
      const safeLecStream = isSafeFallbackStream(lec.streamUrl) ? lec.streamUrl : '';
      const fallbackEmbed =
        lec.embedUrl && !lec.embedUrl.includes('/api/disha-player') ? lec.embedUrl : '';
      if (safeLecStream || fallbackEmbed) {
        const openPdfUrl = buildOpenPdfNewTabUrl(
          effectiveBatchId,
          lec.id,
          effectiveChapterId,
          lec.pdfUrl,
          lec.pdfKey
        );
        saveToOfflineList({
          id: `video-${lec.id}`,
          title: lec.title,
          batchTitle: batch.name,
          subjectTitle: subjectName,
          type: 'video',
          url: '',
          batchId: effectiveBatchId,
          chapterId: effectiveChapterId,
          lectureId: lec.id,
        });
        setActiveVideo({
          title: lec.title,
          batchId: effectiveBatchId,
          batchName: batch.name,
          subjectName,
          chapterId: effectiveChapterId,
          streamUrl: safeLecStream || '',
          embedUrl: fallbackEmbed,
          qualities: (lec.qualities || []).filter((q) => isSafeFallbackStream(q.url)),
          hasPdf: Boolean(lec.hasPdf || lec.pdfUrl),
          pdfHref: openPdfUrl,
          pdfKey: lec.pdfKey || '',
          lectureId: lec.id,
          videoId: lec.videoId || '',
          drmLicenseUrl: lec.drmLicenseUrl || '',
          drmLicenseToken: lec.drmLicenseToken || '',
          drmCertificateUrl: lec.drmCertificateUrl || '',
          batchObj: batch,
        });
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        const rawErr = String(e?.message || '').trim();
        const friendlyFallback =
          'Ek baar apne us account se login karein jisse aapne ye course liya hai, ya phir apne us dost ko bolein ki woh apna ID aur password daal kar sign in kar le.';
        const isGenericStreamErr =
          !rawErr || /unable to load|failed to load|video stream|batch subscription/i.test(rawErr);
        showToast(isGenericStreamErr ? friendlyFallback : rawErr);
      }
    } finally {
      setLoadingVideoId(null);
    }
  };

  const handleBack = () => {
    if (activeVideo) {
      setActiveVideo(null);
      return;
    }
    if (view.type === 'lectures') {
      if (folderHistory.length > 0) {
        const prevFolder = folderHistory[folderHistory.length - 1];
        setFolderHistory((prev) => prev.slice(0, -1));
        openChapter(view.batch, view.subject, prevFolder, true);
        return;
      }
      openSubject(view.batch, view.subject);
    } else if (view.type === 'chapters') {
      openBatch(view.batch);
    } else if (view.type === 'subjects') {
      setView({ type: 'study_dashboard' });
    } else if (view.type !== 'study_dashboard') {
      setView({ type: 'study_dashboard' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      if (authMode === 'credentials') {
        await loginDishaDirect(phoneInput, passwordInput);
        setGuestMode(false);
        setHasCustomToken(true);
        setShowAuthModal(false);
        showToast(`Logged in to ${activeAppName}!`);
        loadBatches(false);
      } else {
        const cleanUid = userIdInput.trim();
        const cleanTok = tokenInput.trim();
        if (!cleanUid || cleanTok.length < 25) {
          setAuthError('Please enter a valid User ID and JWT Token');
          setAuthLoading(false);
          return;
        }
        const checkRes = await fetch('/api/public/disha-record', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(selectedApp?.id ? { 'x-app-id': selectedApp.id } : {}),
          },
          body: JSON.stringify({
            appId: selectedApp?.id || '',
            userId: cleanUid,
            token: cleanTok,
          }),
        });
        const checkJson = await checkRes.json().catch(() => null);
        if (!checkRes.ok || !checkJson?.success) {
          throw new Error(checkJson?.error || `Invalid ${activeAppName} User ID or JWT Token.`);
        }
        saveDishaCreds({
          userId: cleanUid,
          token: cleanTok,
          name: checkJson?.data?.name || '',
        });
        setGuestMode(false);
        setHasCustomToken(true);
        setShowAuthModal(false);
        showToast(`${activeAppName} account switched!`);
        loadBatches(false);
      }
    } catch (err: any) {
      setAuthError(err?.message || 'Login failed');
    } finally {
      setAuthLoading(false);
    }
  };

  const resetAppScopedState = useCallback(() => {
    setBatches([]);
    setSubjects([]);
    setChapters([]);
    setLectures([]);
    setPdfs([]);
    setSubFolders([]);
    setFolderHistory([]);
    setLiveNowList([]);
    setRecentLiveList([]);
    setActiveVideo(null);
    setActivePdf(null);
    setSearchQuery('');
    setLectureSearch('');
    setView({ type: 'study_dashboard' });
    setShowAuthModal(false);
    setAuthError(null);
    setTokenInput('');
    setUserIdInput('');
    setPhoneInput('');
    setPasswordInput('');
  }, []);

  const handleSelectApp = useCallback((app: SelectedApp) => {
    resetAppScopedState();
    saveSelectedApp(app);
    syncAppUrl(app);
    setSelectedApp(app);
    if (typeof document !== 'undefined') {
      document.title = `${app.name} — hrrydoc`;
    }
    try {
      const raw = localStorage.getItem(`gb_study_wishlist_ids_${app.id}`);
      setWishlistIds(raw ? JSON.parse(raw) : []);
    } catch {
      setWishlistIds([]);
    }
    setGuestMode(false);
    const credsExist = Boolean(getSavedDishaCreds(app.id));
    setHasCustomToken(credsExist);
    setAccessFilter('all');
    setShowLoginPrompt(false);
    setLoginPromptMsg(null);
  }, [resetAppScopedState]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = selectedApp ? `${selectedApp.name} — hrrydoc` : 'hrrydoc';
    }
  }, [selectedApp]);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    const appParam = getAppIdFromUrl();
    const openLogin = params.get('login') === '1';
    if (!appParam) return;

    const applyDeepLink = (app: SelectedApp) => {
      if (cancelled) return;
      handleSelectApp(app);
      if (openLogin && !getSavedDishaCreds(app.id)) {
        setLoginPromptMsg(`Sign in to ${app.name} to access your courses.`);
        setShowLoginPrompt(true);
      }
    };

    if (appParam === 'default' || appParam === 'disha-online-classes') {
      applyDeepLink({
        id: 'default',
        slug: 'disha-online-classes',
        name: 'Disha Online Classes',
        courseCount: 0,
        isActive: true,
        subtitle: 'Class 9th – 12th Board',
        isFeatured: true,
      });
      return;
    }

    if (appParam === 'eduteria' || appParam === 'edu-teria') {
      applyDeepLink({
        id: 'eduteria',
        slug: 'edu-teria',
        name: 'Edu Teria',
        courseCount: 0,
        isActive: true,
        subtitle: 'BPSC · UPSC · Bihar Exams',
        isFeatured: true,
      });
      return;
    }

    if (appParam === 'futurekul' || appParam === 'featurkul') {
      applyDeepLink({
        id: 'futurekul',
        slug: 'futurekul',
        name: 'Futurekul',
        courseCount: 0,
        isActive: true,
        subtitle: 'Railway · SSC · Science & Maths',
        isFeatured: true,
      });
      return;
    }

    const existing = getSelectedApp();
    if (existing && (existing.id === appParam || existing.slug === appParam) && existing.slug) {
      applyDeepLink(existing);
      return;
    }

    setDeepLinkLoading(true);
    fetch(`/api/apps?id=${encodeURIComponent(appParam)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.success && json?.item?.id) {
          applyDeepLink({
            id: json.item.id,
            slug: json.item.slug,
            name: json.item.name,
            courseCount: typeof json.item.courseCount === 'number' ? json.item.courseCount : 0,
            isActive: Boolean(json.item.isActive),
          });
        } else if (!cancelled) {
          syncAppUrl(null);
        }
      })
      .catch(() => {
        // leave current state unchanged if lookup fails
      })
      .finally(() => {
        if (!cancelled) setDeepLinkLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [handleSelectApp]);

  const handleChangeApp = useCallback(() => {
    clearSelectedApp();
    resetAppScopedState();
    setSelectedApp(null);
    setHasCustomToken(false);
    setShowLoginPrompt(false);
    setLoginPromptMsg(null);
    syncAppUrl(null);
  }, [resetAppScopedState]);

  const handleDishaLogout = () => {
    clearDishaCreds();
    setGuestMode(false);
    setHasCustomToken(false);
    resetAppScopedState();
    showToast(`Logged out from ${activeAppName} account`);
  };

  const isBatchUnlocked = (b: BatchItem): boolean =>
    Boolean(b.isUnlocked ?? b.isEnrolled ?? b.isFree ?? Number(b.price) === 0);

  const unlockedCount = batches.filter((b) => isBatchUnlocked(b)).length;
  const freeCount = batches.filter((b) => Boolean(b.isFree ?? Number(b.price) === 0)).length;
  const lockedCount = batches.length - unlockedCount;

  const matchesAccessFilter = (batch: BatchItem, filter: AccessFilter): boolean => {
    if (filter === 'all') return true;
    if (filter === 'unlocked') return isBatchUnlocked(batch);
    if (filter === 'locked') return !isBatchUnlocked(batch);
    if (filter === 'free') return Boolean(batch.isFree ?? Number(batch.price) === 0);
    return true;
  };

  const filteredBatches = batches.filter(
    (b) =>
      b.name.toLowerCase().includes(searchQuery.toLowerCase().trim()) &&
      matchesAccessFilter(b, accessFilter)
  );

  const displayedBatches = filteredBatches.slice(0, visibleBatchCount);
  const wishlistedBatches = batches.filter((b) => wishlistIds.includes(b.id));
  const homePreviewBatches = (
    wishlistedBatches.length > 0 ? wishlistedBatches : batches
  ).slice(0, 6);

  const filteredLectures = lectures.filter((l) =>
    l.title.toLowerCase().includes(lectureSearch.toLowerCase().trim())
  );
  const filteredPdfs = pdfs.filter((p) =>
    p.title.toLowerCase().includes(lectureSearch.toLowerCase().trim())
  );

  const savedCreds = getSavedDishaCreds();
  const studentName = savedCreds?.name || savedCreds?.mobile || 'Student';

  const renderTelegramPopup = () => (
    <div
      onClick={() => {
        if (subLockSeconds === 0) closeSubPopup();
      }}
      className={`hd-sub-wrap ${subClosing ? 'out' : ''}`}
    >
      <div onClick={(e) => e.stopPropagation()} className="hd-sub-card">
        <div className="hd-sub-grab" />
        <button
          type="button"
          disabled={subLockSeconds > 0}
          onClick={closeSubPopup}
          aria-label={subLockSeconds > 0 ? `Locked for ${subLockSeconds} seconds` : 'Close'}
          className={`hd-sub-x ${subLockSeconds > 0 ? 'locked' : 'unlocked'}`}
        >
          {subLockSeconds > 0 ? (
            <>
              <Lock className="w-3.5 h-3.5" />
              <span>{subLockSeconds}s</span>
            </>
          ) : (
            <X className="w-4 h-4" />
          )}
        </button>

        <div className="hd-sub-hero">
          <div className="hd-sub-pulse" />
          <div className="hd-sub-pulse p2" />
          <img src={LOGO_URL} alt="Appx Hrry" />
        </div>

        <h3>Join Appx Hrry Telegram</h3>
        <p>
          Get instant updates for all Live Classes, Recorded Lectures, Free Batches &amp; Board PDF Notes.
        </p>

        <a
          href={TELEGRAM_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => {
            if (subLockSeconds === 0) closeSubPopup();
          }}
          className="hd-sub-btn tg"
        >
          <div className="hd-sub-ic bell">
            <Send className="w-5 h-5" />
          </div>
          <div className="hd-sub-tx">
            <b>Join Official Telegram</b>
            <small>@hrbseb10thallcorse • 100% Free Classes &amp; Notes</small>
          </div>
          <ChevronRight className="w-5 h-5 hd-sub-go" />
        </a>

        {subLockSeconds > 0 && (
          <div className="hd-sub-bar">
            <i />
          </div>
        )}

        <button
          type="button"
          disabled={subLockSeconds > 0}
          onClick={closeSubPopup}
          className={`hd-sub-hint ${subLockSeconds > 0 ? 'locked' : ''}`}
        >
          {subLockSeconds > 0 ? (
            <>
              <Lock className="w-3 h-3" />
              <span>Close button locked for {subLockSeconds}s...</span>
            </>
          ) : (
            <>
              <span>Cut &amp; Continue</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </>
          )}
        </button>
      </div>
    </div>
  );

  if (showSplash) {
    return <SplashScreen onComplete={() => setShowSplash(false)} />;
  }

  if (!humanVerified) {
    return (
      <HumanVerificationGate
        logoUrl={LOGO_URL}
        onVerified={() => {
          setHumanVerified(true);
          if (!tgGateDone) {
            setSubLockSeconds(5);
            setSubClosing(false);
          }
        }}
      />
    );
  }

  if (!tgGateDone) {
    return (
      <div className="hd-splash !z-[90] !p-0">
        {renderTelegramPopup()}
      </div>
    );
  }

  if (deepLinkLoading && !selectedApp) {
    return (
      <div className="min-h-dvh w-full bg-[#07090e] flex items-center justify-center">
        <div className="inline-flex items-center gap-2.5 text-slate-200 font-semibold text-[14px]">
          <Loader2 className="w-5 h-5 animate-spin text-orange-400" />
          <span>Opening login screen...</span>
        </div>
      </div>
    );
  }

  if (!selectedApp) {
    return (
      <AppSelectorModal
        logoUrl={LOGO_URL}
        onSelectApp={handleSelectApp}
      />
    );
  }

  if (!hasCustomToken && selectedApp.id !== 'eduteria' && selectedApp.id !== 'futurekul') {
    return (
      <DishaLoginGateModal
        logoUrl={LOGO_URL}
        selectedApp={selectedApp}
        onChangeApp={handleChangeApp}
        onLoggedIn={() => {
          setGuestMode(false);
          setHasCustomToken(true);
          showToast(`Logged in to ${selectedApp.name}!`);
        }}
      />
    );
  }

  if (activePdf) {
    return (
      <PdfViewerView
        title={activePdf.title}
        pdfUrl={activePdf.pdfUrl}
        pdfKey={activePdf.pdfKey}
        batchName={activePdf.batchName}
        subjectName={activePdf.subjectName}
        onBack={() => setActivePdf(null)}
      />
    );
  }

  if (activeVideo) {
    const playlistSource: LectureItem[] =
      lectures.some((l) => l.id === activeVideo.lectureId)
        ? lectures
        : [...liveNowList, ...recentLiveList];

    return (
      <VideoPlayerView
        title={activeVideo.title}
        batchId={activeVideo.batchId}
        chapterId={activeVideo.chapterId}
        lectureId={activeVideo.lectureId}
        batchName={activeVideo.batchName}
        subjectName={activeVideo.subjectName}
        streamUrl={activeVideo.streamUrl}
        embedUrl={activeVideo.embedUrl}
        qualities={activeVideo.qualities}
        drmLicenseUrl={activeVideo.drmLicenseUrl}
        drmLicenseToken={activeVideo.drmLicenseToken}
        drmCertificateUrl={activeVideo.drmCertificateUrl}
        hasPdf={activeVideo.hasPdf}
        pdfHref={activeVideo.pdfHref}
        moreLectures={playlistSource.map((l) => ({
          id: l.id,
          title: l.title,
          thumbnail: l.thumbnail,
          duration: l.duration,
          published: l.published,
        }))}
        onSelectLecture={(targetId) => {
          const target = playlistSource.find((l) => l.id === targetId);
          if (target) {
            handlePlayLecture(
              activeVideo.batchObj,
              activeVideo.subjectName,
              target.chapterId || activeVideo.chapterId,
              target
            );
          }
        }}
        onBack={() => setActiveVideo(null)}
        onOpenPdf={() => {
          if (activeVideo.pdfHref) {
            setActivePdf({
              title: `${activeVideo.title} - Notes`,
              pdfUrl: activeVideo.pdfHref,
              pdfKey: activeVideo.pdfKey,
              batchName: activeVideo.batchName,
              subjectName: activeVideo.subjectName,
            });
          }
        }}
      />
    );
  }

  const renderBatchCard = (batch: BatchItem) => {
    const isSaved = wishlistIds.includes(batch.id);
    const enrolled = Boolean(batch.isEnrolled);
    const isFree = Boolean(batch.isFree ?? Number(batch.price) === 0);
    const unlocked = isBatchUnlocked(batch);
    const langBadge = getBatchLanguageBadge(batch.name);
    const endStr = formatReadableDate(batch.endDate, '30 May 2027');

    return (
      <article key={batch.id} className="hd-card">
        <div onClick={() => openBatch(batch)} className="hd-card-img">
          <img
            src={batch.thumbnail}
            alt={batch.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={(e) => {
              (e.target as HTMLImageElement).src = FALLBACK_IMAGE;
            }}
          />
          {enrolled ? (
            <span className="hd-chip hd-chip-enrolled">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Unlocked</span>
            </span>
          ) : isFree ? (
            <span className="hd-chip hd-chip-free">
              <Unlock className="w-3.5 h-3.5" />
              <span>Free</span>
            </span>
          ) : (
            <span className="hd-chip hd-chip-locked">
              <Lock className="w-3.5 h-3.5" />
              <span>Locked</span>
            </span>
          )}
          <button
            type="button"
            onClick={(e) => toggleWishlist(batch.id, e)}
            aria-label={isSaved ? 'Remove from My Batches' : 'Add to My Batches'}
            className={`hd-heart ${isSaved ? 'on' : ''}`}
          >
            <Heart className="w-4 h-4" />
          </button>
        </div>

        <h4 onClick={() => openBatch(batch)} className="hd-card-title">
          {batch.name}
        </h4>

        <div className="hd-card-foot">
          <div className="hd-card-valid">
            <Calendar className="w-3.5 h-3.5 shrink-0 text-slate-400" />
            <span>
              {endStr}
              {' · '}
              {langBadge}
            </span>
          </div>
          <button
            type="button"
            onClick={() => openBatch(batch)}
            className={unlocked ? 'hd-view' : 'hd-view hd-ghost'}
          >
            {unlocked ? 'Open' : 'Preview'}
          </button>
        </div>
      </article>
    );
  };

  const isTopTab =
    view.type === 'study_dashboard' ||
    view.type === 'home' ||
    view.type === 'testseries';

  const headerTitle =
    view.type === 'subjects'
      ? view.batch.name
      : view.type === 'chapters'
      ? view.subject.name
      : view.type === 'lectures'
      ? view.chapter.name
      : view.type === 'testseries'
      ? 'Tests'
      : activeAppName;

  const activeNavKey = view.type === 'testseries' ? 'tests' : 'home';

  return (
    <div className="hd-app">
      {/* Top Sticky Dark Obsidian App Bar */}
      <header className="hd-bar">
        {isTopTab ? (
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={handleChangeApp}
              aria-label="Back to All Apps"
              title="Back to All Apps"
              className="w-9 h-9 rounded-xl bg-white/[0.06] hover:bg-orange-500/15 border border-white/10 hover:border-orange-400/40 text-slate-200 hover:text-amber-300 flex items-center justify-center shrink-0 transition-colors cursor-pointer active:scale-95"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setView({ type: 'study_dashboard' })}
              className="flex items-center gap-2 min-w-0"
            >
              <img
                src={LOGO_URL}
                alt="Appx Hrry"
                className="w-8 h-8 rounded-lg object-cover border border-orange-400/45 shrink-0 hidden sm:block"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = 'none';
                }}
              />
              <span
                data-gb-brand="1"
                className="font-display text-[16px] font-extrabold text-white truncate tracking-wide"
              >
                {activeAppName}
              </span>
            </button>
          </div>
        ) : (
          <button type="button" onClick={handleBack} className="hd-bar-back">
            <ArrowLeft className="w-5 h-5 shrink-0 text-orange-400" />
            <span className="hd-bar-title">{headerTitle}</span>
          </button>
        )}

        <div className="hd-bar-right">
          <button
            type="button"
            onClick={() => {
              setSubLockSeconds(0);
              setSubClosing(false);
              setShowSubPopup(true);
            }}
            aria-label="Updates"
            className="hd-ibtn"
          >
            <Bell className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setAuthError(null);
              setShowAuthModal(true);
            }}
            aria-label="Account Settings"
            className="hd-avatar"
          >
            <img
              src={LOGO_URL}
              alt="Profile"
              onError={(e) => {
                (e.target as HTMLImageElement).src = FALLBACK_IMAGE;
              }}
            />
          </button>
        </div>
      </header>

      {/* =================================================================
          1. HOME — ALL COURSES DIRECTLY ON HOME (Clean White UI)
         ================================================================= */}
      {view.type === 'study_dashboard' && (
        <main className="hd-page !pt-3 space-y-3">

          {/* All Courses Search & Filters directly on Home */}
          <div className="hd-search !mb-0">
            <Search className="w-4 h-4 shrink-0" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setVisibleBatchCount(24);
              }}
              placeholder="Search courses..."
            />
            {searchQuery && (
              <button type="button" onClick={() => setSearchQuery('')} aria-label="Clear search">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="hd-tabs !mb-0">
            {(
              [
                { id: 'all', label: `All (${batches.length})` },
                { id: 'unlocked', label: `Unlocked (${unlockedCount})` },
                { id: 'locked', label: `Locked (${lockedCount})` },
                { id: 'free', label: `Free (${freeCount})` },
              ] as { id: AccessFilter; label: string }[]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setAccessFilter(t.id);
                  setVisibleBatchCount(24);
                }}
                className={accessFilter === t.id ? 'on' : ''}
              >
                {t.label}
              </button>
            ))}
          </div>

          {loadingBatches ? (
            <div className="hd-cards">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="hd-card space-y-3">
                  <div className="hd-skel aspect-video w-full" />
                  <div className="hd-skel h-4 w-4/5" />
                  <div className="hd-skel h-9 w-full" />
                </div>
              ))}
            </div>
          ) : filteredBatches.length === 0 ? (
            <div className="hd-empty">
              <p>No courses matched your filter.</p>
              <div className="flex items-center justify-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setAccessFilter('all');
                  }}
                  className="hd-btn hd-ghost"
                >
                  Show All Courses
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="hd-cards">
                {displayedBatches.map((b) => renderBatchCard(b))}
              </div>

              {visibleBatchCount < filteredBatches.length && (
                <div className="pt-2 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVisibleBatchCount((c) => c + 18)}
                    className="hd-btn w-full sm:w-auto sm:min-w-[220px]"
                  >
                    Load More Courses ({filteredBatches.length - visibleBatchCount} left)
                  </button>
                </div>
              )}
            </>
          )}

          <div className="hd-foot">
            <img src={LOGO_URL} alt="Appx Hrry" />
            <div>
              <b data-gb-brand="1">Appx Hrry</b>
              <span>All Study Apps · Watch &amp; Notes</span>
            </div>
          </div>
        </main>
      )}

      {/* =================================================================
          2. ALL BATCHES LIST
         ================================================================= */}
      {view.type === 'home' && (
        <main className="hd-page">
          <div className="hd-search">
            <Search className="w-4 h-4 shrink-0" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setVisibleBatchCount(25);
              }}
              placeholder="Search your batch..."
            />
            {searchQuery && (
              <button type="button" onClick={() => setSearchQuery('')} aria-label="Clear search">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="hd-tabs">
            {(
              [
                { id: 'all', label: `All (${batches.length})` },
                { id: 'unlocked', label: `Unlocked (${unlockedCount})` },
                { id: 'locked', label: `Locked (${lockedCount})` },
                { id: 'free', label: `Free (${freeCount})` },
              ] as { id: AccessFilter; label: string }[]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setAccessFilter(t.id);
                  setVisibleBatchCount(24);
                }}
                className={accessFilter === t.id ? 'on' : ''}
              >
                {t.label}
              </button>
            ))}
          </div>

          {loadingBatches ? (
            <div className="hd-cards">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="hd-card space-y-3">
                  <div className="hd-skel aspect-video w-full" />
                  <div className="hd-skel h-4 w-4/5" />
                  <div className="hd-skel h-9 w-full" />
                </div>
              ))}
            </div>
          ) : filteredBatches.length === 0 ? (
            <div className="hd-empty">
              <p>No batches matched your filter.</p>
              <div className="flex items-center justify-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setAccessFilter('all');
                  }}
                  className="hd-btn hd-ghost"
                >
                  Show All Batches
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="hd-cards">
                {displayedBatches.map((b) => renderBatchCard(b))}
              </div>

              {visibleBatchCount < filteredBatches.length && (
                <div className="mt-4 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVisibleBatchCount((c) => c + 15)}
                    className="hd-btn w-full"
                  >
                    Load More Batches
                  </button>
                </div>
              )}
            </>
          )}

          <div className="hd-foot">
            <img src={LOGO_URL} alt="Appx Hrry" />
            <div>
              <b data-gb-brand="1">Appx Hrry</b>
              <span>{activeAppName} · All Available Batches</span>
            </div>
          </div>
        </main>
      )}

      {/* =================================================================
          3. BATCH DETAIL (SUBJECTS / CHAPTERS / LECTURES)
         ================================================================= */}
      {(view.type === 'subjects' || view.type === 'chapters' || view.type === 'lectures') && (
        <main className="hd-page">
          {/* Batch Mode Tabs */}
          <div className="hd-tabs">
            <button
              type="button"
              className={subjectTab === 'subjects' ? 'on' : ''}
              onClick={() => {
                setSubjectTab('subjects');
                if (view.type !== 'subjects') openBatch(view.batch);
              }}
            >
              Subjects
            </button>
            <button
              type="button"
              className={subjectTab === 'live' ? 'on' : ''}
              onClick={() => {
                setSubjectTab('live');
                loadLiveClasses(view.batch.id, false);
              }}
            >
              Live
            </button>
            <button
              type="button"
              className={subjectTab === 'overview' ? 'on' : ''}
              onClick={() => setSubjectTab('overview')}
            >
              Overview
            </button>
          </div>

          {subjectTab === 'live' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-white">
                  Batch Live &amp; Schedule
                </h3>
                <button
                  type="button"
                  onClick={() => loadLiveClasses(view.batch.id, false)}
                  className="hd-view hd-ghost !py-1.5 !px-3 !text-xs"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refresh</span>
                </button>
              </div>

              {loadingLive ? (
                <div className="hd-skel-wrap">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="hd-skel h-20 w-full" />
                  ))}
                </div>
              ) : liveNowList.length + recentLiveList.length === 0 ? (
                <div className="hd-empty">
                  <p>No live classes found for this batch right now.</p>
                </div>
              ) : (
                <div className="hd-list">
                  {[...liveNowList, ...recentLiveList].map((lec, idx) => {
                    const { timeLabel, dateLabel } = getFormattedClassSchedule(lec);
                    return (
                      <div key={`batch-live-${lec.id}-${idx}`} className="hd-lec">
                        <div
                          onClick={() =>
                            handlePlayLecture(
                              view.batch,
                              lec.subjectName || 'Live Class',
                              lec.chapterId || '',
                              lec
                            )
                          }
                          className="hd-thumb"
                        >
                          <img
                            src={lec.thumbnail || view.batch.thumbnail || FALLBACK_IMAGE}
                            alt={lec.title}
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = FALLBACK_IMAGE;
                            }}
                          />
                          <div className="hd-thumb-play">
                            <Play className="w-4 h-4 fill-current ml-0.5" />
                          </div>
                          <em>{lec.isLive ? 'LIVE' : timeLabel}</em>
                        </div>
                        <div className="hd-lec-tx">
                          <h4
                            onClick={() =>
                              handlePlayLecture(
                                view.batch,
                                lec.subjectName || 'Live Class',
                                lec.chapterId || '',
                                lec
                              )
                            }
                          >
                            {lec.title}
                          </h4>
                          <div className="hd-row-meta">
                            <span>{dateLabel}</span>
                            <span>•</span>
                            <span>{timeLabel}</span>
                          </div>
                          <div className="hd-lec-act">
                            <button
                              type="button"
                              onClick={() =>
                                handlePlayLecture(
                                  view.batch,
                                  lec.subjectName || 'Live Class',
                                  lec.chapterId || '',
                                  lec
                                )
                              }
                              className="hd-view"
                            >
                              {lec.isLive ? 'Join Live' : 'Watch'}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : subjectTab === 'overview' ? (
            <div className="hd-list p-5 space-y-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                  Course Title
                </p>
                <p className="font-display text-base font-bold text-white mt-0.5">{view.batch.name}</p>
              </div>
              <div className="pt-2 border-t border-white/10">
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                  Validity &amp; Access
                </p>
                <p className="text-xs font-semibold text-slate-300 mt-1">
                  Starts {formatReadableDate(view.batch.startDate, '15 Apr 2026')} • Valid till{' '}
                  {formatReadableDate(view.batch.endDate, '30 May 2027')}
                </p>
                <p
                  className={`text-xs font-bold mt-1 ${
                    isBatchUnlocked(view.batch) ? 'text-emerald-400' : 'text-slate-400'
                  }`}
                >
                  {view.batch.isEnrolled
                    ? 'Enrolled · Unlocked for your account'
                    : Boolean(view.batch.isFree ?? Number(view.batch.price) === 0)
                    ? 'Free Course · Open Access'
                    : 'Locked · Sign in with an enrolled account to unlock'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  try {
                    navigator.clipboard?.writeText(window.location.href);
                  } catch {
                    // ignore
                  }
                  showToast('Batch link copied!');
                }}
                className="hd-btn w-full"
              >
                <Share2 className="w-4 h-4" />
                <span>Share Batch</span>
              </button>
            </div>
          ) : (
            <>
              {/* SUBJECTS LIST */}
              {view.type === 'subjects' && (
                loadingSubjects ? (
                  <div className="hd-skel-wrap">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <div key={n} className="hd-skel h-[78px] w-full" />
                    ))}
                  </div>
                ) : subjects.length === 0 ? (
                  <div className="hd-empty">
                    {!isBatchUnlocked(view.batch) || subjectsAuthReason ? (
                      <>
                        <Lock className="w-7 h-7 text-orange-400" />
                        <p>
                          {subjectsAuthReason ||
                            `This batch is locked. Sign in with an enrolled ${activeAppName} account to unlock all subjects, lectures, and notes.`}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setLoginPromptMsg(
                              subjectsAuthReason || `Sign in to unlock "${view.batch.name}".`
                            );
                            setShowLoginPrompt(true);
                          }}
                          className="hd-btn"
                        >
                          Sign In to Unlock
                        </button>
                      </>
                    ) : (
                      <p>No subjects found in this batch.</p>
                    )}
                  </div>
                ) : (
                  <div className="hd-list">
                    {subjects.map((sub) => (
                      <button
                        type="button"
                        key={sub.id}
                        onClick={() => openSubject(view.batch, sub)}
                        className="hd-row"
                      >
                        <div className="hd-row-ic">{renderSubjectIcon(sub.name)}</div>
                        <div className="hd-row-tx">
                          <div className="hd-row-title">{sub.name}</div>
                          <div className="hd-row-meta">
                            {(sub.videosCount || 0) > 0 || (sub.pdfsCount || 0) > 0 ? (
                              <>
                                {(sub.videosCount || 0) > 0 && <span>{sub.videosCount} Videos</span>}
                                {(sub.videosCount || 0) > 0 && (sub.pdfsCount || 0) > 0 && <span>•</span>}
                                {(sub.pdfsCount || 0) > 0 && <span>{sub.pdfsCount} Notes</span>}
                              </>
                            ) : (
                              <span>Tap to view chapters</span>
                            )}
                          </div>
                        </div>
                        <ChevronRight className="w-5 h-5 hd-row-go" />
                      </button>
                    ))}
                  </div>
                )
              )}

              {/* CHAPTERS LIST */}
              {view.type === 'chapters' && (
                loadingChapters ? (
                  <div className="hd-skel-wrap">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <div key={n} className="hd-skel h-[78px] w-full" />
                    ))}
                  </div>
                ) : chapters.length === 0 ? (
                  <div className="hd-empty">
                    <p>No chapters found in this subject.</p>
                  </div>
                ) : (
                  <div className="hd-list">
                    {chapters.map((ch) => (
                      <button
                        type="button"
                        key={ch.id}
                        onClick={() => openChapter(view.batch, view.subject, ch)}
                        className="hd-row"
                      >
                        <div className="hd-row-ic">
                          <FolderOpen className="w-6 h-6" />
                        </div>
                        <div className="hd-row-tx">
                          <div className="hd-row-title">{ch.name}</div>
                          <div className="hd-row-meta">
                            {(ch.videosCount || 0) > 0 || (ch.pdfsCount || 0) > 0 ? (
                              <>
                                {(ch.videosCount || 0) > 0 && <span>{ch.videosCount} Videos</span>}
                                {(ch.videosCount || 0) > 0 && (ch.pdfsCount || 0) > 0 && <span>•</span>}
                                {(ch.pdfsCount || 0) > 0 && <span>{ch.pdfsCount} Notes</span>}
                              </>
                            ) : (
                              <span>Tap to open</span>
                            )}
                          </div>
                        </div>
                        <ChevronRight className="w-5 h-5 hd-row-go" />
                      </button>
                    ))}
                  </div>
                )
              )}

              {/* LECTURES, SUBFOLDERS & PDFs */}
              {view.type === 'lectures' && (
                <>
                  <div className="hd-search">
                    <Search className="w-4 h-4 shrink-0" />
                    <input
                      type="text"
                      value={lectureSearch}
                      onChange={(e) => setLectureSearch(e.target.value)}
                      placeholder="Filter lectures or notes..."
                    />
                    {lectureSearch && (
                      <button
                        type="button"
                        onClick={() => setLectureSearch('')}
                        aria-label="Clear filter"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="mb-3">
                    <div className="hd-tabs !mb-0">
                      <button
                        type="button"
                        className={lectureTab === 'all' ? 'on' : ''}
                        onClick={() => setLectureTab('all')}
                      >
                        All ({lectures.length + pdfs.length})
                      </button>
                      <button
                        type="button"
                        className={lectureTab === 'lectures' ? 'on' : ''}
                        onClick={() => setLectureTab('lectures')}
                      >
                        Videos ({lectures.length})
                      </button>
                      <button
                        type="button"
                        className={lectureTab === 'pdfs' ? 'on' : ''}
                        onClick={() => setLectureTab('pdfs')}
                      >
                        Notes ({pdfs.length})
                      </button>
                    </div>
                  </div>

                  {loadingLectures ? (
                    <div className="hd-skel-wrap">
                      {[1, 2, 3, 4].map((n) => (
                        <div key={n} className="hd-skel h-24 w-full" />
                      ))}
                    </div>
                  ) : (
                    <>
                      {/* SubFolders */}
                      {subFolders.length > 0 && (
                        <div className="hd-list hd-gap">
                          {subFolders.map((sf) => (
                            <button
                              type="button"
                              key={sf.id}
                              onClick={() => {
                                setFolderHistory((prev) => [...prev, view.chapter]);
                                openChapter(
                                  view.batch,
                                  view.subject,
                                  {
                                    id: sf.id,
                                    name: sf.title,
                                    image: sf.thumbnail,
                                    parentId: view.chapter.id,
                                    videosCount: sf.videosCount || 0,
                                    pdfsCount: sf.pdfsCount || 0,
                                  },
                                  true
                                );
                              }}
                              className="hd-row"
                            >
                              <div className="hd-row-ic">
                                <FolderOpen className="w-6 h-6" />
                              </div>
                              <div className="hd-row-tx">
                                <div className="hd-row-title">{sf.title}</div>
                                <div className="hd-row-meta">
                                  {(sf.videosCount || 0) > 0 || (sf.pdfsCount || 0) > 0 ? (
                                    <>
                                      {(sf.videosCount || 0) > 0 && <span>{sf.videosCount} Videos</span>}
                                      {(sf.videosCount || 0) > 0 && (sf.pdfsCount || 0) > 0 && <span>•</span>}
                                      {(sf.pdfsCount || 0) > 0 && <span>{sf.pdfsCount} Notes</span>}
                                    </>
                                  ) : (
                                    <span>Tap to open</span>
                                  )}
                                </div>
                              </div>
                              <ChevronRight className="w-5 h-5 hd-row-go" />
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Lectures */}
                      {(lectureTab === 'all' || lectureTab === 'lectures') &&
                        filteredLectures.length > 0 && (
                          <div className="hd-list hd-gap">
                            {filteredLectures.map((lec) => {
                              const effectiveChapterId = lec.chapterId || view.chapter.id;
                              const effectiveBatchId = lec.resolvedBatchId || view.batch.id;
                              return (
                                <div key={lec.id} className="hd-lec">
                                  <div
                                    onClick={() =>
                                      handlePlayLecture(
                                        view.batch,
                                        view.subject.name,
                                        effectiveChapterId,
                                        lec
                                      )
                                    }
                                    className="hd-thumb"
                                  >
                                    <img
                                      src={lec.thumbnail || view.batch.thumbnail || LOGO_URL}
                                      alt={lec.title}
                                      loading="lazy"
                                      referrerPolicy="no-referrer"
                                      onError={(e) => {
                                        (e.target as HTMLImageElement).src =
                                          view.batch.thumbnail || FALLBACK_IMAGE;
                                      }}
                                    />
                                    <div className="hd-thumb-play">
                                      <Play className="w-4 h-4 fill-current ml-0.5" />
                                    </div>
                                    {lec.duration && <em>{lec.duration}</em>}
                                  </div>

                                  <div className="hd-lec-tx">
                                    <h4
                                      onClick={() =>
                                        handlePlayLecture(
                                          view.batch,
                                          view.subject.name,
                                          effectiveChapterId,
                                          lec
                                        )
                                      }
                                    >
                                      {lec.title}
                                    </h4>
                                    <div className="hd-row-meta">
                                      <span>{lec.published || '2026'}</span>
                                    </div>

                                    <div className="hd-lec-act">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handlePlayLecture(
                                            view.batch,
                                            view.subject.name,
                                            effectiveChapterId,
                                            lec
                                          )
                                        }
                                        className="hd-view"
                                      >
                                        <Play className="w-3.5 h-3.5 fill-current" />
                                        <span>Watch</span>
                                      </button>

                                      {(lec.hasPdf || lec.pdfUrl) && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleOpenPdf({
                                              batchId: effectiveBatchId,
                                              batchName: view.batch.name,
                                              subjectName: view.subject.name,
                                              chapterId: effectiveChapterId,
                                              lectureId: lec.id,
                                              title: `${lec.title} (Notes)`,
                                              rawPdfUrl: lec.pdfUrl,
                                              pdfKey: lec.pdfKey,
                                            })
                                          }
                                          className="hd-view hd-ghost"
                                        >
                                          <FileText className="w-3.5 h-3.5" />
                                          <span>Notes</span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                      {/* PDFs — View Notes Only (No Download Button) */}
                      {(lectureTab === 'all' || lectureTab === 'pdfs') &&
                        filteredPdfs.length > 0 && (
                          <div className="hd-list">
                            {filteredPdfs.map((pdf) => {
                              const effectiveChapterId = pdf.chapterId || view.chapter.id;
                              const effectiveBatchId = pdf.resolvedBatchId || view.batch.id;
                              return (
                                <div key={pdf.id} className="hd-dl">
                                  <div className="hd-row-ic">
                                    <FileText className="w-6 h-6" />
                                  </div>
                                  <div className="hd-row-tx">
                                    <div className="hd-row-title">{pdf.title}</div>
                                    <div className="hd-row-meta">Class Notes</div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleOpenPdf({
                                        batchId: effectiveBatchId,
                                        batchName: view.batch.name,
                                        subjectName: view.subject.name,
                                        chapterId: effectiveChapterId,
                                        lectureId: pdf.id,
                                        title: pdf.title,
                                        rawPdfUrl: pdf.pdfUrl,
                                        pdfKey: pdf.pdfKey,
                                      })
                                    }
                                    className="hd-view"
                                  >
                                    Notes
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}

                      {filteredLectures.length === 0 &&
                        filteredPdfs.length === 0 &&
                        subFolders.length === 0 && (
                          <div className="hd-empty">
                            <p>No lectures or notes available in this chapter.</p>
                          </div>
                        )}
                    </>
                  )}
                </>
              )}
            </>
          )}
        </main>
      )}

      {/* =================================================================
          4. LIVE CLASSES HUB
         ================================================================= */}
      {view.type === 'live' && (
        <main className="hd-page">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="hd-tabs !mb-0">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'live', label: `Live (${liveNowList.length})` },
                  { id: 'recent', label: `Recorded (${recentLiveList.length})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setLiveSectionFilter(t.id)}
                  className={liveSectionFilter === t.id ? 'on' : ''}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mb-3 flex justify-end">
            <button
              type="button"
              onClick={() => loadLiveClasses('all', false)}
              className="hd-view hd-ghost !py-1.5 !px-3 !text-xs"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh Schedule</span>
            </button>
          </div>

          {loadingLive ? (
            <div className="hd-skel-wrap">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="hd-skel h-24 w-full" />
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {(liveSectionFilter === 'all' || liveSectionFilter === 'live') &&
                liveNowList.length > 0 && (
                  <>
                    <div className="hd-sec !mt-2">
                      <h3>Live Right Now ({liveNowList.length})</h3>
                    </div>
                    <div className="hd-list">
                      {liveNowList.map((lec, idx) => {
                        const batchObj: BatchItem = {
                          id: lec.batchId,
                          name: lec.batchName,
                          thumbnail: lec.thumbnail || FALLBACK_IMAGE,
                        };
                        const { timeLabel } = getFormattedClassSchedule(lec);
                        return (
                          <div key={`live-${lec.id}-${idx}`} className="hd-lec">
                            <div
                              onClick={() =>
                                handlePlayLecture(
                                  batchObj,
                                  lec.subjectName || 'Live Classroom',
                                  lec.chapterId || '',
                                  lec
                                )
                              }
                              className="hd-thumb"
                            >
                              <img
                                src={lec.thumbnail || FALLBACK_IMAGE}
                                alt={lec.title}
                                onError={(e) => {
                                  (e.target as HTMLImageElement).src = FALLBACK_IMAGE;
                                }}
                              />
                              <div className="hd-thumb-play">
                                <Play className="w-4 h-4 fill-current ml-0.5" />
                              </div>
                              <em>LIVE</em>
                            </div>
                            <div className="hd-lec-tx">
                              <h4>{lec.title}</h4>
                              <div className="hd-row-meta">
                                <span>{lec.batchName}</span>
                                <span>•</span>
                                <span>{timeLabel}</span>
                              </div>
                              <div className="hd-lec-act">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handlePlayLecture(
                                      batchObj,
                                      lec.subjectName || 'Live Classroom',
                                      lec.chapterId || '',
                                      lec
                                    )
                                  }
                                  className="hd-view !bg-rose-600"
                                >
                                  Join Live
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}

              {(liveSectionFilter === 'all' || liveSectionFilter === 'recent') &&
                recentLiveList.length > 0 && (
                  <>
                    <div className="hd-sec !mt-2">
                      <h3>Completed Live Classes ({recentLiveList.length})</h3>
                    </div>
                    <div className="hd-list">
                      {recentLiveList.map((lec, idx) => {
                        const batchObj: BatchItem = {
                          id: lec.batchId,
                          name: lec.batchName,
                          thumbnail: lec.thumbnail || FALLBACK_IMAGE,
                        };
                        const { timeLabel, dateLabel } = getFormattedClassSchedule(lec);
                        return (
                          <div key={`rec-${lec.id}-${idx}`} className="hd-lec">
                            <div
                              onClick={() =>
                                handlePlayLecture(
                                  batchObj,
                                  lec.subjectName || 'Live Classroom',
                                  lec.chapterId || '',
                                  lec
                                )
                              }
                              className="hd-thumb"
                            >
                              <img
                                src={lec.thumbnail || FALLBACK_IMAGE}
                                alt={lec.title}
                                onError={(e) => {
                                  (e.target as HTMLImageElement).src = FALLBACK_IMAGE;
                                }}
                              />
                              <div className="hd-thumb-play">
                                <Play className="w-4 h-4 fill-current ml-0.5" />
                              </div>
                              <em>{timeLabel}</em>
                            </div>
                            <div className="hd-lec-tx">
                              <h4>{lec.title}</h4>
                              <div className="hd-row-meta">
                                <span>{lec.batchName}</span>
                                <span>•</span>
                                <span>{dateLabel}</span>
                              </div>
                              <div className="hd-lec-act">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handlePlayLecture(
                                      batchObj,
                                      lec.subjectName || 'Live Classroom',
                                      lec.chapterId || '',
                                      lec
                                    )
                                  }
                                  className="hd-view"
                                >
                                  Watch
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
            </div>
          )}
        </main>
      )}

      {/* =================================================================
          5. MY BATCHES / ENROLLED
         ================================================================= */}
      {view.type === 'wishlist' && (
        <main className="hd-page">
          {wishlistedBatches.length === 0 ? (
            <div className="hd-empty">
              <BookMarked className="w-8 h-8 text-orange-400" />
              <p>You haven&apos;t added any batches yet. Tap the heart on any batch card to save it here.</p>
              <button type="button" onClick={() => setView({ type: 'home' })} className="hd-btn">
                Explore Batches
              </button>
            </div>
          ) : (
            <div className="hd-cards">
              {wishlistedBatches.map((b) => renderBatchCard(b))}
            </div>
          )}
        </main>
      )}

      {/* =================================================================
          6. DOWNLOADS & RECENT HISTORY
         ================================================================= */}
      {view.type === 'download' && (
        <main className="hd-page space-y-4">

          {/* Offline Saved PDFs (IndexedDB) */}
          {offlineItems.length > 0 && (
            <div>
              <div className="hd-sec !mt-0">
                <h3>Offline Library ({offlineItems.length})</h3>
              </div>
              <div className="hd-list">
                {offlineItems.map((off) => (
                  <div key={off.id} className="hd-dl">
                    <div className="hd-row-ic">
                      <FileText className="w-6 h-6" />
                    </div>
                    <div className="hd-row-tx">
                      <div className="hd-row-title">{off.title}</div>
                      <div className="hd-row-meta">
                        <span>{(off.size / 1024).toFixed(0)} KB</span>
                        {off.batchName && (
                          <>
                            <span>•</span>
                            <span>{off.batchName}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const url = URL.createObjectURL(off.blob);
                        setActivePdf({
                          title: off.title,
                          pdfUrl: url,
                          batchName: off.batchName,
                          subjectName: off.subjectName,
                        });
                      }}
                      className="hd-view"
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteOfflineDownload(off.id);
                        loadOfflineList();
                        showToast('Deleted from offline storage');
                      }}
                      aria-label="Delete offline item"
                      className="hd-del"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recent Study Activity */}
          <div>
            <div className="hd-sec !mt-0">
              <h3>Recent History ({downloads.length})</h3>
              {downloads.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setDownloads([]);
                    showToast('History cleared');
                  }}
                >
                  Clear All
                </button>
              )}
            </div>

            {downloads.length === 0 ? (
              <div className="hd-empty">
                <HistoryIcon className="w-8 h-8 text-orange-400" />
                <p>No watched videos or opened PDFs yet.</p>
                <button type="button" onClick={() => setView({ type: 'home' })} className="hd-btn">
                  Start Learning
                </button>
              </div>
            ) : (
              <div className="hd-list">
                {downloads.map((item) => (
                  <div key={item.id} className="hd-dl">
                    <div className="hd-row-ic">
                      {item.type === 'pdf' ? (
                        <FileText className="w-6 h-6" />
                      ) : (
                        <Play className="w-6 h-6 fill-current ml-0.5" />
                      )}
                    </div>

                    <div className="hd-row-tx">
                      <div className="hd-row-title">{item.title}</div>
                      <div className="hd-row-meta">
                        <span>{item.type === 'pdf' ? 'Notes' : 'Video'}</span>
                        <span>•</span>
                        <span>{item.savedAt}</span>
                      </div>
                    </div>

                    {item.type === 'video' && item.batchId && item.lectureId ? (
                      <button
                        type="button"
                        onClick={() => {
                          const foundBatch = batches.find((b) => b.id === item.batchId) || {
                            id: item.batchId!,
                            name: item.batchTitle,
                            thumbnail: LOGO_URL,
                          };
                          handlePlayLecture(
                            foundBatch,
                            item.subjectTitle || 'Study Material',
                            item.chapterId || '',
                            {
                              id: item.lectureId!,
                              title: item.title,
                              thumbnail: foundBatch.thumbnail,
                              duration: '',
                              published: item.savedAt,
                              streamUrl: '',
                              embedUrl: '',
                              playerUrl: '',
                              qualities: [],
                              hasPdf: false,
                              chapterId: item.chapterId || '',
                            }
                          );
                        }}
                        className="hd-view"
                      >
                        Watch
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setActivePdf({
                            title: item.title,
                            pdfUrl: item.url,
                            batchName: item.batchTitle,
                            subjectName: item.subjectTitle,
                          })
                        }
                        className="hd-view"
                      >
                        Open
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => removeDownloadItem(item.id)}
                      aria-label="Delete history item"
                      className="hd-del"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </main>
      )}

      {/* =================================================================
          8. UNIVERSAL TEST SERIES & CBT QUIZ RUNNER
         ================================================================= */}
      {view.type === 'testseries' && (
        <TestSeriesSection
          appId={selectedApp.id}
          appName={activeAppName}
          onOpenPdf={(title, url) =>
            setActivePdf({
              title,
              pdfUrl: url,
              pdfKey: '',
              batchName: activeAppName,
              subjectName: 'Test Series',
            })
          }
          onNotify={showToast}
        />
      )}

      {/* =================================================================
          NATIVE ANDROID 2-TAB BOTTOM DOCK (HOME | TESTS)
         ================================================================= */}
      <nav className="ah-bottom-dock" aria-label="Primary Navigation">
        <button
          type="button"
          onClick={() => setView({ type: 'study_dashboard' })}
          className={`ah-dock-btn ${activeNavKey === 'home' ? 'active' : ''}`}
        >
          <Home className="w-5 h-5" strokeWidth={1.8} />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => setView({ type: 'testseries' })}
          className={`ah-dock-btn ${activeNavKey === 'tests' ? 'active' : ''}`}
        >
          <ClipboardList className="w-5 h-5" strokeWidth={1.8} />
          <span>Tests</span>
        </button>
      </nav>

      {/* =================================================================
          ACCOUNT & SETTINGS SHEET MODAL
         ================================================================= */}
      {showAuthModal && (
        <div
          onClick={() => setShowAuthModal(false)}
          className="hd-overlay hd-sheetwrap"
        >
          <div onClick={(e) => e.stopPropagation()} className="hd-sheet">
            <button
              type="button"
              onClick={() => setShowAuthModal(false)}
              aria-label="Close"
              className="hd-x"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="hd-sheet-head">
              <img src={LOGO_URL} alt="Appx Hrry" />
              <h3 data-gb-brand="1">
                APPX <span className="text-orange-400">HRRY</span>
              </h3>
              <p>Manage your {activeAppName} account, quick links &amp; session</p>
            </div>

            <div className="hd-ok mb-3">
              <b>Active {activeAppName} Session</b>
              <code>
                {savedCreds?.name || savedCreds?.mobile || `User ID: ${savedCreds?.userId || 'Connected'}`}
              </code>
            </div>

            <div className="hd-tabs hd-tabs2">
              <button
                type="button"
                className={authMode === 'credentials' ? 'on' : ''}
                onClick={() => {
                  setAuthMode('credentials');
                  setAuthError(null);
                }}
              >
                Mobile Login
              </button>
              <button
                type="button"
                className={authMode === 'token' ? 'on' : ''}
                onClick={() => {
                  setAuthMode('token');
                  setAuthError(null);
                }}
              >
                User ID &amp; Token
              </button>
            </div>

            {authError && <p className="hd-err mb-2">{authError}</p>}

            <form onSubmit={handleLoginSubmit} className="hd-sheet-body">
              {authMode === 'credentials' ? (
                <>
                  <label>Mobile Number or Email</label>
                  <input
                    type="text"
                    required
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="Enter 10-digit mobile or email"
                  />
                  <label>Password</label>
                  <input
                    type="password"
                    required
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder={`Enter ${activeAppName} password`}
                  />
                </>
              ) : (
                <>
                  <label>{activeAppName} User ID</label>
                  <input
                    type="text"
                    required
                    value={userIdInput}
                    onChange={(e) => setUserIdInput(e.target.value)}
                    placeholder="e.g. 915240"
                  />
                  <label>JWT Token</label>
                  <textarea
                    rows={3}
                    required
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder={`Paste ${activeAppName} JWT Token...`}
                    className="font-mono"
                  />
                </>
              )}

              <button type="submit" disabled={authLoading} className="hd-btn">
                {authLoading ? 'Syncing...' : `Switch / Sync ${activeAppName} Account`}
              </button>

              <button
                type="button"
                onClick={handleChangeApp}
                className="hd-btn hd-ghost !mt-1 w-full"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Change App ({activeAppName})</span>
              </button>

              <button
                type="button"
                onClick={handleDishaLogout}
                className="hd-btn hd-danger !mt-1"
              >
                <LogOut className="w-4 h-4" />
                <span>Logout</span>
              </button>
            </form>

            <div className="hd-social">
              <a href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer">
                <Send className="w-4 h-4" />
                <span>Telegram</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  setShowAuthModal(false);
                  handleChangeApp();
                }}
              >
                <ArrowLeft className="w-4 h-4" />
                <span>All Apps</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dismissible Login Prompt Modal */}
      {showLoginPrompt && selectedApp && (
        <DishaLoginGateModal
          logoUrl={LOGO_URL}
          selectedApp={selectedApp}
          allowDismiss
          promptMessage={loginPromptMsg}
          onDismiss={() => {
            setShowLoginPrompt(false);
            setLoginPromptMsg(null);
          }}
          onChangeApp={handleChangeApp}
          onLoggedIn={() => {
            setGuestMode(false);
            setHasCustomToken(true);
            setShowLoginPrompt(false);
            setLoginPromptMsg(null);
            showToast(`Unlocked your ${selectedApp.name} account!`);
            loadBatches(false);
          }}
        />
      )}

      {/* =================================================================
          SUBSCRIBE / TELEGRAM BOTTOM SHEET POPUP (.hd-sub-wrap)
         ================================================================= */}
      {showSubPopup && renderTelegramPopup()}

      {/* Loading Video Stream Busy Pill */}
      {loadingVideoId && (
        <div className="hd-overlay">
          <div className="hd-busy">
            <Loader2 className="w-5 h-5 hd-spin" />
            <span>Opening Lecture...</span>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && <div className="hd-toast">{toast}</div>}
    </div>
  );
}

export default App;
