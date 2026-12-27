import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  HardDrive,
  LogOut,
  Mail,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useTripStore } from '../lib/store';

type AuthMode = 'signin' | 'signup' | 'magic';

export function AuthModal() {
  const {
    authModalOpen,
    authNotice,
    clearAuthNotice,
    closeAuthModal,
    user,
    profile,
    syncStatus,
    isCloudEnabled,
    signInWithPassword,
    signUpWithPassword,
    signInWithMagicLink,
    signOut,
    updateProfile,
  } = useTripStore();

  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [university, setUniversity] = useState(profile.university);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setUniversity(profile.university);
  }, [profile.displayName, profile.university]);

  useEffect(() => {
    if (!authModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAuthModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authModalOpen, closeAuthModal]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    clearAuthNotice();
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMsg('Please enter your email address.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'magic') {
        const res = await signInWithMagicLink(trimmedEmail);
        if (res.error) setErrorMsg(res.error);
        else setSuccessMsg('Magic sign-in link sent! Check your inbox and open it on this device.');
      } else if (mode === 'signin') {
        if (password.length < 6) {
          setErrorMsg('Password must be at least 6 characters.');
          return;
        }
        const res = await signInWithPassword(trimmedEmail, password);
        if (res.error) setErrorMsg(res.error);
        else closeAuthModal();
      } else {
        if (password.length < 6) {
          setErrorMsg('Choose a password with at least 6 characters.');
          return;
        }
        const res = await signUpWithPassword(trimmedEmail, password, displayName);
        if (res.error) setErrorMsg(res.error);
        else if (res.needsConfirmation) {
          setSuccessMsg('Account created! Confirm your email address to activate cloud sync.');
        } else {
          closeAuthModal();
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setSuccessMsg(null);
    try {
      await updateProfile({
        displayName: displayName.trim() || 'CIT-U Delegate',
        university: university.trim() || 'CIT-U',
      });
      setSuccessMsg('Profile details saved.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {authModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={closeAuthModal}
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-md surface-modal p-6 z-10 max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <h2
                  id="auth-modal-title"
                  className="text-lg font-bold text-[var(--text-primary)]"
                >
                  {user ? 'Cloud Sync & Profile' : 'Sync Across Devices'}
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  {user
                    ? 'Your checklist, expenses, packing list, and day notes sync automatically.'
                    : 'Everything already saves locally here. Sign in to sync across phone & laptop and post live to the CIT-U board.'}
                </p>
              </div>
              <button
                type="button"
                onClick={closeAuthModal}
                aria-label="Close modal"
                className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 inline-flex items-center justify-center rounded-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Status Strip */}
            <div className="surface-subtle p-3 mb-5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {user ? (
                  <Cloud className="w-4 h-4 text-[var(--accent-emerald)] shrink-0" />
                ) : (
                  <HardDrive className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    {user ? user.email : 'Browser Local Storage Active'}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {user
                      ? syncStatus === 'synced'
                        ? 'Supabase Realtime connected'
                        : syncStatus === 'syncing'
                          ? 'Syncing changes…'
                          : 'Cloud connected'
                      : isCloudEnabled
                        ? 'Supabase ready for instant sync'
                        : 'Running in offline-first local mode'}
                  </div>
                </div>
              </div>
              {user && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-emerald)] shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Synced
                </span>
              )}
            </div>

            {user ? (
              <form onSubmit={handleProfileSave} className="space-y-4">
                <div>
                  <label
                    htmlFor="profile-display-name"
                    className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
                  >
                    Display Name (shown on Poll & Cohort Board)
                  </label>
                  <input
                    id="profile-display-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="input-field"
                    maxLength={48}
                  />
                </div>

                <div>
                  <label
                    htmlFor="profile-university"
                    className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
                  >
                    University / Delegation
                  </label>
                  <input
                    id="profile-university"
                    type="text"
                    value={university}
                    onChange={(e) => setUniversity(e.target.value)}
                    className="input-field"
                    maxLength={48}
                  />
                </div>

                {successMsg && (
                  <p className="text-xs font-medium text-[var(--accent-emerald)]">{successMsg}</p>
                )}

                <div className="flex items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    className="btn-secondary text-[var(--accent-vermilion)]"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign Out
                  </button>
                  <button type="submit" disabled={busy} className="btn-emerald">
                    Save Profile
                  </button>
                </div>
              </form>
            ) : !isCloudEnabled ? (
              <form onSubmit={handleProfileSave} className="space-y-4">
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Cloud environment keys are not configured in this build yet, so your trip checklist,
                  expenses, packing progress, and notes stay safely stored in this browser.
                </p>
                <div>
                  <label
                    htmlFor="local-display-name"
                    className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
                  >
                    Your Local Display Name
                  </label>
                  <input
                    id="local-display-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="input-field"
                    maxLength={48}
                  />
                </div>
                {successMsg && (
                  <p className="text-xs font-medium text-[var(--accent-emerald)]">{successMsg}</p>
                )}
                <button type="submit" disabled={busy} className="btn-emerald w-full">
                  Update Display Name
                </button>
              </form>
            ) : (
              <div>
                {authNotice && (
                  <div
                    role="alert"
                    className="mb-4 p-3.5 rounded-[12px] bg-[var(--accent-vermilion-soft)] border border-[var(--accent-vermilion-border)] text-xs text-[var(--accent-vermilion)] leading-relaxed flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{authNotice}</span>
                  </div>
                )}

                {/* Mode Switcher — Concentric Radius (outer 12px, pad 4px -> inner 8px) */}
                <div className="grid grid-cols-3 gap-1 p-1 rounded-[12px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] mb-5">
                  {(
                    [
                      { id: 'signin', label: 'Sign In' },
                      { id: 'signup', label: 'Create' },
                      { id: 'magic', label: 'Magic Link' },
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
                      className={`min-h-[44px] rounded-[8px] text-xs font-semibold transition-colors cursor-pointer ${
                        mode === tab.id
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-default)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <form onSubmit={handleAuthSubmit} className="space-y-3.5">
                  {mode === 'signup' && (
                    <div>
                      <label
                        htmlFor="auth-display-name"
                        className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
                      >
                        Display Name
                      </label>
                      <input
                        id="auth-display-name"
                        type="text"
                        placeholder="e.g. Kieth (CIT-U)"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className="input-field"
                        maxLength={48}
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="auth-email"
                      className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
                    >
                      Email Address
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      autoComplete="email"
                      required
                      placeholder="you@cit.edu"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="input-field"
                    />
                  </div>

                  {mode !== 'magic' && (
                    <div>
                      <label
                        htmlFor="auth-password"
                        className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
                      >
                        Password
                      </label>
                      <input
                        id="auth-password"
                        type="password"
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        required
                        minLength={6}
                        placeholder="Minimum 6 characters"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="input-field"
                      />
                    </div>
                  )}

                  {errorMsg && (
                    <div
                      role="alert"
                      className="p-3 rounded-[10px] bg-[var(--accent-vermilion-soft)] border border-[var(--accent-vermilion-border)] text-xs font-medium text-[var(--accent-vermilion)]"
                    >
                      {errorMsg}
                    </div>
                  )}

                  {successMsg && (
                    <div className="p-3 rounded-[10px] bg-[var(--accent-emerald-soft)] border border-[var(--accent-emerald-border)] text-xs font-medium text-[var(--accent-emerald)]">
                      {successMsg}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="btn-emerald w-full mt-2 disabled:opacity-60"
                  >
                    {mode === 'magic' ? (
                      <>
                        <Mail className="w-4 h-4" />
                        {busy ? 'Sending link…' : 'Send Magic Sign-In Link'}
                      </>
                    ) : mode === 'signup' ? (
                      busy ? 'Creating account…' : 'Create Sync Account'
                    ) : busy ? (
                      'Signing in…'
                    ) : (
                      'Sign In & Sync'
                    )}
                  </button>

                  <p className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] pt-1">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    Protected by Row-Level Security — only you can view your personal checklist,
                    expenses, and notes.
                  </p>
                </form>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
