import { useEffect, useMemo, useRef, useState } from 'react';
import { Menu, Search, X } from 'lucide-react';
import { useApp } from './context/AppContext';
import { Sidebar } from './components/layout/Sidebar';
import { HomeDashboard } from './components/home/HomeDashboard';
import { TrackerView } from './components/tracker/TrackerView';
import { EntryInspectorSheet } from './components/tracker/EntryInspectorSheet';
import { SettingsView } from './components/settings/SettingsView';
import { CreateTrackerModal } from './components/modals/CreateTrackerModal';
import { CreateFolderModal } from './components/modals/CreateFolderModal';
import { GlobalSearchModal } from './components/modals/GlobalSearchModal';
import { AuthModal } from './components/modals/AuthModal';
import { AccountModal } from './components/modals/AccountModal';
import { UpdateModal } from './components/modals/UpdateModal';
import {
  checkForOtaUpdate,
  cleanupOldOtaApks,
  getInstalledVersion,
  isOtaSupported,
  type AppVersionInfo,
  type ReleaseManifest,
} from './lib/otaUpdater';
import type { ActiveView, ExpenseEntry, Folder, Tracker } from './types';

export default function App() {
  const { trackers, toast, dismissToast, showToast } = useApp();
  const mainRef = useRef<HTMLElement | null>(null);

  const [activeView, setActiveView] = useState<ActiveView>({ kind: 'home' });
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Modals & sheets
  const [searchOpen, setSearchOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [otaCurrent, setOtaCurrent] = useState<AppVersionInfo | null>(null);
  const [otaLatest, setOtaLatest] = useState<ReleaseManifest | null>(null);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [trackerModalOpen, setTrackerModalOpen] = useState(false);
  const [editingTracker, setEditingTracker] = useState<Tracker | null>(null);
  const [defaultTrackerFolderId, setDefaultTrackerFolderId] = useState<string | null>(null);

  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<Folder | null>(null);

  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<ExpenseEntry | null>(null);
  const [prefillDate, setPrefillDate] = useState<string | null>(null);

  // Reset only the right pane scroll position when switching views
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [activeView]);

  // Global keyboard shortcut Cmd/Ctrl + K
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Clean up old OTA APKs & silently check for updates on launch (native Android only)
  useEffect(() => {
    if (!isOtaSupported()) return;
    let cancelled = false;
    void cleanupOldOtaApks();
    void getInstalledVersion()
      .then((ver) => {
        if (!cancelled) setOtaCurrent(ver);
      })
      .catch(() => {});

    const timer = window.setTimeout(() => {
      if (!navigator.onLine) return;
      void checkForOtaUpdate()
        .then((res) => {
          if (cancelled) return;
          setOtaCurrent(res.current);
          if (res.available && res.latest) {
            setOtaLatest(res.latest);
            setUpdateModalOpen(true);
          }
        })
        .catch(() => {
          // Stay silent on background launch check errors
        });
    }, 1500);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  const handleManualUpdateCheck = async () => {
    if (!isOtaSupported()) {
      showToast('You are using the web version — it updates automatically.');
      return;
    }
    if (!navigator.onLine) {
      showToast('No internet connection right now. Please try again when online.');
      return;
    }
    try {
      const res = await checkForOtaUpdate();
      setOtaCurrent(res.current);
      if (res.available && res.latest) {
        setOtaLatest(res.latest);
        setUpdateModalOpen(true);
      } else {
        showToast(`You're on the latest version (v${res.current.versionName}).`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not check for updates.');
    }
  };

  const activeTracker = useMemo(() => {
    if (activeView.kind !== 'tracker') return null;
    return trackers.find((t) => t.id === activeView.trackerId) ?? null;
  }, [activeView, trackers]);

  const handleOpenCreateTracker = (folderId: string | null = null) => {
    setEditingTracker(null);
    setDefaultTrackerFolderId(folderId);
    setTrackerModalOpen(true);
  };

  const handleOpenEditTracker = (tracker: Tracker) => {
    setEditingTracker(tracker);
    setDefaultTrackerFolderId(tracker.folderId);
    setTrackerModalOpen(true);
  };

  const handleOpenCreateFolder = () => {
    setEditingFolder(null);
    setFolderModalOpen(true);
  };

  const handleOpenEditFolder = (folder: Folder) => {
    setEditingFolder(folder);
    setFolderModalOpen(true);
  };

  const handleOpenNewEntry = (dateISO?: string) => {
    setEditingEntry(null);
    setPrefillDate(dateISO ?? null);
    setInspectorOpen(true);
  };

  const handleOpenEditEntry = (entry: ExpenseEntry) => {
    setEditingEntry(entry);
    setPrefillDate(null);
    setInspectorOpen(true);
  };

  const currentViewTitle =
    activeView.kind === 'home'
      ? 'Overview'
      : activeView.kind === 'settings'
      ? 'Settings'
      : activeTracker?.name ?? 'Tracker';

  return (
    <div className="flex h-dvh w-screen overflow-hidden overscroll-none bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Sidebar
        activeView={activeView}
        onNavigate={setActiveView}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenAuth={() => setAuthOpen(true)}
        onOpenAccount={() => setAccountOpen(true)}
        onCreateTracker={handleOpenCreateTracker}
        onCreateFolder={handleOpenCreateFolder}
        onEditFolder={handleOpenEditFolder}
      />

      <div className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        {/* Mobile / Portrait Top Bar */}
        <header className="glass-sidebar z-30 flex min-h-[56px] shrink-0 items-center justify-between border-b border-[var(--border-hairline)] px-4 pt-safe lg:hidden">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open menu"
            className="flex h-10 w-10 items-center justify-center rounded-[10px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Menu className="h-5 w-5" strokeWidth={1.75} />
          </button>
          <span className="truncate px-2 text-[15px] font-semibold tracking-[-0.01em]">
            {currentViewTitle}
          </span>
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Search"
            className="flex h-10 w-10 items-center justify-center rounded-[10px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Search className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>
        </header>

        {/* Only the right content pane scrolls / stretches */}
        <main
          ref={mainRef}
          style={{ paddingBottom: 'calc(7rem + env(safe-area-inset-bottom))' }}
          className="flex-1 overflow-y-auto overscroll-y-auto px-4 pt-6 sm:px-6 lg:px-8"
        >
          {activeView.kind === 'home' && (
            <HomeDashboard
              onAddEntry={handleOpenNewEntry}
              onEditEntry={handleOpenEditEntry}
            />
          )}

          {activeView.kind === 'settings' && (
            <SettingsView
              onOpenAuth={() => setAuthOpen(true)}
              onCheckForUpdates={handleManualUpdateCheck}
              appVersionLabel={
                otaCurrent && otaCurrent.versionCode > 0
                  ? `v${otaCurrent.versionName}`
                  : isOtaSupported()
                  ? 'v1.0'
                  : 'Web'
              }
            />
          )}

          {activeView.kind === 'tracker' && activeTracker ? (
            <TrackerView
              tracker={activeTracker}
              onEditTracker={handleOpenEditTracker}
              onAddEntry={() => handleOpenNewEntry()}
              onEditEntry={handleOpenEditEntry}
              onDeletedTracker={() => setActiveView({ kind: 'home' })}
            />
          ) : (
            activeView.kind === 'tracker' && (
              <div className="mx-auto max-w-md py-16 text-center">
                <p className="text-[15px] text-[var(--text-secondary)]">
                  This tracker is no longer available.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveView({ kind: 'home' })}
                  className="mt-4 rounded-full bg-[var(--accent)] px-5 py-2.5 text-[14px] font-medium text-white hover:bg-[var(--accent-hover)]"
                >
                  Back to Overview
                </button>
              </div>
            )
          )}
        </main>
      </div>

      {/* Floating Toast / Undo bar */}
      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className="hig-animate-toast fixed bottom-6 left-1/2 z-[80] flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-full border border-[var(--border-hairline)] bg-[var(--text-primary)] px-4 py-2.5 text-[13px] font-medium text-[var(--bg-surface)] shadow-xl"
        >
          <span className="truncate">{toast.message}</span>
          {toast.onUndo && toast.undoLabel && (
            <button
              type="button"
              onClick={() => {
                toast.onUndo?.();
                dismissToast();
              }}
              className="shrink-0 font-semibold text-[#5AC8FA] hover:underline"
            >
              {toast.undoLabel}
            </button>
          )}
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss notification"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full opacity-70 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" strokeWidth={2} />
          </button>
        </div>
      )}

      {/* Dedicated Entry Popup & Modals */}
      <EntryInspectorSheet
        isOpen={inspectorOpen}
        entry={editingEntry}
        defaultTrackerId={activeTracker?.id ?? trackers[0]?.id ?? null}
        defaultDate={prefillDate}
        onClose={() => setInspectorOpen(false)}
      />

      <CreateTrackerModal
        isOpen={trackerModalOpen}
        editingTracker={editingTracker}
        defaultFolderId={defaultTrackerFolderId}
        onClose={() => setTrackerModalOpen(false)}
        onSaved={(t) => setActiveView({ kind: 'tracker', trackerId: t.id })}
      />

      <CreateFolderModal
        isOpen={folderModalOpen}
        editingFolder={editingFolder}
        onClose={() => setFolderModalOpen(false)}
      />

      <GlobalSearchModal
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectTracker={(trackerId) => setActiveView({ kind: 'tracker', trackerId })}
        onSelectEntry={(entry) => {
          setActiveView({ kind: 'tracker', trackerId: entry.trackerId });
          handleOpenEditEntry(entry);
        }}
      />

      <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} />

      <AccountModal isOpen={accountOpen} onClose={() => setAccountOpen(false)} />

      <UpdateModal
        isOpen={updateModalOpen}
        current={otaCurrent}
        latest={otaLatest}
        onClose={() => setUpdateModalOpen(false)}
      />
    </div>
  );
}
