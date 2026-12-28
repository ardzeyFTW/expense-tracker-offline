import { useLayoutEffect, useMemo, useRef } from 'react';
import { ChevronRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  formatCurrency,
  formatDisplayDate,
  formatDisplayTime,
  formatMonthLabel,
} from '../../lib/format';
import type { ExpenseEntry } from '../../types';

interface RecentEntriesProps {
  onEditEntry: (entry: ExpenseEntry) => void;
}

interface MonthGroup {
  month: string;
  dateGroups: Array<{ date: string; items: ExpenseEntry[] }>;
}

export function RecentEntries({ onEditEntry }: RecentEntriesProps) {
  const { entries, recentlyAddedEntryIds, trackers, folders, settings } = useApp();
  const listRef = useRef<HTMLDivElement | null>(null);
  const prevTopsRef = useRef<Map<string, number>>(new Map());

  const recentOrderKey = entries
    .slice(-15)
    .map((e) => `${e.id}:${e.date}`)
    .join(',');

  useLayoutEffect(() => {
    const container = listRef.current;
    if (!container) return;
    const els = container.querySelectorAll<HTMLElement>('[data-recent-entry]');
    const nextTops = new Map<string, number>();

    els.forEach((el) => {
      const id = el.dataset.recentEntry!;
      const rect = el.getBoundingClientRect();
      if (rect.height === 0) return;
      nextTops.set(id, rect.top);

      const prevTop = prevTopsRef.current.get(id);
      if (prevTop !== undefined) {
        const dy = prevTop - rect.top;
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
  }, [recentOrderKey]);

  const trackerMap = useMemo(() => new Map(trackers.map((t) => [t.id, t])), [trackers]);
  const folderMap = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);

  const sortedEntries = useMemo(() => {
    return [...entries].sort((a, b) => {
      const dateCmp = `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`);
      if (dateCmp !== 0) return dateCmp;
      return b.createdAt - a.createdAt;
    });
  }, [entries]);

  const visibleEntries = useMemo(
    () => sortedEntries.slice(0, 10),
    [sortedEntries]
  );

  const monthGroups = useMemo<MonthGroup[]>(() => {
    const groups: MonthGroup[] = [];
    for (const entry of visibleEntries) {
      let monthGroup = groups[groups.length - 1];
      if (!monthGroup || monthGroup.month !== entry.month) {
        monthGroup = { month: entry.month, dateGroups: [] };
        groups.push(monthGroup);
      }
      let dateGroup = monthGroup.dateGroups[monthGroup.dateGroups.length - 1];
      if (!dateGroup || dateGroup.date !== entry.date) {
        dateGroup = { date: entry.date, items: [] };
        monthGroup.dateGroups.push(dateGroup);
      }
      dateGroup.items.push(entry);
    }
    return groups;
  }, [visibleEntries]);

  return (
    <section className="surface-card p-5 sm:p-6">
      <div className="mb-4">
        <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
          Recent Entries
        </h2>
      </div>

      {monthGroups.length === 0 ? (
        <div className="py-10 text-center text-[13px] text-[var(--text-tertiary)]">
          No entries recorded yet.
        </div>
      ) : (
        <div ref={listRef} className="space-y-5">
          {monthGroups.map((monthGroup) => (
            <div key={monthGroup.month}>
              <p className="mb-2 px-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-tertiary)] tabular-nums">
                {formatMonthLabel(monthGroup.month)}
              </p>

              <div className="space-y-2.5">
                {monthGroup.dateGroups.map((dateGroup) => (
                  <div
                    key={dateGroup.date}
                    className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/45 divide-y divide-[var(--border-hairline)]"
                  >
                    {dateGroup.items.map((entry) => {
                      const tracker = trackerMap.get(entry.trackerId);
                      const folder = tracker?.folderId ? folderMap.get(tracker.folderId) : null;
                      const sourceLabel = tracker
                        ? folder
                          ? `${folder.name} · ${tracker.name}`
                          : tracker.name
                        : 'Unknown tracker';
                      const dotColor = tracker?.color ?? '#6E6E73';
                      const dateText = settings.showTime
                        ? `${formatDisplayDate(entry.date, settings.dateFormat)} · ${formatDisplayTime(entry.time)}`
                        : formatDisplayDate(entry.date, settings.dateFormat);

                      return (
                        <button
                          key={entry.id}
                          data-recent-entry={entry.id}
                          type="button"
                          onClick={() => onEditEntry(entry)}
                          className={`group flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-[background-color,box-shadow] duration-700 ease-out active:scale-[0.995] ${
                            recentlyAddedEntryIds.has(entry.id)
                              ? 'hig-item-enter bg-[var(--accent-soft)] shadow-[inset_3px_0_0_0_var(--accent)]'
                              : 'hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          <div className="flex min-w-0 items-start gap-3">
                            <span
                              className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: dotColor }}
                            />
                            <div className="min-w-0">
                              <p className="truncate text-[14px] font-medium text-[var(--text-primary)]">
                                {sourceLabel}
                              </p>
                              {entry.notes ? (
                                <p className="mt-0.5 truncate text-[12px] text-[var(--text-secondary)]">
                                  {entry.notes}
                                </p>
                              ) : (
                                <p className="mt-0.5 text-[12px] text-[var(--text-tertiary)]">
                                  No notes
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <div className="text-right">
                              <p className="text-[14px] font-semibold text-[var(--text-primary)] tabular-nums">
                                {formatCurrency(entry.amount, settings.currency)}
                              </p>
                              <p className="mt-0.5 text-[12px] text-[var(--text-tertiary)] tabular-nums">
                                {dateText}
                              </p>
                            </div>
                            <ChevronRight
                              className="h-4 w-4 shrink-0 text-[var(--text-tertiary)] opacity-60 group-hover:opacity-100 hig-transition"
                              strokeWidth={1.75}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
