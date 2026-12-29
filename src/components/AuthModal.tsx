import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  Check,
  Cloud,
  Download,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import { useTripStore, type PrivacyAuditReport } from '../lib/store';

type AccountTab = 'profile' | 'privacy';

export function AuthModal() {
  const {
    authModalOpen,
    closeAuthModal,
    user,
    profile,
    syncStatus,
    signOut,
    updateProfile,
    privateVaultCloudMode,
    runPrivacyIntegrityAudit,
    exportMyPersonalData,
    importMyPersonalData,
    wipeLocalDeviceCache,
    wipeMyCloudPersonalData,
  } = useTripStore();

  const shouldReduceMotion = useReducedMotion();
  const [activeTab, setActiveTab] = useState<AccountTab>('profile');

  // Profile tab state
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [university, setUniversity] = useState(profile.university);
  const [busy, setBusy] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Privacy & Data tab state
  const [auditRunning, setAuditRunning] = useState(false);
  const [auditReport, setAuditReport] = useState<PrivacyAuditReport | null>(null);
  const [dataNotice, setDataNotice] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const [importing, setImporting] = useState(false);
  const [confirmResetStep, setConfirmResetStep] = useState(false);
  const [resettingCloud, setResettingCloud] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setUniversity(profile.university);
  }, [profile.displayName, profile.university]);

  // Reset transient modal notices on close or user switch
  useEffect(() => {
    if (!authModalOpen) {
      setSuccessMsg(null);
      setDataNotice(null);
      setConfirmResetStep(false);
      setActiveTab('profile');
    }
  }, [authModalOpen]);

  useEffect(() => {
    setAuditReport(null);
    setDataNotice(null);
    setConfirmResetStep(false);
  }, [user?.id]);

  useEffect(() => {
    if (!authModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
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

  const handleRunSecurityCheck = async () => {
    setAuditRunning(true);
    setDataNotice(null);
    try {
      const report = await runPrivacyIntegrityAudit();
      setAuditReport(report);
    } finally {
      setAuditRunning(false);
    }
  };

  const handleExportBackup = () => {
    const { filename, recordCount } = exportMyPersonalData();
    setDataNotice({
      kind: 'success',
      text: `Downloaded ${filename} (${recordCount} saved entries).`,
    });
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImporting(true);
    setDataNotice(null);
    try {
      const text = await file.text();
      const result = await importMyPersonalData(text);
      if (result.ok) {
        setDataNotice({ kind: 'success', text: result.summary });
      } else {
        setDataNotice({
          kind: 'error',
          text: result.error ?? 'Could not restore that backup file.',
        });
      }
    } catch {
      setDataNotice({
        kind: 'error',
        text: 'Could not read that file. Please select a valid JSON backup.',
      });
    } finally {
      setImporting(false);
    }
  };

  const handleClearDeviceCache = () => {
    const { removedKeys } = wipeLocalDeviceCache();
    setAuditReport(null);
    setDataNotice({
      kind: 'success',
      text:
        removedKeys > 0
          ? `Cleared ${removedKeys} cached local ${removedKeys === 1 ? 'item' : 'items'} and refreshed from your account.`
          : 'This device cache is already clean. Refreshed from your account.',
    });
  };

  const handleConfirmPersonalReset = async () => {
    setResettingCloud(true);
    setDataNotice(null);
    try {
      const res = await wipeMyCloudPersonalData();
      if (res.ok) {
        setConfirmResetStep(false);
        setAuditReport(null);
        setDataNotice({
          kind: 'success',
          text: 'Your personal expenses, notes, checklist progress, and study data have been reset.',
        });
      } else {
        setDataNotice({
          kind: 'error',
          text: res.error ?? 'Could not reset your personal data right now.',
        });
      }
    } finally {
      setResettingCloud(false);
    }
  };

  if (!user) return null;

  const syncSubtext =
    syncStatus === 'syncing'
      ? 'Saving changes…'
      : syncStatus === 'error'
        ? 'Offline copy on this device'
        : 'Saved online to your account';

  const syncBadge =
    syncStatus === 'syncing' ? 'Saving' : syncStatus === 'error' ? 'Offline' : 'Synced';

  return (
    <AnimatePresence>
      {authModalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-2.5 sm:p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.16 }}
            onClick={closeAuthModal}
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
          />

          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.98, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? undefined : { opacity: 0, scale: 0.98, y: 6 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-lg surface-modal z-10 max-h-[92dvh] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-4 sm:px-6 pt-5 pb-4 border-b border-[var(--border-subtle)] flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2
                  id="auth-modal-title"
                  className="text-base sm:text-lg font-semibold text-[var(--text-primary)]"
                >
                  Account & Privacy Vault
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                  Manage your student profile, check data isolation, and control your personal backup.
                </p>
              </div>
              <button
                type="button"
                onClick={closeAuthModal}
                aria-label="Close account modal"
                className="min-w-[44px] min-h-[44px] -mr-2 -mt-1 inline-flex items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Clean 2-Tab Switcher */}
            <div className="px-4 sm:px-6 pt-3.5 pb-3 border-b border-[var(--border-subtle)]">
              <div
                role="tablist"
                aria-label="Account sections"
                className="grid grid-cols-2 p-1 rounded-[10px] bg-[var(--bg-subtle)] w-full"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'profile'}
                  onClick={() => setActiveTab('profile')}
                  className={`min-h-[44px] px-3 rounded-[7px] text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    activeTab === 'profile'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold border border-[var(--border-default)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <User className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                  <span>Profile</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'privacy'}
                  onClick={() => setActiveTab('privacy')}
                  className={`min-h-[44px] px-3 rounded-[7px] text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    activeTab === 'privacy'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold border border-[var(--border-default)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                  <span>Privacy & Data</span>
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5">
              {activeTab === 'profile' ? (
                <>
                  <div className="surface-subtle px-3.5 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Cloud className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                          {user.email}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">{syncSubtext}</div>
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-medium shrink-0 ${
                        syncStatus === 'error'
                          ? 'text-[var(--accent-urgent)]'
                          : 'text-[var(--accent-done)]'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      {syncBadge}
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
                      <p role="status" className="text-xs font-medium text-[var(--accent-done)]">
                        {successMsg}
                      </p>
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
                        {busy ? 'Saving…' : 'Save changes'}
                      </button>
                    </div>
                  </form>

                  <p className="text-[11.5px] text-[var(--text-muted)] leading-relaxed pt-2 border-t border-[var(--border-subtle)] flex items-start gap-2">
                    <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      Signing out automatically clears your personal data from this device.
                    </span>
                  </p>
                </>
              ) : (
                <>
                  {/* 1. What's Private vs. Shared */}
                  <section aria-label="What is private versus shared" className="space-y-3">
                    <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                      What&apos;s private vs. shared
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="surface-subtle p-3.5 space-y-1.5 min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                          <Lock className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                          <span>Only you can see</span>
                        </div>
                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                          Expenses, packing list, checklist, day notes, AI chats, voice journal,
                          flashcards, and tax-free basket.
                        </p>
                      </div>

                      <div className="surface-subtle p-3.5 space-y-1.5 min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                          <Users className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                          <span>Shared with verified CIT-U students</span>
                        </div>
                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                          Your display name on Group Board &amp; Jan 24 poll, shared group split
                          bills (only the creator can edit or delete), and your opt-in Trains map
                          pin.
                        </p>
                      </div>
                    </div>
                  </section>

                  {/* 2. Live Security Check */}
                  <section
                    aria-label="Live security check"
                    className="rounded-[12px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                          Live Security Check
                        </h3>
                        <p className="text-[11.5px] text-[var(--text-muted)] mt-0.5">
                          Verifies your database lock and browser storage isolation in real time.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleRunSecurityCheck()}
                        disabled={auditRunning}
                        className="btn-secondary min-h-[44px] px-3 text-xs shrink-0"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${auditRunning ? 'animate-spin' : ''}`}
                        />
                        {auditRunning ? 'Checking…' : 'Run Check'}
                      </button>
                    </div>

                    {auditReport && (
                      <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] pt-1 text-xs">
                        <li className="py-2 flex items-center justify-between gap-3">
                          <span className="text-[var(--text-secondary)]">Account verified</span>
                          <span
                            className={`font-medium inline-flex items-center gap-1 ${
                              auditReport.isGroupMember
                                ? 'text-[var(--accent-done)]'
                                : 'text-[var(--accent-urgent)]'
                            }`}
                          >
                            {auditReport.isGroupMember ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                Verified student
                              </>
                            ) : (
                              'Not verified'
                            )}
                          </span>
                        </li>

                        <li className="py-2 flex items-center justify-between gap-3">
                          <span className="text-[var(--text-secondary)]">
                            Database row isolation
                          </span>
                          <span
                            className={`font-mono-data text-[11.5px] font-medium ${
                              auditReport.databaseIsolationOk
                                ? 'text-[var(--accent-done)]'
                                : 'text-[var(--accent-urgent)]'
                            }`}
                          >
                            {auditReport.foreignRowsVisibleTotal} other-student rows visible
                          </span>
                        </li>

                        <li className="py-2 flex items-center justify-between gap-3">
                          <span className="text-[var(--text-secondary)]">
                            Device storage isolation
                          </span>
                          <span
                            className={`font-mono-data text-[11.5px] font-medium ${
                              auditReport.deviceStorage.isClean
                                ? 'text-[var(--accent-done)]'
                                : 'text-[var(--accent-urgent)]'
                            }`}
                          >
                            {auditReport.deviceStorage.isClean
                              ? `Clean · ${auditReport.deviceStorage.ownKeyCount} own keys`
                              : `${auditReport.deviceStorage.legacyGlobalLeaks.length + auditReport.deviceStorage.otherUserNamespaces.length + auditReport.deviceStorage.sessionLeaks.length} issue(s) found`}
                          </span>
                        </li>

                        <li className="py-2 flex items-center justify-between gap-3">
                          <span className="text-[var(--text-secondary)]">
                            Cross-device private vault
                          </span>
                          <span className="text-[11.5px] font-medium text-[var(--text-primary)]">
                            {auditReport.privateVaultCloudMode === 'cloud' ||
                            auditReport.migration004Active
                              ? 'Synced online'
                              : 'Device only'}
                          </span>
                        </li>
                      </ul>
                    )}

                    {!auditReport && (
                      <div className="text-[11.5px] text-[var(--text-muted)] pt-1 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                        <span>Cross-device private vault</span>
                        <span className="font-medium text-[var(--text-secondary)]">
                          {privateVaultCloudMode === 'cloud' ? 'Synced online' : 'Device only'}
                        </span>
                      </div>
                    )}
                  </section>

                  {/* 3. Your Data Controls */}
                  <section aria-label="Your data controls" className="space-y-3">
                    <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                      Your Data Controls
                    </h3>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/json,.json"
                      onChange={(e) => void handleImportFileChange(e)}
                      className="sr-only"
                      aria-label="Choose backup JSON file"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={handleExportBackup}
                        className="btn-secondary w-full text-xs"
                      >
                        <Download className="w-4 h-4 shrink-0" />
                        Export JSON Backup
                      </button>

                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={importing}
                        className="btn-secondary w-full text-xs"
                      >
                        <Upload className="w-4 h-4 shrink-0" />
                        {importing ? 'Restoring…' : 'Restore Backup'}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleClearDeviceCache}
                      className="btn-secondary w-full text-xs justify-between px-3.5"
                    >
                      <span>Clear This Device</span>
                      <span className="text-[11px] text-[var(--text-muted)] font-normal">
                        For shared phones or laptops
                      </span>
                    </button>

                    {!confirmResetStep ? (
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmResetStep(true);
                          setDataNotice(null);
                        }}
                        className="btn-ghost w-full justify-start text-xs text-[var(--accent-urgent)] px-3"
                      >
                        <Trash2 className="w-4 h-4 shrink-0" />
                        Reset My Personal Data
                      </button>
                    ) : (
                      <div className="surface-subtle p-3.5 space-y-3">
                        <div className="flex items-start gap-2 text-xs text-[var(--text-primary)]">
                          <AlertCircle className="w-4 h-4 text-[var(--accent-urgent)] shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <div className="font-semibold">Reset all your personal trip data?</div>
                            <p className="text-[11.5px] text-[var(--text-secondary)] leading-relaxed">
                              This clears your expenses, checklist progress, custom packing items,
                              day notes, study progress, and voice journal. Your display name,
                              school, and group access stay intact.
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmResetStep(false)}
                            disabled={resettingCloud}
                            className="btn-secondary min-h-[44px] px-3 text-xs"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleConfirmPersonalReset()}
                            disabled={resettingCloud}
                            className="btn-primary min-h-[44px] px-3.5 text-xs"
                          >
                            {resettingCloud ? 'Resetting…' : 'Confirm Reset'}
                          </button>
                        </div>
                      </div>
                    )}

                    {dataNotice && (
                      <div
                        role={dataNotice.kind === 'error' ? 'alert' : 'status'}
                        className={`text-xs leading-relaxed pt-1 font-medium ${
                          dataNotice.kind === 'error'
                            ? 'text-[var(--accent-urgent)]'
                            : 'text-[var(--accent-done)]'
                        }`}
                      >
                        {dataNotice.text}
                      </div>
                    )}
                  </section>
                </>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
