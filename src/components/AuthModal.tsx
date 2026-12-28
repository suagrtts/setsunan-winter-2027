import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Cloud, LogOut, X } from 'lucide-react';
import { useTripStore } from '../lib/store';

export function AuthModal() {
  const {
    authModalOpen,
    closeAuthModal,
    user,
    profile,
    syncStatus,
    signOut,
    updateProfile,
  } = useTripStore();

  const [displayName, setDisplayName] = useState(profile.displayName);
  const [university, setUniversity] = useState(profile.university);
  const [busy, setBusy] = useState(false);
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

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setSuccessMsg(null);
    try {
      await updateProfile({
        displayName: displayName.trim() || 'CIT-U Student',
        university: university.trim() || 'CIT-U',
      });
      setSuccessMsg('Account details saved.');
    } finally {
      setBusy(false);
    }
  };

  if (!user) return null;

  return (
    <AnimatePresence>
      {authModalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4"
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
            initial={{ opacity: 0, scale: 0.98, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-md surface-modal p-5 sm:p-6 z-10 max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <h2
                  id="auth-modal-title"
                  className="text-lg font-semibold text-[var(--text-primary)]"
                >
                  Account
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                  Your checklist, expenses, packing list, and notes are saved to your account.
                </p>
              </div>
              <button
                type="button"
                onClick={closeAuthModal}
                aria-label="Close modal"
                className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 inline-flex items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="surface-subtle px-3.5 py-3 mb-5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Cloud className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                    {user.email}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {syncStatus === 'syncing' ? 'Saving changes…' : 'Saved online'}
                  </div>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-done)] shrink-0">
                <Check className="w-3.5 h-3.5" />
                Synced
              </span>
            </div>

            <form onSubmit={handleProfileSave} className="space-y-4">
              <div>
                <label
                  htmlFor="profile-display-name"
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  Your name (shown on poll and Group Board)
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
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  School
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
                <p className="text-xs font-medium text-[var(--accent-done)]">{successMsg}</p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="btn-secondary text-[var(--accent-urgent)]"
                >
                  <LogOut className="w-4 h-4" />
                  Sign out
                </button>
                <button type="submit" disabled={busy} className="btn-primary">
                  Save changes
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
