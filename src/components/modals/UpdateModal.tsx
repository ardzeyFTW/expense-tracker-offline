import { useEffect, useState } from 'react';
import { CheckCircle2, Download, RefreshCw, ShieldAlert, X } from 'lucide-react';
import {
  AppUpdater,
  type AppVersionInfo,
  type DownloadProgressEvent,
  type ReleaseManifest,
} from '../../lib/otaUpdater';

interface UpdateModalProps {
  isOpen: boolean;
  current: AppVersionInfo | null;
  latest: ReleaseManifest | null;
  onClose: () => void;
}

type ModalPhase = 'prompt' | 'downloading' | 'ready' | 'permission' | 'error';

function formatBytesMB(bytes: number): string {
  if (!bytes || bytes <= 0) return '0.0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function UpdateModal({ isOpen, current, latest, onClose }: UpdateModalProps) {
  const [phase, setPhase] = useState<ModalPhase>('prompt');
  const [progress, setProgress] = useState<DownloadProgressEvent>({
    progress: 0,
    downloadedBytes: 0,
    totalBytes: 0,
  });
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    setPhase('prompt');
    setProgress({ progress: 0, downloadedBytes: 0, totalBytes: latest?.sizeBytes ?? 0 });
    setErrorMsg('');
  }, [isOpen, latest?.versionCode, latest?.sizeBytes]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    let handle: { remove: () => Promise<void> } | null = null;

    AppUpdater.addListener('downloadProgress', (ev) => {
      if (!active) return;
      setProgress(ev);
    })
      .then((h) => {
        if (active) handle = h;
        else void h.remove();
      })
      .catch(() => {});

    return () => {
      active = false;
      if (handle) void handle.remove();
    };
  }, [isOpen]);

  if (!isOpen || !latest) return null;

  const startInstall = async () => {
    try {
      const res = await AppUpdater.installDownloadedApk({
        versionCode: latest.versionCode,
      });
      if (res.needsPermission) {
        setPhase('permission');
      } else {
        setPhase('ready');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not open the installer. Please redownload.'
      );
      setPhase('error');
    }
  };

  const startDownload = async () => {
    setErrorMsg('');
    setProgress({ progress: 0, downloadedBytes: 0, totalBytes: latest.sizeBytes ?? 0 });
    setPhase('downloading');

    try {
      await AppUpdater.downloadAndVerify({
        url: latest.apkUrl,
        expectedSha256: latest.sha256,
        versionCode: latest.versionCode,
      });
      setPhase('ready');
      await startInstall();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Download failed. Please try again.';
      if (msg.toLowerCase().includes('cancel')) {
        setPhase('prompt');
      } else {
        setErrorMsg(msg);
        setPhase('error');
      }
    }
  };

  const handleCancelDownload = async () => {
    try {
      await AppUpdater.cancelDownload();
    } catch {
      // Ignore cancel errors
    }
    setPhase('prompt');
  };

  const handleOpenPermissionSettings = async () => {
    try {
      await AppUpdater.openInstallPermissionSettings();
    } catch {
      // User can also toggle in Settings manually
    }
  };

  const canClose = phase !== 'downloading';
  const progressPct = progress.progress >= 0 ? Math.min(100, Math.max(0, progress.progress)) : 0;

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/35 p-4 backdrop-blur-[3px] hig-animate-fade"
      onClick={() => {
        if (canClose) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ota-update-title"
        onClick={(e) => e.stopPropagation()}
        className="hig-animate-scale elevated-popover w-full max-w-[420px] rounded-2xl p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="ota-update-title"
              className="text-[19px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]"
            >
              {phase === 'ready'
                ? 'Ready to Install'
                : phase === 'permission'
                ? 'Allow App Installs'
                : phase === 'error'
                ? 'Update Interrupted'
                : phase === 'downloading'
                ? 'Downloading Update'
                : 'Update Available'}
            </h2>
            <p className="mt-1 text-[13px] text-[var(--text-secondary)] tabular-nums">
              v{latest.versionName}
              {current && current.versionCode > 0 ? ` (you have v${current.versionName})` : ''}
              {latest.sizeBytes ? ` · ${formatBytesMB(latest.sizeBytes)}` : ''}
            </p>
          </div>
          {canClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-tertiary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] hig-transition"
            >
              <X className="h-4 w-4" strokeWidth={2} />
            </button>
          )}
        </div>

        <div className="mt-4">
          {phase === 'prompt' && (
            <>
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/60 p-3.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                {latest.notes
                  ? latest.notes
                  : 'A newer version of Expense Tracker is ready. Your entries and Google sign-in will be kept safely.'}
              </div>
              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-[14px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] hig-transition active:scale-[0.985]"
                >
                  Later
                </button>
                <button
                  type="button"
                  onClick={() => void startDownload()}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-[14px] font-medium text-white hover:bg-[var(--accent-hover)] hig-transition active:scale-[0.985]"
                >
                  <Download className="h-4 w-4" strokeWidth={2} />
                  Download
                </button>
              </div>
            </>
          )}

          {phase === 'downloading' && (
            <>
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/60 p-4">
                <div className="mb-2 flex items-center justify-between text-[12px] font-medium text-[var(--text-secondary)] tabular-nums">
                  <span>
                    {progress.totalBytes > 0
                      ? `${formatBytesMB(progress.downloadedBytes)} / ${formatBytesMB(progress.totalBytes)}`
                      : formatBytesMB(progress.downloadedBytes)}
                  </span>
                  <span>{progress.progress >= 0 ? `${progressPct}%` : 'Downloading…'}</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-segmented)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-all duration-150"
                    style={{ width: `${progress.progress >= 0 ? progressPct : 45}%` }}
                  />
                </div>
                <p className="mt-2.5 text-[12px] text-[var(--text-tertiary)]">
                  Old update files are cleared automatically and the download is verified before install.
                </p>
              </div>
              <div className="mt-5">
                <button
                  type="button"
                  onClick={() => void handleCancelDownload()}
                  className="min-h-[42px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-[14px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] hig-transition active:scale-[0.985]"
                >
                  Cancel
                </button>
              </div>
            </>
          )}

          {phase === 'ready' && (
            <>
              <div className="flex items-start gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/60 p-3.5">
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0 text-[var(--success)]"
                  strokeWidth={2}
                />
                <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
                  Download verified cleanly. Tap <span className="font-medium text-[var(--text-primary)]">Install Update</span> to finish updating in place without losing any data.
                </p>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => void startDownload()}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-[14px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] hig-transition active:scale-[0.985]"
                >
                  <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
                  Redownload
                </button>
                <button
                  type="button"
                  onClick={() => void startInstall()}
                  className="min-h-[42px] rounded-xl bg-[var(--accent)] px-4 py-2 text-[14px] font-medium text-white hover:bg-[var(--accent-hover)] hig-transition active:scale-[0.985]"
                >
                  Install Update
                </button>
              </div>
            </>
          )}

          {phase === 'permission' && (
            <>
              <div className="flex items-start gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/60 p-3.5">
                <ShieldAlert
                  className="mt-0.5 h-5 w-5 shrink-0 text-[var(--warning)]"
                  strokeWidth={2}
                />
                <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
                  One-time Android setup: turn on <span className="font-medium text-[var(--text-primary)]">Allow from this source</span> for Expense Tracker, then return here and tap <span className="font-medium text-[var(--text-primary)]">Install Now</span>.
                </p>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleOpenPermissionSettings()}
                  className="min-h-[42px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-[14px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] hig-transition active:scale-[0.985]"
                >
                  Open Setting
                </button>
                <button
                  type="button"
                  onClick={() => void startInstall()}
                  className="min-h-[42px] rounded-xl bg-[var(--accent)] px-4 py-2 text-[14px] font-medium text-white hover:bg-[var(--accent-hover)] hig-transition active:scale-[0.985]"
                >
                  Install Now
                </button>
              </div>
            </>
          )}

          {phase === 'error' && (
            <>
              <div className="rounded-xl border border-[var(--danger)]/25 bg-[var(--danger)]/10 p-3.5 text-[13px] leading-relaxed text-[var(--danger)]">
                {errorMsg || 'Something went wrong while downloading the update.'}
              </div>
              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-[14px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] hig-transition active:scale-[0.985]"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => void startDownload()}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-[14px] font-medium text-white hover:bg-[var(--accent-hover)] hig-transition active:scale-[0.985]"
                >
                  <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
                  Retry
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
