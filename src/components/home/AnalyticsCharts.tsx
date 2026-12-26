import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../../context/AppContext';
import {
  formatCompactCurrency,
  formatCurrency,
  formatMonthLabel,
  formatShortDate,
  getTodayISO,
  shiftMonthKey,
} from '../../lib/format';
import type { ExpenseEntry } from '../../types';
import { SelectDropdown } from '../ui/SelectDropdown';

interface AnalyticsChartsProps {
  entries: ExpenseEntry[];
  allFilteredByTracker: ExpenseEntry[];
  selectedMonth: string; // 'all' or YYYY-MM
}

interface SwipeTracker {
  x: number;
  y: number;
}

interface DragPanState {
  startX: number;
  startScrollLeft: number;
  pointerId: number;
}

interface VisibleRange {
  startIdx: number;
  endIdx: number;
}

function buildMonthTimeline(startMonth: string, endMonth: string): string[] {
  const keys: string[] = [];
  let cur = startMonth;
  let guard = 0;
  while (cur <= endMonth && guard < 240) {
    keys.push(cur);
    cur = shiftMonthKey(cur, 1);
    guard += 1;
  }
  return keys;
}

function computeNiceYMax(maxVal: number): number {
  if (maxVal <= 0) return 100;
  const magnitude = Math.pow(10, Math.floor(Math.log10(maxVal)));
  const normalized = maxVal / magnitude;
  let niceFactor = 10;
  if (normalized <= 1) niceFactor = 1;
  else if (normalized <= 2) niceFactor = 2;
  else if (normalized <= 2.5) niceFactor = 2.5;
  else if (normalized <= 5) niceFactor = 5;
  return niceFactor * magnitude;
}

function computeVisibleRange(
  scrollLeft: number,
  viewportWidth: number,
  slotWidth: number,
  totalCount: number
): VisibleRange {
  if (totalCount <= 0) return { startIdx: 0, endIdx: 0 };
  const safeSlot = Math.max(1, slotWidth);
  const startIdx = Math.max(0, Math.min(totalCount - 1, Math.floor(scrollLeft / safeSlot + 0.15)));
  const visibleCount = Math.max(1, Math.round(viewportWidth / safeSlot));
  const endIdx = Math.max(startIdx, Math.min(totalCount - 1, startIdx + visibleCount - 1));
  return { startIdx, endIdx };
}

