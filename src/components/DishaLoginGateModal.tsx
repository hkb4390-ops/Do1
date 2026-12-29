import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  SelectedApp,
  loginDishaDirect,
  saveDishaCreds,
} from '../lib/dishaApi';

interface DishaLoginGateModalProps {
  logoUrl: string;
  selectedApp?: SelectedApp | null;
  onChangeApp?: () => void;
  allowDismiss?: boolean;
  promptMessage?: string | null;
  onDismiss?: () => void;
  onLoggedIn: () => void;
}

export const DishaLoginGateModal: React.FC<DishaLoginGateModalProps> = ({
  logoUrl,
  selectedApp,
  onChangeApp,
  allowDismiss = false,
  promptMessage = null,
  onDismiss,
  onLoggedIn,
}) => {
  const appId = selectedApp?.id || 'default';
  const appName = selectedApp?.name || 'Disha Online Classes';

  const [authMode, setAuthMode] = useState<'credentials' | 'token'>('credentials');
  const [phoneInput, setPhoneInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [userIdInput, setUserIdInput] = useState('');
  const [tokenInput, setTokenInput] = useState('');

  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setStatusMsg(null);
    setLoading(true);
    try {
      if (authMode === 'credentials') {
        await loginDishaDirect(phoneInput, passwordInput);
        setStatusMsg({
          type: 'ok',
          text: `${appName} account verified! Opening portal...`,
        });
        window.setTimeout(() => {
          onLoggedIn();
        }, 360);
      } else {
        const cleanUid = userIdInput.trim();
        const cleanTok = tokenInput.trim();
        if (!cleanUid || cleanTok.length < 25) {
          setStatusMsg({
            type: 'err',
            text: `Please enter a valid ${appName} User ID and JWT Token.`,
          });
          setLoading(false);
          return;
        }
        const checkRes = await fetch('/api/public/disha-record', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-app-id': appId,
          },
          body: JSON.stringify({ userId: cleanUid, token: cleanTok, appId }),
        });
        const checkJson = await checkRes.json().catch(() => null);
        if (!checkRes.ok || !checkJson?.success) {
          throw new Error(checkJson?.error || `Invalid ${appName} User ID or JWT Token.`);
        }
        saveDishaCreds(
          {
            userId: cleanUid,
            token: cleanTok,
            name: checkJson?.data?.name || '',
          },
          appId
        );
        setStatusMsg({
          type: 'ok',
          text: `${appName} token verified! Opening portal...`,
        });
        window.setTimeout(() => {
          onLoggedIn();
        }, 360);
      }
    } catch (err: any) {
      setStatusMsg({
        type: 'err',
        text: err?.message || `Login failed on ${appName}. Check your details.`,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={
        allowDismiss
          ? 'fixed inset-0 z-[120] bg-black/75 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto'
          : 'hd-splash !z-[90] !justify-center !p-4 overflow-y-auto'
      }
      onClick={allowDismiss && onDismiss ? onDismiss : undefined}
    >
      <div
        className="hd-sheet my-auto relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top utility bar */}
        <div className="flex items-center justify-between gap-2 mb-3">
          {onChangeApp ? (
            <button
              type="button"
              onClick={onChangeApp}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-orange-500/15 border border-white/10 hover:border-orange-400/40 text-slate-300 hover:text-amber-200 text-[11.5px] font-bold transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Change App</span>
            </button>
          ) : (
            <span />
          )}

          {allowDismiss && onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Close login modal"
              className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/12 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="hd-sheet-head">
          <img
            src={logoUrl}
            alt="hrrydoc"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = 'none';
            }}
          />
          <h3 data-gb-brand="1">{appName}</h3>
          <p>
            {promptMessage ||
              `Sign in once with your ${appName} account to access batches, lectures, test series, and PDF notes.`}
          </p>
        </div>

        <div className="hd-tabs hd-tabs2">
          <button
            type="button"
            className={authMode === 'credentials' ? 'on' : ''}
            onClick={() => {
              setAuthMode('credentials');
              setStatusMsg(null);
            }}
          >
            Mobile Login
          </button>
          <button
            type="button"
            className={authMode === 'token' ? 'on' : ''}
            onClick={() => {
              setAuthMode('token');
              setStatusMsg(null);
            }}
          >
            User ID &amp; Token
          </button>
        </div>

        {statusMsg && (
          <div className={statusMsg.type === 'ok' ? 'hd-ok mb-3' : 'hd-err mb-3'}>
            <span>{statusMsg.text}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="hd-sheet-body">
          {authMode === 'credentials' ? (
            <>
              <label>Mobile Number or Email</label>
              <input
                type="text"
                required
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="Enter registered mobile or email"
              />

              <label>Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder={`Enter your ${appName} password`}
                  className="!pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 p-1.5 text-slate-400 hover:text-amber-300 cursor-pointer"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </>
          ) : (
            <>
              <label>{appName} User ID</label>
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
                placeholder="Paste your JWT Token..."
                className="font-mono"
              />
            </>
          )}

          <button type="submit" disabled={loading} className="hd-btn">
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <span>Continue to {appName}</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-400">
          <ShieldCheck className="h-3.5 w-3.5 text-orange-400 shrink-0" />
          <span>Direct verification with {appName} API</span>
        </div>
      </div>
    </div>
  );
};
