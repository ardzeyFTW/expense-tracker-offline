import { useEffect, useMemo, useState } from 'react';
import { Folder as FolderIcon, Search, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatCurrency, formatDisplayDate } from '../../lib/format';
import type { ExpenseEntry } from '../../types';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTracker: (trackerId: string) => void;
  onSelectEntry: (entry: ExpenseEntry) => void;
}

export function GlobalSearchModal({
  isOpen,
  onClose,
  onSelectTracker,
  onSelectEntry,
}: GlobalSearchModalProps) {
  const { folders, trackers, entries, settings } = useApp();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const trackerMap = useMemo(() => new Map(trackers.map((t) => [t.id, t])), [trackers]);
  const folderMap = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return {
        folders: folders.slice(0, 4),
        trackers: trackers.slice(0, 6),
        entries: [...entries]
          .sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`))
          .slice(0, 6),
      };
    }

    return {
      folders: folders.filter((f) => f.name.toLowerCase().includes(q)),
      trackers: trackers.filter((t) => {
        const folderName = t.folderId ? folderMap.get(t.folderId)?.name ?? '' : '';
        return (
          t.name.toLowerCase().includes(q) || folderName.toLowerCase().includes(q)
        );
      }),
      entries: entries
        .filter((e) => {
          const trackerName = trackerMap.get(e.trackerId)?.name ?? '';
          return (
            e.notes.toLowerCase().includes(q) ||
            e.date.includes(q) ||
            e.month.includes(q) ||
            String(e.amount).includes(q) ||
            trackerName.toLowerCase().includes(q)
          );
        })
        .sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`))
        .slice(0, 20),
    };
  }, [entries, folderMap, folders, query, trackerMap, trackers]);

  if (!isOpen) return null;

  const hasAny =
    results.folders.length > 0 ||
    results.trackers.length > 0 ||
    results.entries.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[12vh]"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="hig-animate-fade fixed inset-0 bg-black/25 backdrop-blur-[3px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="hig-animate-scale elevated-popover relative z-10 w-full max-w-xl overflow-hidden rounded-2xl">
        <div className="flex items-center gap-3 border-b border-[var(--border-hairline)] px-4 py-3">
          <Search className="h-[18px] w-[18px] shrink-0 text-[var(--text-tertiary)]" strokeWidth={1.75} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search folders, trackers, notes, dates, or amounts…"
            className="flex-1 bg-transparent text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none"
            autoFocus
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-tertiary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-3 space-y-4">
          {!hasAny && (
            <p className="py-10 text-center text-[14px] text-[var(--text-tertiary)]">
              No matching folders, trackers, or entries found.
            </p>
          )}

          {results.trackers.length > 0 && (
            <div>
              <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
                Trackers
              </p>
              <div className="space-y-0.5">
                {results.trackers.map((t) => {
                  const folderName = t.folderId ? folderMap.get(t.folderId)?.name : null;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        onSelectTracker(t.id);
                        onClose();
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left hover:bg-[var(--bg-hover)] hig-transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: t.color }}
                        />
                        <span className="truncate text-[14px] font-medium text-[var(--text-primary)]">
                          {t.name}
                        </span>
                      </div>
                      {folderName && (
                        <span className="shrink-0 text-[12px] text-[var(--text-tertiary)]">
                          {folderName}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {results.folders.length > 0 && (
            <div>
              <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
                Folders
              </p>
              <div className="space-y-0.5">
                {results.folders.map((f) => {
                  const firstTracker = trackers.find((t) => t.folderId === f.id);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        if (firstTracker) onSelectTracker(firstTracker.id);
                        onClose();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left hover:bg-[var(--bg-hover)] hig-transition"
                    >
                      <FolderIcon
                        className="h-4 w-4 shrink-0"
                        strokeWidth={1.75}
                        style={{ color: f.color }}
                      />
                      <span className="truncate text-[14px] text-[var(--text-primary)]">
                        {f.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {results.entries.length > 0 && (
            <div>
              <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
                Entries
              </p>
              <div className="space-y-0.5">
                {results.entries.map((e) => {
                  const tracker = trackerMap.get(e.trackerId);
                  return (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => {
                        onSelectEntry(e);
                        onClose();
                      }}
                      className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-[var(--bg-hover)] hig-transition"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[14px] font-medium text-[var(--text-primary)]">
                            {e.notes || tracker?.name || 'Entry'}
                          </span>
                        </div>
                        <p className="text-[12px] text-[var(--text-tertiary)] tabular-nums">
                          {tracker?.name ?? 'Tracker'} · {formatDisplayDate(e.date, settings.dateFormat)}
                        </p>
                      </div>
                      <span className="shrink-0 text-[14px] font-semibold text-[var(--text-primary)] tabular-nums">
                        {formatCurrency(e.amount, settings.currency)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
