import React, { useState } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { loginDishaDirect, saveDishaCreds } from '../lib/dishaApi';

interface DishaLoginGateModalProps {
  logoUrl: string;
  onLoggedIn: () => void;
}

export const DishaLoginGateModal: React.FC<DishaLoginGateModalProps> = ({
  logoUrl,
  onLoggedIn,
}) => {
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
          text: 'Disha account verified! Opening hrrydoc...',
        });
        window.setTimeout(() => {
          onLoggedIn();
        }, 380);
      } else {
        const cleanUid = userIdInput.trim();
        const cleanTok = tokenInput.trim();
        if (!cleanUid || cleanTok.length < 25) {
          setStatusMsg({
            type: 'err',
            text: 'Please enter a valid Disha User ID and JWT Token.',
          });
          setLoading(false);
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
        setStatusMsg({
          type: 'ok',
          text: 'Disha token verified! Opening hrrydoc...',
        });
        window.setTimeout(() => {
          onLoggedIn();
        }, 380);
      }
    } catch (err: any) {
      setStatusMsg({
        type: 'err',
        text: err?.message || 'Disha login failed. Check your details.',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="hd-splash !z-[90] !justify-center !p-4 overflow-y-auto">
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
            Sign in with your Disha Online Classes account to access live schedules, lectures, and PDF notes.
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
                  placeholder="Enter your Disha password"
                  className="!pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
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
                placeholder="Paste your Disha JWT Token..."
                className="font-mono"
              />
            </>
          )}

          <button type="submit" disabled={loading} className="hd-btn">
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <span>Continue to hrrydoc</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] font-medium text-[#7b7b88]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#3338c9] shrink-0" />
          <span>Protected direct verification with Disha API</span>
        </div>
      </div>
    </div>
  );
};
