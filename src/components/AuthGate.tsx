import React, { useState } from 'react';
import { AlertCircle, Lock, Moon, Sun } from 'lucide-react';
import { useTripStore } from '../lib/store';

type GateMode = 'signin' | 'signup';

function GateMark() {
  return (
    <svg
      width="36"
      height="36"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="64" height="64" rx="14" fill="var(--ink-solid-bg)" />
      <path
        d="M18 44V20M18 32H46M46 20V44"
        stroke="var(--ink-solid-fg)"
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      <circle
        cx="32"
        cy="32"
        r="4.5"
        fill="var(--accent-urgent)"
        stroke="var(--ink-solid-fg)"
        strokeWidth="2"
      />
    </svg>
  );
}

export function AuthGate() {
  const {
    authNotice,
    clearAuthNotice,
    isCloudEnabled,
    signInWithPassword,
    signUpWithPassword,
    theme,
    toggleTheme,
  } = useTripStore();

  const [mode, setMode] = useState<GateMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [groupCode, setGroupCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const isCituEmail = email.trim().toLowerCase().endsWith('@cit.edu');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    clearAuthNotice();

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMsg('Please enter your student email address.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg(
        mode === 'signup'
          ? 'Please choose a password with at least 6 characters.'
          : 'Password must be at least 6 characters.'
      );
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signin') {
        const res = await signInWithPassword(trimmedEmail, password);
        if (res.error) setErrorMsg(res.error);
      } else {
        const res = await signUpWithPassword(
          trimmedEmail,
          password,
          displayName,
          groupCode
        );
        if (res.error) setErrorMsg(res.error);
        else if (res.needsConfirmation) {
          setSuccessMsg(
            'Account created. Check your inbox to confirm your email, then sign in here.'
          );
        }
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <header className="w-full max-w-[1080px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-end">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="btn-ghost text-xs"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="w-4 h-4" strokeWidth={1.75} />
              Light mode
            </>
          ) : (
            <>
              <Moon className="w-4 h-4" strokeWidth={1.75} />
              Dark mode
            </>
          )}
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 pb-16 pt-2">
        <div className="w-full max-w-[410px] space-y-6">
          <div className="space-y-3 text-center">
            <div className="flex justify-center">
              <GateMark />
            </div>
            <h1 className="text-2xl font-semibold tracking-[-0.03em] text-[var(--text-primary)]">
              Osaka Winter Trip 2027
            </h1>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Private guide for participating students. Sign in with your student email to
              continue.
            </p>
          </div>

          <div className="surface-card p-6 sm:p-7 space-y-5">
            {authNotice && (
              <div
                role="alert"
                className="p-3.5 rounded-[10px] bg-[var(--bg-subtle)] border border-[var(--border-default)] text-xs text-[var(--text-secondary)] leading-relaxed flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 text-[var(--accent-urgent)] shrink-0 mt-0.5" />
                <span>{authNotice}</span>
              </div>
            )}

            {!isCloudEnabled ? (
              <div className="text-xs text-[var(--text-secondary)] leading-relaxed text-center py-4">
                Sign-in is temporarily unavailable because authentication keys are missing in
                this build.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-[10px] bg-[var(--bg-subtle)]">
                  {(
                    [
                      { id: 'signin', label: 'Sign In' },
                      { id: 'signup', label: 'Create Account' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setMode(tab.id);
                        setErrorMsg(null);
                        setSuccessMsg(null);
                        clearAuthNotice();
                      }}
                      className={`min-h-[44px] rounded-[7px] text-xs font-medium transition-colors cursor-pointer ${
                        mode === tab.id
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold border border-[var(--border-default)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                  {mode === 'signup' && (
                    <div>
                      <label
                        htmlFor="gate-name"
                        className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                      >
                        Your name
                      </label>
                      <input
                        id="gate-name"
                        type="text"
                        autoComplete="name"
                        placeholder="e.g. Kieth"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className="input-field"
                        maxLength={48}
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="gate-email"
                      className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                    >
                      Student email
                    </label>
                    <input
                      id="gate-email"
                      type="email"
                      autoComplete="email"
                      required
                      placeholder="you@cit.edu"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="input-field"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="gate-password"
                      className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                    >
                      Password
                    </label>
                    <input
                      id="gate-password"
                      type="password"
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      required
                      minLength={6}
                      placeholder="At least 6 characters"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="input-field"
                    />
                  </div>

                  {mode === 'signup' && (
                    <div>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 mb-1.5">
                        <label
                          htmlFor="gate-group-code"
                          className="block text-xs font-medium text-[var(--text-secondary)]"
                        >
                          Group code
                        </label>
                        <span className="text-[11px] text-[var(--text-muted)]">
                          {isCituEmail ? 'Optional for @cit.edu' : 'Required for non-CIT email'}
                        </span>
                      </div>
                      <input
                        id="gate-group-code"
                        type="text"
                        required={!isCituEmail}
                        placeholder="Enter trip group code"
                        value={groupCode}
                        onChange={(e) => setGroupCode(e.target.value)}
                        className="input-field font-mono-data uppercase"
                        maxLength={32}
                      />
                    </div>
                  )}

                  {errorMsg && (
                    <div
                      role="alert"
                      className="p-3 rounded-[10px] bg-[var(--bg-subtle)] border border-[var(--border-default)] text-xs font-medium text-[var(--accent-urgent)] flex items-start gap-2"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  {successMsg && (
                    <div className="p-3 rounded-[10px] bg-[var(--bg-subtle)] border border-[var(--border-default)] text-xs font-medium text-[var(--accent-done)]">
                      {successMsg}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="btn-primary w-full disabled:opacity-60"
                  >
                    {mode === 'signup'
                      ? busy
                        ? 'Creating account…'
                        : 'Create account'
                      : busy
                        ? 'Signing in…'
                        : 'Sign in'}
                  </button>
                </form>
              </>
            )}
          </div>

          <p className="flex items-center justify-center gap-1.5 text-xs text-[var(--text-muted)]">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            Trip details are hidden until you sign in.
          </p>
        </div>
      </main>
    </div>
  );
}
