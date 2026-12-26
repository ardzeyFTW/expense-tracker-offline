import { useEffect, useState } from 'react';
import { LogOut, RefreshCw, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatLastSynced } from '../../lib/offlineSync';

interface AccountModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AccountModal({ isOpen, onClose }: AccountModalProps) {
  const {
    user,
    isOnline,
    syncStatus,
    pendingCount,
    lastSyncedAt,
    syncNow,
    signOut,
  } = useApp();
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setConfirmingSignOut(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmingSignOut) setConfirmingSignOut(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmingSignOut, isOpen, onClose]);

  if (!isOpen || !user) return null;

  const statusMeta = (() => {
    if (syncStatus === 'syncing') {
      return { dot: 'var(--accent)', label: 'Syncing now…' };
    }
    if (!isOnline || syncStatus === 'offline_queued') {
      return {
        dot: 'var(--warning)',
        label:
          pendingCount > 0
            ? `Offline · ${pendingCount} change${pendingCount === 1 ? '' : 's'} waiting`
            : 'Offline · Saved on tablet',
      };
    }
    if (syncStatus === 'sync_error') {
      return { dot: 'var(--warning)', label: 'Will retry sync automatically' };
    }
    return { dot: 'var(--success)', label: 'Backed up & synced' };
  })();

  const handleConfirmSignOut = async () => {
    setConfirmingSignOut(false);
    onClose();
    await signOut();
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
    >
      <div
        className="hig-animate-fade fixed inset-0 bg-black/30 backdrop-blur-[4px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="hig-animate-scale elevated-popover relative z-10 w-full max-w-sm rounded-2xl p-6">
        <div className="mb-5 flex items-center justify-between">
          <h2
            id="account-modal-title"
            className="text-[17px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]"
          >
            Account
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

        {/* Profile */}
        <div className="flex items-center gap-3.5">
          {user.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName ?? 'User avatar'}
              className="h-12 w-12 shrink-0 rounded-full border border-[var(--border-hairline)] object-cover"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[18px] font-semibold text-[var(--accent)]">
              {(user.displayName || user.email || 'U')[0].toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold text-[var(--text-primary)]">
              {user.displayName || 'Google Account'}
            </p>
            <p className="truncate text-[13px] text-[var(--text-secondary)]">
              {user.email}
            </p>
          </div>
        </div>

        {/* Sync status */}
        <div className="mt-5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-3.5">
          <div className="flex items-center gap-2 text-[13px] font-medium text-[var(--text-primary)]">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: statusMeta.dot }}
            />
            <span>{statusMeta.label}</span>
          </div>
          <p className="mt-1 pl-4 text-[12px] text-[var(--text-tertiary)] tabular-nums">
            Last synced: {formatLastSynced(lastSyncedAt)}
          </p>
        </div>

        {/* Actions */}
        {!confirmingSignOut ? (
          <div className="mt-5 space-y-2">
            <button
              type="button"
              disabled={!isOnline || syncStatus === 'syncing'}
              onClick={() => void syncNow()}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 text-[14px] font-medium text-[var(--text-primary)] hig-transition hover:bg-[var(--bg-hover)] disabled:opacity-50 active:scale-[0.985]"
            >
              <RefreshCw
                className={`h-4 w-4 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
                strokeWidth={1.75}
              />
              Sync Now
            </button>
            <button
              type="button"
              onClick={() => setConfirmingSignOut(true)}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-[10px] border border-[var(--danger)]/25 bg-[var(--danger)]/10 px-4 text-[14px] font-medium text-[var(--danger)] hig-transition hover:bg-[var(--danger)]/15 active:scale-[0.985]"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.75} />
              Sign Out
            </button>
          </div>
        ) : (
          <div className="mt-5 rounded-xl border border-[var(--danger)]/25 bg-[var(--danger)]/5 p-3.5">
            <p className="text-[13px] font-medium text-[var(--text-primary)]">
              Sign out of cloud backup?
            </p>
            <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
              Your expenses stay safely on this tablet. Cloud sync will pause until you sign back in.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmingSignOut(false)}
                className="flex h-10 w-full items-center justify-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] hig-transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmSignOut()}
                className="flex h-10 w-full items-center justify-center rounded-[10px] bg-[var(--danger)] text-[13px] font-medium text-white hover:opacity-90 hig-transition"
              >
                Sign Out
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
