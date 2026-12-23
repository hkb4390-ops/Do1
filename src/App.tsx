import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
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
  Download,
  ExternalLink,
  FileText,
  FlaskConical,
  FolderOpen,
  GraduationCap,
  Heart,
  History as HistoryIcon,
  Home,
  Languages,
  Leaf,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  Play,
  Radio,
  RefreshCw,
  Search,
  Send,
  Share2,
  Trash2,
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
  buildOpenPdfNewTabUrl,
  buildDownloadVideoUrl,
  startLectureDownloadJob,
  getLectureDownloadStatus,
  cancelLectureDownloadJob,
  triggerPreparedFileDownload,
  saveVideoFileToDeviceGallery,
  canUseNativeGalleryShare,
  GB_IMMUTABLE_BRAND,
} from './lib/dishaApi';
import {
  OfflineItem,
  deleteOfflineDownload,
  getOfflineDownloads,
} from './lib/storage';
import { VideoPlayerView, PdfViewerView } from './components/VideoModalAndPdfViewer';
import { DishaLoginGateModal } from './components/DishaLoginGateModal';
import { HumanVerificationGate } from './components/HumanVerificationGate';
import { SplashScreen } from './components/SplashScreen';

const LOGO_URL = '/assets/aistudio/hrry-logo_20a2e5c1.png';
const FALLBACK_IMAGE = '/assets/aistudio/hrry-logo_20a2e5c1.png';
const TELEGRAM_URL = 'https://t.me/hrbseb10thallcorse';

type ViewState =
  | { type: 'study_dashboard' }
  | { type: 'home' }
  | { type: 'live' }
  | { type: 'wishlist' }
  | { type: 'download' }
  | { type: 'contact' }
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

interface ActiveDownloadTask {
  lectureId: string;
  jobId?: string;
  title: string;
  batchTitle: string;
  subjectTitle: string;
  quality: string;
  status: 'preparing' | 'downloading' | 'converting' | 'ready' | 'failed';
  progress: number;
  message: string;
  downloadUrl?: string;
  filename?: string;
  fileSize?: number;
}

