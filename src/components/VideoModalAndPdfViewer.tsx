import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Lock,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Settings,
  Unlock,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { QualityOption, decryptXor28PdfBytes } from '../lib/dishaApi';
import { saveOfflineDownload } from '../lib/storage';

export interface PlayerLectureSummary {
  id: string;
  title: string;
  thumbnail?: string;
  duration?: string;
  published?: string;
}

interface VideoPlayerViewProps {
  title: string;
  batchId?: string;
  batchName?: string;
  subjectName?: string;
  chapterId?: string;
  lectureId?: string;
  streamUrl: string;
  embedUrl: string;
  qualities: QualityOption[];
  drmLicenseUrl?: string;
  drmLicenseToken?: string;
  drmCertificateUrl?: string;
  hasPdf: boolean;
  pdfHref?: string;
  moreLectures?: PlayerLectureSummary[];
  onSelectLecture?: (lectureId: string) => void;
  onBack: () => void;
  onOpenPdf?: () => void;
  onDownloadVideo?: (quality?: string) => void;
  downloadTask?: { status: string; progress: number; message?: string } | null;
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const LOGO_URL = '/assets/aistudio/hrry-logo_20a2e5c1.png';

function loadShakaPlayerScript(): Promise<any> {
  if (typeof window !== 'undefined' && (window as any).shaka) {
    return Promise.resolve((window as any).shaka);
  }
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-gb-shaka="1"]') as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', () => resolve((window as any).shaka));
      existing.addEventListener('error', reject);
      return;
    }
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/shaka-player/4.15.5/shaka-player.compiled.js';
    s.async = true;
    s.setAttribute('data-gb-shaka', '1');
    s.onload = () => resolve((window as any).shaka);
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

function encodeMpProxyUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    if (!/(^|\.)(classx\.co\.in|cloud-front\.in|akamai\.net\.in|cloudfront\.net)$/i.test(u.hostname)) {
      return rawUrl;
    }
    const b64 = btoa(unescape(encodeURIComponent(rawUrl)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    const segName = u.pathname.split('/').pop() || 'stream';
    return `${window.location.origin}/api/mp/${b64}/${encodeURIComponent(segName)}`;
  } catch {
    return rawUrl;
  }
}

