import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Folder as FolderIcon,
  FolderPlus,
  LayoutDashboard,
  LogIn,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { ActiveView, Folder, Tracker } from '../../types';
import { ConfirmModal } from '../modals/ConfirmModal';

interface SidebarProps {
  activeView: ActiveView;
  onNavigate: (view: ActiveView) => void;
  isOpen: boolean;
  onClose: () => void;
  onOpenSearch: () => void;
  onOpenAuth: () => void;
  onOpenAccount: () => void;
  onCreateTracker: (folderId?: string | null) => void;
  onCreateFolder: () => void;
  onEditFolder: (folder: Folder) => void;
}

export function Sidebar({
  activeView,
  onNavigate,
  isOpen,
  onClose,
  onOpenSearch,
  onOpenAuth,
  onOpenAccount,
  onCreateTracker,
  onCreateFolder,
  onEditFolder,
}: SidebarProps) {
  const {
    user,
    isFirebaseConfigured,
    syncStatus,
    pendingCount,
    folders,
    trackers,
    entries,
    deleteFolder,
  } = useApp();

  const [collapsedFolders, setCollapsedFolders] = useState<Set<string>>(new Set());
  const [openFolderMenu, setOpenFolderMenu] = useState<{
    id: string;
    top: number;
    left: number;
  } | null>(null);
  const [folderToDelete, setFolderToDelete] = useState<Folder | null>(null);

  const toggleFolder = (id: string) => {
    setCollapsedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const standaloneTrackers = trackers.filter((t) => !t.folderId);

  const getTrackerCount = (trackerId: string) =>
    entries.filter((e) => e.trackerId === trackerId).length;

  const handleSelectView = (view: ActiveView) => {
    onNavigate(view);
    onClose();
  };

  const statusMeta = (() => {
    if (syncStatus === 'syncing') {
      return { dot: 'var(--accent)', label: 'Syncing…' };
    }
    if (syncStatus === 'offline_queued') {
      return {
        dot: 'var(--warning)',
        label:
          pendingCount > 0
            ? `Offline · ${pendingCount} waiting`
            : 'Offline · Saved on tablet',
      };
    }
    if (syncStatus === 'synced') {
      return { dot: 'var(--success)', label: 'Synced' };
    }
    if (syncStatus === 'sync_error') {
      return { dot: 'var(--warning)', label: 'Will retry sync' };
    }
    return { dot: 'var(--success)', label: 'Works offline' };
  })();

  const openFolderActions = (e: React.MouseEvent<HTMLButtonElement>, folderId: string) => {
    e.stopPropagation();
    if (openFolderMenu?.id === folderId) {
      setOpenFolderMenu(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 180;
    const menuHeight = 148;
    const left = Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8));
    const top =
      rect.bottom + menuHeight + 8 > window.innerHeight
        ? Math.max(8, rect.top - menuHeight - 6)
        : rect.bottom + 6;
    setOpenFolderMenu({ id: folderId, top, left });
  };

  const renderTrackerItem = (tracker: Tracker, nested = false) => {
    const active = activeView.kind === 'tracker' && activeView.trackerId === tracker.id;
    const count = getTrackerCount(tracker.id);
    return (
      <button
        key={tracker.id}
        type="button"
        onClick={() => handleSelectView({ kind: 'tracker', trackerId: tracker.id })}
        className={`w-full flex min-h-[40px] items-center gap-2.5 rounded-[10px] py-2 pr-2.5 text-left text-[14px] hig-transition active:scale-[0.985] ${
          nested ? 'pl-7' : 'pl-2.5'
        } ${
          active
            ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-medium'
            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
        }`}
      >
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: tracker.color }}
        />
        <span className="flex-1 truncate">{tracker.name}</span>
        {count > 0 && (
          <span className="text-[12px] text-[var(--text-tertiary)] tabular-nums">
            {count}
          </span>
        )}
      </button>
    );
  };

  const activeFolderForMenu = openFolderMenu
    ? folders.find((f) => f.id === openFolderMenu.id) ?? null
    : null;

  return (
    <>
      {/* Mobile / Portrait backdrop */}
      {isOpen && (
        <div
          className="hig-animate-fade fixed inset-0 z-40 bg-black/25 backdrop-blur-[2px] lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`glass-sidebar fixed inset-y-0 left-0 z-50 flex h-full w-[272px] flex-col overflow-hidden overscroll-none border-r border-[var(--border-hairline)] transition-transform duration-200 ease-out pt-safe lg:static lg:shrink-0 lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Primary navigation"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 pt-6 pb-3">
          <h1 className="min-w-0 truncate text-[17px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
            Expense Tracker
          </h1>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>
        </div>

        {/* Global search trigger */}
        <div className="px-3 pb-3">
          <button
            type="button"
            onClick={() => {
              onOpenSearch();
              onClose();
            }}
            className="flex min-h-[40px] w-full items-center gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]/85 px-3 py-2 text-[13px] text-[var(--text-tertiary)] hig-transition hover:border-[var(--border-strong)] hover:text-[var(--text-secondary)]"
          >
            <Search className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span className="flex-1 text-left truncate">Search expenses…</span>
          </button>
        </div>

        {/* Scrollable nav content */}
        <nav className="flex-1 overflow-y-auto overscroll-contain px-3 pb-4 space-y-5">
          {/* Primary view */}
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => handleSelectView({ kind: 'home' })}
              className={`w-full flex min-h-[40px] items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-[14px] hig-transition active:scale-[0.985] ${
                activeView.kind === 'home'
                  ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-medium'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <LayoutDashboard className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} />
              <span>Overview</span>
            </button>
          </div>

          {/* Trackers & Folders */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-2.5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
                Trackers
              </span>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={onCreateFolder}
                  title="New folder"
                  aria-label="New folder"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-tertiary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] hig-transition"
                >
                  <FolderPlus className="h-4 w-4" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={() => onCreateTracker(null)}
                  title="New tracker"
                  aria-label="New tracker"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-tertiary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] hig-transition"
                >
                  <Plus className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>
            </div>

            <div className="space-y-0.5">
              {standaloneTrackers.map((t) => renderTrackerItem(t, false))}

              {folders.map((folder) => {
                const isCollapsed = collapsedFolders.has(folder.id);
                const folderTrackers = trackers.filter((t) => t.folderId === folder.id);

                return (
                  <div key={folder.id} className="pt-1">
                    <div className="group flex min-h-[40px] items-center rounded-[10px] hover:bg-[var(--bg-hover)] hig-transition">
                      <button
                        type="button"
                        onClick={() => toggleFolder(folder.id)}
                        className="flex flex-1 min-w-0 items-center gap-1.5 py-2 pl-2 pr-1 text-left text-[13px] font-medium text-[var(--text-primary)]"
                      >
                        {isCollapsed ? (
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)]" strokeWidth={2} />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)]" strokeWidth={2} />
                        )}
                        <FolderIcon
                          className="h-4 w-4 shrink-0"
                          strokeWidth={1.75}
                          style={{ color: folder.color }}
                        />
                        <span className="truncate">{folder.name}</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => openFolderActions(e, folder.id)}
                        aria-label={`Folder actions for ${folder.name}`}
                        className="mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-tertiary)] opacity-100 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100 hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] hig-transition"
                      >
                        <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                    </div>

                    {!isCollapsed && (
                      <div className="mt-0.5 space-y-0.5">
                        {folderTrackers.length === 0 ? (
                          <button
                            type="button"
                            onClick={() => onCreateTracker(folder.id)}
                            className="w-full min-h-[36px] rounded-[10px] py-1.5 pl-8 pr-2 text-left text-[12px] text-[var(--text-tertiary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)]"
                          >
                            + Add tracker here
                          </button>
                        ) : (
                          folderTrackers.map((t) => renderTrackerItem(t, true))
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {trackers.length === 0 && folders.length === 0 && (
                <p className="px-2.5 py-3 text-[13px] text-[var(--text-tertiary)]">
                  No trackers yet. Tap + above to create one.
                </p>
              )}
            </div>
          </div>
        </nav>

        {/* Bottom-left footer: Settings + optional account action */}
        <div className="border-t border-[var(--border-hairline)] p-3 space-y-1.5">
          {user && (
            <button
              type="button"
              onClick={() => {
                onOpenAccount();
                onClose();
              }}
              aria-label="Open account details"
              className="flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left hig-transition hover:bg-[var(--bg-hover)] active:scale-[0.985]"
            >
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName ?? 'User avatar'}
                  className="h-8 w-8 shrink-0 rounded-full object-cover border border-[var(--border-hairline)]"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[13px] font-semibold text-[var(--accent)]">
                  {(user.displayName || user.email || 'U')[0].toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                  {user.displayName || 'Google Account'}
                </p>
                <p className="truncate text-[11px] text-[var(--text-tertiary)]">
                  {statusMeta.label}
                </p>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-tertiary)]" strokeWidth={1.75} />
            </button>
          )}

          {!user && isFirebaseConfigured && (
            <button
              type="button"
              onClick={() => {
                onOpenAuth();
                onClose();
              }}
              className="flex min-h-[38px] w-full items-center justify-center gap-2 rounded-[10px] bg-[var(--accent)] px-3 py-2 text-[13px] font-medium text-white hig-transition hover:bg-[var(--accent-hover)] active:scale-[0.985]"
            >
              <LogIn className="h-4 w-4" strokeWidth={1.75} />
              Sign in for cloud backup
            </button>
          )}

          <button
            type="button"
            onClick={() => handleSelectView({ kind: 'settings' })}
            className={`w-full flex min-h-[40px] items-center justify-between gap-2.5 rounded-[10px] px-2.5 py-2 text-[14px] hig-transition active:scale-[0.985] ${
              activeView.kind === 'settings'
                ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-medium'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Settings className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} />
              <span>Settings</span>
            </span>
            <span
              title={statusMeta.label}
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: statusMeta.dot }}
            />
          </button>
        </div>
      </aside>

      {/* Fixed-position folder actions menu so it never clips */}
      {openFolderMenu && activeFolderForMenu && (
        <>
          <div
            className="fixed inset-0 z-[60]"
            onClick={() => setOpenFolderMenu(null)}
          />
          <div
            style={{ top: openFolderMenu.top, left: openFolderMenu.left }}
            className="hig-animate-scale elevated-popover fixed z-[61] w-[180px] rounded-xl p-1.5 text-[13px]"
          >
            <button
              type="button"
              onClick={() => {
                const id = activeFolderForMenu.id;
                setOpenFolderMenu(null);
                onCreateTracker(id);
              }}
              className="flex min-h-[38px] w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
              Add tracker
            </button>
            <button
              type="button"
              onClick={() => {
                const folder = activeFolderForMenu;
                setOpenFolderMenu(null);
                onEditFolder(folder);
              }}
              className="flex min-h-[38px] w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
              Rename folder
            </button>
            <div className="my-1 border-t border-[var(--border-hairline)]" />
            <button
              type="button"
              onClick={() => {
                const folder = activeFolderForMenu;
                setOpenFolderMenu(null);
                setFolderToDelete(folder);
              }}
              className="flex min-h-[38px] w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--danger)] hover:bg-[var(--bg-hover)]"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
              Delete folder
            </button>
          </div>
        </>
      )}

      <ConfirmModal
        isOpen={Boolean(folderToDelete)}
        title="Delete this folder?"
        description={
          folderToDelete
            ? `"${folderToDelete.name}" will be removed. Any trackers inside it will stay safe at the top level.`
            : ''
        }
        confirmLabel="Delete folder"
        destructive
        onCancel={() => setFolderToDelete(null)}
        onConfirm={() => {
          if (folderToDelete) {
            void deleteFolder(folderToDelete.id);
          }
          setFolderToDelete(null);
        }}
      />
    </>
  );
}