type CategoryFilter = 'all' | '12th' | '11th' | 'crash' | 'foundation';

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
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [loadingBatches, setLoadingBatches] = useState(true);
  const [visibleBatchCount, setVisibleBatchCount] = useState(15);

  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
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

  const [wishlistIds, setWishlistIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('gb_study_wishlist_ids_v2');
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
  const [downloadQuality, setDownloadQuality] = useState<'360p' | '480p' | '720p'>('480p');
  const [activeDownloadTasks, setActiveDownloadTasks] = useState<Record<string, ActiveDownloadTask>>({});
  const downloadPollTimersRef = useRef<Record<string, number>>({});
  const [savingGalleryId, setSavingGalleryId] = useState<string | null>(null);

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
  const [upcomingLiveList, setUpcomingLiveList] = useState<LiveClassItem[]>([]);
  const [recentLiveList, setRecentLiveList] = useState<LiveClassItem[]>([]);
  const [loadingLive, setLoadingLive] = useState(false);
  const [liveSectionFilter, setLiveSectionFilter] = useState<'all' | 'live' | 'upcoming' | 'recent'>('all');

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
      setUpcomingLiveList(res.upcoming);
      setRecentLiveList(res.recentLive);
    } catch {
      // silent
    } finally {
      if (!silent) setLoadingLive(false);
    }
  }, []);

  useEffect(() => {
    const onLoginRequired = () => {
      setHasCustomToken(false);
      setActiveVideo(null);
      setActivePdf(null);
      showToast('Please sign in with your Disha account.');
    };
    window.addEventListener('gb:login-required', onLoginRequired);
    return () => window.removeEventListener('gb:login-required', onLoginRequired);
  }, [showToast]);

  useEffect(() => {
    if (!hasCustomToken) {
      setLoadingBatches(false);
      return;
    }
    loadBatches(false);
    loadLiveClasses('all', true);
    const interval = window.setInterval(() => {
      loadBatches(true);
    }, 45000);
    return () => window.clearInterval(interval);
  }, [hasCustomToken, loadBatches, loadLiveClasses]);

  useEffect(() => {
    try {
      localStorage.setItem('gb_study_wishlist_ids_v2', JSON.stringify(wishlistIds));
    } catch {
      // ignore
    }
  }, [wishlistIds]);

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

  useEffect(() => {
    return () => {
      for (const timer of Object.values(downloadPollTimersRef.current)) {
        window.clearInterval(timer);
      }
      downloadPollTimersRef.current = {};
    };
  }, []);

  const stopDownloadPolling = useCallback((lectureId: string) => {
    const existingTimer = downloadPollTimersRef.current[lectureId];
    if (existingTimer) {
      window.clearInterval(existingTimer);
      delete downloadPollTimersRef.current[lectureId];
    }
  }, []);

  const handleCancelDownloadTask = useCallback(
    async (lectureId: string) => {
      stopDownloadPolling(lectureId);
      const task = activeDownloadTasks[lectureId];
      if (task?.jobId) {
        await cancelLectureDownloadJob(task.jobId);
      }
      setActiveDownloadTasks((prev) => {
        const next = { ...prev };
        delete next[lectureId];
        return next;
      });
      showToast('Download cancelled');
    },
    [activeDownloadTasks, stopDownloadPolling, showToast]
  );

  const handleSaveTaskToGallery = useCallback(
    async (lectureId: string, downloadUrl: string, filename: string, title: string) => {
      setSavingGalleryId(lectureId);
      try {
        const mode = await saveVideoFileToDeviceGallery(downloadUrl, filename, title);
        if (mode === 'shared') {
          showToast('Tap "Save Video" in the share sheet to save to Gallery.');
        } else {
          showToast('MP4 saved to Downloads & Phone Gallery.');
        }
      } finally {
        setSavingGalleryId(null);
      }
    },
    [showToast]
  );

  const handleDownloadLecture = async (
    batchId: string,
    batchName: string,
    subjectName: string,
    chapterId: string,
    lec: {
      id: string;
      title: string;
      chapterId?: string;
      resolvedBatchId?: string;
      streamUrl?: string;
      videoId?: string;
    },
    preferredQuality?: string
  ) => {
    const effectiveBatchId = lec.resolvedBatchId || batchId;
    const effectiveChapterId = lec.chapterId || chapterId || '';
    const chosenQuality = (preferredQuality || downloadQuality || '480p').trim();
    const existingTask = activeDownloadTasks[lec.id];

    if (
      existingTask &&
      (existingTask.status === 'preparing' ||
        existingTask.status === 'downloading' ||
        existingTask.status === 'converting')
    ) {
      showToast(`Downloading ${lec.title} (${existingTask.progress}%)`);
      return;
    }

    if (existingTask?.status === 'ready' && existingTask.downloadUrl) {
      triggerPreparedFileDownload(existingTask.downloadUrl, existingTask.filename || lec.title);
      showToast('Saving MP4 to Downloads & Phone Gallery...');
      return;
    }

    stopDownloadPolling(lec.id);
    setActiveDownloadTasks((prev) => ({
      ...prev,
      [lec.id]: {
        lectureId: lec.id,
        title: lec.title,
        batchTitle: batchName,
        subjectTitle: subjectName,
        quality: chosenQuality,
        status: 'preparing',
        progress: 4,
        message: `Preparing ${chosenQuality} MP4...`,
      },
    }));

    try {
      const started = await startLectureDownloadJob({
        batchId: effectiveBatchId,
        lectureId: lec.id,
        chapterId: effectiveChapterId,
        title: lec.title,
        quality: chosenQuality,
        streamUrl: lec.streamUrl,
        videoId: lec.videoId,
      });

      setActiveDownloadTasks((prev) => ({
        ...prev,
        [lec.id]: {
          lectureId: lec.id,
          jobId: started.jobId,
          title: lec.title,
          batchTitle: batchName,
          subjectTitle: subjectName,
          quality: chosenQuality,
          status: started.status === 'cancelled' ? 'failed' : started.status,
          progress: started.progress,
          message: started.message,
          filename: started.filename,
        },
      }));

      const pollOnce = async () => {
        try {
          const st = await getLectureDownloadStatus(started.jobId);
          if (st.status === 'ready' && st.downloadUrl) {
            stopDownloadPolling(lec.id);
            setActiveDownloadTasks((prev) => ({
              ...prev,
              [lec.id]: {
                lectureId: lec.id,
                jobId: started.jobId,
                title: lec.title,
                batchTitle: batchName,
                subjectTitle: subjectName,
                quality: chosenQuality,
                status: 'ready',
                progress: 100,
                message: 'Saved to Downloads (.mp4)',
                downloadUrl: st.downloadUrl,
                filename: st.filename,
                fileSize: st.fileSize,
              },
            }));

            triggerPreparedFileDownload(st.downloadUrl, st.filename || lec.title);
            saveToOfflineList({
              id: `video-${lec.id}`,
              title: lec.title,
              batchTitle: batchName,
              subjectTitle: subjectName,
              type: 'video',
              url: buildDownloadVideoUrl({
                batchId: effectiveBatchId,
                lectureId: lec.id,
                chapterId: effectiveChapterId,
                title: lec.title,
                streamUrl: lec.streamUrl,
                videoId: lec.videoId,
              }),
              batchId: effectiveBatchId,
              chapterId: effectiveChapterId,
              lectureId: lec.id,
            });
            showToast('MP4 ready! Saved to Downloads & Gallery.');
          } else if (st.status === 'failed' || st.status === 'cancelled') {
            stopDownloadPolling(lec.id);
            setActiveDownloadTasks((prev) => ({
              ...prev,
              [lec.id]: {
                lectureId: lec.id,
                jobId: started.jobId,
                title: lec.title,
                batchTitle: batchName,
                subjectTitle: subjectName,
                quality: chosenQuality,
                status: 'failed',
                progress: 0,
                message: st.error || st.message || 'Download failed',
              },
            }));
            showToast(st.error || 'Could not download this lecture.');
          } else {
            const safeStatus: ActiveDownloadTask['status'] =
              st.status === 'preparing' ||
              st.status === 'downloading' ||
              st.status === 'converting' ||
              st.status === 'ready'
                ? st.status
                : 'failed';
            setActiveDownloadTasks((prev) => ({
              ...prev,
              [lec.id]: {
                lectureId: lec.id,
                jobId: started.jobId,
                title: lec.title,
                batchTitle: batchName,
                subjectTitle: subjectName,
                quality: chosenQuality,
                status: safeStatus,
                progress: st.progress,
                message: st.message || `Downloading (${st.progress}%)...`,
                filename: st.filename,
              },
            }));
          }
        } catch (pollErr: any) {
          stopDownloadPolling(lec.id);
          setActiveDownloadTasks((prev) => ({
            ...prev,
            [lec.id]: {
              lectureId: lec.id,
              jobId: started.jobId,
              title: lec.title,
              batchTitle: batchName,
              subjectTitle: subjectName,
              quality: chosenQuality,
              status: 'failed',
              progress: 0,
              message: pollErr?.message || 'Download connection lost',
            },
          }));
        }
      };

      const timer = window.setInterval(pollOnce, 1000);
      downloadPollTimersRef.current[lec.id] = timer;
      void pollOnce();
    } catch (err: any) {
      stopDownloadPolling(lec.id);
      setActiveDownloadTasks((prev) => ({
        ...prev,
        [lec.id]: {
          lectureId: lec.id,
          title: lec.title,
          batchTitle: batchName,
          subjectTitle: subjectName,
          quality: chosenQuality,
          status: 'failed',
          progress: 0,
          message: err?.message || 'Download unavailable',
        },
      }));
      showToast(err?.message || 'Download failed');
    }
  };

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
    window.scrollTo({ top: 0, behavior: 'smooth' });
    try {
      const res = await fetchSubjects(batch.id);
      setSubjects(res.data);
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
      const resolvedEmbedUrl = resolvedStreamUrl
        ? details.embedUrl || ''
        : details.embedUrl ||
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
        url: buildDownloadVideoUrl({
          batchId: effectiveBatchId,
          lectureId: lec.id,
          chapterId: effectiveChapterId,
          title: lec.title || details.title,
          streamUrl: resolvedStreamUrl,
          videoId: resolvedVideoId,
        }),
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
          url: buildDownloadVideoUrl({
            batchId: effectiveBatchId,
            lectureId: lec.id,
            chapterId: effectiveChapterId,
            title: lec.title,
            streamUrl: safeLecStream,
            videoId: lec.videoId,
          }),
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
        showToast(e?.message || 'Failed to load video details');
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
      setView({ type: 'home' });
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
        setHasCustomToken(true);
        setShowAuthModal(false);
        showToast('Logged in to Disha Classes!');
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
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: cleanUid, token: cleanTok }),
        });
        const checkJson = await checkRes.json().catch(() => null);
        if (!checkRes.ok || !checkJson?.success) {
          throw new Error(checkJson?.error || 'Invalid Disha User ID or JWT Token.');
        }
        saveDishaCreds({
          userId: cleanUid,
          token: cleanTok,
          name: checkJson?.data?.name || '',
        });
        setHasCustomToken(true);
        setShowAuthModal(false);
        showToast('Disha account switched!');
        loadBatches(false);
      }
    } catch (err: any) {
      setAuthError(err?.message || 'Login failed');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleDishaLogout = () => {
    clearDishaCreds();
    setHasCustomToken(false);
    setTokenInput('');
    setUserIdInput('');
    setPhoneInput('');
    setPasswordInput('');
    setActiveVideo(null);
    setActivePdf(null);
    setShowAuthModal(false);
    showToast('Logged out from Disha account');
  };

  const matchesCategory = (batch: BatchItem, filter: CategoryFilter): boolean => {
    if (filter === 'all') return true;
    const t = batch.name.toLowerCase();
    if (filter === 'crash') return t.includes('crash') || t.includes('क्रैश');
    if (filter === '12th') return t.includes('12th') && !t.includes('crash');
    if (filter === '11th') return t.includes('11th');
    if (filter === 'foundation') {
      return (
        t.includes('10th') ||
        t.includes('9th') ||
        t.includes('free') ||
        t.includes('youtube') ||
        t.includes('basic') ||
        t.includes('spoken') ||
        t.includes('navodaya') ||
        t.includes('sainik') ||
        t.includes('simultala')
      );
    }
    return true;
  };

  const filteredBatches = batches.filter(
    (b) =>
      b.name.toLowerCase().includes(searchQuery.toLowerCase().trim()) &&
      matchesCategory(b, categoryFilter)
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
          <img src={LOGO_URL} alt="hrrydoc" />
        </div>

        <h3>Join hrrydoc Telegram</h3>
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

  if (!hasCustomToken) {
    return (
      <DishaLoginGateModal
        logoUrl={LOGO_URL}
        onLoggedIn={() => {
          setHasCustomToken(true);
          showToast('Logged in to Disha Classes!');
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
        : [...liveNowList, ...upcomingLiveList, ...recentLiveList];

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
        downloadTask={activeDownloadTasks[activeVideo.lectureId] || null}
        onDownloadVideo={(q) =>
          handleDownloadLecture(
            activeVideo.batchId,
            activeVideo.batchName,
            activeVideo.subjectName,
            activeVideo.chapterId,
            {
              id: activeVideo.lectureId,
              title: activeVideo.title,
              chapterId: activeVideo.chapterId,
              resolvedBatchId: activeVideo.batchId,
              streamUrl: activeVideo.streamUrl,
              videoId: activeVideo.videoId,
            },
            q
          )
        }
      />
    );
  }

  const renderBatchCard = (batch: BatchItem) => {
    const isEnrolled = wishlistIds.includes(batch.id);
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
          <span className="hd-chip hd-chip-free">FREE • {langBadge}</span>
          <button
            type="button"
            onClick={(e) => toggleWishlist(batch.id, e)}
            aria-label={isEnrolled ? 'Remove from My Batches' : 'Add to My Batches'}
            className={`hd-heart ${isEnrolled ? 'on' : ''}`}
          >
            <Heart className="w-4 h-4" />
          </button>
        </div>

        <h4 onClick={() => openBatch(batch)} className="hd-card-title">
          {batch.name}
        </h4>

        <div className="hd-card-foot">
          <div className="hd-card-valid">
            <Calendar className="w-4 h-4 shrink-0 text-[#3338c9]" />
            <span>Valid till {endStr}</span>
          </div>
          <button type="button" onClick={() => openBatch(batch)} className="hd-view">
            Study
          </button>
        </div>
      </article>
    );
  };

  const isTopTab =
    view.type === 'study_dashboard' ||
    view.type === 'home' ||
    view.type === 'download';

  const headerTitle =
    view.type === 'subjects'
      ? view.batch.name
      : view.type === 'chapters'
      ? view.subject.name
      : view.type === 'lectures'
      ? view.chapter.name
      : view.type === 'live'
      ? 'Live Classes'
      : view.type === 'wishlist'
      ? 'My Batches'
      : view.type === 'contact'
      ? 'Contact & Support'
      : 'hrrydoc';

  const activeNavKey =
    view.type === 'study_dashboard' || view.type === 'live' || view.type === 'wishlist' || view.type === 'contact'
      ? 'home'
      : view.type === 'download'
      ? 'download'
      : 'batches';

  const activeTasksList = Object.values(activeDownloadTasks);

  return (
    <div className="hd-app">
      {/* Top Sticky App Bar */}
      <header className="hd-bar">
        {isTopTab ? (
          <button
            type="button"
            onClick={() => setView({ type: 'study_dashboard' })}
            className="hd-bar-brand"
          >
            <img
              src={LOGO_URL}
              alt="hrrydoc"
              onError={(e) => {
                (e.target as HTMLImageElement).src = FALLBACK_IMAGE;
              }}
            />
            <span data-gb-brand="1">hrrydoc</span>
          </button>
        ) : (
          <button type="button" onClick={handleBack} className="hd-bar-back">
            <ArrowLeft className="w-5 h-5 shrink-0" />
            <span className="hd-bar-title">{headerTitle}</span>
          </button>
        )}

        <div className="hd-bar-right">
          <button
            type="button"
            onClick={() => {
              setView({ type: 'live' });
              loadLiveClasses('all', false);
            }}
            aria-label="Live Classes"
            className="hd-ibtn"
          >
            <Radio className="w-5 h-5" />
            {liveNowList.length > 0 && (
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-[#2428a8]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setSubLockSeconds(0);
              setSubClosing(false);
              setShowSubPopup(true);
            }}
            aria-label="Join Telegram Channel"
            className="hd-ibtn"
          >
            <Bell className="w-5 h-5" />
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
            <span className="hd-dot" />
          </button>
        </div>
      </header>

      {/* =================================================================
          1. HOME / STUDY DASHBOARD
         ================================================================= */}
      {view.type === 'study_dashboard' && (
        <main className="hd-page">
          <h2 className="hd-hello">
            Hello <b>{studentName}</b>
          </h2>

          {/* 3:1 Hero Banner */}
          <div onClick={() => setView({ type: 'home' })} className="hd-banner">
            <img
              src="/assets/aistudio/hrry-banner_f6935686.jpg"
              alt="hrrydoc"
            />
          </div>

          {/* 3-Column Action Tiles */}
          <div className="hd-tiles">
            <button
              type="button"
              onClick={() => setView({ type: 'home' })}
              className="hd-tile"
            >
              <div className="hd-tile-ic bg-[#ecebff] text-[#3338c9]">
                <GraduationCap className="w-6 h-6" />
              </div>
              <span className="hd-tile-lb">All Batches</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setView({ type: 'live' });
                loadLiveClasses('all', false);
              }}
              className="hd-tile"
            >
              <div className="hd-tile-ic bg-[#ffe8ec] text-[#e11d48]">
                <Radio className="w-6 h-6" />
              </div>
              <span className="hd-tile-lb">Live Classes</span>
            </button>

            <button
              type="button"
              onClick={() => setView({ type: 'wishlist' })}
              className="hd-tile"
            >
              <div className="hd-tile-ic bg-[#e8faef] text-[#16a34a]">
                <BookMarked className="w-6 h-6" />
              </div>
              <span className="hd-tile-lb">My Batches</span>
            </button>
          </div>

          {/* Live / Upcoming Strip */}
          {(liveNowList.length > 0 || upcomingLiveList.length > 0) && (
            <>
              <div className="hd-sec">
                <h3>Live &amp; Upcoming</h3>
                <button
                  type="button"
                  onClick={() => {
                    setView({ type: 'live' });
                    loadLiveClasses('all', false);
                  }}
                >
                  Schedule →
                </button>
              </div>
              <div className="hd-list">
                {[...liveNowList, ...upcomingLiveList].slice(0, 3).map((ev, idx) => {
                  const { timeLabel, dateLabel } = getFormattedClassSchedule(ev);
                  const batchObj: BatchItem = {
                    id: ev.batchId,
                    name: ev.batchName,
                    thumbnail: ev.thumbnail || FALLBACK_IMAGE,
                  };
                  return (
                    <button
                      type="button"
                      key={`dash-ev-${ev.id}-${idx}`}
                      onClick={() =>
                        handlePlayLecture(
                          batchObj,
                          ev.subjectName || 'Live Class',
                          ev.chapterId || '',
                          ev
                        )
                      }
                      className="hd-row"
                    >
                      <div className="hd-row-ic">
                        <Radio className={`w-6 h-6 ${ev.isLive ? 'text-rose-600' : ''}`} />
                      </div>
                      <div className="hd-row-tx">
                        <div className="hd-row-title">{ev.title}</div>
                        <div className="hd-row-meta">
                          <span>{ev.isLive ? 'LIVE NOW' : timeLabel}</span>
                          <span>•</span>
                          <span>{dateLabel}</span>
                        </div>
                      </div>
                      <ChevronRight className="w-5 h-5 hd-row-go" />
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* Batches Preview Section */}
          <div className="hd-sec">
            <h3>{wishlistedBatches.length > 0 ? 'My Enrolled Batches' : 'Popular Batches'}</h3>
            <button type="button" onClick={() => setView({ type: 'home' })}>
              View All ({batches.length})
            </button>
          </div>

          {loadingBatches ? (
            <div className="hd-skel-wrap">
              {[1, 2, 3].map((n) => (
                <div key={n} className="hd-card space-y-3">
                  <div className="hd-skel aspect-video w-full" />
                  <div className="hd-skel h-5 w-3/4" />
                  <div className="hd-skel h-10 w-full" />
                </div>
              ))}
            </div>
          ) : homePreviewBatches.length === 0 ? (
            <div className="hd-empty">
              <p>No batches loaded yet.</p>
              <button type="button" onClick={() => loadBatches(false)} className="hd-btn">
                Reload Batches
              </button>
            </div>
          ) : (
            <div className="hd-cards">
              {homePreviewBatches.map((b) => renderBatchCard(b))}
            </div>
          )}

          <div className="hd-foot">
            <img src={LOGO_URL} alt="hrrydoc" />
            <div>
              <b data-gb-brand="1">hrrydoc</b>
              <span>Learn • Practice • Succeed</span>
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
                { id: '12th', label: '12th' },
                { id: '11th', label: '11th' },
                { id: 'crash', label: 'Crash' },
                { id: 'foundation', label: '9th & 10th' },
              ] as { id: CategoryFilter; label: string }[]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setCategoryFilter(t.id);
                  setVisibleBatchCount(25);
                }}
                className={categoryFilter === t.id ? 'on' : ''}
              >
                {t.label}
              </button>
            ))}
          </div>

          {loadingBatches ? (
            <div className="hd-skel-wrap">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="hd-card space-y-3">
                  <div className="hd-skel aspect-video w-full" />
                  <div className="hd-skel h-5 w-4/5" />
                  <div className="hd-skel h-10 w-full" />
                </div>
              ))}
            </div>
          ) : filteredBatches.length === 0 ? (
            <div className="hd-empty">
              <p>No batches matched your search.</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCategoryFilter('all');
                }}
                className="hd-btn"
              >
                Show All Batches
              </button>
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
            <img src={LOGO_URL} alt="hrrydoc" />
            <div>
              <b data-gb-brand="1">hrrydoc</b>
              <span>All Free Batches • Bihar &amp; CBSE</span>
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
                <h3 className="text-sm font-extrabold text-[#1f1f2b]">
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
              ) : liveNowList.length + upcomingLiveList.length + recentLiveList.length === 0 ? (
                <div className="hd-empty">
                  <p>No live classes found for this batch right now.</p>
                </div>
              ) : (
                <div className="hd-list">
                  {[...liveNowList, ...upcomingLiveList, ...recentLiveList].map((lec, idx) => {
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
            <div className="hd-list p-4 space-y-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#7b7b88]">
                  Batch Title
                </p>
                <p className="text-base font-bold text-[#1f1f2b] mt-0.5">{view.batch.name}</p>
              </div>
              <div className="pt-2 border-t border-[#e4e0db]">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#7b7b88]">
                  Validity &amp; Access
                </p>
                <p className="text-xs font-semibold text-[#2a2a35] mt-1">
                  Starts {formatReadableDate(view.batch.startDate, '15 Apr 2026')} • Valid till{' '}
                  {formatReadableDate(view.batch.endDate, '30 May 2027')}
                </p>
                <p className="text-xs text-[#16a34a] font-bold mt-1">
                  100% Free For Students • Unlocked by hrrydoc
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
                    <p>No subjects found in this batch.</p>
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
                            <span>Tap to view chapters</span>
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
                            <span>{ch.videosCount || 0} Videos</span>
                            <span>•</span>
                            <span>{ch.pdfsCount || 0} Notes</span>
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

                  <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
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

                    <div className="flex items-center gap-1 rounded-xl border border-[#e4e0db] bg-white px-2 py-1 text-[11px] font-bold">
                      <span className="text-[#7b7b88] pr-1">MP4:</span>
                      {(['360p', '480p', '720p'] as const).map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => setDownloadQuality(q)}
                          className={`px-2 py-1 rounded-lg ${
                            downloadQuality === q
                              ? '!bg-[#3338c9] !text-white'
                              : 'text-[#7b7b88]'
                          }`}
                        >
                          {q}
                        </button>
                      ))}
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
                                  <span>{sf.videosCount || 0} Videos</span>
                                  <span>•</span>
                                  <span>{sf.pdfsCount || 0} Notes</span>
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
                              const dlTask = activeDownloadTasks[lec.id];
                              const isBusy =
                                dlTask &&
                                (dlTask.status === 'preparing' ||
                                  dlTask.status === 'downloading' ||
                                  dlTask.status === 'converting');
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
                                        Watch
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
                                              title: `${lec.title} (PDF Notes)`,
                                              rawPdfUrl: lec.pdfUrl,
                                              pdfKey: lec.pdfKey,
                                            })
                                          }
                                          className="hd-view hd-ghost"
                                        >
                                          Notes
                                        </button>
                                      )}

                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleDownloadLecture(
                                            effectiveBatchId,
                                            view.batch.name,
                                            view.subject.name,
                                            effectiveChapterId,
                                            lec
                                          )
                                        }
                                        className="hd-view hd-ghost"
                                      >
                                        <Download className="w-3.5 h-3.5" />
                                        <span>
                                          {isBusy
                                            ? `${dlTask.progress}%`
                                            : dlTask?.status === 'ready'
                                            ? 'MP4 Ready'
                                            : 'MP4'}
                                        </span>
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                      {/* PDFs */}
                      {(lectureTab === 'all' || lectureTab === 'pdfs') &&
                        filteredPdfs.length > 0 && (
                          <div className="hd-list">
                            {filteredPdfs.map((pdf) => {
                              const effectiveChapterId = pdf.chapterId || view.chapter.id;
                              const effectiveBatchId = pdf.resolvedBatchId || view.batch.id;
                              const newTabUrl = buildOpenPdfNewTabUrl(
                                effectiveBatchId,
                                pdf.id,
                                effectiveChapterId,
                                pdf.pdfUrl,
                                pdf.pdfKey
                              );
                              return (
                                <div key={pdf.id} className="hd-dl">
                                  <div className="hd-row-ic">
                                    <FileText className="w-6 h-6" />
                                  </div>
                                  <div className="hd-row-tx">
                                    <div className="hd-row-title">{pdf.title}</div>
                                    <div className="hd-row-meta">PDF Notes</div>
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
                                    Open
                                  </button>
                                  <a
                                    href={newTabUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label="Download PDF"
                                    className="hd-view hd-ghost !px-2.5"
                                  >
                                    <Download className="w-4 h-4" />
                                  </a>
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
                  { id: 'upcoming', label: `Upcoming (${upcomingLiveList.length})` },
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

              {(liveSectionFilter === 'all' || liveSectionFilter === 'upcoming') && (
                <>
                  <div className="hd-sec !mt-2">
                    <h3>Upcoming Classes ({upcomingLiveList.length})</h3>
                  </div>
                  {upcomingLiveList.length === 0 ? (
                    <div className="hd-empty">
                      <Clock className="w-6 h-6 text-[#3338c9]" />
                      <p>No upcoming live classes scheduled right now.</p>
                    </div>
                  ) : (
                    <div className="hd-list">
                      {upcomingLiveList.map((lec, idx) => {
                        const batchObj: BatchItem = {
                          id: lec.batchId,
                          name: lec.batchName,
                          thumbnail: lec.thumbnail || FALLBACK_IMAGE,
                        };
                        const { timeLabel, dateLabel } = getFormattedClassSchedule(lec);
                        return (
                          <div key={`up-${lec.id}-${idx}`} className="hd-lec">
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
                                  Open
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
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
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDownloadLecture(
                                      lec.resolvedBatchId || lec.batchId,
                                      lec.batchName,
                                      lec.subjectName || 'Live Classroom',
                                      lec.chapterId || '',
                                      lec
                                    )
                                  }
                                  className="hd-view hd-ghost"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>MP4</span>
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
              <BookMarked className="w-8 h-8 text-[#3338c9]" />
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
          {/* Active MP4 Tasks */}
          {activeTasksList.length > 0 && (
            <div>
              <div className="hd-sec !mt-0">
                <h3>MP4 Downloads ({activeTasksList.length})</h3>
              </div>
              <div className="hd-list">
                {activeTasksList.map((task) => {
                  const isWorking =
                    task.status === 'preparing' ||
                    task.status === 'downloading' ||
                    task.status === 'converting';
                  return (
                    <div key={`task-${task.lectureId}`} className="hd-dl">
                      <div className="hd-row-ic">
                        <Download className="w-6 h-6" />
                      </div>
                      <div className="hd-row-tx">
                        <div className="hd-row-title">{task.title}</div>
                        <div className="hd-row-meta">
                          <span>{task.quality}</span>
                          <span>•</span>
                          <span>
                            {isWorking ? `${task.progress}%` : task.message}
                          </span>
                        </div>
                      </div>
                      {task.status === 'ready' && task.downloadUrl && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              triggerPreparedFileDownload(
                                task.downloadUrl!,
                                task.filename || task.title
                              )
                            }
                            className="hd-view"
                          >
                            Save
                          </button>
                          {canUseNativeGalleryShare() && (
                            <button
                              type="button"
                              onClick={() =>
                                handleSaveTaskToGallery(
                                  task.lectureId,
                                  task.downloadUrl!,
                                  task.filename || `${task.title}.mp4`,
                                  task.title
                                )
                              }
                              disabled={savingGalleryId === task.lectureId}
                              className="hd-view hd-ghost"
                            >
                              Gallery
                            </button>
                          )}
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          isWorking
                            ? handleCancelDownloadTask(task.lectureId)
                            : setActiveDownloadTasks((prev) => {
                                const next = { ...prev };
                                delete next[task.lectureId];
                                return next;
                              })
                        }
                        aria-label="Remove download task"
                        className="hd-del"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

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
                <HistoryIcon className="w-8 h-8 text-[#3338c9]" />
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
          7. CONTACT & COMMUNITY
         ================================================================= */}
      {view.type === 'contact' && (
        <main className="hd-page space-y-4">
          <div className="hd-list p-5">
            <div className="hd-sheet-head !mb-2">
              <img src={LOGO_URL} alt="hrrydoc" />
              <h3 data-gb-brand="1">hrrydoc</h3>
              <p>Connect on our official Telegram channel for free batches, updates &amp; notes.</p>
            </div>

            <div className="space-y-2.5 mt-4">
              <a
                href={TELEGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="hd-btn w-full"
              >
                <Send className="w-4 h-4" />
                <span>Join Telegram (@hrbseb10thallcorse)</span>
                <ExternalLink className="w-4 h-4" />
              </a>

              <button
                type="button"
                onClick={() => {
                  setAuthError(null);
                  setShowAuthModal(true);
                }}
                className="hd-btn !bg-[#ecebff] !text-[#3338c9] w-full"
              >
                <BookOpen className="w-4 h-4" />
                <span>Disha Account Settings</span>
              </button>
            </div>
          </div>
        </main>
      )}

      {/* =================================================================
          FLOATING 3-ITEM BOTTOM NAVIGATION PILL
         ================================================================= */}
      <nav className="hd-nav" aria-label="Primary Navigation">
        <button
          type="button"
          onClick={() => setView({ type: 'study_dashboard' })}
          className={activeNavKey === 'home' ? 'on' : ''}
        >
          <Home className="w-5 h-5" />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => setView({ type: 'home' })}
          className={activeNavKey === 'batches' ? 'on' : ''}
        >
          <GraduationCap className="w-5 h-5" />
          <span>Batches</span>
        </button>

        <button
          type="button"
          onClick={() => setView({ type: 'download' })}
          className={activeNavKey === 'download' ? 'on' : ''}
        >
          <Download className="w-5 h-5" />
          <span>Downloads</span>
        </button>
      </nav>

      {/* =================================================================
          ACCOUNT & DISHA SETTINGS SHEET MODAL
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
              <img src={LOGO_URL} alt="hrrydoc" />
              <h3 data-gb-brand="1">hrrydoc</h3>
              <p>Manage your Disha account, quick links &amp; session</p>
            </div>

            <div className="hd-ok mb-3">
              <b>Active Disha Session</b>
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
                    placeholder="Enter Disha password"
                  />
                </>
              ) : (
                <>
                  <label>Disha User ID</label>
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
                    placeholder="Paste Disha JWT Token..."
                    className="font-mono"
                  />
                </>
              )}

              <button type="submit" disabled={authLoading} className="hd-btn">
                {authLoading ? 'Syncing...' : 'Switch / Sync Disha Account'}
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
                  setView({ type: 'contact' });
                }}
              >
                <Mail className="w-4 h-4" />
                <span>Contact</span>
              </button>
            </div>
          </div>
        </div>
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
