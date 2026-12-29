import React, { useEffect, useState } from 'react';
import { Crown } from 'lucide-react';

interface SplashScreenProps {
  onComplete: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onComplete }) => {
  const [progress, setProgress] = useState(0);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const start = performance.now();
    const duration = 1250;
    let rafId: number;

    const tick = (now: number) => {
      const elapsed = now - start;
      const pct = Math.min(100, Math.round((elapsed / duration) * 100));
      setProgress(pct);
      if (pct < 100) {
        rafId = requestAnimationFrame(tick);
      } else {
        setExiting(true);
        window.setTimeout(onComplete, 360);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [onComplete]);

  return (
    <div className={`hd-splash ${exiting ? 'hd-leave' : ''}`}>
      <div className="hd-splash-top-badge">
        <Crown className="w-3.5 h-3.5" />
        <span>VIP Study Hub</span>
      </div>

      <div className="hd-splash-mid">
        <div className="hd-splash-logo">
          <div className="hd-splash-glow" />
          <div className="hd-ring" />
          <div className="hd-ring hd-ring2" />
          <img src="/assets/aistudio/hrry-logo_20a2e5c1.png" alt="Appx Hrry" />
        </div>

        <h1 className="font-display">
          APPX <span>HRRY</span>
        </h1>
        <p>ALL STUDY APPS · WATCH · NOTES</p>

        <div className="hd-splash-bar">
          <div style={{ width: `${progress}%` }} />
        </div>
        <small className="tabular-nums">INITIALIZING · {progress}%</small>
      </div>

      <div className="hd-splash-foot">
        Crafted for Students · Appx Hrry
      </div>
    </div>
  );
};
