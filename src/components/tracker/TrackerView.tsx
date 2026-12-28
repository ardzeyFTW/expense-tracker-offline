import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  ChevronDown,
  Copy,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../../context/AppContext';
import {
  computeRunningTotals,
  formatCompactCurrency,
  formatCurrency,
  formatDisplayDate,
  formatDisplayTime,
  formatMonthLabel,
} from '../../lib/format';
import {
  type ExpenseEntry,
  type RunningTotalMode,
  type SortDirection,
  type SortField,
  type Tracker,
} from '../../types';
import { ConfirmModal } from '../modals/ConfirmModal';
import { SelectDropdown } from '../ui/SelectDropdown';

interface TrackerViewProps {
  tracker: Tracker;
  onEditTracker: (tracker: Tracker) => void;
  onAddEntry: () => void;
  onEditEntry: (entry: ExpenseEntry) => void;
  onDeletedTracker: () => void;
}

interface MenuCoords {
  top: number;
  left: number;
}

interface TrackerViewPref {
  yearFilter: string;
  sortField: SortField;
  sortDir: SortDirection;
}

const TRACKER_VIEW_PREFS_KEY = 'expense-tracker:tracker-view-prefs';
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function readAllTrackerViewPrefs(): Record<string, Partial<TrackerViewPref>> {
  try {
    const raw = localStorage.getItem(TRACKER_VIEW_PREFS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function loadTrackerViewPref(trackerId: string, fallbackYear: string): TrackerViewPref {
  const saved = readAllTrackerViewPrefs()[trackerId];
  const validFields: SortField[] = ['date', 'amount', 'totalSum', 'month', 'notes'];
  return {
    yearFilter:
      typeof saved?.yearFilter === 'string' && saved.yearFilter.length > 0
        ? saved.yearFilter
        : fallbackYear,
    sortField:
      saved?.sortField && validFields.includes(saved.sortField)
        ? saved.sortField
        : 'date',
    sortDir: saved?.sortDir === 'asc' || saved?.sortDir === 'desc' ? saved.sortDir : 'desc',
  };
}

function saveTrackerViewPref(trackerId: string, patch: Partial<TrackerViewPref>): void {
  try {
    const all = readAllTrackerViewPrefs();
    all[trackerId] = {
      ...(all[trackerId] ?? {}),
      ...patch,
    };
    localStorage.setItem(TRACKER_VIEW_PREFS_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota errors
  }
}

function computeFixedMenuCoords(
  rect: DOMRect,
  menuWidth: number,
  menuHeight: number,
  alignRight: boolean
): MenuCoords {
  const rawLeft = alignRight ? rect.right - menuWidth : rect.left;
  const left = Math.max(8, Math.min(rawLeft, window.innerWidth - menuWidth - 8));
  const fitsBelow = rect.bottom + menuHeight + 10 <= window.innerHeight;
  const top = fitsBelow
    ? rect.bottom + 6
    : Math.max(8, rect.top - menuHeight - 6);
  return { top, left };
}

export function TrackerView({
  tracker,
  onEditTracker,
  onAddEntry,
  onEditEntry,
  onDeletedTracker,
}: TrackerViewProps) {
  const {
    folders,
    trackers,
    entries,
    recentlyAddedEntryIds,
    settings,
    deleteEntry,
    duplicateEntry,
    moveEntry,
    deleteTracker,
    updateSettings,
  } = useApp();

  const currentYear = String(new Date().getFullYear());
  const initialPref = loadTrackerViewPref(tracker.id, currentYear);
  const [yearFilter, setYearFilter] = useState<string>(initialPref.yearFilter);
  const [sortField, setSortField] = useState<SortField>(initialPref.sortField);
  const [sortDir, setSortDir] = useState<SortDirection>(initialPref.sortDir);
  const [runningTotalMode, setRunningTotalMode] = useState<RunningTotalMode>(
    settings.runningTotalMode
  );

  // Fixed-position popover states so overflow-x-auto never clips menus
  const [headerMenu, setHeaderMenu] = useState<{
    field: SortField;
    coords: MenuCoords;
  } | null>(null);
  const [rowMenu, setRowMenu] = useState<{
    entryId: string;
    coords: MenuCoords;
    showMove: boolean;
  } | null>(null);
  const [trackerMenu, setTrackerMenu] = useState<MenuCoords | null>(null);
  const [confirmDeleteTracker, setConfirmDeleteTracker] = useState(false);
  const [exitingEntryIds, setExitingEntryIds] = useState<Set<string>>(new Set());
  const prevEntryTopsRef = useRef<Map<string, number>>(new Map());

  // Smooth FLIP animation so remaining entry rows glide into place on add/edit/delete
  const entriesOrderKey = `${tracker.id}|${entries
    .filter((e) => e.trackerId === tracker.id)
    .map((e) => `${e.id}:${e.date}:${e.amount}`)
    .join(',')}`;

  useLayoutEffect(() => {
    const els = document.querySelectorAll<HTMLElement>('[data-entry-row]');
    const nextTops = new Map<string, number>();

    els.forEach((el) => {
      const id = el.dataset.entryRow!;
      const rect = el.getBoundingClientRect();
      if (rect.height === 0) return;
      nextTops.set(id, rect.top);

      const prevTop = prevEntryTopsRef.current.get(id);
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

    prevEntryTopsRef.current = nextTops;
  }, [entriesOrderKey]);

  const chartWrapRef = useRef<HTMLDivElement | null>(null);
  const [chartResizeTick, setChartResizeTick] = useState(0);

  // Remount Recharts container on width changes (e.g. tablet rotation)
  useEffect(() => {
    const el = chartWrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let lastWidth = Math.round(el.getBoundingClientRect().width);
    let timer: number | null = null;
    const ro = new ResizeObserver((entriesList) => {
      const nextWidth = Math.round(entriesList[0]?.contentRect.width ?? lastWidth);
      if (Math.abs(nextWidth - lastWidth) < 2) return;
      lastWidth = nextWidth;
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => setChartResizeTick((t) => t + 1), 120);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (timer !== null) window.clearTimeout(timer);
    };
  }, []);

  // Keep running total mode in sync when settings default changes
  useEffect(() => {
    setRunningTotalMode(settings.runningTotalMode);
  }, [settings.runningTotalMode]);

  // Restore saved filter & sort preferences when switching trackers
  useEffect(() => {
    const saved = loadTrackerViewPref(tracker.id, currentYear);
    setYearFilter(saved.yearFilter);
    setSortField(saved.sortField);
    setSortDir(saved.sortDir);
  }, [tracker.id, currentYear]);

  const handleYearFilterChange = (nextYear: string) => {
    setYearFilter(nextYear);
    saveTrackerViewPref(tracker.id, { yearFilter: nextYear });
  };

  // Close menus on resize/Escape
  useEffect(() => {
    if (!headerMenu && !rowMenu && !trackerMenu) return;
    const closeAll = () => {
      setHeaderMenu(null);
      setRowMenu(null);
      setTrackerMenu(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAll();
    };
    window.addEventListener('resize', closeAll);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('resize', closeAll);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [headerMenu, rowMenu, trackerMenu]);

  const folder = useMemo(
    () => folders.find((f) => f.id === tracker.folderId) ?? null,
    [folders, tracker.folderId]
  );

  const trackerEntries = useMemo(
    () => entries.filter((e) => e.trackerId === tracker.id),
    [entries, tracker.id]
  );

  const availableYears = useMemo(() => {
    const set = new Set<string>([currentYear]);
    if (yearFilter !== 'all') set.add(yearFilter);
    for (const e of trackerEntries) set.add(e.date.slice(0, 4));
    return [...set].sort((a, b) => b.localeCompare(a));
  }, [trackerEntries, currentYear, yearFilter]);

  const filteredEntries = useMemo(
    () =>
      yearFilter === 'all'
        ? trackerEntries
        : trackerEntries.filter((e) => e.date.startsWith(yearFilter)),
    [trackerEntries, yearFilter]
  );

  const runningTotals = useMemo(
    () => computeRunningTotals(filteredEntries, runningTotalMode),
    [filteredEntries, runningTotalMode]
  );

  const visibleEntries = useMemo(() => {
    return [...filteredEntries].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'date') {
        cmp = `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`);
        if (cmp === 0) cmp = a.createdAt - b.createdAt;
      } else if (sortField === 'amount') {
        cmp = a.amount - b.amount;
      } else if (sortField === 'totalSum') {
        cmp = (runningTotals.get(a.id) ?? 0) - (runningTotals.get(b.id) ?? 0);
      } else if (sortField === 'month') {
        cmp = a.month.localeCompare(b.month) || a.date.localeCompare(b.date);
      } else if (sortField === 'notes') {
        cmp = a.notes.localeCompare(b.notes);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [filteredEntries, runningTotals, sortDir, sortField]);

  const filteredTotal = useMemo(
    () => visibleEntries.reduce((sum, e) => sum + e.amount, 0),
    [visibleEntries]
  );

  const chartModel = useMemo(() => {
    const makeMonthlyBuckets = (year: string) => {
      const buckets = MONTH_SHORT.map((label, idx) => ({
        key: `${year}-${String(idx + 1).padStart(2, '0')}`,
        label,
        total: 0,
        count: 0,
      }));
      for (const e of filteredEntries) {
        const mIdx = Number(e.month.slice(5, 7)) - 1;
        if (mIdx >= 0 && mIdx < 12) {
          buckets[mIdx].total += e.amount;
          buckets[mIdx].count += 1;
        }
      }
      return buckets;
    };

    let title: string;
    let data: Array<{ key: string; label: string; total: number; count: number }>;

    if (yearFilter !== 'all') {
      title = `${yearFilter} Monthly Spending`;
      data = makeMonthlyBuckets(yearFilter);
    } else {
      const years = [...new Set(filteredEntries.map((e) => e.date.slice(0, 4)))].sort((a, b) =>
        a.localeCompare(b)
      );
      if (years.length >= 2) {
        title = 'Yearly Spending';
        const byYear = new Map<string, { total: number; count: number }>();
        for (const yr of years) byYear.set(yr, { total: 0, count: 0 });
        for (const e of filteredEntries) {
          const yr = e.date.slice(0, 4);
          const cur = byYear.get(yr);
          if (cur) {
            cur.total += e.amount;
            cur.count += 1;
          }
        }
        data = years.map((yr) => ({
          key: yr,
          label: yr,
          total: byYear.get(yr)?.total ?? 0,
          count: byYear.get(yr)?.count ?? 0,
        }));
      } else {
        title = 'Monthly Spending';
        data = makeMonthlyBuckets(years[0] ?? currentYear);
      }
    }

    return { title, data };
  }, [filteredEntries, yearFilter, currentYear]);

  const otherTrackers = useMemo(
    () => trackers.filter((t) => t.id !== tracker.id),
    [trackers, tracker.id]
  );

  const applySort = (field: SortField, dir: SortDirection) => {
    setSortField(field);
    setSortDir(dir);
    saveTrackerViewPref(tracker.id, { sortField: field, sortDir: dir });
    setHeaderMenu(null);
  };

  const handleOpenHeaderMenu = (
    e: React.MouseEvent<HTMLButtonElement>,
    field: SortField,
    alignRight: boolean
  ) => {
    if (headerMenu?.field === field) {
      setHeaderMenu(null);
      return;
    }
    const estimatedHeight = field === 'totalSum' ? 210 : field === 'month' ? 290 : 108;
    const coords = computeFixedMenuCoords(
      e.currentTarget.getBoundingClientRect(),
      216,
      estimatedHeight,
      alignRight
    );
    setRowMenu(null);
    setTrackerMenu(null);
    setHeaderMenu({ field, coords });
  };

  const handleOpenRowMenu = (
    e: React.MouseEvent<HTMLButtonElement>,
    entryId: string
  ) => {
    e.stopPropagation();
    if (rowMenu?.entryId === entryId) {
      setRowMenu(null);
      return;
    }
    const coords = computeFixedMenuCoords(
      e.currentTarget.getBoundingClientRect(),
      200,
      192,
      true
    );
    setHeaderMenu(null);
    setTrackerMenu(null);
    setRowMenu({ entryId, coords, showMove: false });
  };

  const activeRowEntry = rowMenu
    ? trackerEntries.find((e) => e.id === rowMenu.entryId) ?? null
    : null;

  const renderColumnHeader = (
    field: SortField,
    label: string,
    alignRight = false
  ) => {
    const isSorted = sortField === field;
    return (
      <th
        className={`px-4 py-3 text-[12px] font-semibold text-[var(--text-secondary)] select-none whitespace-nowrap ${
          alignRight ? 'text-right' : 'text-left'
        }`}
      >
        <button
          type="button"
          onClick={(e) => handleOpenHeaderMenu(e, field, alignRight)}
          className={`inline-flex min-h-[32px] items-center gap-1 rounded-md px-1.5 py-1 -mx-1.5 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] hig-transition ${
            alignRight ? 'flex-row-reverse' : ''
          } ${isSorted ? 'text-[var(--text-primary)]' : ''}`}
        >
          <span>{label}</span>
          {isSorted ? (
            sortDir === 'asc' ? (
              <ArrowUp className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={2} />
            ) : (
              <ArrowDown className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={2} />
            )
          ) : (
            <ChevronDown className="h-3.5 w-3.5 opacity-50" strokeWidth={1.75} />
          )}
        </button>
      </th>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Sticky Clean Tracker Header — spans edge-to-edge across the scroll pane */}
      <div className="glass-sticky-header sticky -top-4 sm:-top-6 z-20 -mx-3 -mt-4 border-b border-[var(--border-hairline)] sm:-mx-6 sm:-mt-6 lg:-mx-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-3 pt-3.5 pb-3 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:pt-6 sm:pb-4 lg:px-8">
          <div className="min-w-0">
            {folder && (
              <p className="mb-0.5 text-[12px] font-medium text-[var(--text-tertiary)]">
                {folder.name}
              </p>
            )}
            <div className="flex items-center gap-2.5 sm:gap-3">
              <span
                className="h-3 w-3 shrink-0 rounded-full"
                style={{ backgroundColor: tracker.color }}
              />
              <h1 className="truncate text-[22px] sm:text-[28px] lg:text-[30px] font-semibold tracking-[-0.02em] leading-[1.15] text-[var(--text-primary)]">
                {tracker.name}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2 no-print">
            <SelectDropdown
              ariaLabel="Filter tracker entries by year"
              value={yearFilter}
              options={[
                { value: 'all', label: 'All Years' },
                ...availableYears.map((y) => ({ value: y, label: y })),
              ]}
              onChange={handleYearFilterChange}
            />

            <button
              type="button"
              onClick={onAddEntry}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-[13px] font-medium text-white hig-transition hover:bg-[var(--accent-hover)] active:scale-[0.985]"
            >
              <Plus className="h-4 w-4" strokeWidth={2} />
              Add Entry
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl space-y-6">

      {/* Summary strip + inline spending graph */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_1fr]">
        <div className="surface-card flex flex-col justify-between p-5">
          <div>
            <p className="text-[12px] font-medium text-[var(--text-secondary)]">
              {yearFilter === 'all' ? 'All Years Total' : `${yearFilter} Total`}
            </p>
            <p className="mt-1.5 text-[28px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] tabular-nums">
              {formatCurrency(filteredTotal, settings.currency)}
            </p>
          </div>
          <div className="mt-5 flex items-center justify-between border-t border-[var(--border-hairline)] pt-3.5">
            <span className="text-[12px] font-medium text-[var(--text-tertiary)]">Entries</span>
            <span className="text-[15px] font-semibold text-[var(--text-primary)] tabular-nums">
              {visibleEntries.length}
            </span>
          </div>
        </div>

        <div className="surface-card p-5">
          <h2 className="text-[13px] font-semibold text-[var(--text-primary)]">
            {chartModel.title}
          </h2>
          <div ref={chartWrapRef} className="mt-3 h-[148px] w-full">
            <ResponsiveContainer key={chartResizeTick} width="100%" height="100%">
              <BarChart
                data={chartModel.data}
                margin={{ top: 4, right: 4, left: -12, bottom: 0 }}
              >
                <CartesianGrid
                  vertical={false}
                  strokeDasharray="3 3"
                  stroke="var(--chart-grid)"
                />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  width={52}
                  tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }}
                  tickFormatter={(v: number) => formatCompactCurrency(v, settings.currency)}
                />
                <Tooltip
                  cursor={{ fill: 'var(--bg-hover)', radius: 6 }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const item = payload[0].payload as {
                      label: string;
                      total: number;
                      count: number;
                    };
                    return (
                      <div className="elevated-popover rounded-xl px-3 py-2 text-[12px]">
                        <p className="font-semibold text-[var(--text-primary)]">
                          {item.label}
                        </p>
                        <p className="mt-0.5 font-medium text-[var(--text-primary)] tabular-nums">
                          {formatCurrency(item.total, settings.currency)}
                        </p>
                        <p className="text-[11px] text-[var(--text-tertiary)] tabular-nums">
                          {item.count} {item.count === 1 ? 'entry' : 'entries'}
                        </p>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="total"
                  fill={tracker.color}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={36}
                  isAnimationActive={true}
                  animationDuration={380}
                  animationEasing="ease-out"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Data List (Mobile) + Table (Desktop/Tablet) */}
      <div className="surface-card overflow-hidden">
        {/* Mobile card list */}
        <div className="md:hidden">
          {visibleEntries.length > 0 && (
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-3.5 py-2.5 no-print">
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
                Entries
              </span>
              <div className="flex items-center gap-1.5">
                <SelectDropdown
                  ariaLabel="Sort entries by"
                  value={sortField}
                  options={[
                    { value: 'date', label: 'Date' },
                    { value: 'amount', label: 'Amount' },
                    { value: 'totalSum', label: 'Total Sum' },
                    { value: 'month', label: 'Month' },
                    { value: 'notes', label: 'Notes' },
                  ]}
                  onChange={(nextField) => applySort(nextField as SortField, sortDir)}
                  buttonClassName="text-[12px] py-1.5 min-h-[34px]"
                />
                <button
                  type="button"
                  onClick={() => applySort(sortField, sortDir === 'asc' ? 'desc' : 'asc')}
                  aria-label={sortDir === 'asc' ? 'Sort descending' : 'Sort ascending'}
                  className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] hig-transition active:scale-[0.96]"
                >
                  {sortDir === 'asc' ? (
                    <ArrowUp className="h-3.5 w-3.5" strokeWidth={2} />
                  ) : (
                    <ArrowDown className="h-3.5 w-3.5" strokeWidth={2} />
                  )}
                </button>
              </div>
            </div>
          )}

          {visibleEntries.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-[14px] text-[var(--text-tertiary)]">
                {trackerEntries.length > 0 && yearFilter !== 'all'
                  ? `No entries in ${yearFilter}.`
                  : 'No entries yet in this tracker.'}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {trackerEntries.length > 0 && yearFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => handleYearFilterChange('all')}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-2 text-[14px] font-medium text-[var(--text-primary)] hig-transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] active:scale-[0.985]"
                  >
                    Show All Years
                  </button>
                )}
                <button
                  type="button"
                  onClick={onAddEntry}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 py-2 text-[14px] font-medium text-white hig-transition hover:bg-[var(--accent-hover)] active:scale-[0.985]"
                >
                  <Plus className="h-4 w-4" strokeWidth={2} />
                  Add Entry
                </button>
              </div>
            </div>
          ) : (
            <div>
              {visibleEntries.map((entry, idx) => {
                const runningSum = runningTotals.get(entry.id) ?? 0;
                const showGaps =
                  settings.groupGaps && (sortField === 'date' || sortField === 'month');
                const prev = idx > 0 ? visibleEntries[idx - 1] : null;
                const next = idx < visibleEntries.length - 1 ? visibleEntries[idx + 1] : null;
                const isYearBreak =
                  showGaps && prev !== null && prev.month.slice(0, 4) !== entry.month.slice(0, 4);
                const isMonthBreak =
                  showGaps && prev !== null && !isYearBreak && prev.month !== entry.month;
                const hasGapAfter =
                  showGaps && next !== null && next.month !== entry.month;

                return (
                  <Fragment key={entry.id}>
                    {isYearBreak && (
                      <div
                        aria-hidden="true"
                        className="flex h-9 items-center border-t border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/80 px-3.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-tertiary)] tabular-nums"
                      >
                        {entry.month.slice(0, 4)}
                      </div>
                    )}
                    {isMonthBreak && (
                      <div
                        aria-hidden="true"
                        className="h-3 border-t border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70"
                      />
                    )}
                    <div
                      data-entry-row={`m:${entry.id}`}
                      className={`flex items-center gap-2 px-3.5 py-3 transition-[background-color,box-shadow] duration-700 ease-out ${
                        hasGapAfter ? '' : 'border-b last:border-b-0 border-[var(--border-hairline)]'
                      } ${
                        exitingEntryIds.has(entry.id)
                          ? 'hig-item-exit'
                          : recentlyAddedEntryIds.has(entry.id)
                          ? 'hig-item-enter bg-[var(--accent-soft)] shadow-[inset_3px_0_0_0_var(--accent)]'
                          : 'hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onEditEntry(entry)}
                        className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left active:scale-[0.99]"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-baseline gap-x-1.5 text-[13px] font-medium text-[var(--text-primary)] tabular-nums">
                            <span>{formatDisplayDate(entry.date, settings.dateFormat)}</span>
                            {settings.showTime && (
                              <span className="text-[11px] font-normal text-[var(--text-tertiary)]">
                                {formatDisplayTime(entry.time)}
                              </span>
                            )}
                          </div>
                          {entry.notes && (
                            <p className="mt-0.5 truncate text-[12px] text-[var(--text-secondary)]">
                              {entry.notes}
                            </p>
                          )}
                        </div>
                        <div className="shrink-0 text-right tabular-nums">
                          <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                            {formatCurrency(entry.amount, settings.currency)}
                          </div>
                          <div className="text-[11px] text-[var(--text-tertiary)]">
                            {formatCurrency(runningSum, settings.currency)}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => handleOpenRowMenu(e, entry.id)}
                        aria-label="Entry actions"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-tertiary)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] hig-transition no-print"
                      >
                        <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                    </div>
                  </Fragment>
                );
              })}
            </div>
          )}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[680px] border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-hairline)]">
                {renderColumnHeader('date', settings.showTime ? 'Date & Time' : 'Date')}
                {renderColumnHeader('amount', 'Amount', true)}
                {renderColumnHeader('totalSum', 'Total Sum', true)}
                {renderColumnHeader('month', 'Month')}
                {renderColumnHeader('notes', 'Notes')}
                <th className="w-14 px-3 py-3 text-right text-[12px] font-semibold text-[var(--text-secondary)] no-print">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleEntries.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-6 py-12 text-center"
                  >
                    <p className="text-[14px] text-[var(--text-tertiary)]">
                      {trackerEntries.length > 0 && yearFilter !== 'all'
                        ? `No entries in ${yearFilter}.`
                        : 'No entries yet in this tracker.'}
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      {trackerEntries.length > 0 && yearFilter !== 'all' && (
                        <button
                          type="button"
                          onClick={() => handleYearFilterChange('all')}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-2 text-[14px] font-medium text-[var(--text-primary)] hig-transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] active:scale-[0.985]"
                        >
                          Show All Years
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onAddEntry}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 py-2 text-[14px] font-medium text-white hig-transition hover:bg-[var(--accent-hover)] active:scale-[0.985]"
                      >
                        <Plus className="h-4 w-4" strokeWidth={2} />
                        Add Entry
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                visibleEntries.map((entry, idx) => {
                  const runningSum = runningTotals.get(entry.id) ?? 0;
                  const showGaps =
                    settings.groupGaps && (sortField === 'date' || sortField === 'month');
                  const prev = idx > 0 ? visibleEntries[idx - 1] : null;
                  const next = idx < visibleEntries.length - 1 ? visibleEntries[idx + 1] : null;
                  const isYearBreak =
                    showGaps && prev !== null && prev.month.slice(0, 4) !== entry.month.slice(0, 4);
                  const isMonthBreak =
                    showGaps && prev !== null && !isYearBreak && prev.month !== entry.month;
                  const hasGapAfter =
                    showGaps && next !== null && next.month !== entry.month;

                  return (
                    <Fragment key={entry.id}>
                      {isYearBreak && (
                        <tr aria-hidden="true">
                          <td
                            colSpan={6}
                            className="h-10 bg-[var(--bg-canvas)]/80 border-t border-b border-[var(--border-hairline)] px-4 align-middle text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-tertiary)] tabular-nums"
                          >
                            {entry.month.slice(0, 4)}
                          </td>
                        </tr>
                      )}
                      {isMonthBreak && (
                        <tr aria-hidden="true">
                          <td
                            colSpan={6}
                            className="h-3.5 bg-[var(--bg-canvas)]/70 border-t border-b border-[var(--border-hairline)] p-0"
                          />
                        </tr>
                      )}
                      <tr
                        data-entry-row={`d:${entry.id}`}
                        onClick={() => onEditEntry(entry)}
                        className={`group cursor-pointer transition-[background-color,box-shadow] duration-700 ease-out ${
                          hasGapAfter ? '' : 'border-b last:border-b-0 border-[var(--border-hairline)]'
                        } ${
                          exitingEntryIds.has(entry.id)
                            ? 'hig-item-exit'
                            : recentlyAddedEntryIds.has(entry.id)
                            ? 'hig-item-enter bg-[var(--accent-soft)]'
                            : 'hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        <td
                          className={`px-4 py-3.5 whitespace-nowrap transition-[box-shadow] duration-700 ease-out ${
                            recentlyAddedEntryIds.has(entry.id)
                              ? 'shadow-[inset_3px_0_0_0_var(--accent)]'
                              : ''
                          }`}
                        >
                          <div className="text-[14px] font-medium text-[var(--text-primary)] tabular-nums">
                            {formatDisplayDate(entry.date, settings.dateFormat)}
                          </div>
                          {settings.showTime && (
                            <div className="text-[12px] text-[var(--text-tertiary)] tabular-nums">
                              {formatDisplayTime(entry.time)}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap text-[14px] font-semibold text-[var(--text-primary)] tabular-nums">
                          {formatCurrency(entry.amount, settings.currency)}
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap text-[14px] font-medium text-[var(--text-secondary)] tabular-nums">
                          {formatCurrency(runningSum, settings.currency)}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-[13px] text-[var(--text-secondary)] tabular-nums">
                          {formatMonthLabel(entry.month)}
                        </td>
                        <td className="px-4 py-3.5 text-[14px] text-[var(--text-secondary)] max-w-[280px] truncate">
                          {entry.notes || (
                            <span className="text-[var(--text-tertiary)]">—</span>
                          )}
                        </td>
                        <td
                          className="px-3 py-3.5 text-right no-print"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={(e) => handleOpenRowMenu(e, entry.id)}
                            aria-label="Entry actions"
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-tertiary)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] hig-transition"
                          >
                            <MoreHorizontal className="h-[18px] w-[18px]" strokeWidth={1.75} />
                          </button>
                        </td>
                      </tr>
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      </div>

      {/* Fixed-position column header sort popover */}
      {headerMenu && (
        <>
          <div
            className="fixed inset-0 z-[60]"
            onClick={() => setHeaderMenu(null)}
          />
          <div
            style={{ top: headerMenu.coords.top, left: headerMenu.coords.left }}
            className="hig-animate-scale elevated-popover fixed z-[61] w-[216px] rounded-xl p-1.5 text-left text-[13px]"
          >
            <button
              type="button"
              onClick={() => applySort(headerMenu.field, 'asc')}
              className={`flex min-h-[38px] w-full items-center gap-2 rounded-lg px-2.5 py-2 hover:bg-[var(--bg-hover)] ${
                sortField === headerMenu.field && sortDir === 'asc'
                  ? 'text-[var(--accent)] font-medium'
                  : 'text-[var(--text-primary)]'
              }`}
            >
              <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.75} />
              {headerMenu.field === 'date'
                ? 'Oldest first'
                : headerMenu.field === 'amount' || headerMenu.field === 'totalSum'
                ? 'Lowest to highest'
                : 'Sort A → Z'}
            </button>
            <button
              type="button"
              onClick={() => applySort(headerMenu.field, 'desc')}
              className={`flex min-h-[38px] w-full items-center gap-2 rounded-lg px-2.5 py-2 hover:bg-[var(--bg-hover)] ${
                sortField === headerMenu.field && sortDir === 'desc'
                  ? 'text-[var(--accent)] font-medium'
                  : 'text-[var(--text-primary)]'
              }`}
            >
              <ArrowDown className="h-3.5 w-3.5" strokeWidth={1.75} />
              {headerMenu.field === 'date'
                ? 'Newest first'
                : headerMenu.field === 'amount' || headerMenu.field === 'totalSum'
                ? 'Highest to lowest'
                : 'Sort Z → A'}
            </button>

            {headerMenu.field === 'totalSum' && (
              <>
                <div className="my-1.5 border-t border-[var(--border-hairline)]" />
                <p className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--text-tertiary)]">
                  Total mode
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setRunningTotalMode('cumulative');
                    setHeaderMenu(null);
                  }}
                  className={`flex min-h-[38px] w-full items-center justify-between rounded-lg px-2.5 py-2 hover:bg-[var(--bg-hover)] ${
                    runningTotalMode === 'cumulative'
                      ? 'text-[var(--accent)] font-medium'
                      : 'text-[var(--text-primary)]'
                  }`}
                >
                  <span>Running (All-time)</span>
                  {runningTotalMode === 'cumulative' && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRunningTotalMode('monthly');
                    setHeaderMenu(null);
                  }}
                  className={`flex min-h-[38px] w-full items-center justify-between rounded-lg px-2.5 py-2 hover:bg-[var(--bg-hover)] ${
                    runningTotalMode === 'monthly'
                      ? 'text-[var(--accent)] font-medium'
                      : 'text-[var(--text-primary)]'
                  }`}
                >
                  <span>Running (Reset monthly)</span>
                  {runningTotalMode === 'monthly' && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                  )}
                </button>
              </>
            )}

            {headerMenu.field === 'month' && (
              <>
                <div className="my-1.5 border-t border-[var(--border-hairline)]" />
                <button
                  type="button"
                  onClick={() => {
                    void updateSettings({ groupGaps: !settings.groupGaps });
                    setHeaderMenu(null);
                  }}
                  className={`flex min-h-[38px] w-full items-center justify-between rounded-lg px-2.5 py-2 hover:bg-[var(--bg-hover)] ${
                    settings.groupGaps
                      ? 'text-[var(--accent)] font-medium'
                      : 'text-[var(--text-primary)]'
                  }`}
                >
                  <span>Month &amp; year gaps</span>
                  {settings.groupGaps && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                  )}
                </button>
                {availableYears.length > 0 && (
                  <>
                    <div className="my-1.5 border-t border-[var(--border-hairline)]" />
                    <p className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--text-tertiary)]">
                      Filter year
                    </p>
                    <div className="max-h-40 overflow-y-auto">
                      <button
                        type="button"
                        onClick={() => {
                          handleYearFilterChange('all');
                          setHeaderMenu(null);
                        }}
                        className={`flex min-h-[34px] w-full items-center rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] ${
                          yearFilter === 'all'
                            ? 'text-[var(--accent)] font-medium'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        All Years
                      </button>
                      {availableYears.map((y) => (
                        <button
                          key={y}
                          type="button"
                          onClick={() => {
                            handleYearFilterChange(y);
                            setHeaderMenu(null);
                          }}
                          className={`flex min-h-[34px] w-full items-center rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] ${
                            yearFilter === y
                              ? 'text-[var(--accent)] font-medium'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {y}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        </>
      )}

      {/* Fixed-position row 3-dots action menu */}
      {rowMenu && activeRowEntry && (
        <>
          <div
            className="fixed inset-0 z-[60]"
            onClick={() => setRowMenu(null)}
          />
          <div
            style={{ top: rowMenu.coords.top, left: rowMenu.coords.left }}
            className="hig-animate-scale elevated-popover fixed z-[61] w-[200px] rounded-xl p-1.5 text-left text-[13px]"
          >
            {!rowMenu.showMove ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const entry = activeRowEntry;
                    setRowMenu(null);
                    onEditEntry(entry);
                  }}
                  className="flex min-h-[38px] w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = activeRowEntry.id;
                    setRowMenu(null);
                    void duplicateEntry(id);
                  }}
                  className="flex min-h-[38px] w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Duplicate
                </button>
                {otherTrackers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setRowMenu({ ...rowMenu, showMove: true })}
                    className="flex min-h-[38px] w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Move to tracker…
                  </button>
                )}
                <div className="my-1 border-t border-[var(--border-hairline)]" />
                <button
                  type="button"
                  onClick={() => {
                    const id = activeRowEntry.id;
                    setRowMenu(null);
                    setExitingEntryIds((prev) => new Set(prev).add(id));
                    window.setTimeout(() => {
                      void deleteEntry(id);
                      setExitingEntryIds((prev) => {
                        const next = new Set(prev);
                        next.delete(id);
                        return next;
                      });
                    }, 200);
                  }}
                  className="flex min-h-[38px] w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[var(--danger)] hover:bg-[var(--bg-hover)]"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Delete
                </button>
              </>
            ) : (
              <>
                <p className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--text-tertiary)]">
                  Move to
                </p>
                <div className="max-h-44 overflow-y-auto">
                  {otherTrackers.map((target) => (
                    <button
                      key={target.id}
                      type="button"
                      onClick={() => {
                        const id = activeRowEntry.id;
                        setRowMenu(null);
                        void moveEntry(id, target.id);
                      }}
                      className="flex min-h-[38px] w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: target.color }}
                      />
                      <span className="truncate">{target.name}</span>
                    </button>
                  ))}
                </div>
                <div className="my-1 border-t border-[var(--border-hairline)]" />
                <button
                  type="button"
                  onClick={() => setRowMenu({ ...rowMenu, showMove: false })}
                  className="flex min-h-[34px] w-full items-center justify-center rounded-lg px-2.5 py-1.5 text-[12px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                >
                  Back
                </button>
              </>
            )}
          </div>
        </>
      )}

      {/* Fixed-position tracker options menu */}
      {trackerMenu && (
        <>
          <div
            className="fixed inset-0 z-[60]"
            onClick={() => setTrackerMenu(null)}
          />
          <div
            style={{ top: trackerMenu.top, left: trackerMenu.left }}
            className="hig-animate-scale elevated-popover fixed z-[61] w-[180px] rounded-xl p-1.5 text-[13px]"
          >
            <button
              type="button"
              onClick={() => {
                setTrackerMenu(null);
                onEditTracker(tracker);
              }}
              className="flex min-h-[38px] w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
              Edit tracker
            </button>
            <div className="my-1 border-t border-[var(--border-hairline)]" />
            <button
              type="button"
              onClick={() => {
                setTrackerMenu(null);
                setConfirmDeleteTracker(true);
              }}
              className="flex min-h-[38px] w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[var(--danger)] hover:bg-[var(--bg-hover)]"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
              Delete tracker
            </button>
          </div>
        </>
      )}

      <ConfirmModal
        isOpen={confirmDeleteTracker}
        title="Delete this tracker?"
        description={`"${tracker.name}" and its ${trackerEntries.length} ${
          trackerEntries.length === 1 ? 'entry' : 'entries'
        } will be permanently removed.`}
        confirmLabel="Delete tracker"
        destructive
        onCancel={() => setConfirmDeleteTracker(false)}
        onConfirm={async () => {
          setConfirmDeleteTracker(false);
          await deleteTracker(tracker.id);
          onDeletedTracker();
        }}
      />
    </div>
  );
}
