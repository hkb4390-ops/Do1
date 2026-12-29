import React, { useEffect, useState, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight,
  Crown,
  Heart,
  Home,
  Loader2,
  PlayCircle,
  RefreshCw,
  Search,
  Send,
  X,
  FileText,
  BookOpen,
} from 'lucide-react';
import {
  GB_IMMUTABLE_TELEGRAM_URL,
  SelectedApp,
  fetchAppxApps,
  getSavedFavoriteApps,
  saveFavoriteApps,
  saveSelectedApp,
} from '../lib/dishaApi';

interface AppSelectorModalProps {
  logoUrl: string;
  onSelectApp: (app: SelectedApp) => void;
}

const PAGE_SIZE = 48;
const HERO_BANNER_IMG = '/assets/aistudio/hrry-banner_f6935686.jpg';

const EMBLEM_PALETTES = [
  'bg-gradient-to-br from-[#ff3d77] to-[#ff9a3d] text-white ring-[#ffd54a]/50',
  'bg-gradient-to-br from-[#00b4ff] to-[#6a5cff] text-white ring-[#7dd3fc]/50',
  'bg-gradient-to-br from-[#00c781] to-[#b5e61d] text-[#111c02] ring-[#bef264]/50',
  'bg-gradient-to-br from-[#f59e0b] to-[#ea580c] text-white ring-[#fde68a]/50',
  'bg-gradient-to-br from-[#ec4899] to-[#8b5cf6] text-white ring-[#f0abfc]/50',
  'bg-gradient-to-br from-[#06b6d4] to-[#2563eb] text-white ring-[#67e8f9]/50',
];

