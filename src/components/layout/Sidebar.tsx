import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
  onEditTracker: (tracker: Tracker) => void;
  onDeletedTracker?: (trackerId: string) => void;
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
  onEditTracker,
  onDeletedTracker,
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
    updateFolder,
    deleteFolder,
    updateTracker,
    deleteTracker,
  } = useApp();

  const [collapsedFolders, setCollapsedFolders] = useState<Set<string>>(new Set());
  const [openFolderMenu, setOpenFolderMenu] = useState<{
    id: string;
    top: number;
    left: number;
  } | null>(null);
  const [openTrackerMenu, setOpenTrackerMenu] = useState<{
    id: string;
    top: number;
    left: number;
  } | null>(null);
  const [folderToDelete, setFolderToDelete] = useState<Folder | null>(null);
  const [trackerToDelete, setTrackerToDelete] = useState<Tracker | null>(null);
  const [exitingIds, setExitingIds] = useState<Set<string>>(new Set());
  const [enteringIds, setEnteringIds] = useState<Set<string>>(new Set());
  const knownSidebarIdsRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    const currentIds = new Set<string>([
      ...trackers.map((t) => t.id),
      ...folders.map((f) => f.id),
    ]);
    if (knownSidebarIdsRef.current === null) {
      knownSidebarIdsRef.current = currentIds;
      return;
    }
    const added: string[] = [];
    currentIds.forEach((id) => {
      if (!knownSidebarIdsRef.current!.has(id)) added.push(id);
    });
    knownSidebarIdsRef.current = currentIds;
    if (added.length > 0) {
      setEnteringIds((prev) => {
        const next = new Set(prev);
        added.forEach((id) => next.add(id));
        return next;
      });
      const timer = window.setTimeout(() => {
        setEnteringIds((prev) => {
          const next = new Set(prev);
          added.forEach((id) => next.delete(id));
          return next;
        });
      }, 260);
      return () => window.clearTimeout(timer);
    }
  }, [folders, trackers]);

  // Pointer-based drag-and-drop state
  const [dragState, setDragState] = useState<{
    kind: 'tracker' | 'folder';
    id: string;
    label: string;
    color: string;
    x: number;
    y: number;
    offsetX: number;
    offsetY: number;
    width: number;
  } | null>(null);
  const [dropTarget, setDropTarget] = useState<
    | { kind: 'tracker'; id: string; position: 'before' | 'after' }
    | { kind: 'folder'; id: string; mode: 'into' | 'before' | 'after' }
    | { kind: 'standalone' }
    | null
  >(null);

  const pendingDragRef = useRef<{
    kind: 'tracker' | 'folder';
    id: string;
    label: string;
    color: string;
    startX: number;
    startY: number;
    offsetX: number;
    offsetY: number;
    width: number;
  } | null>(null);
  const dragStateRef = useRef(dragState);
  const dropTargetRef = useRef(dropTarget);
  const justDraggedRef = useRef(false);
  const lastSwapAtRef = useRef(0);

  dragStateRef.current = dragState;
  dropTargetRef.current = dropTarget;

  const toggleFolder = (id: string) => {
    setCollapsedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const sortedFolders = [...folders].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.createdAt - b.createdAt,
  );
  const sortedTrackers = [...trackers].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.createdAt - b.createdAt,
  );

  // Live preview ordering while dragging so the user sees exact drop placement
  const previewFolders = (() => {
    if (dragState?.kind !== 'folder' || dropTarget?.kind !== 'folder') return sortedFolders;
    if (dropTarget.mode === 'into' || dropTarget.id === dragState.id) return sortedFolders;
    const moved = sortedFolders.find((f) => f.id === dragState.id);
    if (!moved) return sortedFolders;
    const rest = sortedFolders.filter((f) => f.id !== dragState.id);
    const idx = rest.findIndex((f) => f.id === dropTarget.id);
    if (idx === -1) return sortedFolders;
    rest.splice(dropTarget.mode === 'before' ? idx : idx + 1, 0, moved);
    return rest;
  })();

  const previewTrackers = (() => {
    if (dragState?.kind !== 'tracker' || !dropTarget) return sortedTrackers;
    const moved = sortedTrackers.find((t) => t.id === dragState.id);
    if (!moved) return sortedTrackers;

    let targetFolderId: string | null = moved.folderId ?? null;
    let targetTrackerId: string | undefined;
    let position: 'before' | 'after' = 'after';

    if (dropTarget.kind === 'standalone') {
      targetFolderId = null;
    } else if (dropTarget.kind === 'folder') {
      targetFolderId = dropTarget.id;
    } else if (dropTarget.kind === 'tracker') {
      const target = sortedTrackers.find((t) => t.id === dropTarget.id);
      if (!target) return sortedTrackers;
      targetFolderId = target.folderId ?? null;
      targetTrackerId = target.id;
      position = dropTarget.position;
    }

    const others = sortedTrackers.filter((t) => t.id !== moved.id);
    const movedPreview: Tracker = { ...moved, folderId: targetFolderId };

    if (targetTrackerId) {
      const idx = others.findIndex((t) => t.id === targetTrackerId);
      if (idx !== -1) {
        others.splice(position === 'before' ? idx : idx + 1, 0, movedPreview);
        return others;
      }
    }
    if (dropTarget.kind === 'folder' || dropTarget.kind === 'standalone') {
      others.unshift(movedPreview);
      return others;
    }
    others.push(movedPreview);
    return others;
  })();

  const standaloneTrackers = previewTrackers.filter((t) => !t.folderId);

  // Smooth FLIP animation for rows gliding into new positions while dragging
  const navListRef = useRef<HTMLDivElement | null>(null);
  const prevTopsRef = useRef<Map<string, number>>(new Map());
  const previewKey = `${previewFolders.map((f) => f.id).join(',')}|${previewTrackers
    .map((t) => `${t.id}:${t.folderId ?? ''}`)
    .join(',')}`;

  useLayoutEffect(() => {
    const container = navListRef.current;
    if (!container) return;
    const els = container.querySelectorAll<HTMLElement>('[data-dnd-tracker], [data-dnd-folder]');
    const nextTops = new Map<string, number>();

    els.forEach((el) => {
      const key = el.dataset.dndTracker
        ? `t:${el.dataset.dndTracker}`
        : `f:${el.dataset.dndFolder}`;
      const newTop = el.getBoundingClientRect().top;
      nextTops.set(key, newTop);

      // Don't FLIP-animate the dragged item's own placeholder so it snaps immediately to the hovered slot
      const isDraggedPlaceholder =
        dragStateRef.current &&
        ((dragStateRef.current.kind === 'tracker' && el.dataset.dndTracker === dragStateRef.current.id) ||
          (dragStateRef.current.kind === 'folder' && el.dataset.dndFolder === dragStateRef.current.id));
      if (isDraggedPlaceholder) return;

      const prevTop = prevTopsRef.current.get(key);
      if (prevTop !== undefined) {
        const dy = prevTop - newTop;
        if (Math.abs(dy) > 1) {
          el.style.transition = 'none';
          el.style.transform = `translateY(${dy}px)`;
          el.getBoundingClientRect();
          el.style.transition = 'transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1)';
          el.style.transform = 'translateY(0)';
        }
      }
    });

    prevTopsRef.current = nextTops;
  }, [previewKey]);

  const clearDrag = () => {
    pendingDragRef.current = null;
    setDragState(null);
    setDropTarget(null);
  };

  const reorderTrackersInGroup = async (
    movedId: string,
    targetFolderId: string | null,
    targetTrackerId?: string,
    position: 'before' | 'after' = 'after',
  ) => {
    const moved = trackers.find((t) => t.id === movedId);
    if (!moved) return;

    const group = sortedTrackers.filter(
      (t) => (t.folderId ?? null) === targetFolderId && t.id !== movedId,
    );

    let insertIdx = !targetTrackerId ? 0 : group.length;
    if (targetTrackerId) {
      const idx = group.findIndex((t) => t.id === targetTrackerId);
      if (idx !== -1) {
        insertIdx = position === 'before' ? idx : idx + 1;
      }
    }
    group.splice(insertIdx, 0, { ...moved, folderId: targetFolderId });

    const updates: Promise<void>[] = [];
    group.forEach((t, idx) => {
      const orig = trackers.find((x) => x.id === t.id);
      const folderChanged = (orig?.folderId ?? null) !== targetFolderId;
      if (t.sortOrder !== idx || folderChanged) {
        updates.push(updateTracker(t.id, { folderId: targetFolderId, sortOrder: idx }));
      }
    });
    await Promise.all(updates);
  };

  const reorderFolders = async (
    movedId: string,
    targetFolderId: string,
    position: 'before' | 'after',
  ) => {
    if (movedId === targetFolderId) return;
    const moved = sortedFolders.find((f) => f.id === movedId);
    if (!moved) return;

    const rest = sortedFolders.filter((f) => f.id !== movedId);
    const idx = rest.findIndex((f) => f.id === targetFolderId);
    if (idx === -1) return;
    rest.splice(position === 'before' ? idx : idx + 1, 0, moved);

    const updates: Promise<void>[] = [];
    rest.forEach((f, i) => {
      if (f.sortOrder !== i) {
        updates.push(updateFolder(f.id, { sortOrder: i }));
      }
    });
    await Promise.all(updates);
  };

  const startPendingDrag = (
    e: React.PointerEvent<HTMLElement>,
    kind: 'tracker' | 'folder',
    id: string,
    label: string,
    color: string,
  ) => {
    if (e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    pendingDragRef.current = {
      kind,
      id,
      label,
      color,
      startX: e.clientX,
      startY: e.clientY,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
      width: rect.width,
    };
  };

  useEffect(() => {
    const computeDropTarget = (
      kind: 'tracker' | 'folder',
      dragId: string,
      _clientX: number,
      clientY: number,
    ) => {
      // Snap to the nearest vertical slot regardless of horizontal out-of-bounds
      if (kind === 'tracker') {
        const candidates = Array.from(
          document.querySelectorAll<HTMLElement>(
            '[data-dnd-standalone], [data-dnd-folder], [data-dnd-tracker]',
          ),
        );
        let bestEl: HTMLElement | null = null;
        let bestDist = Infinity;

        for (const el of candidates) {
          const rect = el.getBoundingClientRect();
          if (rect.height === 0) continue;
          const midY = rect.top + rect.height / 2;
          const dist = Math.abs(clientY - midY);
          if (dist < bestDist) {
            bestDist = dist;
            bestEl = el;
          }
        }

        if (!bestEl) return dropTargetRef.current;

        if (bestEl.dataset.dndTracker) {
          const targetId = bestEl.dataset.dndTracker;
          // Hold current slot when hovering over the dragged item's own placeholder
          if (targetId === dragId) return dropTargetRef.current;
          const draggedEl = document.querySelector<HTMLElement>(
            `[data-dnd-tracker="${dragId}"]`,
          );
          if (draggedEl) {
            const dragRect = draggedEl.getBoundingClientRect();
            const targetRect = bestEl.getBoundingClientRect();
            // Swap immediately on hover: moving up -> before target, moving down -> after target
            const pos: 'before' | 'after' =
              dragRect.top > targetRect.top
                ? 'before'
                : dragRect.top < targetRect.top
                ? 'after'
                : clientY < targetRect.top + targetRect.height / 2
                ? 'before'
                : 'after';
            return { kind: 'tracker' as const, id: targetId, position: pos };
          }
          const rect = bestEl.getBoundingClientRect();
          const pos: 'before' | 'after' =
            clientY < rect.top + rect.height / 2 ? 'before' : 'after';
          return { kind: 'tracker' as const, id: targetId, position: pos };
        }
        if (bestEl.dataset.dndFolder) {
          return {
            kind: 'folder' as const,
            id: bestEl.dataset.dndFolder,
            mode: 'into' as const,
          };
        }
        if (bestEl.dataset.dndStandalone) {
          return { kind: 'standalone' as const };
        }
        return dropTargetRef.current;
      } else {
        const candidates = Array.from(
          document.querySelectorAll<HTMLElement>('[data-dnd-folder]'),
        );
        let bestEl: HTMLElement | null = null;
        let bestDist = Infinity;

        for (const el of candidates) {
          const rect = el.getBoundingClientRect();
          if (rect.height === 0) continue;
          const midY = rect.top + rect.height / 2;
          const dist = Math.abs(clientY - midY);
          if (dist < bestDist) {
            bestDist = dist;
            bestEl = el;
          }
        }

        if (!bestEl) return dropTargetRef.current;
        const targetId = bestEl.dataset.dndFolder!;
        if (targetId === dragId) return dropTargetRef.current;
        const draggedEl = document.querySelector<HTMLElement>(
          `[data-dnd-folder="${dragId}"]`,
        );
        if (draggedEl) {
          const dragRect = draggedEl.getBoundingClientRect();
          const targetRect = bestEl.getBoundingClientRect();
          const mode: 'before' | 'after' = dragRect.top > targetRect.top ? 'before' : 'after';
          return { kind: 'folder' as const, id: targetId, mode };
        }
        const rect = bestEl.getBoundingClientRect();
        const mode: 'before' | 'after' =
          clientY < rect.top + rect.height / 2 ? 'before' : 'after';
        return { kind: 'folder' as const, id: targetId, mode };
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const pending = pendingDragRef.current;
      const active = dragStateRef.current;

      if (!active && pending) {
        const dist = Math.hypot(e.clientX - pending.startX, e.clientY - pending.startY);
        if (dist < 6) return;
        const nextDrag = {
          kind: pending.kind,
          id: pending.id,
          label: pending.label,
          color: pending.color,
          x: e.clientX - pending.offsetX,
          y: e.clientY - pending.offsetY,
          offsetX: pending.offsetX,
          offsetY: pending.offsetY,
          width: pending.width,
        };
        setDragState(nextDrag);
        setDropTarget(computeDropTarget(pending.kind, pending.id, e.clientX, e.clientY));
        return;
      }

      if (active) {
        e.preventDefault();
        setDragState((prev) =>
          prev
            ? { ...prev, x: e.clientX - prev.offsetX, y: e.clientY - prev.offsetY }
            : null,
        );
        const nextTarget = computeDropTarget(active.kind, active.id, e.clientX, e.clientY);
        if (nextTarget !== undefined) {
          const prevTarget = dropTargetRef.current;
          const sameTarget =
            prevTarget?.kind === nextTarget?.kind &&
            ('id' in (prevTarget ?? {}) ? (prevTarget as { id?: string }).id : undefined) ===
              ('id' in (nextTarget ?? {}) ? (nextTarget as { id?: string }).id : undefined) &&
            ('position' in (prevTarget ?? {})
              ? (prevTarget as { position?: string }).position
              : 'mode' in (prevTarget ?? {})
              ? (prevTarget as { mode?: string }).mode
              : undefined) ===
              ('position' in (nextTarget ?? {})
                ? (nextTarget as { position?: string }).position
                : 'mode' in (nextTarget ?? {})
                ? (nextTarget as { mode?: string }).mode
                : undefined);

          if (!sameTarget) {
            const now = performance.now();
            // Cooldown prevents boundary jitter while displaced rows are mid-glide
            if (now - lastSwapAtRef.current >= 160) {
              lastSwapAtRef.current = now;
              setDropTarget(nextTarget);
              if (active.kind === 'tracker' && nextTarget?.kind === 'folder') {
                setCollapsedFolders((prev) => {
                  if (!prev.has(nextTarget.id)) return prev;
                  const next = new Set(prev);
                  next.delete(nextTarget.id);
                  return next;
                });
              }
            }
          }
        }
      }
    };

    const onPointerUp = () => {
      const active = dragStateRef.current;
      const target = dropTargetRef.current;
      if (active) {
        justDraggedRef.current = true;
        window.setTimeout(() => {
          justDraggedRef.current = false;
        }, 80);

        if (active.kind === 'tracker' && target) {
          if (target.kind === 'standalone') {
            void reorderTrackersInGroup(active.id, null);
          } else if (target.kind === 'folder') {
            void reorderTrackersInGroup(active.id, target.id);
          } else if (target.kind === 'tracker') {
            const destTracker = trackers.find((t) => t.id === target.id);
            if (destTracker) {
              void reorderTrackersInGroup(
                active.id,
                destTracker.folderId ?? null,
                target.id,
                target.position,
              );
            }
          }
        } else if (active.kind === 'folder' && target?.kind === 'folder' && target.mode !== 'into') {
          void reorderFolders(active.id, target.id, target.mode);
        }
      }
      clearDrag();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dragStateRef.current) {
        clearDrag();
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', clearDrag);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', clearDrag);
      window.removeEventListener('keydown', onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackers, folders]);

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
    setOpenTrackerMenu(null);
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

  const openTrackerActions = (e: React.MouseEvent<HTMLButtonElement>, trackerId: string) => {
    e.stopPropagation();
    setOpenFolderMenu(null);
    if (openTrackerMenu?.id === trackerId) {
      setOpenTrackerMenu(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 180;
    const menuHeight = 108;
    const left = Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8));
    const top =
      rect.bottom + menuHeight + 8 > window.innerHeight
        ? Math.max(8, rect.top - menuHeight - 6)
        : rect.bottom + 6;
    setOpenTrackerMenu({ id: trackerId, top, left });
  };

  const renderTrackerItem = (tracker: Tracker, nested = false, isLast = false) => {
    const active = activeView.kind === 'tracker' && activeView.trackerId === tracker.id;
    const count = getTrackerCount(tracker.id);
    const menuOpen = openTrackerMenu?.id === tracker.id;
    const isDragging = dragState?.kind === 'tracker' && dragState.id === tracker.id;
    const isExiting = exitingIds.has(tracker.id);
    const isEntering = enteringIds.has(tracker.id);

    return (
      <div
        key={tracker.id}
        data-dnd-tracker={tracker.id}
        onPointerDown={(e) =>
          startPendingDrag(e, 'tracker', tracker.id, tracker.name, tracker.color)
        }
        className={`relative select-none ${nested ? 'pl-[32px]' : ''} ${
          isExiting ? 'hig-item-exit' : isEntering ? 'hig-item-enter' : ''
        }`}
      >
        {/* Solid, non-overlapping curved tree connector line kept outside the row highlight */}
        {nested && (
          <>
            {!isLast && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-[18px] top-[13px] -bottom-[2px] w-[2px] bg-[#D1D1D6] dark:bg-[#3A3A3C]"
              />
            )}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-[18px] top-0 h-[21px] w-[14px] rounded-bl-[8px] border-b-2 border-l-2 border-[#D1D1D6] dark:border-[#3A3A3C]"
            />
          </>
        )}

        <div
          className={`group flex min-h-[40px] items-center rounded-[10px] hig-transition ${
            isDragging
              ? 'border border-dashed border-[var(--accent)] bg-[var(--accent-soft)]/30 text-[var(--text-primary)]'
              : active
              ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-medium'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              if (justDraggedRef.current) return;
              handleSelectView({ kind: 'tracker', trackerId: tracker.id });
            }}
            className={`flex flex-1 min-w-0 items-center gap-2.5 py-2 pl-2.5 pr-1 text-left text-[14px] active:scale-[0.985] ${
              isDragging ? 'opacity-60' : ''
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
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => openTrackerActions(e, tracker.id)}
            aria-label={`Tracker actions for ${tracker.name}`}
            className={`mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-tertiary)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] hig-transition ${
              isDragging
                ? 'opacity-0 pointer-events-none'
                : active || menuOpen
                ? 'opacity-100'
                : 'opacity-100 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100'
            }`}
          >
            <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>
      </div>
    );
  };

  const activeFolderForMenu = openFolderMenu
    ? folders.find((f) => f.id === openFolderMenu.id) ?? null
    : null;

  const activeTrackerForMenu = openTrackerMenu
    ? trackers.find((t) => t.id === openTrackerMenu.id) ?? null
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
            <div
              data-dnd-standalone="true"
              className={`flex items-center justify-between rounded-lg px-2.5 transition-colors ${
                dropTarget?.kind === 'standalone' ? 'bg-[var(--accent-soft)]/50' : ''
              }`}
            >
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

            <div ref={navListRef} className="space-y-0.5">
              {standaloneTrackers.map((t) => renderTrackerItem(t, false, false))}

              {previewFolders.map((folder) => {
                const isCollapsed = collapsedFolders.has(folder.id);
                const folderTrackers = previewTrackers.filter((t) => t.folderId === folder.id);
                const isDraggingFolder = dragState?.kind === 'folder' && dragState.id === folder.id;
                const isFolderDropInto =
                  dragState?.kind === 'tracker' &&
                  dropTarget?.kind === 'folder' &&
                  dropTarget.id === folder.id &&
                  dropTarget.mode === 'into';

                return (
                  <div
                    key={folder.id}
                    className={`pt-1 ${
                      exitingIds.has(folder.id)
                        ? 'hig-item-exit'
                        : enteringIds.has(folder.id)
                        ? 'hig-item-enter'
                        : ''
                    }`}
                  >
                    <div
                      data-dnd-folder={folder.id}
                      onPointerDown={(e) =>
                        startPendingDrag(e, 'folder', folder.id, folder.name, folder.color)
                      }
                      className={`relative group flex min-h-[40px] select-none items-center rounded-[10px] hover:bg-[var(--bg-hover)] hig-transition ${
                        isDraggingFolder
                          ? 'border border-dashed border-[var(--accent)] bg-[var(--accent-soft)]/30'
                          : isFolderDropInto
                          ? 'bg-[var(--accent-soft)]/60 ring-1 ring-[var(--accent)]'
                          : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (justDraggedRef.current) return;
                          toggleFolder(folder.id);
                        }}
                        className={`flex flex-1 min-w-0 items-center gap-1.5 py-2 pl-2 pr-1 text-left text-[13px] font-medium text-[var(--text-primary)] ${
                          isDraggingFolder ? 'opacity-60' : ''
                        }`}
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
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => openFolderActions(e, folder.id)}
                        aria-label={`Folder actions for ${folder.name}`}
                        className={`mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-tertiary)] opacity-100 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100 hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] hig-transition ${
                          isDraggingFolder ? 'opacity-0 pointer-events-none' : ''
                        }`}
                      >
                        <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                    </div>

                    {!isCollapsed && (
                      <div className="mt-0.5 space-y-0.5">
                        {folderTrackers.length === 0 ? (
                          <div className="relative">
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute left-[18px] top-0 h-[19px] w-[14px] rounded-bl-[8px] border-b-2 border-l-2 border-[#D1D1D6] dark:border-[#3A3A3C]"
                            />
                            <button
                              type="button"
                              onClick={() => onCreateTracker(folder.id)}
                              className="w-full min-h-[36px] rounded-[10px] py-1.5 pl-9 pr-2 text-left text-[12px] text-[var(--text-tertiary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)]"
                            >
                              + Add tracker here
                            </button>
                          </div>
                        ) : (
                          folderTrackers.map((t, idx) =>
                            renderTrackerItem(t, true, idx === folderTrackers.length - 1),
                          )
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

      {/* Fixed-position tracker actions menu so it never clips */}
      {openTrackerMenu && activeTrackerForMenu && (
        <>
          <div
            className="fixed inset-0 z-[60]"
            onClick={() => setOpenTrackerMenu(null)}
          />
          <div
            style={{ top: openTrackerMenu.top, left: openTrackerMenu.left }}
            className="hig-animate-scale elevated-popover fixed z-[61] w-[180px] rounded-xl p-1.5 text-[13px]"
          >
            <button
              type="button"
              onClick={() => {
                const tracker = activeTrackerForMenu;
                setOpenTrackerMenu(null);
                onEditTracker(tracker);
              }}
              className="flex min-h-[38px] w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
              Edit tracker
            </button>
            <div className="my-1 border-t border-[var(--border-hairline)]" />
            <button
              type="button"
              onClick={() => {
                const tracker = activeTrackerForMenu;
                setOpenTrackerMenu(null);
                setTrackerToDelete(tracker);
              }}
              className="flex min-h-[38px] w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--danger)] hover:bg-[var(--bg-hover)]"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
              Delete tracker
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
            const id = folderToDelete.id;
            setExitingIds((prev) => new Set(prev).add(id));
            window.setTimeout(() => {
              void deleteFolder(id);
              setExitingIds((prev) => {
                const next = new Set(prev);
                next.delete(id);
                return next;
              });
            }, 200);
          }
          setFolderToDelete(null);
        }}
      />

      {/* Lifted floating card while dragging */}
      {dragState &&
        createPortal(
          <div
            style={{
              width: dragState.width,
              transform: `translate3d(${dragState.x}px, ${dragState.y}px, 0) scale(1.02)`,
            }}
            className="pointer-events-none fixed left-0 top-0 z-[120] flex min-h-[40px] items-center gap-2.5 rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-2 text-[14px] font-medium text-[var(--text-primary)] shadow-2xl"
          >
            {dragState.kind === 'folder' ? (
              <FolderIcon
                className="h-4 w-4 shrink-0"
                strokeWidth={1.75}
                style={{ color: dragState.color }}
              />
            ) : (
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: dragState.color }}
              />
            )}
            <span className="truncate">{dragState.label}</span>
          </div>,
          document.body,
        )}

      <ConfirmModal
        isOpen={Boolean(trackerToDelete)}
        title="Delete this tracker?"
        description={
          trackerToDelete
            ? `"${trackerToDelete.name}" and all of its entries will be removed.`
            : ''
        }
        confirmLabel="Delete tracker"
        destructive
        onCancel={() => setTrackerToDelete(null)}
        onConfirm={() => {
          if (trackerToDelete) {
            const id = trackerToDelete.id;
            setExitingIds((prev) => new Set(prev).add(id));
            window.setTimeout(() => {
              void deleteTracker(id);
              onDeletedTracker?.(id);
              setExitingIds((prev) => {
                const next = new Set(prev);
                next.delete(id);
                return next;
              });
            }, 200);
          }
          setTrackerToDelete(null);
        }}
      />
    </>
  );
}
