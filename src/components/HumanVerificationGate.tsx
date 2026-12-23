import React, { useMemo, useState } from 'react';
import { Check, Loader2, ShieldCheck } from 'lucide-react';
import { GB_IMMUTABLE_BRAND } from '../lib/dishaApi';

interface HumanVerificationGateProps {
  logoUrl: string;
  onVerified: () => void;
}

export const HumanVerificationGate: React.FC<HumanVerificationGateProps> = ({
  logoUrl,
  onVerified,
}) => {
  const [status, setStatus] = useState<'idle' | 'checking' | 'verified' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const rayId = useMemo(
    () => Math.random().toString(16).slice(2, 18).padEnd(16, '0'),
    []
  );

  const handleVerifyClick = async () => {
    if (status === 'checking' || status === 'verified') return;
    setErrorMsg(null);
    setStatus('checking');

    try {
      const [res] = await Promise.all([
        fetch('/api/public/cf-challenge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            brand: GB_IMMUTABLE_BRAND,
            webdriver: Boolean(typeof navigator !== 'undefined' && (navigator as any).webdriver),
            rayId,
            ts: Date.now(),
          }),
        }),
        new Promise((resolve) => window.setTimeout(resolve, 650)),
      ]);

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success || !data?.clearanceToken) {
        throw new Error(data?.error || 'Security check failed. Please try again.');
      }

      try {
        sessionStorage.setItem('gb_cf_clearance', data.clearanceToken);
        sessionStorage.setItem('hrry_human_verified_v1', '1');
      } catch {
        // ignore storage errors
      }

      setStatus('verified');
      window.setTimeout(() => {
        onVerified();
      }, 480);
    } catch (err: any) {
      setStatus('error');
      setErrorMsg(err?.message || 'Verification failed. Tap to retry.');
    }
  };

  return (
    <div className="hd-splash !z-[95] !justify-center !p-4 overflow-y-auto">
      <div className="hd-sheet my-auto">
        <div className="hd-sheet-head">
          <img
            src={logoUrl}
            alt="hrrydoc"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = 'none';
            }}
          />
          <h3 data-gb-brand="1">hrrydoc</h3>
          <p>
            Checking if the site connection is secure before continuing to hrrydoc.
          </p>
        </div>

        <button
          type="button"
          onClick={handleVerifyClick}
          disabled={status === 'checking' || status === 'verified'}
          className={`hd-cf-box ${status === 'verified' ? 'ok' : ''} ${status === 'error' ? 'err' : ''}`}
        >
          <span className="hd-cf-left">
            <span className="hd-cf-check">
              {status === 'checking' ? (
                <Loader2 className="w-4 h-4 hd-spin text-[#3338c9]" />
              ) : status === 'verified' ? (
                <Check className="w-4 h-4 text-white stroke-[3]" />
              ) : null}
            </span>
            <span className="hd-cf-label">
              {status === 'checking'
                ? 'Verifying...'
                : status === 'verified'
                ? 'Success!'
                : status === 'error'
                ? 'Tap to retry'
                : 'Verify you are human'}
            </span>
          </span>

          <span className="hd-cf-brand">
            <ShieldCheck className="w-5 h-5 text-[#f48120]" />
            <small>Security</small>
          </span>
        </button>

        {errorMsg && (
          <p className="hd-err !mt-3">{errorMsg}</p>
        )}

        <div className="mt-4 pt-3 border-t border-slate-200/80 text-center space-y-1">
          <p className="text-[11px] font-semibold text-slate-500">
            Ray ID: <span className="font-mono text-slate-700">{rayId}</span>
          </p>
          <p className="text-[10.5px] font-medium text-slate-400">
            Performance &amp; security by Cloudflare • hrrydoc Shield
          </p>
        </div>
      </div>
    </div>
  );
};
