import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Plus } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  formatCompactCurrency,
  formatCurrency,
  formatDisplayDate,
  formatDisplayTime,
  formatMonthLong,
  getTodayISO,
  shiftMonthKey,
} from '../../lib/format';
import type { ExpenseEntry } from '../../types';

interface ExpenseCalendarProps {
  entries: ExpenseEntry[];
  monthKey: string;
  onMonthChange: (nextMonthKey: string) => void;
  onAddEntryForDate: (dateISO: string) => void;
  onEditEntry: (entry: ExpenseEntry) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function ExpenseCalendar({
  entries,
  monthKey,
  onMonthChange,
  onAddEntryForDate,
  onEditEntry,
}: ExpenseCalendarProps) {
  const { settings, trackers, recentlyAddedEntryIds } = useApp();
  const todayISO = getTodayISO();
  const [selectedDate, setSelectedDate] = useState<string>(todayISO);
  const [slideDir, setSlideDir] = useState<'up' | 'down' | null>(null);
  const calEntriesListRef = useRef<HTMLDivElement | null>(null);
  const prevCalEntryTopsRef = useRef<Map<string, number>>(new Map());

  const prevMonthKey = useMemo(() => shiftMonthKey(monthKey, -1), [monthKey]);
  const nextMonthKey = useMemo(() => shiftMonthKey(monthKey, 1), [monthKey]);

  const trackerMap = useMemo(() => {
    return new Map(trackers.map((t) => [t.id, t]));
  }, [trackers]);

  const { dayTotals, dayEntries, dayColors, maxDayTotal } = useMemo(() => {
    const totals = new Map<string, number>();
    const byDay = new Map<string, ExpenseEntry[]>();
    const colors = new Map<string, string[]>();
    const visibleMonths = new Set([prevMonthKey, monthKey, nextMonthKey]);

    for (const entry of entries) {
      if (!visibleMonths.has(entry.month)) continue;
      totals.set(entry.date, (totals.get(entry.date) ?? 0) + entry.amount);
      const list = byDay.get(entry.date) ?? [];
      list.push(entry);
      byDay.set(entry.date, list);

      const t = trackerMap.get(entry.trackerId);
      if (t) {
        const cList = colors.get(entry.date) ?? [];
        if (!cList.includes(t.color)) {
          cList.push(t.color);
          colors.set(entry.date, cList);
        }
      }
    }

    // Calibrate heatmap intensity strictly against the active month
    let maxVal = 0;
    totals.forEach((v, dateISO) => {
      if (dateISO.startsWith(monthKey) && v > maxVal) maxVal = v;
    });

    byDay.forEach((list) => {
      list.sort((a, b) => a.time.localeCompare(b.time) || a.createdAt - b.createdAt);
    });

    return { dayTotals: totals, dayEntries: byDay, dayColors: colors, maxDayTotal: maxVal };
  }, [entries, monthKey, nextMonthKey, prevMonthKey, trackerMap]);

  const calendarCells = useMemo(() => {
    const [year, month] = monthKey.split('-').map(Number);
    const firstDay = new Date(year, month - 1, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(year, month, 0).getDate();

    const [prevY, prevM] = prevMonthKey.split('-').map(Number);
    const daysInPrevMonth = new Date(prevY, prevM, 0).getDate();

    const cells: Array<{
      dateISO: string;
      monthKey: string;
      day: number;
      isOutsideMonth: boolean;
    }> = [];

    // Leading days from previous month (dimmed)
    for (let i = startWeekday - 1; i >= 0; i--) {
      const d = daysInPrevMonth - i;
      cells.push({
        dateISO: `${prevMonthKey}-${String(d).padStart(2, '0')}`,
        monthKey: prevMonthKey,
        day: d,
        isOutsideMonth: true,
      });
    }

    // Days in active month
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        dateISO: `${monthKey}-${String(d).padStart(2, '0')}`,
        monthKey,
        day: d,
        isOutsideMonth: false,
      });
    }

    // Trailing days from next month (dimmed)
    let nextDay = 1;
    while (cells.length % 7 !== 0) {
      cells.push({
        dateISO: `${nextMonthKey}-${String(nextDay).padStart(2, '0')}`,
        monthKey: nextMonthKey,
        day: nextDay,
        isOutsideMonth: true,
      });
      nextDay++;
    }

    return cells;
  }, [monthKey, nextMonthKey, prevMonthKey]);

  const navigateToMonth = (targetMonthKey: string) => {
    if (targetMonthKey === monthKey) return;
    setSlideDir(targetMonthKey > monthKey ? 'up' : 'down');
    onMonthChange(targetMonthKey);
  };

  const handleSelectCell = (cell: {
    dateISO: string;
    monthKey: string;
    isOutsideMonth: boolean;
  }) => {
    setSelectedDate(cell.dateISO);
    if (cell.isOutsideMonth) {
      navigateToMonth(cell.monthKey);
    }
  };

  const selectedEntries = useMemo(() => {
    const list = dayEntries.get(selectedDate) ?? [];
    return [...list].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
  }, [dayEntries, selectedDate]);

  const calOrderKey = `${selectedDate}|${selectedEntries.map((e) => e.id).join(',')}`;
  useLayoutEffect(() => {
    const container = calEntriesListRef.current;
    if (!container) return;
    const els = container.querySelectorAll<HTMLElement>('[data-cal-entry]');
    const nextTops = new Map<string, number>();

    els.forEach((el) => {
      const id = el.dataset.calEntry!;
      const rect = el.getBoundingClientRect();
      if (rect.height === 0) return;
      nextTops.set(id, rect.top);

      const prevTop = prevCalEntryTopsRef.current.get(id);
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

    prevCalEntryTopsRef.current = nextTops;
  }, [calOrderKey]);
  const selectedTotal = dayTotals.get(selectedDate) ?? 0;
  const animClass =
    slideDir === 'up'
      ? 'hig-cal-slide-up'
      : slideDir === 'down'
      ? 'hig-cal-slide-down'
      : '';

  return (
    <section className="surface-card overflow-hidden">
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px]">
        {/* Calendar Grid */}
        <div className="p-3.5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 mb-4 sm:mb-5">
            <div className="overflow-hidden">
              <h2
                key={`title-${monthKey}`}
                className={`text-[18px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] ${animClass}`}
              >
                {formatMonthLong(monthKey)}
              </h2>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => navigateToMonth(prevMonthKey)}
                aria-label="Previous month"
                title="Previous month"
                className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] hig-transition active:scale-[0.96]"
              >
                <ChevronUp className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                onClick={() => {
                  const current = todayISO.slice(0, 7);
                  setSelectedDate(todayISO);
                  if (current !== monthKey) {
                    navigateToMonth(current);
                  }
                }}
                className="h-9 rounded-[10px] border border-[var(--border-hairline)] px-3 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] hig-transition active:scale-[0.96]"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => navigateToMonth(nextMonthKey)}
                aria-label="Next month"
                title="Next month"
                className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] hig-transition active:scale-[0.96]"
              >
                <ChevronDown className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-1.5 mb-2">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="py-1 text-center text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--text-tertiary)]"
              >
                {day}
              </div>
            ))}
          </div>

          <div className="overflow-hidden">
            <div
              key={monthKey}
              className={`grid grid-cols-7 gap-1 sm:gap-1.5 ${animClass}`}
            >
              {calendarCells.map((cell) => {
                const total = dayTotals.get(cell.dateISO) ?? 0;
                const colors = dayColors.get(cell.dateISO) ?? [];
                const isSelected = cell.dateISO === selectedDate;
                const isToday = cell.dateISO === todayISO;
                const intensity = maxDayTotal > 0 ? Math.min(total / maxDayTotal, 1) : 0;

                let cellStyle: React.CSSProperties | undefined;
                if (settings.calendarStyle === 'heatmap' && total > 0 && !cell.isOutsideMonth) {
                  const alpha = 0.1 + intensity * 0.42;
                  cellStyle = {
                    backgroundColor: `rgba(0, 113, 227, ${alpha.toFixed(2)})`,
                  };
                }

                const highHeat =
                  settings.calendarStyle === 'heatmap' &&
                  intensity > 0.65 &&
                  total > 0 &&
                  !cell.isOutsideMonth;

                return (
                  <button
                    key={cell.dateISO}
                    type="button"
                    onClick={() => handleSelectCell(cell)}
                    style={cellStyle}
                    className={`relative flex min-h-[54px] sm:min-h-[70px] flex-col items-start justify-between rounded-[10px] sm:rounded-[12px] p-1.5 sm:p-2 text-left hig-transition active:scale-[0.98] border ${
                      cell.isOutsideMonth
                        ? 'opacity-45 hover:opacity-80 border-[var(--border-hairline)] bg-[var(--bg-canvas)]/60 hover:bg-[var(--bg-hover)]'
                        : isSelected
                        ? 'border-[var(--accent)] ring-2 ring-[var(--accent-soft)]'
                        : 'border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                    } ${
                      !cell.isOutsideMonth && settings.calendarStyle !== 'heatmap' && isSelected
                        ? 'bg-[var(--accent-soft)]/50'
                        : !cell.isOutsideMonth && settings.calendarStyle !== 'heatmap'
                        ? 'bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)]'
                        : ''
                    }`}
                  >
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-semibold tabular-nums ${
                        isToday && !cell.isOutsideMonth
                          ? 'bg-[var(--accent)] text-white'
                          : highHeat
                          ? 'text-white'
                          : cell.isOutsideMonth
                          ? 'text-[var(--text-secondary)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {cell.day}
                    </span>

                    {total > 0 && settings.calendarStyle === 'totals' && (
                      <span className="w-full truncate text-[11px] font-medium text-[var(--text-secondary)] tabular-nums">
                        {formatCompactCurrency(total, settings.currency)}
                      </span>
                    )}

                    {total > 0 && settings.calendarStyle === 'heatmap' && (
                      <span
                        className={`w-full truncate text-[10px] font-medium tabular-nums ${
                          highHeat ? 'text-white/95' : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {formatCompactCurrency(total, settings.currency)}
                      </span>
                    )}

                    {colors.length > 0 && settings.calendarStyle === 'dots' && (
                      <div className="flex flex-wrap items-center gap-1 pt-1">
                        {colors.slice(0, 4).map((color, i) => (
                          <span
                            key={`${color}-${i}`}
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: color }}
                          />
                        ))}
                        {colors.length > 4 && (
                          <span className="text-[9px] text-[var(--text-tertiary)] tabular-nums">
                            +{colors.length - 4}
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Selected Day Details Panel */}
        <div className="flex flex-col border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)]/55 p-5 xl:border-t-0 xl:border-l">
          <div className="flex items-start justify-between gap-2 pb-4 border-b border-[var(--border-hairline)]">
            <div>
              <p className="text-[12px] font-medium text-[var(--text-secondary)]">
                {selectedDate === todayISO ? 'Today' : 'Selected day'}
              </p>
              <h3 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] tabular-nums">
                {formatDisplayDate(selectedDate, settings.dateFormat)}
              </h3>
            </div>
            <p className="text-[16px] font-semibold text-[var(--text-primary)] tabular-nums">
              {formatCurrency(selectedTotal, settings.currency)}
            </p>
          </div>

          <div className="relative">
            <div
              ref={calEntriesListRef}
              style={
                selectedEntries.length > 0
                  ? {
                      maskImage: 'linear-gradient(to bottom, black 82%, transparent 100%)',
                      WebkitMaskImage: 'linear-gradient(to bottom, black 82%, transparent 100%)',
                    }
                  : undefined
              }
              className="h-[340px] pt-3 pb-7 pr-2.5 -mr-1.5 space-y-2 overflow-y-auto"
            >
            {selectedEntries.length === 0 ? (
              <div className="flex h-full items-center justify-center text-center text-[13px] text-[var(--text-tertiary)]">
                No entries recorded on this date.
              </div>
            ) : (
              selectedEntries.map((entry) => {
                const tracker = trackerMap.get(entry.trackerId);
                return (
                  <button
                    key={entry.id}
                    data-cal-entry={entry.id}
                    type="button"
                    onClick={() => onEditEntry(entry)}
                    className={`w-full rounded-xl border p-3 text-left transition-[background-color,border-color,box-shadow,transform] duration-700 ease-out active:scale-[0.99] ${
                      recentlyAddedEntryIds.has(entry.id)
                        ? 'hig-item-enter border-[var(--accent)] bg-[var(--accent-soft)] ring-1 ring-inset ring-[var(--accent)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: tracker?.color ?? '#6E6E73' }}
                        />
                        <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                          {tracker?.name ?? 'Tracker'}
                        </span>
                      </div>
                      <span className="shrink-0 text-[13px] font-semibold text-[var(--text-primary)] tabular-nums">
                        {formatCurrency(entry.amount, settings.currency)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-[12px] text-[var(--text-secondary)]">
                      <span className="truncate">
                        {entry.notes || 'No notes'}
                      </span>
                      {settings.showTime && (
                        <span className="shrink-0 text-[11px] text-[var(--text-tertiary)] tabular-nums">
                          {formatDisplayTime(entry.time)}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onAddEntryForDate(selectedDate)}
            className="mt-auto flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-[10px] bg-[var(--accent)] px-4 py-2.5 text-[14px] font-medium text-white hig-transition hover:bg-[var(--accent-hover)] active:scale-[0.985]"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
            Add Entry
          </button>
        </div>
      </div>
    </section>
  );
}