export const VideoPlayerView: React.FC<VideoPlayerViewProps> = ({
  title,
  batchId,
  batchName,
  subjectName,
  chapterId,
  lectureId,
  streamUrl,
  embedUrl,
  qualities,
  drmLicenseUrl,
  drmLicenseToken,
  hasPdf,
  pdfHref,
  moreLectures,
  onSelectLecture,
  onBack,
  onOpenPdf,
  onDownloadVideo,
  downloadTask,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const directVideoRef = useRef<HTMLVideoElement>(null);
  const appxIframeRef = useRef<HTMLIFrameElement>(null);
  const activeVideoElRef = useRef<HTMLVideoElement | null>(null);
  const hlsInstanceRef = useRef<Hls | null>(null);
  const shakaInstanceRef = useRef<any>(null);
  const dashFallbackTriggeredRef = useRef(false);
  const lastTapRef = useRef<{ time: number; side: 'l' | 'r' | 'c' }>({ time: 0, side: 'c' });

  const effectiveEmbedUrl = embedUrl;

  const isAppxPlayer = Boolean(
    effectiveEmbedUrl &&
      (effectiveEmbedUrl.includes('/api/disha-player') ||
        effectiveEmbedUrl.includes('/api/player-page-proxy') ||
        effectiveEmbedUrl.includes('appx-play.classx.co.in') ||
        effectiveEmbedUrl.includes('player.appx.co.in'))
  );

  const [selectedUrl, setSelectedUrl] = useState<string>(streamUrl || qualities?.[0]?.url || '');
  const [selectedQualityLabel, setSelectedQualityLabel] = useState<string>('720p');

  useEffect(() => {
    dashFallbackTriggeredRef.current = false;
    const nextUrl = streamUrl || qualities?.[0]?.url || '';
    setSelectedUrl(nextUrl);
  }, [streamUrl, qualities, lectureId]);

  const youtubeVideoId = (() => {
    const candidate = ((!isAppxPlayer && effectiveEmbedUrl) || selectedUrl || streamUrl || '').trim();
    if (!candidate) return '';
    if (/^[A-Za-z0-9_-]{11}$/.test(candidate)) return candidate;
    try {
      const parsed = new URL(candidate);
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'youtu.be' ||
        host === 'youtube.com' ||
        host.endsWith('.youtube.com') ||
        host === 'youtube-nocookie.com' ||
        host.endsWith('.youtube-nocookie.com')
      ) {
        const match = candidate.match(/(?:v=|youtu\.be\/|embed\/|live\/|shorts\/)([A-Za-z0-9_-]{11})/);
        return match?.[1] || '';
      }
      return '';
    } catch {
      return '';
    }
  })();

  const youtubeEmbedSrc = youtubeVideoId
    ? `https://www.youtube.com/embed/${youtubeVideoId}?enablejsapi=1&autoplay=1&playsinline=1&rel=0`
    : '';

  const isYoutube = Boolean(youtubeEmbedSrc && !isAppxPlayer);

  const [availableHlsQualities, setAvailableHlsQualities] = useState<string[]>([
    'Auto',
    '1080p',
    '720p',
    '480p',
    '360p',
    '240p',
  ]);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const speedRef = useRef(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [pseudoFullscreen, setPseudoFullscreen] = useState(false);
  const [locked, setLocked] = useState(false);
  const [videoFit, setVideoFit] = useState<'contain' | 'cover' | 'fill'>('contain');
  const videoFitRef = useRef<'contain' | 'cover' | 'fill'>('contain');
  const [controlsVisible, setControlsVisible] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [useDirectWorkerServer, setUseDirectWorkerServer] = useState(false);
  const [seekFx, setSeekFx] = useState<{ side: 'l' | 'r'; key: number } | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  const resetHideTimer = () => {
    setControlsVisible(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
      setMenuOpen(false);
    }, 3600);
  };

  useEffect(() => {
    resetHideTimer();
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      const fsActive = Boolean(
        document.fullscreenElement || (document as any).webkitFullscreenElement
      );
      setIsFullscreen(fsActive);
      if (!fsActive) setPseudoFullscreen(false);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  const cycleVideoFit = () => {
    resetHideTimer();
    const order: ('contain' | 'cover' | 'fill')[] = ['contain', 'cover', 'fill'];
    const next = order[(order.indexOf(videoFit) + 1) % order.length];
    setVideoFit(next);
    videoFitRef.current = next;
  };

  const qualityChoices: { label: string; url?: string }[] = (() => {
    if (qualities && qualities.length > 0) {
      const list: { label: string; url?: string }[] = qualities.map((q) => ({
        label: String(q.quality || q.label || '720p'),
        url: q.url,
      }));
      if (!list.some((item) => item.label.toLowerCase() === 'auto')) {
        list.unshift({ label: 'Auto', url: streamUrl || qualities[0]?.url });
      }
      return list;
    }
    return availableHlsQualities.map((q) => ({ label: q }));
  })();

  // Attach Shaka / HLS / direct <video>
  useEffect(() => {
    if (isAppxPlayer || isYoutube) return;
    const videoEl = directVideoRef.current;
    if (!videoEl || !selectedUrl) return;

    let cancelled = false;
    activeVideoElRef.current = videoEl;
    setBuffering(true);

    if (hlsInstanceRef.current) {
      try {
        hlsInstanceRef.current.destroy();
      } catch {
        // ignore
      }
      hlsInstanceRef.current = null;
    }

    if (shakaInstanceRef.current) {
      try {
        shakaInstanceRef.current.destroy();
      } catch {
        // ignore
      }
      shakaInstanceRef.current = null;
    }

    const trySameLectureHlsOption = () => {
      if (cancelled || dashFallbackTriggeredRef.current) return;
      dashFallbackTriggeredRef.current = true;
      const ownHls = (qualities || []).find(
        (q) => q.url && /\.m3u8(\?|$)/i.test(q.url) && q.url !== selectedUrl
      );
      if (ownHls?.url) {
        setSelectedUrl(ownHls.url);
        return;
      }
      setBuffering(false);
    };

    const isDashStream = /\.mpd(?:\?|$)/i.test(selectedUrl);
    const isHlsStream =
      !isDashStream &&
      (/\.m3u8(?:\?|$)/i.test(selectedUrl) ||
        /\/hls\?/i.test(selectedUrl) ||
        selectedUrl.includes('/api/disha/appx-hls'));

    if (isDashStream) {
      (async () => {
        try {
          const shaka = await loadShakaPlayerScript();
          if (cancelled || !shaka || !directVideoRef.current) return;
          shaka.polyfill.installAll();
          const player = new shaka.Player();
          await player.attach(directVideoRef.current);
          shakaInstanceRef.current = player;

          player.addEventListener('error', (evt: any) => {
            if (evt?.detail?.severity === 2) {
              trySameLectureHlsOption();
            }
          });

          const drmServers: Record<string, string> = {};
          if (drmLicenseUrl) {
            drmServers['com.widevine.alpha'] = drmLicenseUrl;
            drmServers['com.microsoft.playready'] = drmLicenseUrl;
            drmServers['com.apple.fps.1_0'] = drmLicenseUrl;
          }

          player.configure({
            drm: {
              servers: drmServers,
              advanced: {
                'com.widevine.alpha': {
                  videoRobustness: 'SW_SECURE_CRYPTO',
                  audioRobustness: 'SW_SECURE_CRYPTO',
                },
              },
            },
            streaming: {
              bufferingGoal: 20,
              rebufferingGoal: 2,
              retryParameters: {
                maxAttempts: 4,
                baseDelay: 500,
                backoffFactor: 1.5,
              },
            },
          });

          const rawQuery = selectedUrl.includes('?') ? selectedUrl.split('?')[1] : '';
          const edgeTokenParam =
            rawQuery
              .split('&')
              .find((p) => p.toLowerCase().startsWith('edge-cache-token=')) || '';

          const netEngine = player.getNetworkingEngine();
          if (netEngine) {
            netEngine.registerRequestFilter((type: any, request: any) => {
              if (type === shaka.net.NetworkingEngine.RequestType.LICENSE) {
                if (drmLicenseToken) {
                  request.headers['pallycon-customdata-v2'] = drmLicenseToken;
                }
                request.headers['Content-Type'] = 'application/octet-stream';
                return;
              }
              if (Array.isArray(request.uris)) {
                request.uris = request.uris.map((u: string) => {
                  let targetUri = u;
                  if (
                    edgeTokenParam &&
                    !targetUri.includes('edge-cache-token') &&
                    !targetUri.startsWith(window.location.origin)
                  ) {
                    targetUri += (targetUri.includes('?') ? '&' : '?') + edgeTokenParam;
                  }
                  if (!targetUri.startsWith(window.location.origin)) {
                    targetUri = encodeMpProxyUrl(targetUri);
                  }
                  return targetUri;
                });
              }
            });
          }

          await player.load(encodeMpProxyUrl(selectedUrl));
          if (cancelled) return;
          setBuffering(false);

          try {
            const tracks = player.getVariantTracks?.() || [];
            const heights: number[] = tracks
              .map((t: any) => Number(t?.height || 0))
              .filter((h: number) => h > 0);
            const uniqueHeights = Array.from(new Set(heights)).sort((a, b) => b - a);
            if (uniqueHeights.length > 0) {
              setAvailableHlsQualities(['Auto', ...uniqueHeights.map((h) => `${h}p`)]);
            }
          } catch {
            // ignore
          }

          videoEl.playbackRate = speedRef.current;
          videoEl.play().catch(() => {});
        } catch {
          trySameLectureHlsOption();
        }
      })();
    } else if (isHlsStream && Hls.isSupported()) {
      const playbackUrl = !selectedUrl.startsWith('/api/')
        ? encodeMpProxyUrl(selectedUrl)
        : selectedUrl;

      const hls = new Hls({
        enableWorker: false,
        lowLatencyMode: false,
        autoStartLoad: true,
        maxBufferLength: 18,
        maxMaxBufferLength: 45,
      });
      hlsInstanceRef.current = hls;
      hls.loadSource(playbackUrl);
      hls.attachMedia(videoEl);
      hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
        setBuffering(false);
        if (data?.levels && data.levels.length > 0) {
          const heights = Array.from(
            new Set(
              data.levels
                .map((l) => l.height)
                .filter((h): h is number => Boolean(h && h > 0))
                .sort((a, b) => b - a)
                .map((h) => `${h}p`)
            )
          );
          if (heights.length > 0) {
            setAvailableHlsQualities(['Auto', ...heights]);
          }
        }
        videoEl.playbackRate = speedRef.current;
        videoEl.play().catch(() => {});
      });
      hls.on(Hls.Events.FRAG_LOADED, () => setBuffering(false));
      hls.on(Hls.Events.FRAG_BUFFERED, () => setBuffering(false));
      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data?.fatal) {
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            hls.startLoad();
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
          } else {
            setBuffering(false);
          }
        }
      });
    } else {
      videoEl.src = !selectedUrl.startsWith('/api/') ? encodeMpProxyUrl(selectedUrl) : selectedUrl;
      videoEl.load();
      videoEl.playbackRate = speedRef.current;
      videoEl.play().catch(() => {});
    }

    return () => {
      cancelled = true;
      if (hlsInstanceRef.current) {
        try {
          hlsInstanceRef.current.destroy();
        } catch {
          // ignore
        }
        hlsInstanceRef.current = null;
      }
      if (shakaInstanceRef.current) {
        try {
          shakaInstanceRef.current.destroy();
        } catch {
          // ignore
        }
        shakaInstanceRef.current = null;
      }
    };
  }, [isAppxPlayer, isYoutube, selectedUrl, drmLicenseUrl, drmLicenseToken, batchId, chapterId, lectureId]);

  useEffect(() => {
    if (!isAppxPlayer) return;
    const sendInit = () => {
      const iframe = appxIframeRef.current;
      if (!iframe?.contentWindow) return;
      try {
        iframe.contentWindow.postMessage(
          { type: 'play', source: selectedUrl || streamUrl || '', watermark: title },
          '*'
        );
        iframe.contentWindow.postMessage(
          { event: 'INIT_PLAYER', type: 'play', source: selectedUrl || streamUrl || '', watermark: title },
          '*'
        );
      } catch {
        // ignore
      }
    };
    const timers = [300, 900, 1800, 3200, 5000].map((ms) => window.setTimeout(sendInit, ms));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [isAppxPlayer, embedUrl, selectedUrl, streamUrl, title]);

  useEffect(() => {
    if (!isAppxPlayer || useDirectWorkerServer) return;

    let attachedVideo: HTMLVideoElement | null = null;

    const onPlay = () => {
      setPlaying(true);
      setBuffering(false);
    };
    const onPause = () => setPlaying(false);
    const onTimeUpdate = () => {
      if (!attachedVideo) return;
      setCurrentTime(attachedVideo.currentTime || 0);
      if (Number.isFinite(attachedVideo.duration) && attachedVideo.duration > 0) {
        setDuration(attachedVideo.duration);
      }
    };
    const onWaiting = () => setBuffering(true);
    const onCanPlay = () => setBuffering(false);

    const interval = window.setInterval(() => {
      try {
        const win = appxIframeRef.current?.contentWindow as any;
        const doc = appxIframeRef.current?.contentDocument;
        if (!doc) return;

        const currentFit = videoFitRef.current;
        const desiredCss = `html,body{margin:0!important;padding:0!important;width:100vw!important;height:100vh!important;background:#000!important;overflow:hidden!important}body *{visibility:hidden!important}video{visibility:visible!important;position:fixed!important;top:0!important;left:0!important;right:0!important;bottom:0!important;width:100vw!important;height:100vh!important;max-width:100vw!important;max-height:100vh!important;object-fit:${currentFit}!important;background:#000!important;z-index:2147483647!important;transform:none!important}`;
        let styleEl = doc.getElementById('bat-hide-ui') as HTMLStyleElement | null;
        if (!styleEl) {
          styleEl = doc.createElement('style');
          styleEl.id = 'bat-hide-ui';
          styleEl.textContent = desiredCss;
          (doc.head || doc.documentElement).appendChild(styleEl);
        } else if (styleEl.textContent !== desiredCss) {
          styleEl.textContent = desiredCss;
        }

        const iframeHls = win?.__gbHls || win?.hls;
        if (iframeHls && Array.isArray(iframeHls.levels) && iframeHls.levels.length > 0) {
          const rawHeights: number[] = iframeHls.levels
            .map((l: any) => Number(l?.height || 0))
            .filter((h: number) => h > 0);
          const uniqueSorted = Array.from(new Set<number>(rawHeights)).sort((a, b) => b - a);
          const heights: string[] = uniqueSorted.map((h) => `${h}p`);
          if (heights.length > 0) {
            setAvailableHlsQualities(['Auto', ...heights]);
          }
        }

        const vid = doc.querySelector('video');
        if (vid && activeVideoElRef.current !== vid) {
          activeVideoElRef.current = vid;
          attachedVideo = vid;
          vid.controls = false;
          vid.playsInline = true;
          vid.playbackRate = speedRef.current;
          vid.addEventListener('play', onPlay);
          vid.addEventListener('playing', onPlay);
          vid.addEventListener('pause', onPause);
          vid.addEventListener('timeupdate', onTimeUpdate);
          vid.addEventListener('loadedmetadata', onTimeUpdate);
          vid.addEventListener('durationchange', onTimeUpdate);
          vid.addEventListener('waiting', onWaiting);
          vid.addEventListener('canplay', onCanPlay);
          vid.play().catch(() => {});
        } else if (vid && Math.abs(vid.playbackRate - speedRef.current) > 0.01) {
          vid.playbackRate = speedRef.current;
        }
      } catch {
        // ignore cross-origin
      }
    }, 300);

    return () => {
      window.clearInterval(interval);
      if (attachedVideo) {
        attachedVideo.removeEventListener('play', onPlay);
        attachedVideo.removeEventListener('playing', onPlay);
        attachedVideo.removeEventListener('pause', onPause);
        attachedVideo.removeEventListener('timeupdate', onTimeUpdate);
        attachedVideo.removeEventListener('loadedmetadata', onTimeUpdate);
        attachedVideo.removeEventListener('durationchange', onTimeUpdate);
        attachedVideo.removeEventListener('waiting', onWaiting);
        attachedVideo.removeEventListener('canplay', onCanPlay);
      }
    };
  }, [isAppxPlayer, embedUrl, useDirectWorkerServer]);

  const toggleFullscreen = async () => {
    resetHideTimer();
    const el = containerRef.current as any;
    const vid = (activeVideoElRef.current || directVideoRef.current) as any;
    try {
      const isFsNow = Boolean(
        document.fullscreenElement || (document as any).webkitFullscreenElement || pseudoFullscreen
      );
      if (!isFsNow) {
        if (el?.requestFullscreen) {
          await el.requestFullscreen();
          setIsFullscreen(true);
        } else if (el?.webkitRequestFullscreen) {
          el.webkitRequestFullscreen();
          setIsFullscreen(true);
        } else if (vid?.webkitEnterFullscreen) {
          vid.webkitEnterFullscreen();
          setIsFullscreen(true);
        } else {
          setPseudoFullscreen(true);
          setIsFullscreen(true);
        }
        try {
          await (screen.orientation as any)?.lock?.('landscape');
        } catch {
          // ignore orientation lock if unsupported
        }
      } else {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if ((document as any).webkitExitFullscreen) {
          (document as any).webkitExitFullscreen();
        }
        setPseudoFullscreen(false);
        setIsFullscreen(false);
        try {
          (screen.orientation as any)?.unlock?.();
        } catch {
          // ignore
        }
      }
    } catch {
      const next = !isFullscreen;
      setPseudoFullscreen(next);
      setIsFullscreen(next);
    }
  };

  const togglePlay = () => {
    resetHideTimer();
    const v = activeVideoElRef.current || directVideoRef.current;
    if (!v) return;
    if (v.paused || v.ended) {
      v.muted = false;
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  };

  const skip = (sec: number) => {
    resetHideTimer();
    const v = activeVideoElRef.current || directVideoRef.current;
    if (!v) return;
    const maxDur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : duration || 999999;
    v.currentTime = Math.max(0, Math.min(maxDur, (v.currentTime || 0) + sec));
    setCurrentTime(v.currentTime);
  };

  const changeSpeed = (s: number) => {
    resetHideTimer();
    setSpeed(s);
    speedRef.current = s;
    const v = activeVideoElRef.current || directVideoRef.current;
    if (v) v.playbackRate = s;
    if (isYoutube) {
      try {
        const ytIframe = containerRef.current?.querySelector(
          'iframe[data-yt-watch="1"]'
        ) as HTMLIFrameElement | null;
        ytIframe?.contentWindow?.postMessage(
          JSON.stringify({ event: 'command', func: 'setPlaybackRate', args: [s] }),
          '*'
        );
      } catch {
        // ignore
      }
    }
    setMenuOpen(false);
  };

  const changeQuality = (choice: { label: string; url?: string }) => {
    resetHideTimer();
    setSelectedQualityLabel(choice.label);

    if (choice.url && !isAppxPlayer) {
      const prevTime = activeVideoElRef.current?.currentTime || currentTime || 0;
      setSelectedUrl(choice.url);
      window.setTimeout(() => {
        const v = activeVideoElRef.current || directVideoRef.current;
        if (v && prevTime > 0) {
          v.currentTime = prevTime;
          v.playbackRate = speedRef.current;
          v.play().catch(() => {});
        }
      }, 350);
    }

    if (hlsInstanceRef.current && hlsInstanceRef.current.levels?.length > 0) {
      if (choice.label.toLowerCase() === 'auto') {
        hlsInstanceRef.current.currentLevel = -1;
      } else {
        const targetHeight = parseInt(choice.label.replace(/\D+/g, ''), 10);
        if (targetHeight > 0) {
          let bestIdx = 0;
          let bestDiff = 99999;
          hlsInstanceRef.current.levels.forEach((lvl, idx) => {
            const diff = Math.abs((lvl.height || 0) - targetHeight);
            if (diff < bestDiff) {
              bestDiff = diff;
              bestIdx = idx;
            }
          });
          hlsInstanceRef.current.currentLevel = bestIdx;
        }
      }
    }

    if (shakaInstanceRef.current) {
      try {
        const player = shakaInstanceRef.current;
        if (choice.label.toLowerCase() === 'auto') {
          player.configure({ abr: { enabled: true } });
        } else {
          const targetHeight = parseInt(choice.label.replace(/\D+/g, ''), 10);
          const tracks = player.getVariantTracks?.() || [];
          if (targetHeight > 0 && tracks.length > 0) {
            player.configure({ abr: { enabled: false } });
            let bestTrack = tracks[0];
            let bestDiff = 99999;
            for (const t of tracks) {
              const diff = Math.abs(Number(t?.height || 0) - targetHeight);
              if (diff < bestDiff) {
                bestDiff = diff;
                bestTrack = t;
              }
            }
            if (bestTrack) player.selectVariantTrack(bestTrack, true);
          }
        }
      } catch {
        // ignore
      }
    }

    if (isAppxPlayer) {
      try {
        const win = appxIframeRef.current?.contentWindow as any;
        if (win?.__gbSetQuality) win.__gbSetQuality(choice.label);
      } catch {
        // ignore
      }
    }

    setMenuOpen(false);
  };

  const formatTime = (sec: number) => {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const hrs = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    if (hrs > 0) {
      return `${hrs}:${String(mins).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${mins}:${String(s).padStart(2, '0')}`;
  };

  const appxIframeSrc = (() => {
    if (!isAppxPlayer) return '';
    if (useDirectWorkerServer && effectiveEmbedUrl.startsWith('/api/disha-player')) {
      return effectiveEmbedUrl.replace('/api/disha-player', '/api/player-page-proxy');
    }
    return effectiveEmbedUrl;
  })();

  const showBars = controlsVisible || !playing || menuOpen;
  const fitLabel = videoFit === 'fill' ? 'Full' : videoFit === 'cover' ? 'Zoom' : 'Fit';
  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  const isDlBusy =
    downloadTask &&
    (downloadTask.status === 'preparing' ||
      downloadTask.status === 'downloading' ||
      downloadTask.status === 'converting');

  const handleStageTap = (e: React.MouseEvent<HTMLDivElement>) => {
    if (locked) {
      resetHideTimer();
      return;
    }
    if (menuOpen) {
      setMenuOpen(false);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const xRatio = (e.clientX - rect.left) / Math.max(1, rect.width);
    const side: 'l' | 'r' | 'c' = xRatio < 0.35 ? 'l' : xRatio > 0.65 ? 'r' : 'c';
    const now = Date.now();
    if (side !== 'c' && lastTapRef.current.side === side && now - lastTapRef.current.time < 280) {
      skip(side === 'l' ? -10 : 10);
      setSeekFx({ side, key: now });
      lastTapRef.current = { time: 0, side: 'c' };
      return;
    }
    lastTapRef.current = { time: now, side };
    setControlsVisible((v) => {
      const next = !v;
      if (next) resetHideTimer();
      return next;
    });
  };

  return (
    <div className="hd-pl">
      {/* Sticky 16:9 Player Stage */}
      <div className="hd-pl-stick">
        <div
          ref={containerRef}
          className={`hd-pl-wrap ${
            isFullscreen ? (pseudoFullscreen ? 'is-fs pseudo' : 'is-fs') : ''
          }`}
        >
          {/* Media Source */}
          {isAppxPlayer ? (
            <iframe
              ref={appxIframeRef}
              src={appxIframeSrc}
              title={title}
              data-appx-watch="1"
              className={`hd-pl-frame ${useDirectWorkerServer ? '' : 'nopt'}`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
              onLoad={() => setBuffering(false)}
            />
          ) : isYoutube ? (
            <iframe
              src={youtubeEmbedSrc}
              title={title}
              data-yt-watch="1"
              referrerPolicy="strict-origin-when-cross-origin"
              className="hd-pl-frame"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
              allowFullScreen
              onLoad={() => setBuffering(false)}
            />
          ) : selectedUrl ? (
            <video
              ref={directVideoRef}
              className="hd-pl-video"
              style={{ objectFit: videoFit }}
              playsInline
              autoPlay
              controls={false}
              onPlay={() => {
                setPlaying(true);
                setBuffering(false);
              }}
              onPlaying={() => {
                setPlaying(true);
                setBuffering(false);
              }}
              onPause={() => setPlaying(false)}
              onWaiting={() => setBuffering(true)}
              onCanPlay={() => setBuffering(false)}
              onLoadedData={() => setBuffering(false)}
              onTimeUpdate={(e) => {
                setCurrentTime(e.currentTarget.currentTime);
                if (e.currentTarget.currentTime > 0 && !e.currentTarget.paused) {
                  setBuffering(false);
                }
              }}
              onLoadedMetadata={(e) => {
                setDuration(e.currentTarget.duration);
                setBuffering(false);
              }}
            />
          ) : (
            <div className="hd-pl-poster">
              <div className="hd-pl-poster-dim" />
              <div className="hd-pl-poster-mid">
                <div className="hd-pl-ring" />
                <img src={LOGO_URL} alt="hrrydoc" />
                <p>Loading Lecture Stream...</p>
              </div>
            </div>
          )}

          {/* Buffering Poster Overlay */}
          {buffering && !isYoutube && (
            <div className="hd-pl-poster">
              <div className="hd-pl-poster-dim" />
              <div className="hd-pl-poster-mid">
                <div className="hd-pl-ring" />
                <img src={LOGO_URL} alt="hrrydoc" />
                <p>Loading Lecture...</p>
              </div>
            </div>
          )}

          {/* Watermarks */}
          <div className="hd-pl-wm">
            <img src={LOGO_URL} alt="hrrydoc" />
            <span>hrrydoc</span>
          </div>
          <div className="hd-pl-wm2">hrrydoc</div>

          {/* Double-tap feedback */}
          {seekFx && (
            <div key={seekFx.key} className={`hd-pl-fx ${seekFx.side}`}>
              {seekFx.side === 'l' ? (
                <>
                  <RotateCcw className="w-6 h-6" />
                  <span>-10s</span>
                </>
              ) : (
                <>
                  <RotateCw className="w-6 h-6" />
                  <span>+10s</span>
                </>
              )}
            </div>
          )}

          {/* YouTube / Native Appx Top Plain Header */}
          {isYoutube || (isAppxPlayer && useDirectWorkerServer) ? (
            <div className="hd-pl-top plain">
              <button
                onClick={() => {
                  if (document.fullscreenElement) {
                    document.exitFullscreen().catch(() => {});
                  }
                  onBack();
                }}
                aria-label="Back"
                className="hd-pl-ib"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <span className="hd-pl-ttl">{title}</span>
              {isAppxPlayer && (
                <button
                  onClick={() => setUseDirectWorkerServer(false)}
                  className="hd-pl-chip"
                >
                  Custom UI
                </button>
              )}
            </div>
          ) : (
            /* Custom Pro Controls Overlay */
            <div
              onClick={handleStageTap}
              className={`hd-pl-ui ${showBars ? 'show' : ''}`}
            >
              {/* Top Row */}
              <div className="hd-pl-top" onClick={(e) => e.stopPropagation()}>
                {!locked && (
                  <button
                    onClick={() => {
                      if (document.fullscreenElement) {
                        document.exitFullscreen().catch(() => {});
                      }
                      onBack();
                    }}
                    aria-label="Back"
                    className="hd-pl-ib"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                )}
                <span className="hd-pl-ttl">{locked ? '' : title}</span>
                <button
                  onClick={() => {
                    resetHideTimer();
                    setLocked((v) => !v);
                    setMenuOpen(false);
                  }}
                  aria-label={locked ? 'Unlock player' : 'Lock player'}
                  className="hd-pl-ib"
                >
                  {locked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                </button>
                {!locked && (
                  <button
                    onClick={() => {
                      resetHideTimer();
                      setMenuOpen((m) => !m);
                    }}
                    aria-label="Settings"
                    className="hd-pl-ib"
                  >
                    <Settings className="w-5 h-5" />
                  </button>
                )}
              </div>

              {/* Center Play / Seek */}
              {locked ? (
                <div className="hd-pl-lockmsg">Screen Locked — Tap lock icon to unlock</div>
              ) : (
                <div className="hd-pl-mid" onClick={(e) => e.stopPropagation()}>
                  <button
                    onClick={() => skip(-10)}
                    aria-label="Rewind 10s"
                    className="hd-pl-ib big relative"
                  >
                    <RotateCcw className="w-6 h-6" />
                    <span className="absolute text-[9px] font-extrabold mt-0.5">10</span>
                  </button>

                  <button
                    onClick={togglePlay}
                    aria-label={playing ? 'Pause' : 'Play'}
                    className="hd-pl-play"
                  >
                    {playing ? (
                      <Pause className="w-7 h-7 fill-white" />
                    ) : (
                      <Play className="w-7 h-7 fill-white ml-0.5" />
                    )}
                  </button>

                  <button
                    onClick={() => skip(10)}
                    aria-label="Forward 10s"
                    className="hd-pl-ib big relative"
                  >
                    <RotateCw className="w-6 h-6" />
                    <span className="absolute text-[9px] font-extrabold mt-0.5">10</span>
                  </button>
                </div>
              )}

              {/* Bottom Seek + Controls */}
              {!locked && (
                <div className="hd-pl-bot" onClick={(e) => e.stopPropagation()}>
                  <input
                    type="range"
                    min={0}
                    max={duration > 0 ? duration : 100}
                    step={0.5}
                    value={currentTime}
                    onChange={(e) => {
                      resetHideTimer();
                      const val = Number(e.target.value);
                      setCurrentTime(val);
                      const v = activeVideoElRef.current || directVideoRef.current;
                      if (v) v.currentTime = val;
                    }}
                    className="hd-pl-seek"
                    style={{ '--p': `${progressPct}%` } as React.CSSProperties}
                  />

                  <div className="hd-pl-row">
                    <span className="hd-pl-time">
                      {formatTime(currentTime)} / {formatTime(duration)}
                    </span>
                    <span className="hd-pl-sp" />

                    <button
                      onClick={() => {
                        resetHideTimer();
                        setMenuOpen((m) => !m);
                      }}
                      className="hd-pl-chip"
                    >
                      {speed}x
                    </button>

                    <button
                      onClick={() => {
                        resetHideTimer();
                        setMenuOpen((m) => !m);
                      }}
                      className="hd-pl-chip"
                    >
                      {selectedQualityLabel}
                    </button>

                    <button
                      onClick={() => {
                        resetHideTimer();
                        const next = !muted;
                        setMuted(next);
                        const v = activeVideoElRef.current || directVideoRef.current;
                        if (v) v.muted = next;
                      }}
                      aria-label={muted ? 'Unmute' : 'Mute'}
                      className="hd-pl-ib sm"
                    >
                      {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    </button>

                    <button
                      onClick={toggleFullscreen}
                      aria-label="Fullscreen"
                      className="hd-pl-ib sm"
                    >
                      {isFullscreen ? (
                        <Minimize className="w-4 h-4" />
                      ) : (
                        <Maximize className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* Settings Popover */}
              {menuOpen && !locked && (
                <div
                  className="hd-pl-menu"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div>
                    <h5>Playback Speed ({speed}x)</h5>
                    <div className="hd-pl-grid">
                      {SPEEDS.map((s) => (
                        <button
                          key={s}
                          onClick={() => changeSpeed(s)}
                          className={speed === s ? 'on' : ''}
                        >
                          {s}x
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h5>Quality ({selectedQualityLabel})</h5>
                    <div className="hd-pl-qs">
                      {qualityChoices.map((q, idx) => {
                        const isSelected =
                          selectedQualityLabel.toLowerCase() === q.label.toLowerCase();
                        return (
                          <button
                            key={idx}
                            onClick={() => changeQuality(q)}
                            className={`flex items-center justify-between ${isSelected ? 'on' : ''}`}
                          >
                            <span>{q.label}</span>
                            {isSelected && <CheckCircle2 className="w-3.5 h-3.5" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <h5>Display</h5>
                    <button onClick={cycleVideoFit} className="hd-pl-srv">
                      Screen Fit: {fitLabel}
                    </button>
                  </div>

                  {isAppxPlayer && (
                    <button
                      onClick={() => {
                        setUseDirectWorkerServer(true);
                        setMenuOpen(false);
                      }}
                      className="hd-pl-srv"
                    >
                      Switch to Native Player
                    </button>
                  )}

                  {onDownloadVideo && (
                    <button
                      onClick={() => {
                        setMenuOpen(false);
                        onDownloadVideo(selectedQualityLabel);
                      }}
                      className="hd-pl-srv"
                    >
                      {isDlBusy
                        ? `Downloading ${downloadTask?.progress}%...`
                        : `Save MP4 (${selectedQualityLabel})`}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Lecture Info & Notes CTA */}
      <div className="hd-pl-info">
        <div className="hd-pl-crumb">
          <img src={LOGO_URL} alt="hrrydoc" />
          <span>
            {[batchName, subjectName].filter(Boolean).join(' • ') || 'hrrydoc Classroom'}
          </span>
        </div>

        <h1>{title}</h1>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          {hasPdf && (onOpenPdf || pdfHref) && (
            <button
              onClick={() => {
                if (onOpenPdf) {
                  onOpenPdf();
                } else if (pdfHref) {
                  window.open(pdfHref, '_blank', 'noopener,noreferrer');
                }
              }}
              className="hd-pl-pdf"
            >
              <FileText className="w-5 h-5" />
              <span>Open Class PDF Notes</span>
            </button>
          )}

          {onDownloadVideo && (
            <button
              onClick={() => onDownloadVideo(selectedQualityLabel)}
              className="hd-pl-pdf !bg-none !bg-white/10 border border-white/15 !shadow-none"
            >
              {isDlBusy ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Download className="w-5 h-5" />
              )}
              <span>
                {isDlBusy
                  ? `Downloading MP4 (${downloadTask?.progress}%)`
                  : downloadTask?.status === 'ready'
                  ? 'Save MP4 to Gallery'
                  : `Download Video (.mp4)`}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* More Lectures List */}
      {moreLectures && moreLectures.length > 0 && (
        <div className="hd-pl-more">
          <div className="hd-pl-moreh">
            <h3>Chapter Lectures</h3>
            <span>{moreLectures.length} Classes</span>
          </div>

          <div className="hd-pl-list">
            {moreLectures.map((item) => {
              const isCurrent = item.id === lectureId;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    if (!isCurrent && onSelectLecture) {
                      onSelectLecture(item.id);
                    }
                  }}
                  className={`hd-pl-item ${isCurrent ? 'on' : ''}`}
                >
                  <div className="hd-pl-th">
                    <img
                      src={item.thumbnail || LOGO_URL}
                      alt={item.title}
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = LOGO_URL;
                      }}
                    />
                    <div className="hd-pl-th-ic">
                      {isCurrent ? (
                        <div className="hd-eq">
                          <i />
                          <i />
                          <i />
                        </div>
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
                      )}
                    </div>
                    {item.duration && <em>{item.duration}</em>}
                  </div>

                  <div className="hd-pl-it">
                    <b>{item.title}</b>
                    {isCurrent ? (
                      <small className="now">Playing Now</small>
                    ) : (
                      <small>{item.published || 'Recorded Lecture'}</small>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

interface PdfViewerModalProps {
  title: string;
  pdfUrl: string;
  rawPdfUrl?: string;
  pdfKey?: string;
  batchName?: string;
  subjectName?: string;
  onBack: () => void;
}

function loadPdfJsScript(): Promise<any> {
  if (typeof window !== 'undefined' && (window as any).pdfjsLib) {
    return Promise.resolve((window as any).pdfjsLib);
  }
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-gb-pdfjs="1"]') as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', () => resolve((window as any).pdfjsLib));
      existing.addEventListener('error', reject);
      return;
    }
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    s.async = true;
    s.setAttribute('data-gb-pdfjs', '1');
    s.onload = () => {
      const lib = (window as any).pdfjsLib;
      if (lib?.GlobalWorkerOptions) {
        lib.GlobalWorkerOptions.workerSrc =
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      }
      resolve(lib);
    };
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

const PdfPageCanvas: React.FC<{ pdfDoc: any; pageNumber: number; zoom: number }> = ({
  pdfDoc,
  pageNumber,
  zoom,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rendered, setRendered] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let renderTask: any = null;

    async function renderPage() {
      if (!pdfDoc || !canvasRef.current) return;
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;
        const baseScale = Math.min(window.innerWidth > 768 ? 1.5 : 1.15, 2.0) * (zoom / 100);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: baseScale });
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderTask = page.render({ canvasContext: ctx, viewport });
        await renderTask.promise;
        if (!cancelled) setRendered(true);
      } catch {
        // ignore cancelled render
      }
    }

    renderPage();
    return () => {
      cancelled = true;
      if (renderTask?.cancel) {
        try {
          renderTask.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [pdfDoc, pageNumber, zoom]);

  return (
    <div className="relative bg-white shadow-md rounded-xl overflow-hidden border border-[#e4e0db] my-2 max-w-full flex flex-col items-center">
      {!rendered && (
        <div className="py-16 px-20 flex items-center justify-center text-xs text-[#7b7b88]">
          <Loader2 className="w-5 h-5 animate-spin mr-2 text-[#3338c9]" />
          <span>Rendering Page {pageNumber}...</span>
        </div>
      )}
      <canvas ref={canvasRef} className="block max-w-full h-auto" />
      <div className="w-full py-1.5 px-3 bg-[#f6f4f1] border-t border-[#e4e0db] flex items-center justify-between text-[11px] font-semibold text-[#7b7b88]">
        <span>Page {pageNumber}</span>
        <span>hrrydoc</span>
      </div>
    </div>
  );
};

export const PdfViewerView: React.FC<PdfViewerModalProps> = ({
  title,
  pdfUrl,
  pdfKey,
  batchName,
  subjectName,
  onBack,
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [blobUrl, setBlobUrl] = useState<string>('');
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [zoom, setZoom] = useState(100);
  const [savedOffline, setSavedOffline] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl = '';

    async function loadPdf() {
      setLoading(true);
      setError(null);
      setPdfDoc(null);
      setNumPages(0);
      try {
        const res = await fetch(pdfUrl);
        if (!res.ok) {
          throw new Error(`Failed to fetch PDF (${res.status})`);
        }
        const buf = await res.arrayBuffer();
        let bytes: Uint8Array = new Uint8Array(buf);
        if (pdfKey) {
          bytes = decryptXor28PdfBytes(bytes, pdfKey);
        }
        const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
        createdUrl = URL.createObjectURL(blob);
        if (!active) return;

        setPdfBlob(blob);
        setBlobUrl(createdUrl);

        try {
          const pdfjsLib = await loadPdfJsScript();
          if (pdfjsLib && active) {
            const loadingTask = pdfjsLib.getDocument({ data: bytes.slice(0) });
            const doc = await loadingTask.promise;
            if (active && doc) {
              setPdfDoc(doc);
              setNumPages(doc.numPages || 0);
            }
          }
        } catch {
          // Fallback to iframe
        }

        if (active) setLoading(false);
      } catch (err: any) {
        if (active) {
          setError(err?.message || 'Unable to load PDF file');
          setLoading(false);
        }
      }
    }

    loadPdf();
    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [pdfUrl, pdfKey]);

  const handleDownloadDevice = () => {
    const target = blobUrl || pdfUrl;
    const a = document.createElement('a');
    a.href = target;
    a.download = `${(title || 'hrrydoc-Notes').replace(/[^a-zA-Z0-9_-]+/g, '_')}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleSaveOffline = async () => {
    if (!pdfBlob) return;
    try {
      await saveOfflineDownload({
        id: `pdf_${Date.now()}_${title}`,
        type: 'pdf',
        title,
        batchName,
        subjectName,
        createdAt: Date.now(),
        size: pdfBlob.size,
        mimeType: 'application/pdf',
        blob: pdfBlob,
      });
      setSavedOffline(true);
    } catch {
      // ignore
    }
  };

  return (
    <div className="hd-app !max-w-[820px] !pb-8">
      {/* Top Bar */}
      <header className="hd-bar">
        <button onClick={onBack} className="hd-bar-back min-w-0 flex-1">
          <ArrowLeft className="w-5 h-5 shrink-0" />
          <span className="hd-bar-title">
            {title || 'PDF Notes'}
            {numPages > 0 ? ` (${numPages}p)` : ''}
          </span>
        </button>

        <div className="hd-bar-right">
          <button
            onClick={() => setZoom((z) => Math.max(60, z - 20))}
            className="hd-ibtn"
            title="Zoom Out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            onClick={() => setZoom((z) => Math.min(200, z + 20))}
            className="hd-ibtn"
            title="Zoom In"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          {pdfBlob && (
            <button
              onClick={handleSaveOffline}
              className="hd-ibtn"
              title={savedOffline ? 'Saved Offline' : 'Save Offline'}
            >
              {savedOffline ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-300" />
              ) : (
                <Download className="w-4 h-4" />
              )}
            </button>
          )}

          <button
            onClick={handleDownloadDevice}
            className="hd-view !bg-white !text-[#3338c9] !px-3 !py-1.5 !text-xs !shadow-none"
            title="Download PDF"
          >
            PDF
          </button>
        </div>
      </header>

      {/* Body */}
      <div className="hd-page flex flex-col items-center">
        {loading ? (
          <div className="hd-empty w-full my-8">
            <Loader2 className="w-8 h-8 text-[#3338c9] hd-spin" />
            <div>Loading PDF Notes...</div>
          </div>
        ) : error ? (
          <div className="hd-empty w-full my-8">
            <p className="hd-err">{error}</p>
            <div className="flex items-center gap-3">
              <button onClick={onBack} className="hd-view hd-ghost">
                Go Back
              </button>
              <a
                href={pdfUrl}
                target="_blank"
                rel="noreferrer"
                className="hd-view"
              >
                Open Externally
              </a>
            </div>
          </div>
        ) : pdfDoc && numPages > 0 ? (
          <div className="w-full flex flex-col items-center">
            {Array.from({ length: numPages }, (_, idx) => (
              <PdfPageCanvas
                key={idx + 1}
                pdfDoc={pdfDoc}
                pageNumber={idx + 1}
                zoom={zoom}
              />
            ))}
          </div>
        ) : (
          <div className="w-full h-[calc(100vh-88px)] flex justify-center overflow-auto">
            <iframe
              src={`${blobUrl || pdfUrl}#toolbar=1&navpanes=0`}
              title={title}
              className="w-full h-full border-0 bg-white rounded-xl"
            />
          </div>
        )}
      </div>
    </div>
  );
};