export function AnalyticsCharts({
  entries: _entries,
  allFilteredByTracker,
  selectedMonth,
}: AnalyticsChartsProps) {
  const { settings, trackers } = useApp();
  const { dashboardWidgets } = settings;
  const currentMonthKey = getTodayISO().slice(0, 7);
  const targetMonth = selectedMonth !== 'all' ? selectedMonth : currentMonthKey;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [resizeTick, setResizeTick] = useState(0);

  // Breakdown donut range selector + swipe anchor
  const [breakdownRange, setBreakdownRange] = useState<'month' | '3m' | 'year' | 'all'>('month');
  const [breakdownAnchorMonth, setBreakdownAnchorMonth] = useState<string>(targetMonth);
  const [breakdownSlideDir, setBreakdownSlideDir] = useState<'left' | 'right' | null>(null);

  // Trend chart mode & daily month anchor
  const [trendMode, setTrendMode] = useState<'6m' | 'daily'>('6m');
  const [trendDailyMonth, setTrendDailyMonth] = useState<string>(targetMonth);
  const [trendSlideDir, setTrendSlideDir] = useState<'left' | 'right' | null>(null);

  // Continuous horizontal scroll refs & live visible ranges
  const barScrollRef = useRef<HTMLDivElement | null>(null);
  const trendScrollRef = useRef<HTMLDivElement | null>(null);
  const [barViewportWidth, setBarViewportWidth] = useState<number>(360);
  const [trendViewportWidth, setTrendViewportWidth] = useState<number>(600);
  const [, setBarVisibleRange] = useState<VisibleRange>({ startIdx: 0, endIdx: 0 });
  const [trendVisibleRange, setTrendVisibleRange] = useState<VisibleRange>({ startIdx: 0, endIdx: 0 });

  // Pointer drag-to-pan state (for mouse dragging)
  const barDragRef = useRef<DragPanState | null>(null);
  const trendDragRef = useRef<DragPanState | null>(null);

  // Discrete swipe refs (for Breakdown donut & Trend daily mode)
  const breakdownSwipeRef = useRef<SwipeTracker | null>(null);
  const trendSwipeRef = useRef<SwipeTracker | null>(null);
  const wheelCooldownRef = useRef<{ breakdown: number; trend: number }>({
    breakdown: 0,
    trend: 0,
  });

  // Sync discrete anchors when calendar month changes
  useEffect(() => {
    setBreakdownAnchorMonth(targetMonth);
    setTrendDailyMonth(targetMonth);
  }, [targetMonth]);

  // Remount donut ResponsiveContainer after orientation/width changes
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let timer: number | null = null;
    let lastWidth = Math.round(el.getBoundingClientRect().width);
    const observer = new ResizeObserver((list) => {
      const nextWidth = Math.round(list[0]?.contentRect.width ?? lastWidth);
      if (Math.abs(nextWidth - lastWidth) < 2) return;
      lastWidth = nextWidth;
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setResizeTick((t) => t + 1);
      }, 140);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  const showBar = dashboardWidgets.monthlyBar;
  const showDonut = dashboardWidgets.breakdownDonut;
  const showTrend = dashboardWidgets.trendLine;

  // Track scrollable viewport widths with ResizeObserver
  useEffect(() => {
    const el = barScrollRef.current;
    if (!el) return;
    const measure = () => {
      const w = Math.floor(el.clientWidth);
      if (w > 0) setBarViewportWidth(w);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [showBar]);

  useEffect(() => {
    if (trendMode !== '6m') return;
    const el = trendScrollRef.current;
    if (!el) return;
    const measure = () => {
      const w = Math.floor(el.clientWidth);
      if (w > 0) setTrendViewportWidth(w);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [showTrend, trendMode]);

  const trackerMap = useMemo(() => new Map(trackers.map((t) => [t.id, t])), [trackers]);

  // Pre-aggregate monthly totals across all entries
  const monthlySums = useMemo(() => {
    const sums = new Map<string, number>();
    for (const e of allFilteredByTracker) {
      sums.set(e.month, (sums.get(e.month) ?? 0) + e.amount);
    }
    return sums;
  }, [allFilteredByTracker]);

  // Unified continuous month timeline (>= 12 scrollable months)
  const { timelineData, timelineYMax } = useMemo(() => {
    let minMonth = shiftMonthKey(currentMonthKey, -11);
    let maxMonth = currentMonthKey;

    for (const m of monthlySums.keys()) {
      if (m < minMonth) minMonth = m;
      if (m > maxMonth) maxMonth = m;
    }
    if (targetMonth < minMonth) minMonth = targetMonth;
    if (targetMonth > maxMonth) maxMonth = targetMonth;

    const months = buildMonthTimeline(minMonth, maxMonth);
    let maxVal = 0;

    const data = months.map((month, idx) => {
      const total = monthlySums.get(month) ?? 0;
      if (total > maxVal) maxVal = total;
      const shortMonth = formatMonthLabel(month).replace(` ${month.slice(0, 4)}`, '');
      const showYear = idx === 0 || month.endsWith('-01');
      return {
        month,
        label: showYear ? `${shortMonth} '${month.slice(2, 4)}` : shortMonth,
        fullLabel: formatMonthLabel(month),
        total,
      };
    });

    return {
      timelineData: data,
      timelineYMax: computeNiceYMax(maxVal),
    };
  }, [currentMonthKey, monthlySums, targetMonth]);

  const barSlotWidth = Math.max(58, Math.floor(barViewportWidth / 6));
  const barContentWidth = Math.max(barViewportWidth, timelineData.length * barSlotWidth);

  const trendSlotWidth = Math.max(58, Math.floor(trendViewportWidth / 6));
  const trendContentWidth = Math.max(trendViewportWidth, timelineData.length * trendSlotWidth);

  const updateBarVisibleRange = useCallback(() => {
    const el = barScrollRef.current;
    if (!el) return;
    const next = computeVisibleRange(
      el.scrollLeft,
      el.clientWidth || barViewportWidth,
      barSlotWidth,
      timelineData.length
    );
    setBarVisibleRange((prev) =>
      prev.startIdx === next.startIdx && prev.endIdx === next.endIdx ? prev : next
    );
  }, [barSlotWidth, barViewportWidth, timelineData.length]);

  const updateTrendVisibleRange = useCallback(() => {
    const el = trendScrollRef.current;
    if (!el) return;
    const next = computeVisibleRange(
      el.scrollLeft,
      el.clientWidth || trendViewportWidth,
      trendSlotWidth,
      timelineData.length
    );
    setTrendVisibleRange((prev) =>
      prev.startIdx === next.startIdx && prev.endIdx === next.endIdx ? prev : next
    );
  }, [trendSlotWidth, trendViewportWidth, timelineData.length]);

  // Align targetMonth to the right edge of the 6-month viewport on mount / timeline / selection changes
  useEffect(() => {
    const el = barScrollRef.current;
    if (!el || timelineData.length === 0) return;
    const targetIdx = Math.max(
      0,
      timelineData.findIndex((d) => d.month === targetMonth)
    );
    const desiredLeft = Math.max(0, (targetIdx + 1) * barSlotWidth - el.clientWidth);
    el.scrollLeft = desiredLeft;
    updateBarVisibleRange();
  }, [barSlotWidth, showBar, targetMonth, timelineData, updateBarVisibleRange]);

  useEffect(() => {
    if (trendMode !== '6m') return;
    const el = trendScrollRef.current;
    if (!el || timelineData.length === 0) return;
    const targetIdx = Math.max(
      0,
      timelineData.findIndex((d) => d.month === targetMonth)
    );
    const desiredLeft = Math.max(0, (targetIdx + 1) * trendSlotWidth - el.clientWidth);
    el.scrollLeft = desiredLeft;
    updateTrendVisibleRange();
  }, [showTrend, targetMonth, timelineData, trendMode, trendSlotWidth, updateTrendVisibleRange]);

  // Mouse drag-to-pan handlers (touch natively scrolls 1:1 with momentum)
  const makeDragPanHandlers = (
    scrollRef: React.MutableRefObject<HTMLDivElement | null>,
    dragRef: React.MutableRefObject<DragPanState | null>
  ) => ({
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      const el = scrollRef.current;
      if (!el) return;
      dragRef.current = {
        startX: e.clientX,
        startScrollLeft: el.scrollLeft,
        pointerId: e.pointerId,
      };
      el.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      const el = scrollRef.current;
      if (!drag || !el || drag.pointerId !== e.pointerId) return;
      el.scrollLeft = drag.startScrollLeft - (e.clientX - drag.startX);
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      const el = scrollRef.current;
      if (drag && el && drag.pointerId === e.pointerId) {
        try {
          el.releasePointerCapture(e.pointerId);
        } catch {
          // Ignore if capture was already released
        }
      }
      dragRef.current = null;
    },
    onPointerCancel: () => {
      dragRef.current = null;
    },
  });

  const [hoverTip, setHoverTip] = useState<{
    x: number;
    y: number;
    label: string;
    total: number;
  } | null>(null);

  // Floating tooltip rendered in a body portal so scroll containers can never clip it
  // Always dismiss it when anything scrolls (page, chart, touch) so it never gets stuck on screen
  useEffect(() => {
    if (!hoverTip) return;
    const dismiss = () => setHoverTip(null);
    const autoHide = window.setTimeout(dismiss, 3000);
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('wheel', dismiss, { passive: true });
    window.addEventListener('touchmove', dismiss, { passive: true });
    window.addEventListener('resize', dismiss);
    return () => {
      window.clearTimeout(autoHide);
      window.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('wheel', dismiss);
      window.removeEventListener('touchmove', dismiss);
      window.removeEventListener('resize', dismiss);
    };
  }, [hoverTip]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handleTimelineHover = (state: any, event: any) => {
    const rawIdx = state?.activeTooltipIndex ?? state?.activeIndex;
    const idx = rawIdx === undefined || rawIdx === null ? -1 : Number(rawIdx);
    const point = idx >= 0 ? timelineData[idx] : undefined;
    if (!point || !event) {
      setHoverTip(null);
      return;
    }
    setHoverTip({
      x: event.clientX,
      y: event.clientY,
      label: point.fullLabel,
      total: point.total,
    });
  };

  const scrollTrendByMonths = (delta: number) => {
    if (trendMode === '6m') {
      trendScrollRef.current?.scrollBy({ left: delta * trendSlotWidth, behavior: 'smooth' });
    } else {
      setTrendSlideDir(delta > 0 ? 'left' : 'right');
      setTrendDailyMonth((prev) => shiftMonthKey(prev, delta));
    }
  };

  // Active month reference for Breakdown donut range
  const activeMonth = breakdownAnchorMonth;

  const breakdownSubtitle = useMemo(() => {
    if (breakdownRange === 'month') return formatMonthLabel(activeMonth);
    if (breakdownRange === '3m') {
      return `${formatMonthLabel(shiftMonthKey(activeMonth, -2))} – ${formatMonthLabel(activeMonth)}`;
    }
    if (breakdownRange === 'year') {
      return `Jan – Dec ${activeMonth.slice(0, 4)}`;
    }
    return 'All recorded months';
  }, [activeMonth, breakdownRange]);

  const breakdownData = useMemo(() => {
    const lastThreeMonths = new Set([
      shiftMonthKey(activeMonth, -2),
      shiftMonthKey(activeMonth, -1),
      activeMonth,
    ]);
    const yearPrefix = `${activeMonth.slice(0, 4)}-`;

    const scoped = allFilteredByTracker.filter((e) => {
      if (breakdownRange === 'month') return e.month === activeMonth;
      if (breakdownRange === '3m') return lastThreeMonths.has(e.month);
      if (breakdownRange === 'year') return e.month.startsWith(yearPrefix);
      return true;
    });

    const sums = new Map<string, number>();
    let grandTotal = 0;
    for (const e of scoped) {
      sums.set(e.trackerId, (sums.get(e.trackerId) ?? 0) + e.amount);
      grandTotal += e.amount;
    }
    return [...sums.entries()]
      .map(([trackerId, total]) => {
        const tracker = trackerMap.get(trackerId);
        return {
          trackerId,
          name: tracker?.name ?? 'Unknown',
          color: tracker?.color ?? '#6E6E73',
          value: total,
          pct: grandTotal > 0 ? Math.round((total / grandTotal) * 100) : 0,
        };
      })
      .sort((a, b) => b.value - a.value);
  }, [activeMonth, allFilteredByTracker, breakdownRange, trackerMap]);

  // Daily trend data (used when trendMode === 'daily')
  const dailyTrendData = useMemo(() => {
    const sums = new Map<string, number>();
    for (const e of allFilteredByTracker) {
      if (e.month !== trendDailyMonth) continue;
      sums.set(e.date, (sums.get(e.date) ?? 0) + e.amount);
    }
    return [...sums.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, total]) => ({
        label: formatShortDate(date),
        total,
      }));
  }, [allFilteredByTracker, trendDailyMonth]);

  const shiftBreakdownWindow = (delta: number) => {
    if (breakdownRange === 'all') return;
    const step = breakdownRange === 'year' ? delta * 12 : delta;
    setBreakdownSlideDir(delta > 0 ? 'left' : 'right');
    setBreakdownAnchorMonth((prev) => shiftMonthKey(prev, step));
  };

  const makeDiscreteSwipeHandlers = (
    key: 'breakdown' | 'trend',
    ref: React.MutableRefObject<SwipeTracker | null>,
    onShift: (delta: number) => void
  ) => ({
    onPointerDown: (e: React.PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, [role="listbox"], [role="option"]')) return;
      ref.current = { x: e.clientX, y: e.clientY };
    },
    onPointerUp: (e: React.PointerEvent) => {
      const start = ref.current;
      ref.current = null;
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (Math.abs(dx) >= 36 && Math.abs(dx) > Math.abs(dy)) {
        onShift(dx < 0 ? 1 : -1);
      }
    },
    onPointerCancel: () => {
      ref.current = null;
    },
    onWheel: (e: React.WheelEvent) => {
      if (Math.abs(e.deltaX) > 24 && Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        const now = Date.now();
        if (now - wheelCooldownRef.current[key] < 350) return;
        wheelCooldownRef.current[key] = now;
        onShift(e.deltaX > 0 ? 1 : -1);
      }
    },
  });

  if (!showBar && !showDonut && !showTrend) {
    return null;
  }

  const trendStartMonth = timelineData[trendVisibleRange.startIdx]?.month ?? currentMonthKey;
  const trendEndMonth = timelineData[trendVisibleRange.endIdx]?.month ?? currentMonthKey;

  const trendRangeLabel =
    trendMode === '6m'
      ? `${formatMonthLabel(trendStartMonth)} – ${formatMonthLabel(trendEndMonth)} · Drag or scroll to browse`
      : `Daily totals in ${formatMonthLabel(trendDailyMonth)} · Swipe to browse`;

  const breakdownAnimClass =
    breakdownSlideDir === 'left'
      ? 'hig-slide-left'
      : breakdownSlideDir === 'right'
      ? 'hig-slide-right'
      : '';

  const trendAnimClass =
    trendSlideDir === 'left'
      ? 'hig-slide-left'
      : trendSlideDir === 'right'
      ? 'hig-slide-right'
      : '';

  const yAxisTickFormatter = (v: number) => formatCompactCurrency(Number(v), settings.currency);
  const pinnedAxisData = [{ label: '', total: timelineYMax }];

  const barHeight = 224;
  const trendHeight = 204;

  return (
    <div ref={containerRef} className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {showBar && (
        <section className="surface-card p-5 sm:p-6 overflow-hidden">
          <div className="mb-4">
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
              Monthly Spending
            </h2>
          </div>

          <div className="flex items-start">
            {/* Pinned left Y-axis */}
            <div className="w-[54px] shrink-0 select-none">
              <BarChart
                width={54}
                height={barHeight}
                data={pinnedAxisData}
                margin={{ top: 8, right: 0, left: 0, bottom: 0 }}
              >
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                <YAxis
                  width={52}
                  domain={[0, timelineYMax]}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }}
                  tickFormatter={yAxisTickFormatter}
                />
              </BarChart>
            </div>

            {/* Continuously scrollable timeline */}
            <div
              ref={barScrollRef}
              onScroll={() => {
                setHoverTip(null);
                updateBarVisibleRange();
              }}
              className="flex-1 min-w-0 overflow-x-auto overflow-y-hidden pb-1.5 select-none cursor-grab active:cursor-grabbing"
              {...makeDragPanHandlers(barScrollRef, barDragRef)}
            >
              <BarChart
                width={barContentWidth}
                height={barHeight}
                data={timelineData}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                onMouseMove={handleTimelineHover}
                onMouseLeave={() => setHoverTip(null)}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--chart-grid)" />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  interval={0}
                  tick={{ fill: 'var(--text-secondary)', fontSize: 12 }}
                />
                <YAxis hide domain={[0, timelineYMax]} />
                <Tooltip cursor={{ fill: 'var(--bg-hover)' }} content={() => null} />
                <Bar
                  dataKey="total"
                  fill="var(--accent)"
                  radius={[8, 8, 2, 2]}
                  maxBarSize={42}
                  isAnimationActive={false}
                />
              </BarChart>
            </div>
          </div>
        </section>
      )}

      {showDonut && (
        <section
          className={`surface-card p-5 sm:p-6 touch-pan-y select-none overflow-hidden ${
            breakdownRange === 'all' ? '' : 'cursor-grab active:cursor-grabbing'
          }`}
          {...makeDiscreteSwipeHandlers('breakdown', breakdownSwipeRef, shiftBreakdownWindow)}
        >
          <div className="mb-4 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                Breakdown by Tracker
              </h2>
              <p className="truncate text-[12px] text-[var(--text-secondary)] tabular-nums">
                {breakdownRange === 'all' ? breakdownSubtitle : `${breakdownSubtitle} · Swipe to browse`}
              </p>
            </div>
            <SelectDropdown
              ariaLabel="Breakdown range"
              value={breakdownRange}
              options={[
                { value: 'month', label: 'This Month' },
                { value: '3m', label: 'Last 3 Months' },
                { value: 'year', label: 'Year (Jan–Dec)' },
                { value: 'all', label: 'All Time' },
              ]}
              onChange={(val) =>
                setBreakdownRange(val as 'month' | '3m' | 'year' | 'all')
              }
              className="w-[168px] shrink-0"
              matchTriggerWidth
              buttonClassName="w-full min-h-[34px] py-1.5 px-3 text-[12px]"
            />
          </div>
          {breakdownData.length === 0 ? (
            <div
              key={`pie-empty-${breakdownRange}-${breakdownAnchorMonth}`}
              className={`flex h-[240px] items-center justify-center text-[13px] text-[var(--text-tertiary)] ${breakdownAnimClass}`}
            >
              No entries recorded for this period.
            </div>
          ) : (
            <div
              key={`pie-wrap-${breakdownRange}-${breakdownAnchorMonth}`}
              className={`grid grid-cols-1 items-center gap-4 sm:grid-cols-[152px_1fr] ${breakdownAnimClass}`}
            >
              <div className="h-[190px] w-full">
                <ResponsiveContainer key={`pie-${resizeTick}`} width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={breakdownData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={72}
                      paddingAngle={2}
                      stroke="none"
                      isAnimationActive={false}
                    >
                      {breakdownData.map((entry) => (
                        <Cell key={entry.trackerId} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-elevated)',
                        border: '1px solid var(--border-hairline)',
                        borderRadius: '12px',
                        boxShadow: 'var(--shadow-popover)',
                        color: 'var(--text-primary)',
                        fontSize: '13px',
                      }}
                      formatter={(value: number) => [
                        formatCurrency(value, settings.currency),
                        'Total',
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2.5 max-h-[220px] overflow-y-auto pr-1">
                {breakdownData.map((item) => (
                  <div
                    key={item.trackerId}
                    className="flex items-start justify-between gap-2 text-[13px]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="leading-snug text-[var(--text-primary)]">{item.name}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      <span className="text-[12px] text-[var(--text-tertiary)]">
                        {item.pct}%
                      </span>
                      <span className="font-medium text-[var(--text-primary)]">
                        {formatCurrency(item.value, settings.currency)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {showTrend && (
        <section
          className={`surface-card p-5 sm:p-6 overflow-hidden ${
            showBar && showDonut ? 'lg:col-span-2' : ''
          } ${trendMode === 'daily' ? 'touch-pan-y select-none cursor-grab active:cursor-grabbing' : ''}`}
          {...(trendMode === 'daily'
            ? makeDiscreteSwipeHandlers('trend', trendSwipeRef, scrollTrendByMonths)
            : {})}
        >
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                Spending Trend
              </h2>
              <p className="truncate text-[12px] text-[var(--text-secondary)] tabular-nums">
                {trendRangeLabel}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <div className="grid grid-cols-2 gap-0.5 rounded-[10px] bg-[var(--bg-segmented)] p-0.5">
                {(
                  [
                    { id: '6m', label: '6M' },
                    { id: 'daily', label: 'Daily' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTrendMode(opt.id)}
                    className={`rounded-lg px-2.5 py-1 text-[12px] font-medium hig-transition ${
                      trendMode === opt.id
                        ? 'bg-[var(--bg-elevated)] dark:bg-[#3A3A3C] text-[var(--text-primary)] shadow-[var(--shadow-pill)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => scrollTrendByMonths(-1)}
                  aria-label="Earlier period"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] hig-transition active:scale-[0.95]"
                >
                  <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={() => scrollTrendByMonths(1)}
                  aria-label="Later period"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] hig-transition active:scale-[0.95]"
                >
                  <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>
            </div>
          </div>

          {trendMode === '6m' ? (
            <div className="flex items-start">
              {/* Pinned left Y-axis */}
              <div className="w-[54px] shrink-0 select-none">
                <BarChart
                  width={54}
                  height={trendHeight}
                  data={pinnedAxisData}
                  margin={{ top: 8, right: 0, left: 0, bottom: 0 }}
                >
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                  <YAxis
                    width={52}
                    domain={[0, timelineYMax]}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }}
                    tickFormatter={yAxisTickFormatter}
                  />
                </BarChart>
              </div>

              {/* Continuously scrollable trend area */}
              <div
                ref={trendScrollRef}
                onScroll={() => {
                  setHoverTip(null);
                  updateTrendVisibleRange();
                }}
                className="flex-1 min-w-0 overflow-x-auto overflow-y-hidden pb-1.5 select-none cursor-grab active:cursor-grabbing"
                {...makeDragPanHandlers(trendScrollRef, trendDragRef)}
              >
                <AreaChart
                  width={trendContentWidth}
                  height={trendHeight}
                  data={timelineData}
                  margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
                  onMouseMove={handleTimelineHover}
                  onMouseLeave={() => setHoverTip(null)}
                >
                  <defs>
                    <linearGradient id="trendAccentFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="var(--accent)" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--chart-grid)" />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    interval={0}
                    tick={{ fill: 'var(--text-secondary)', fontSize: 12 }}
                  />
                  <YAxis hide domain={[0, timelineYMax]} />
                  <Tooltip content={() => null} />
                  <Area
                    type="monotone"
                    dataKey="total"
                    stroke="var(--accent)"
                    strokeWidth={2}
                    fill="url(#trendAccentFill)"
                    dot={{ r: 3.5, fill: 'var(--accent)', strokeWidth: 0 }}
                    activeDot={{ r: 5, fill: 'var(--accent)' }}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </div>
            </div>
          ) : dailyTrendData.length === 0 ? (
            <div className="flex h-[204px] items-center justify-center text-[13px] text-[var(--text-tertiary)]">
              No entries recorded in {formatMonthLabel(trendDailyMonth)}.
            </div>
          ) : (
            <div
              key={`trend-daily-${trendDailyMonth}`}
              className={`h-[204px] w-full ${trendAnimClass}`}
            >
              <ResponsiveContainer key={`area-${resizeTick}`} width="100%" height="100%">
                <AreaChart data={dailyTrendData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="trendDailyFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="var(--accent)" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--chart-grid)" />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: 'var(--text-secondary)', fontSize: 12 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }}
                    tickFormatter={yAxisTickFormatter}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-elevated)',
                      border: '1px solid var(--border-hairline)',
                      borderRadius: '12px',
                      boxShadow: 'var(--shadow-popover)',
                      color: 'var(--text-primary)',
                      fontSize: '13px',
                    }}
                    formatter={(value: number) => [
                      formatCurrency(value, settings.currency),
                      'Total',
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="total"
                    stroke="var(--accent)"
                    strokeWidth={2}
                    fill="url(#trendDailyFill)"
                    dot={{ r: 3.5, fill: 'var(--accent)', strokeWidth: 0 }}
                    activeDot={{ r: 5, fill: 'var(--accent)' }}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      )}

      {hoverTip &&
        createPortal(
          <div
            className="elevated-popover pointer-events-none fixed z-[120] rounded-xl px-3 py-2 text-[12px]"
            style={{
              left: Math.max(8, Math.min(hoverTip.x + 14, window.innerWidth - 168)),
              top: Math.max(8, hoverTip.y - 64),
            }}
          >
            <p className="font-semibold text-[var(--text-primary)]">{hoverTip.label}</p>
            <p className="mt-0.5 font-medium text-[var(--text-primary)] tabular-nums">
              {formatCurrency(hoverTip.total, settings.currency)}
            </p>
          </div>,
          document.body
        )}
    </div>
  );
}
