import { useEffect, useMemo, useRef } from 'react';
import { LayoutDashboard, Menu, Plus, Search, Settings } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { ActiveView } from '../../types';

interface MobileTopNavProps {
  activeView: ActiveView;
  onNavigate: (view: ActiveView) => void;
  onOpenMenu: () => void;
  onOpenSearch: () => void;
  onAddEntry: () => void;
  onCreateTracker: () => void;
}

export function MobileTopNav({
  activeView,
  onNavigate,
  onOpenMenu,
  onOpenSearch,
  onAddEntry,
  onCreateTracker,
}: MobileTopNavProps) {
  const { folders, trackers, syncStatus } = useApp();
  const activeTabRef = useRef<HTMLButtonElement | null>(null);

  const orderedTrackers = useMemo(() => {
    const standalone = trackers.filter((t) => !t.folderId);
    const grouped = folders.flatMap((folder) =>
      trackers.filter((t) => t.folderId === folder.id)
    );
    const seen = new Set([...standalone, ...grouped].map((t) => t.id));
    const orphaned = trackers.filter((t) => !seen.has(t.id));
    return [...standalone, ...grouped, ...orphaned];
  }, [folders, trackers]);

  const activeKey =
    activeView.kind === 'home'
      ? 'home'
      : activeView.kind === 'settings'
      ? 'settings'
      : `tracker:${activeView.trackerId}`;

  useEffect(() => {
    activeTabRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [activeKey]);

  const statusDot =
    syncStatus === 'syncing'
      ? 'var(--accent)'
      : syncStatus === 'offline_queued' || syncStatus === 'sync_error'
      ? 'var(--warning)'
      : 'var(--success)';

  const tabBase =
    'relative inline-flex h-10 shrink-0 items-center gap-1.5 px-2.5 text-[13px] font-medium whitespace-nowrap hig-transition active:scale-[0.97]';

  return (
    <header className="glass-sidebar z-30 shrink-0 border-b border-[var(--border-hairline)] pt-safe md:hidden">
      {/* Row 1: Compact mobile header */}
      <div className="flex h-12 items-center justify-between gap-2 px-2.5">
        <div className="flex min-w-0 items-center gap-1">
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Open menu"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[var(--text-primary)] hig-transition hover:bg-[var(--bg-hover)] active:scale-[0.96]"
          >
            <Menu className="h-[19px] w-[19px]" strokeWidth={1.75} />
          </button>
          <span className="truncate text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
            Expense Tracker
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={onAddEntry}
            aria-label="Add entry"
            className="flex h-9 w-9 items-center justify-center rounded-[10px] text-[var(--accent)] hig-transition hover:bg-[var(--bg-hover)] active:scale-[0.96]"
          >
            <Plus className="h-[20px] w-[20px]" strokeWidth={2} />
          </button>
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search"
            className="flex h-9 w-9 items-center justify-center rounded-[10px] text-[var(--text-primary)] hig-transition hover:bg-[var(--bg-hover)] active:scale-[0.96]"
          >
            <Search className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {/* Row 2: Scrollable top tabs */}
      <nav
        aria-label="Quick view tabs"
        className="no-scrollbar flex items-center gap-1 overflow-x-auto px-3"
      >
        <button
          ref={activeKey === 'home' ? activeTabRef : null}
          type="button"
          onClick={() => onNavigate({ kind: 'home' })}
          aria-current={activeKey === 'home' ? 'page' : undefined}
          className={`${tabBase} ${
            activeKey === 'home'
              ? 'text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <LayoutDashboard className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />
          <span>Overview</span>
          <span
            aria-hidden="true"
            className={`absolute right-2 bottom-0 left-2 h-[2px] rounded-full bg-[var(--accent)] hig-transition ${
              activeKey === 'home' ? 'opacity-100 scale-x-100' : 'opacity-0 scale-x-50'
            }`}
          />
        </button>

        {orderedTrackers.map((tracker) => {
          const isActive = activeKey === `tracker:${tracker.id}`;
          return (
            <button
              key={tracker.id}
              ref={isActive ? activeTabRef : null}
              type="button"
              onClick={() => onNavigate({ kind: 'tracker', trackerId: tracker.id })}
              aria-current={isActive ? 'page' : undefined}
              className={`${tabBase} ${
                isActive
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: tracker.color }}
              />
              <span className="max-w-[140px] truncate">{tracker.name}</span>
              <span
                aria-hidden="true"
                style={{ backgroundColor: tracker.color }}
                className={`absolute right-2 bottom-0 left-2 h-[2px] rounded-full hig-transition ${
                  isActive ? 'opacity-100 scale-x-100' : 'opacity-0 scale-x-50'
                }`}
              />
            </button>
          );
        })}

        <button
          ref={activeKey === 'settings' ? activeTabRef : null}
          type="button"
          onClick={() => onNavigate({ kind: 'settings' })}
          aria-current={activeKey === 'settings' ? 'page' : undefined}
          className={`${tabBase} ${
            activeKey === 'settings'
              ? 'text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Settings className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />
          <span>Settings</span>
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: statusDot }}
          />
          <span
            aria-hidden="true"
            className={`absolute right-2 bottom-0 left-2 h-[2px] rounded-full bg-[var(--accent)] hig-transition ${
              activeKey === 'settings' ? 'opacity-100 scale-x-100' : 'opacity-0 scale-x-50'
            }`}
          />
        </button>

        <button
          type="button"
          onClick={onCreateTracker}
          aria-label="New tracker"
          title="New tracker"
          className="ml-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-tertiary)] hig-transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] active:scale-[0.95]"
        >
          <Plus className="h-4 w-4" strokeWidth={1.85} />
        </button>
      </nav>
    </header>
  );
}
