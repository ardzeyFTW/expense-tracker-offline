import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useApp } from '../../context/AppContext';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AuthModal({ isOpen, onClose }: AuthModalProps) {
  const {
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    authError,
    clearAuthError,
  } = useApp();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [invalidField, setInvalidField] = useState<'email' | 'password' | null>(null);
  const [shakeTick, setShakeTick] = useState(0);
  const emailRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);
  const invalidTimerRef = useRef<number | null>(null);

  const triggerFieldError = (field: 'email' | 'password') => {
    setInvalidField(field);
    setShakeTick((t) => t + 1);
    (field === 'email' ? emailRef : passwordRef).current?.focus();
    if (invalidTimerRef.current) window.clearTimeout(invalidTimerRef.current);
    invalidTimerRef.current = window.setTimeout(() => {
      setInvalidField(null);
      invalidTimerRef.current = null;
    }, 950);
  };
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    clearAuthError();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [clearAuthError, isOpen, onClose]);

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    setSubmitting(true);
    try {
      const ok = await signInWithGoogle();
      if (ok) onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setSubmitting(true);
    try {
      const ok =
        mode === 'signin'
          ? await signInWithEmail(email.trim(), password)
          : await signUpWithEmail(email.trim(), password);
      if (ok) {
        setEmail('');
        setPassword('');
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div
        className="hig-animate-fade fixed inset-0 bg-black/30 backdrop-blur-[4px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="hig-animate-scale elevated-popover relative z-10 w-full max-w-sm rounded-2xl p-6">
        <div className="flex items-center justify-between mb-3">
          <h2
            id="auth-modal-title"
            className="text-[18px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]"
          >
            Connect Google Backup
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            <X className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>
        </div>

        <p className="mb-5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
          Sign in once with your Google account and your expenses stay backed up automatically — works offline too.
        </p>

        {/* Primary 1-tap Google Sign-In (works on both Android APK & Web) */}
        <button
          type="button"
          disabled={submitting}
          onClick={() => void handleGoogleSignIn()}
          className="flex h-12 w-full items-center justify-center gap-2.5 rounded-[12px] bg-[var(--accent)] px-4 text-[14px] font-medium text-white hig-transition hover:bg-[var(--accent-hover)] disabled:opacity-60 active:scale-[0.985]"
        >
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" aria-hidden="true">
            <path
              fill="#FFFFFF"
              d="M21.35 11.1H12v2.9h5.35c-.23 1.5-1.75 4.4-5.35 4.4-3.22 0-5.85-2.67-5.85-5.95s2.63-5.95 5.85-5.95c1.83 0 3.06.78 3.76 1.45l2.56-2.47C16.68 3.93 14.55 3 12 3 7.03 3 3 7.03 3 12s4.03 9 9 9c5.2 0 8.65-3.65 8.65-8.8 0-.59-.06-1.04-.15-1.1z"
            />
          </svg>
          {submitting ? 'Connecting…' : 'Continue with Google'}
        </button>

        {authError && (
          <p className="mt-3 text-[13px] font-medium text-[var(--danger)]">{authError}</p>
        )}

        {/* Optional Email & Password fallback */}
        <details className="mt-5 border-t border-[var(--border-hairline)] pt-4">
          <summary className="cursor-pointer select-none text-[12px] font-medium text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]">
            Or sign in with email
          </summary>

          <div className="mt-3.5 mb-3 grid grid-cols-2 gap-1 rounded-[10px] bg-[var(--bg-segmented)] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                clearAuthError();
              }}
              className={`min-h-[32px] rounded-lg text-[12px] font-medium hig-transition ${
                mode === 'signin'
                  ? 'bg-[var(--bg-elevated)] dark:bg-[#3A3A3C] text-[var(--text-primary)] shadow-[var(--shadow-pill)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                clearAuthError();
              }}
              className={`min-h-[32px] rounded-lg text-[12px] font-medium hig-transition ${
                mode === 'signup'
                  ? 'bg-[var(--bg-elevated)] dark:bg-[#3A3A3C] text-[var(--text-primary)] shadow-[var(--shadow-pill)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Create Account
            </button>
          </div>

          <form
            onSubmit={(e) => {
              if (!email.trim()) {
                e.preventDefault();
                triggerFieldError('email');
                return;
              }
              if (!password || (mode === 'signup' && password.length < 6)) {
                e.preventDefault();
                triggerFieldError('password');
                return;
              }
              void handleSubmit(e);
            }}
            noValidate
            className="space-y-3"
          >
            <input
              key={invalidField === 'email' ? `em-${shakeTick}` : 'em'}
              ref={emailRef}
              type="email"
              autoComplete="email"
              placeholder="Email address"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (authError) clearAuthError();
              }}
              className={`hig-input h-10 w-full px-3 text-[13px] transition-[border-color,background-color,box-shadow] duration-500 ease-out ${
                invalidField === 'email'
                  ? 'hig-shake !border-[var(--danger)] !bg-[var(--danger)]/10 !shadow-[0_0_0_3px_rgba(255,59,48,0.2)]'
                  : ''
              }`}
            />
            <input
              key={invalidField === 'password' ? `pw-${shakeTick}` : 'pw'}
              ref={passwordRef}
              type="password"
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              placeholder={mode === 'signin' ? 'Password' : 'Password (6+ chars)'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (authError) clearAuthError();
              }}
              className={`hig-input h-10 w-full px-3 text-[13px] transition-[border-color,background-color,box-shadow] duration-500 ease-out ${
                invalidField === 'password'
                  ? 'hig-shake !border-[var(--danger)] !bg-[var(--danger)]/10 !shadow-[0_0_0_3px_rgba(255,59,48,0.2)]'
                  : ''
              }`}
            />
            <button
              type="submit"
              disabled={submitting}
              className="flex h-10 w-full items-center justify-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 text-[13px] font-medium text-[var(--text-primary)] hig-transition hover:bg-[var(--bg-hover)] disabled:opacity-60"
            >
              {mode === 'signin' ? 'Sign In' : 'Create Account'}
            </button>
          </form>
        </details>
      </div>
    </div>
  );
}