function getAppInitials(name: string): string {
  const words = String(name || '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'AH';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function getEmblemPalette(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return EMBLEM_PALETTES[hash % EMBLEM_PALETTES.length];
}

function formatShortAppName(name: string): string {
  return String(name || '').trim().toUpperCase();
}

type DirectoryTab = 'all' | 'active' | 'saved';

export const AppSelectorModal: React.FC<AppSelectorModalProps> = ({
  logoUrl,
  onSelectApp,
}) => {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [tab, setTab] = useState<DirectoryTab>('all');
  const [bannerSlide, setBannerSlide] = useState<0 | 1>(0);
  const [apps, setApps] = useState<SelectedApp[]>([]);
  const [savedApps, setSavedApps] = useState<SelectedApp[]>(() => getSavedFavoriteApps());
  const [total, setTotal] = useState(0);
  const [allCount, setAllCount] = useState(0);
  const [activeCount, setActiveCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reqIdRef = useRef(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 180);
    return () => window.clearTimeout(t);
  }, [query]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setBannerSlide((prev) => (prev === 0 ? 1 : 0));
    }, 5200);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const loadApps = useCallback(
    async (q: string, offset: number, append: boolean, onlyActive: boolean) => {
      const myReqId = ++reqIdRef.current;
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
        setError(null);
      }
      try {
        const res = await fetchAppxApps(q, offset, PAGE_SIZE, onlyActive);
        if (myReqId !== reqIdRef.current) return;
        setApps((prev) => (append ? [...prev, ...res.items] : res.items));
        setTotal(res.total);
        setAllCount(res.allCount);
        setActiveCount(res.activeCount);
        setHasMore(res.hasMore);
        setError(null);
      } catch (err: any) {
        if (myReqId !== reqIdRef.current) return;
        setError(err?.message || 'Unable to load apps. Please retry.');
      } finally {
        if (myReqId === reqIdRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (tab === 'saved') {
      setLoading(false);
      setError(null);
      return;
    }
    loadApps(debouncedQuery, 0, false, tab === 'active');
  }, [debouncedQuery, tab, loadApps]);

  const handleChoose = (app: SelectedApp) => {
    saveSelectedApp(app);
    onSelectApp(app);
  };

  const toggleSavedApp = (app: SelectedApp, e: React.MouseEvent) => {
    e.stopPropagation();
    setSavedApps((prev) => {
      const exists = prev.some((item) => item.id === app.id);
      const next = exists ? prev.filter((item) => item.id !== app.id) : [app, ...prev];
      saveFavoriteApps(next);
      return next;
    });
  };

  const isSavedApp = (id: string) => savedApps.some((item) => item.id === id);

  const visibleSavedApps = savedApps.filter(
    (app) => !debouncedQuery || app.name.toLowerCase().includes(debouncedQuery.toLowerCase())
  );

  const displayedApps = tab === 'saved' ? visibleSavedApps : apps;

  return (
    <div className="ah-shell min-h-dvh w-full text-slate-100 relative overflow-x-clip pb-[96px]" style={{ touchAction: 'pan-y' }}>
      {/* Sticky Top Search Bar (Emerald Icon + Animated Voice Equalizer Bars) */}
      <header className="ah-search-header">
        <div className="max-w-5xl mx-auto">
          <div className="ah-search-pill">
            <Search className="w-5 h-5 text-emerald-400 shrink-0 drop-shadow-[0_0_8px_rgba(34,197,94,0.55)]" strokeWidth={1.8} />
            <input
              ref={searchInputRef}
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
              }}
              placeholder="SEARCH APP..."
              aria-label="Search coaching app"
              className="flex-1 min-w-0 bg-transparent border-0 outline-0 text-[14.5px] font-bold tracking-[0.08em] text-slate-100 placeholder:text-slate-500 uppercase"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear search"
                className="w-8 h-8 rounded-full flex items-center justify-center bg-white/8 text-slate-300 hover:text-white active:scale-90 transition-all cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => searchInputRef.current?.focus()}
                aria-label="Quick search"
                className="flex items-center justify-center gap-[3.5px] h-7 px-1 shrink-0 cursor-pointer"
              >
                <span className="ah-eq-bar" />
                <span className="ah-eq-bar" />
                <span className="ah-eq-bar" />
                <span className="ah-eq-bar" />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-3.5 sm:px-6 pt-3.5">
        {/* Hero Banner Carousel (matching screenshot cosmic banner + dots) */}
        <section className="relative rounded-[20px] overflow-hidden border border-sky-400/25 shadow-[0_14px_38px_rgba(0,0,0,0.6),0_0_30px_rgba(14,165,233,0.14)] mb-3.5">
          <div className="relative aspect-[16/8.6] sm:aspect-[21/7] w-full bg-[#040814]">
            <AnimatePresence mode="wait">
              {bannerSlide === 0 ? (
                <motion.div
                  key="slide-0"
                  initial={{ opacity: 0, scale: 1.03 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute inset-0"
                >
                  <img
                    src={HERO_BANNER_IMG}
                    alt="Appx Hrry Banner"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = 'none';
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#030712]/80 via-[#030712]/25 to-[#030712]/35" />

                  <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
                    <span className="absolute top-2.5 right-3 text-[8.5px] sm:text-[10px] font-bold tracking-[0.18em] text-sky-200/75 uppercase">
                      Anytime · Anywhere
                    </span>
                    <h1
                      data-gb-brand="1"
                      className="font-display text-[28px] sm:text-[42px] font-black tracking-[0.06em] leading-none text-white drop-shadow-[0_4px_20px_rgba(56,189,248,0.55)]"
                    >
                      APPX <span className="text-sky-300">HRRY</span>
                    </h1>
                    <p className="mt-2 font-display text-[11px] sm:text-[14px] font-extrabold tracking-[0.26em] text-amber-400 uppercase drop-shadow-[0_2px_10px_rgba(245,158,11,0.45)]">
                      All Study Apps Free
                    </p>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="slide-1"
                  initial={{ opacity: 0, scale: 1.03 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,#1e1b4b_0%,#0b1022_55%,#05070e_100%)]"
                >
                  <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
                    <div className="flex items-center gap-3 mb-2.5">
                      <div className="w-10 h-10 rounded-xl bg-orange-500/20 border border-orange-400/40 flex items-center justify-center text-orange-300">
                        <PlayCircle className="w-5 h-5" />
                      </div>
                      <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-300">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
                        <BookOpen className="w-5 h-5" />
                      </div>
                    </div>
                    <h2 className="font-display text-[22px] sm:text-[34px] font-black tracking-[0.05em] text-white">
                      WATCH &amp; READ <span className="text-orange-400">NOTES</span>
                    </h2>
                    <p className="mt-1.5 text-[11px] sm:text-[13px] font-bold tracking-[0.18em] text-slate-300 uppercase">
                      {allCount > 0 ? `${allCount.toLocaleString()}+ Apps Ready` : 'HD Lectures · Instant PDFs'}
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Pagination Dots */}
            <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-2 z-10 px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-sm">
              <button
                type="button"
                onClick={() => setBannerSlide(0)}
                aria-label="Banner slide 1"
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  bannerSlide === 0 ? 'w-5 bg-sky-400 shadow-[0_0_8px_#38bdf8]' : 'w-2 bg-white/40'
                }`}
              />
              <button
                type="button"
                onClick={() => setBannerSlide(1)}
                aria-label="Banner slide 2"
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  bannerSlide === 1 ? 'w-5 bg-sky-400 shadow-[0_0_8px_#38bdf8]' : 'w-2 bg-white/40'
                }`}
              />
            </div>
          </div>
        </section>

        {/* Split Telegram Marquee Ticker Bar (exact screenshot style) */}
        <section className="flex items-stretch rounded-xl overflow-hidden border border-sky-500/35 bg-[#0c111b] shadow-[0_8px_24px_rgba(0,0,0,0.48)] mb-5">
          <div className="flex-1 min-w-0 overflow-hidden flex items-center py-2.5 px-3">
            <div className="ah-marquee-track flex items-center gap-8 text-[12px] sm:text-[13px] font-extrabold tracking-[0.06em] text-slate-100 uppercase whitespace-nowrap">
              <span>LATEST UPDATES KE LIYE TELEGRAM JOIN KARO</span>
              <span className="text-sky-400">•</span>
              <span>APPX HRRY · FREE LIVE CLASSES &amp; NOTES</span>
              <span className="text-orange-400">•</span>
              <span>LATEST UPDATES KE LIYE TELEGRAM JOIN KARO</span>
              <span className="text-sky-400">•</span>
              <span>APPX HRRY · FREE LIVE CLASSES &amp; NOTES</span>
              <span className="text-orange-400">•</span>
            </div>
          </div>

          <a
            href={GB_IMMUTABLE_TELEGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 flex items-center gap-2.5 px-3.5 sm:px-4 py-2 bg-gradient-to-r from-[#0284c7] to-[#0ea5e9] hover:from-[#0369a1] hover:to-[#0284c7] text-white border-l border-sky-300/30 active:scale-[0.97] transition-all"
          >
            <span className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center shrink-0">
              <Send className="w-3.5 h-3.5 text-white -ml-0.5" />
            </span>
            <span className="flex flex-col leading-tight text-left">
              <small className="text-[9px] font-bold tracking-[0.12em] text-sky-100 uppercase">
                Telegram
              </small>
              <b className="font-display text-[12px] font-black tracking-[0.06em] uppercase whitespace-nowrap">
                Join Now
              </b>
            </span>
          </a>
        </section>

        {/* Clean Directory Filter Bar */}
        <div className="flex items-center justify-between gap-2 mb-5">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <button
              type="button"
              onClick={() => setTab('all')}
              className={`shrink-0 px-4 py-1.5 rounded-full font-display text-[12px] font-bold tracking-[0.04em] uppercase border transition-all tabular-nums cursor-pointer whitespace-nowrap active:scale-95 ${
                tab === 'all'
                  ? 'bg-gradient-to-r from-orange-600 to-amber-500 border-orange-300/50 text-white shadow-[0_4px_16px_rgba(234,88,12,0.4)]'
                  : 'bg-white/[0.04] border-white/10 text-slate-400 hover:text-slate-100'
              }`}
            >
              All{allCount > 0 ? ` (${allCount.toLocaleString()})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setTab('active')}
              className={`shrink-0 px-4 py-1.5 rounded-full font-display text-[12px] font-bold tracking-[0.04em] uppercase border transition-all tabular-nums cursor-pointer whitespace-nowrap active:scale-95 ${
                tab === 'active'
                  ? 'bg-gradient-to-r from-orange-600 to-amber-500 border-orange-300/50 text-white shadow-[0_4px_16px_rgba(234,88,12,0.4)]'
                  : 'bg-white/[0.04] border-white/10 text-slate-400 hover:text-slate-100'
              }`}
            >
              Active{activeCount > 0 ? ` (${activeCount.toLocaleString()})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setTab('saved')}
              className={`shrink-0 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full font-display text-[12px] font-bold tracking-[0.04em] uppercase border transition-all tabular-nums cursor-pointer whitespace-nowrap active:scale-95 ${
                tab === 'saved'
                  ? 'bg-gradient-to-r from-orange-600 to-amber-500 border-orange-300/50 text-white shadow-[0_4px_16px_rgba(234,88,12,0.4)]'
                  : 'bg-white/[0.04] border-white/10 text-slate-400 hover:text-slate-100'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${tab === 'saved' ? 'fill-white' : 'text-orange-400'}`} />
              <span>Saved ({savedApps.length})</span>
            </button>
          </div>
        </div>

        {/* VIP Bronze 2-Column App Card Grid (3–4 cols on larger screens) */}
        {loading && tab !== 'saved' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-3 gap-y-6 pt-2">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="rounded-[22px] border border-orange-500/20 bg-[#17110e] p-4 pt-7 flex flex-col items-center gap-3"
              >
                <div className="w-[68px] h-[68px] rounded-[20px] hd-skel" />
                <div className="h-3.5 w-3/4 rounded hd-skel" />
                <div className="h-9 w-full rounded-full hd-skel mt-1" />
              </div>
            ))}
          </div>
        ) : error && tab !== 'saved' ? (
          <div className="max-w-md mx-auto rounded-2xl bg-[#18120e] border border-rose-500/35 p-8 text-center">
            <p className="text-[14px] font-semibold text-rose-300">{error}</p>
            <button
              type="button"
              onClick={() => loadApps(debouncedQuery, 0, false, tab === 'active')}
              className="mt-4 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-orange-600 to-amber-500 text-white text-[13px] font-bold cursor-pointer active:scale-95 transition-transform"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Retry</span>
            </button>
          </div>
        ) : displayedApps.length === 0 ? (
          <div className="max-w-md mx-auto rounded-2xl bg-[#141110] border border-dashed border-orange-500/30 p-8 text-center">
            <p className="font-display text-[16px] font-extrabold text-white">
              {tab === 'saved' ? 'No Saved Apps Yet' : `No App Found for "${debouncedQuery}"`}
            </p>
            <p className="mt-1.5 text-[13px] text-slate-400">
              {tab === 'saved'
                ? 'Tap the heart icon on any VIP app card to pin it here.'
                : 'Try searching a shorter name or switch back to All.'}
            </p>
            {(query || tab !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setTab('all');
                }}
                className="mt-4 px-5 py-2.5 rounded-full bg-gradient-to-r from-orange-600 to-amber-500 text-white text-[13px] font-bold cursor-pointer"
              >
                Show All Apps
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-3 sm:gap-x-4 gap-y-6 sm:gap-y-7 pt-2">
              {displayedApps.map((app, index) => {
                const saved = isSavedApp(app.id);
                const isDisha = app.id === 'default';
                const palette = getEmblemPalette(app.name);
                return (
                  <article
                    key={app.id}
                    onClick={() => handleChoose(app)}
                    style={{ animationDelay: `${Math.min(index * 28, 360)}ms` }}
                    className="ah-vip-card group"
                  >
                    {/* Floating Orange VIP Crown Badge */}
                    <span className="ah-vip-badge">
                      <Crown className="w-3 h-3 fill-white stroke-white" />
                      <span>VIP</span>
                    </span>

                    {/* Save Heart Button (subtle top-right) */}
                    <button
                      type="button"
                      onClick={(e) => toggleSavedApp(app, e)}
                      aria-label={saved ? 'Remove saved app' : 'Save app'}
                      className={`absolute top-2.5 right-2.5 w-7 h-7 rounded-full flex items-center justify-center transition-all cursor-pointer active:scale-85 z-[2] ${
                        saved
                          ? 'bg-rose-500/20 text-rose-400 border border-rose-400/40'
                          : 'bg-white/5 text-slate-500 hover:text-rose-300 border border-transparent hover:border-white/10'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${saved ? 'fill-current' : ''}`} />
                    </button>

                    {/* Centered Glowing Logo Emblem */}
                    <div
                      className={`ah-app-emblem mb-3.5 ring-2 ${
                        isDisha
                          ? 'bg-white ring-orange-400/60'
                          : palette
                      }`}
                    >
                      {isDisha ? (
                        <img
                          src={logoUrl}
                          alt={app.name}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.display = 'none';
                          }}
                        />
                      ) : (
                        <span className="font-display text-[22px] font-black tracking-tight">
                          {getAppInitials(app.name)}
                        </span>
                      )}
                    </div>

                    {/* Bold Uppercase App Title */}
                    <h3 className="font-display text-[13.5px] sm:text-[14.5px] font-extrabold tracking-[0.04em] text-slate-100 leading-snug line-clamp-2 min-h-[38px] flex items-center justify-center px-1 mb-3.5 group-hover:text-amber-300 transition-colors">
                      {formatShortAppName(app.name)}
                    </h3>

                    {/* Indigo Capsule Action Button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleChoose(app);
                      }}
                      className="ah-open-btn mt-auto"
                    >
                      <span>Open This App</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                    </button>
                  </article>
                );
              })}
            </div>

            {tab !== 'saved' && hasMore && (
              <div className="mt-8 flex justify-center">
                <button
                  type="button"
                  onClick={() =>
                    loadApps(debouncedQuery, apps.length, true, tab === 'active')
                  }
                  disabled={loadingMore}
                  className="inline-flex items-center justify-center gap-2 min-w-[220px] px-6 py-3 rounded-full bg-[#1a130e] hover:bg-[#27180f] border border-orange-500/35 text-amber-200 font-display text-[13px] font-extrabold tracking-[0.06em] uppercase shadow-[0_8px_24px_rgba(0,0,0,0.45)] disabled:opacity-60 transition-all cursor-pointer active:scale-95"
                >
                  {loadingMore ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-orange-400" />
                      <span>Loading...</span>
                    </>
                  ) : (
                    <span>
                      Load More ({(total - apps.length).toLocaleString()} left)
                    </span>
                  )}
                </button>
              </div>
            )}
          </>
        )}
      </main>

      {/* Native Android Floating Bottom Navigation Dock (HOME | SAVED) */}
      <nav className="ah-bottom-dock" aria-label="Bottom Navigation">
        <button
          type="button"
          onClick={() => {
            setTab('all');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className={`ah-dock-btn ${tab !== 'saved' ? 'active' : ''}`}
        >
          <Home className="w-5 h-5" strokeWidth={1.8} />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setTab('saved');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className={`ah-dock-btn ${tab === 'saved' ? 'active' : ''}`}
        >
          <Heart className="w-5 h-5" strokeWidth={1.8} />
          <span>Saved</span>
        </button>
      </nav>
    </div>
  );
};
