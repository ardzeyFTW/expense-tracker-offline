import { Fragment, useRef, useState } from 'react';
import { Check, Download, LogIn, LogOut, RefreshCw, RotateCcw, Trash2, Upload } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatCurrency, formatDisplayDate } from '../../lib/format';
import { formatLastSynced } from '../../lib/offlineSync';
import {
  CURRENCY_OPTIONS,
  DATE_FORMAT_OPTIONS,
  type CalculatorSide,
  type CalendarStyle,
  type CurrencyCode,
  type DashboardWidgets,
  type DateFormat,
  type RunningTotalMode,
  type ThemeMode,
} from '../../types';
import { ConfirmModal } from '../modals/ConfirmModal';
import { SelectDropdown } from '../ui/SelectDropdown';

const PREVIEW_DAYS = [
  { d: 1, val: '', dots: [] as string[], heat: 0 },
  { d: 2, val: '₱450', dots: ['#0071E3'], heat: 0.14 },
  { d: 3, val: '', dots: [], heat: 0 },
  { d: 4, val: '₱1.2k', dots: ['#0071E3', '#5856D6'], heat: 0.28 },
  { d: 5, val: '₱4.4k', dots: ['#5856D6'], heat: 0.45 },
  { d: 6, val: '', dots: [], heat: 0 },
  { d: 7, val: '₱850', dots: ['#0071E3'], heat: 0.18 },
  { d: 8, val: '', dots: [], heat: 0 },
  { d: 9, val: '₱9.5k', dots: ['#FF9F0A', '#34C759'], heat: 0.56 },
  { d: 10, val: '₱1.7k', dots: ['#0071E3'], heat: 0.3 },
  { d: 11, val: '', dots: [], heat: 0 },
  { d: 12, val: '₱2.9k', dots: ['#0071E3', '#FF9F0A'], heat: 0.38 },
  { d: 13, val: '', dots: [], heat: 0 },
  { d: 14, val: '₱620', dots: ['#34C759'], heat: 0.16 },
];

function CalendarStylePreview({ style }: { style: CalendarStyle }) {
  return (
    <div className="grid grid-cols-7 gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2">
      {PREVIEW_DAYS.map((cell) => {
        const bg =
          style === 'heatmap' && cell.heat > 0
            ? { backgroundColor: `rgba(0, 113, 227, ${cell.heat})` }
            : undefined;
        const lightText = style === 'heatmap' && cell.heat > 0.44;
        return (
          <div
            key={cell.d}
            style={bg}
            className={`flex h-9 flex-col items-start justify-between rounded-md p-1 text-[9px] tabular-nums ${
              style !== 'heatmap' || cell.heat === 0
                ? 'bg-[var(--bg-surface)]'
                : ''
            }`}
          >
            <span
              className={`font-semibold leading-none ${
                lightText ? 'text-white' : 'text-[var(--text-primary)]'
              }`}
            >
              {cell.d}
            </span>
            {style === 'totals' && cell.val && (
              <span className="w-full truncate text-[8px] font-medium text-[var(--text-secondary)]">
                {cell.val}
              </span>
            )}
            {style === 'heatmap' && cell.val && (
              <span
                className={`w-full truncate text-[8px] font-medium ${
                  lightText ? 'text-white/95' : 'text-[var(--text-secondary)]'
                }`}
              >
                {cell.val}
              </span>
            )}
            {style === 'dots' && cell.dots.length > 0 && (
              <div className="flex items-center gap-0.5">
                {cell.dots.map((dot, idx) => (
                  <span
                    key={idx}
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: dot }}
                  />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

const PREVIEW_ROWS = [
  { id: 'p1', date: '2026-12-26', time: '12:20 PM', month: '2026-12', amount: 1750, note: 'Groceries' },
  { id: 'p2', date: '2026-12-10', time: '2:00 PM', month: '2026-12', amount: 1250, note: 'Printer ink' },
  { id: 'p3', date: '2026-11-24', time: '6:10 PM', month: '2026-11', amount: 2680, note: 'Team dinner' },
  { id: 'p4', date: '2025-12-15', time: '5:00 PM', month: '2025-12', amount: 4500, note: 'Year-end payout' },
];

function CalculatorPositionPreview({ side }: { side: CalculatorSide }) {
  const isRight = side === 'right';
  return (
    <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5">
      {/* Mini calculator keypad column */}
      <div className={`space-y-1.5 ${isRight ? 'order-2' : 'order-1'}`}>
        <div className="flex h-6 items-center justify-end rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5">
          <div className="h-1.5 w-8 rounded-full bg-[var(--text-primary)]/40" />
        </div>
        <div className="grid grid-cols-4 gap-1">
          {Array.from({ length: 16 }).map((_, idx) => {
            const isEquals = idx === 15;
            const isOp = idx === 3 || idx === 7 || idx === 11;
            return (
              <div
                key={idx}
                className={`h-3 rounded-[3px] ${
                  isEquals
                    ? 'bg-[var(--accent)]'
                    : isOp
                    ? 'bg-[var(--accent-soft)]'
                    : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)]'
                }`}
              />
            );
          })}
        </div>
      </div>

      {/* Mini entry details column */}
      <div className={`flex flex-col justify-between space-y-1.5 ${isRight ? 'order-1' : 'order-2'}`}>
        <div className="space-y-1.5">
          <div className="h-3.5 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 flex items-center">
            <div className="h-1.5 w-10 rounded-full bg-[var(--text-primary)]/25" />
          </div>
          <div className="h-3 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 flex items-center">
            <div className="h-1 w-12 rounded-full bg-[var(--text-tertiary)]/30" />
          </div>
          <div className="h-3 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 flex items-center">
            <div className="h-1 w-9 rounded-full bg-[var(--text-tertiary)]/30" />
          </div>
          <div className="h-5 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]" />
        </div>
        <div className="grid grid-cols-2 gap-1 pt-0.5">
          <div className="h-3 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]" />
          <div className="h-3 rounded-[4px] bg-[var(--accent)]" />
        </div>
      </div>
    </div>
  );
}

function TableOptionsPreview({
  currency,
  dateFormat,
  runningTotalMode,
  showTime,
  groupGaps,
}: {
  currency: CurrencyCode;
  dateFormat: DateFormat;
  runningTotalMode: RunningTotalMode;
  showTime: boolean;
  groupGaps: boolean;
}) {
  // Compute running sums chronologically (oldest -> newest)
  const totals = new Map<string, number>();
  let cumulative = 0;
  const byMonth = new Map<string, number>();
  for (const row of [...PREVIEW_ROWS].reverse()) {
    cumulative += row.amount;
    const mNext = (byMonth.get(row.month) ?? 0) + row.amount;
    byMonth.set(row.month, mNext);
    totals.set(row.id, runningTotalMode === 'cumulative' ? cumulative : mNext);
  }

  return (
    <div className="mt-4">
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
        Live table preview
      </p>
      <div className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <table className="w-full border-collapse text-[12px]">
          <thead>
            <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/60 text-[var(--text-secondary)]">
              <th className="px-3 py-2 text-left font-medium">
                {showTime ? 'Date & Time' : 'Date'}
              </th>
              <th className="px-3 py-2 text-right font-medium">Amount</th>
              <th className="px-3 py-2 text-right font-medium">Total Sum</th>
              <th className="hidden px-3 py-2 text-left font-medium sm:table-cell">Notes</th>
            </tr>
          </thead>
          <tbody>
            {PREVIEW_ROWS.map((row, idx) => {
              const prev = idx > 0 ? PREVIEW_ROWS[idx - 1] : null;
              const next = idx < PREVIEW_ROWS.length - 1 ? PREVIEW_ROWS[idx + 1] : null;
              const isYearBreak =
                groupGaps && prev !== null && prev.month.slice(0, 4) !== row.month.slice(0, 4);
              const isMonthBreak =
                groupGaps && prev !== null && !isYearBreak && prev.month !== row.month;
              const hasGapAfter = groupGaps && next !== null && next.month !== row.month;

              return (
                <Fragment key={row.id}>
                  {isYearBreak && (
                    <tr aria-hidden="true">
                      <td
                        colSpan={4}
                        className="h-7 bg-[var(--bg-canvas)]/80 border-t border-b border-[var(--border-hairline)] px-3 align-middle text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-tertiary)] tabular-nums"
                      >
                        {row.month.slice(0, 4)}
                      </td>
                    </tr>
                  )}
                  {isMonthBreak && (
                    <tr aria-hidden="true">
                      <td
                        colSpan={4}
                        className="h-2.5 bg-[var(--bg-canvas)]/70 border-t border-b border-[var(--border-hairline)] p-0"
                      />
                    </tr>
                  )}
                  <tr
                    className={
                      hasGapAfter ? '' : 'border-b last:border-b-0 border-[var(--border-hairline)]'
                    }
                  >
                    <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                      <div className="font-medium text-[var(--text-primary)]">
                        {formatDisplayDate(row.date, dateFormat)}
                      </div>
                      {showTime && (
                        <div className="text-[10px] text-[var(--text-tertiary)]">{row.time}</div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                      {formatCurrency(row.amount, currency)}
                    </td>
                    <td className="px-3 py-2 text-right font-medium text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
                      {formatCurrency(totals.get(row.id) ?? 0, currency)}
                    </td>
                    <td className="hidden px-3 py-2 text-[var(--text-secondary)] sm:table-cell">
                      {row.note}
                    </td>
                  </tr>
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function HomepageLayoutPreview({
  widgets,
  calendarStyle,
}: {
  widgets: DashboardWidgets;
  calendarStyle: CalendarStyle;
}) {
  const showCalendar = widgets.calendar;
  const showBar = widgets.monthlyBar;
  const showDonut = widgets.breakdownDonut;
  const showTrend = widgets.trendLine;
  const showRecent = widgets.recentEntries;
  const nothingVisible = !showCalendar && !showBar && !showDonut && !showTrend && !showRecent;

  return (
    <div className="flex flex-col">
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
        Live Overview preview
      </p>
      <div className="flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 space-y-2.5">
        {nothingVisible && (
          <div className="flex h-40 items-center justify-center text-center text-[12px] text-[var(--text-tertiary)] px-4">
            Turn on at least one section to display it on Overview.
          </div>
        )}

        {showCalendar && (
          <div className="grid grid-cols-[1fr_72px] gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2">
            <div className="space-y-1.5">
              <div className="h-2 w-16 rounded-full bg-[var(--text-primary)]/20" />
              <div className="grid grid-cols-7 gap-1">
                {[0, 0.14, 0, 0.3, 0, 0.18, 0, 0, 0.55, 0.22, 0, 0.4, 0, 0].map((h, i) => (
                  <div
                    key={i}
                    style={
                      calendarStyle === 'heatmap' && h > 0
                        ? { backgroundColor: `rgba(0, 113, 227, ${h})` }
                        : undefined
                    }
                    className={`flex h-4 items-end justify-start rounded-[3px] p-[2px] ${
                      calendarStyle === 'heatmap' && h > 0
                        ? ''
                        : 'bg-[var(--bg-canvas)]'
                    }`}
                  >
                    {calendarStyle === 'dots' && h > 0 && (
                      <span
                        className="h-1 w-1 rounded-full"
                        style={{ backgroundColor: i % 2 === 0 ? '#0071E3' : '#FF9F0A' }}
                      />
                    )}
                    {calendarStyle === 'totals' && h > 0 && (
                      <span className="h-[2px] w-2.5 rounded-full bg-[var(--text-tertiary)]/60" />
                    )}
                  </div>
                ))}
              </div>
            </div>
            <div className="flex flex-col justify-between rounded-md bg-[var(--bg-canvas)]/70 p-1.5">
              <div className="space-y-1">
                <div className="h-1.5 w-8 rounded-full bg-[var(--text-primary)]/25" />
                <div className="h-3 w-full rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)]" />
              </div>
              <div className="h-3 w-full rounded bg-[var(--accent)]" />
            </div>
          </div>
        )}

        {(showBar || showDonut) && (
          <div className={`grid gap-2 ${showBar && showDonut ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {showBar && (
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2">
                <div className="mb-1.5 h-1.5 w-14 rounded-full bg-[var(--text-primary)]/20" />
                <div className="flex h-11 items-end justify-around gap-1.5 px-1">
                  <div className="w-4 rounded-t-[3px] bg-[var(--accent)]" style={{ height: '72%' }} />
                  <div className="w-4 rounded-t-[3px] bg-[var(--accent)]" style={{ height: '92%' }} />
                  <div className="w-4 rounded-t-[3px] bg-[var(--accent)]" style={{ height: '54%' }} />
                </div>
              </div>
            )}

            {showDonut && (
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2">
                <div className="mb-1.5 h-1.5 w-16 rounded-full bg-[var(--text-primary)]/20" />
                <div className="flex h-11 items-center gap-2">
                  <svg viewBox="0 0 36 36" className="h-10 w-10 shrink-0 -rotate-90">
                    <circle cx="18" cy="18" r="13" fill="none" stroke="#FF9F0A" strokeWidth="5" strokeDasharray="28 54" strokeDashoffset="0" />
                    <circle cx="18" cy="18" r="13" fill="none" stroke="#34C759" strokeWidth="5" strokeDasharray="24 58" strokeDashoffset="-29" />
                    <circle cx="18" cy="18" r="13" fill="none" stroke="#5856D6" strokeWidth="5" strokeDasharray="15 67" strokeDashoffset="-54" />
                    <circle cx="18" cy="18" r="13" fill="none" stroke="#0071E3" strokeWidth="5" strokeDasharray="12 70" strokeDashoffset="-70" />
                  </svg>
                  <div className="flex-1 space-y-1.5">
                    <div className="flex items-center gap-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#FF9F0A]" />
                      <div className="h-1.5 flex-1 rounded-full bg-[var(--text-tertiary)]/25" />
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#34C759]" />
                      <div className="h-1.5 w-4/5 rounded-full bg-[var(--text-tertiary)]/25" />
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#0071E3]" />
                      <div className="h-1.5 w-3/5 rounded-full bg-[var(--text-tertiary)]/25" />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {showTrend && (
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2">
            <div className="mb-1 h-1.5 w-14 rounded-full bg-[var(--text-primary)]/20" />
            <svg viewBox="0 0 220 42" className="h-10 w-full" preserveAspectRatio="none">
              <defs>
                <linearGradient id="previewTrendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0071E3" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#0071E3" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              <path
                d="M0 32 C35 30, 50 18, 82 24 C112 29, 128 6, 152 8 C176 10, 192 28, 220 26 L220 42 L0 42 Z"
                fill="url(#previewTrendFill)"
              />
              <path
                d="M0 32 C35 30, 50 18, 82 24 C112 29, 128 6, 152 8 C176 10, 192 28, 220 26"
                fill="none"
                stroke="#0071E3"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </div>
        )}

        {showRecent && (
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2 space-y-1.5">
            <div className="h-1.5 w-16 rounded-full bg-[var(--text-primary)]/20" />
            {[
              { color: '#FF9F0A', w: 'w-20', amt: 'w-10' },
              { color: '#0071E3', w: 'w-24', amt: 'w-9' },
              { color: '#34C759', w: 'w-16', amt: 'w-11' },
            ].map((row, idx) => (
              <div key={idx} className="flex items-center justify-between gap-2 py-0.5">
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-1.5 w-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: row.color }}
                  />
                  <div className={`h-1.5 ${row.w} rounded-full bg-[var(--text-tertiary)]/30`} />
                </div>
                <div className={`h-1.5 ${row.amt} rounded-full bg-[var(--text-primary)]/20`} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

interface SettingsViewProps {
  onOpenAuth?: () => void;
  onCheckForUpdates?: () => Promise<void>;
  appVersionLabel?: string;
}

export function SettingsView({
  onOpenAuth,
  onCheckForUpdates,
  appVersionLabel = 'v1.0',
}: SettingsViewProps) {
  const {
    settings,
    deletedTrackers,
    user,
    authError,
    isCloudMode,
    isFirebaseConfigured,
    isOnline,
    syncStatus,
    pendingCount,
    lastSyncedAt,
    syncNow,
    updateSettings,
    updateWidgets,
    restoreDeletedTracker,
    permanentlyDeleteTracker,
    emptyDeletedTrackers,
    signOut,
    exportBackupJson,
    importBackupJson,
    showToast,
  } = useApp();

  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [exitingTrashIds, setExitingTrashIds] = useState<Set<string>>(new Set());
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleCheckUpdates = async () => {
    if (!onCheckForUpdates || checkingUpdates) return;
    setCheckingUpdates(true);
    try {
      await onCheckForUpdates();
    } finally {
      setCheckingUpdates(false);
    }
  };

  const handleExport = () => {
    const json = exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `expense-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup file downloaded.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      await importBackupJson(text);
    } catch {
      showToast('Could not read that backup file.');
    }
  };

  const calendarOptions: { id: CalendarStyle; title: string; desc: string }[] = [
    {
      id: 'heatmap',
      title: 'Spending Heatmap (Default)',
      desc: 'Shades days darker when you spend more.',
    },
    {
      id: 'totals',
      title: 'Daily Totals',
      desc: 'Shows total spent inside each day box.',
    },
    {
      id: 'dots',
      title: 'Color-Coded Dots',
      desc: 'Shows colored dots for each tracker used.',
    },
  ];

  const widgetItems: { key: keyof DashboardWidgets; label: string; desc: string }[] = [
    { key: 'calendar', label: 'Monthly Calendar', desc: 'Tap any date to see or add expenses' },
    { key: 'monthlyBar', label: 'Monthly Bar Chart', desc: 'Compare your spending month by month' },
    { key: 'breakdownDonut', label: 'Tracker Breakdown Chart', desc: 'See where most of your money goes' },
    { key: 'trendLine', label: 'Spending Trend Line', desc: 'Follow your spending pace over time' },
    { key: 'recentEntries', label: 'Recent Entries', desc: 'See your latest entries and which tracker they came from' },
  ];

  const backupSummary = (() => {
    if (isCloudMode) {
      if (syncStatus === 'syncing') return 'Syncing your changes now…';
      if (!isOnline || syncStatus === 'offline_queued') {
        return pendingCount > 0
          ? `Offline — ${pendingCount} change${pendingCount === 1 ? '' : 's'} saved on this tablet and ready to sync when online.`
          : 'Offline — all changes are safely saved on this tablet.';
      }
      if (syncStatus === 'sync_error') {
        return 'Could not reach cloud backup. Your changes stay safe here and will retry automatically.';
      }
      return `Backed up to ${user?.email ?? 'your Google account'} · Last synced: ${formatLastSynced(lastSyncedAt)}`;
    }
    if (isFirebaseConfigured) {
      return 'Everything works offline on this tablet. Sign in with Google to back up online.';
    }
    return 'All your expenses are saved safely on this tablet and work completely offline.';
  })();

  return (
    <div className="hig-animate-fade mx-auto max-w-4xl space-y-6 pb-8">
      <div>
        <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.02em] leading-[1.15] text-[var(--text-primary)]">
          Settings
        </h1>
        <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
          Adjust how your app looks, what charts show, and your backup preferences.
        </p>
      </div>

      {/* Appearance & Currency */}
      <section className="surface-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
              Appearance
            </h2>
            <p className="text-[13px] text-[var(--text-secondary)]">
              Pick Light, Dark, or match your tablet screen setting.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-1 rounded-[10px] bg-[var(--bg-segmented)] p-1 sm:w-64">
            {(['light', 'dark', 'system'] as ThemeMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => void updateSettings({ theme: mode })}
                className={`min-h-[36px] rounded-lg py-1.5 text-[13px] font-medium capitalize hig-transition ${
                  settings.theme === mode
                    ? 'bg-[var(--bg-elevated)] dark:bg-[#3A3A3C] text-[var(--text-primary)] shadow-[var(--shadow-pill)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-[var(--border-hairline)] pt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
              Currency
            </h2>
            <p className="text-[13px] text-[var(--text-secondary)]">
              Used for all amounts, totals, and charts.
            </p>
          </div>
          <SelectDropdown
            ariaLabel="Default currency"
            value={settings.currency}
            options={CURRENCY_OPTIONS.map((opt) => ({
              value: opt.code,
              label: `${opt.symbol} ${opt.code} — ${opt.label}`,
            }))}
            onChange={(val) => void updateSettings({ currency: val as CurrencyCode })}
            className="sm:w-64"
            fullWidth
            buttonClassName="text-[14px]"
          />
        </div>

        <div className="border-t border-[var(--border-hairline)] pt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
              Date Format
            </h2>
            <p className="text-[13px] text-[var(--text-secondary)]">
              Choose how dates appear in tables, pickers, and search.
            </p>
          </div>
          <SelectDropdown
            ariaLabel="Date format"
            value={settings.dateFormat}
            options={DATE_FORMAT_OPTIONS.map((opt) => ({
              value: opt.code,
              label: opt.label,
            }))}
            onChange={(val) => void updateSettings({ dateFormat: val as DateFormat })}
            className="sm:w-64"
            fullWidth
            buttonClassName="text-[14px]"
          />
        </div>

        <div className="border-t border-[var(--border-hairline)] pt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
              Default Running Total
            </h2>
            <p className="text-[13px] text-[var(--text-secondary)]">
              Choose whether the Total Sum keeps adding forever or resets every month.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-1 rounded-[10px] bg-[var(--bg-segmented)] p-1 sm:w-64">
            {(
              [
                { id: 'cumulative', label: 'All-time' },
                { id: 'monthly', label: 'Monthly' },
              ] as { id: RunningTotalMode; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => void updateSettings({ runningTotalMode: opt.id })}
                className={`min-h-[36px] rounded-lg py-1.5 text-[13px] font-medium hig-transition ${
                  settings.runningTotalMode === opt.id
                    ? 'bg-[var(--bg-elevated)] dark:bg-[#3A3A3C] text-[var(--text-primary)] shadow-[var(--shadow-pill)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-[var(--border-hairline)] pt-5 space-y-3">
          <div>
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
              Calculator Position
            </h2>
            <p className="text-[13px] text-[var(--text-secondary)]">
              Place the calculator keypad on the left or right side of the Add Entry popup.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(
              [
                { id: 'left', title: 'Calculator on Left', desc: 'Keypad left, details right' },
                { id: 'right', title: 'Calculator on Right', desc: 'Details left, keypad right' },
              ] as { id: CalculatorSide; title: string; desc: string }[]
            ).map((opt) => {
              const active = settings.calculatorSide === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => void updateSettings({ calculatorSide: opt.id })}
                  className={`flex flex-col gap-2.5 rounded-2xl border p-3 text-left hig-transition active:scale-[0.99] ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]/35'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <CalculatorPositionPreview side={opt.id} />
                  <div className="flex items-start justify-between gap-2 px-0.5">
                    <div>
                      <p className="text-[14px] font-semibold text-[var(--text-primary)]">
                        {opt.title}
                      </p>
                      <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
                        {opt.desc}
                      </p>
                    </div>
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                          : 'border-[var(--border-strong)]'
                      }`}
                    >
                      {active && <Check className="h-3 w-3" strokeWidth={2.5} />}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="border-t border-[var(--border-hairline)] pt-5 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
              Show Time on Entries
            </h2>
            <p className="text-[13px] text-[var(--text-secondary)]">
              Include time alongside the date when adding and viewing entries.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.showTime}
            aria-label="Toggle Show Time on Entries"
            onClick={() => void updateSettings({ showTime: !settings.showTime })}
            className={`relative h-7 w-12 shrink-0 rounded-full hig-transition ${
              settings.showTime ? 'bg-[var(--success)]' : 'bg-[var(--bg-segmented)]'
            }`}
          >
            <span
              className={`block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-150 ${
                settings.showTime ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="border-t border-[var(--border-hairline)] pt-5 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
              Month &amp; Year Gaps
            </h2>
            <p className="text-[13px] text-[var(--text-secondary)]">
              Add a small gap between months and a larger gap between years in tables.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.groupGaps}
            aria-label="Toggle Month and Year Gaps"
            onClick={() => void updateSettings({ groupGaps: !settings.groupGaps })}
            className={`relative h-7 w-12 shrink-0 rounded-full hig-transition ${
              settings.groupGaps ? 'bg-[var(--success)]' : 'bg-[var(--bg-segmented)]'
            }`}
          >
            <span
              className={`block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-150 ${
                settings.groupGaps ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <TableOptionsPreview
          currency={settings.currency}
          dateFormat={settings.dateFormat}
          runningTotalMode={settings.runningTotalMode}
          showTime={settings.showTime}
          groupGaps={settings.groupGaps}
        />
      </section>

      {/* Calendar Style with Live Previews */}
      <section className="surface-card p-5 sm:p-6">
        <div className="mb-4">
          <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
            Calendar View Style
          </h2>
          <p className="text-[13px] text-[var(--text-secondary)]">
            See a live preview of each calendar style and tap the one you like best.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {calendarOptions.map((opt) => {
            const active = settings.calendarStyle === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => void updateSettings({ calendarStyle: opt.id })}
                className={`flex flex-col rounded-2xl border p-3.5 text-left hig-transition active:scale-[0.99] ${
                  active
                    ? 'border-[var(--accent)] ring-2 ring-[var(--accent-soft)] bg-[var(--accent-soft)]/25'
                    : 'border-[var(--border-hairline)] hover:border-[var(--border-strong)] bg-[var(--bg-surface)]'
                }`}
              >
                <CalendarStylePreview style={opt.id} />
                <div className="mt-3 flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[14px] font-semibold text-[var(--text-primary)]">
                      {opt.title}
                    </p>
                    <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
                      {opt.desc}
                    </p>
                  </div>
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                        : 'border-[var(--border-strong)]'
                    }`}
                  >
                    {active && <Check className="h-3 w-3" strokeWidth={2.5} />}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Homepage Widgets & Charts */}
      <section className="surface-card p-5 sm:p-6">
        <div className="mb-4">
          <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
            Homepage Charts &amp; Sections
          </h2>
          <p className="text-[13px] text-[var(--text-secondary)]">
            Turn sections on or off to keep your Overview screen as simple as you like.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_290px]">
          <div className="divide-y divide-[var(--border-hairline)]">
            {widgetItems.map((item) => {
              const enabled = settings.dashboardWidgets[item.key];
              return (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-4 py-3.5 first:pt-1 last:pb-1"
                >
                  <div>
                    <p className="text-[14px] font-medium text-[var(--text-primary)]">
                      {item.label}
                    </p>
                    <p className="text-[12px] text-[var(--text-secondary)]">{item.desc}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    aria-label={`Toggle ${item.label}`}
                    onClick={() => void updateWidgets({ [item.key]: !enabled })}
                    className={`relative h-7 w-12 shrink-0 rounded-full hig-transition ${
                      enabled ? 'bg-[var(--success)]' : 'bg-[var(--bg-segmented)]'
                    }`}
                  >
                    <span
                      className={`block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-150 ${
                        enabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>

          <HomepageLayoutPreview
            widgets={settings.dashboardWidgets}
            calendarStyle={settings.calendarStyle}
          />
        </div>
      </section>

      {/* Backup & Offline Data */}
      <section className="surface-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
              Offline Storage &amp; Cloud Backup
            </h2>
            <p className="mt-1 flex items-center gap-2 text-[13px] text-[var(--text-secondary)]">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{
                  backgroundColor:
                    syncStatus === 'offline_queued' || syncStatus === 'sync_error'
                      ? 'var(--warning)'
                      : 'var(--success)',
                }}
              />
              <span>{backupSummary}</span>
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isCloudMode && (
              <>
                <button
                  type="button"
                  onClick={() => void syncNow()}
                  disabled={!isOnline || syncStatus === 'syncing'}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] border border-[var(--border-hairline)] px-4 py-2 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50 hig-transition"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
                    strokeWidth={1.75}
                  />
                  Sync now
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmSignOut(true)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] border border-[var(--border-hairline)] px-4 py-2 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] hig-transition"
                >
                  <LogOut className="h-4 w-4" strokeWidth={1.75} />
                  Sign out
                </button>
              </>
            )}
            {!isCloudMode && isFirebaseConfigured && (
              <button
                type="button"
                onClick={() => onOpenAuth?.()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] bg-[var(--accent)] px-4 py-2 text-[13px] font-medium text-white hover:bg-[var(--accent-hover)] hig-transition"
              >
                <LogIn className="h-4 w-4" strokeWidth={1.75} />
                Sign in
              </button>
            )}
          </div>
        </div>

        {authError && (
          <p className="text-[13px] text-[var(--danger)]">{authError}</p>
        )}

        <div className="border-t border-[var(--border-hairline)] pt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[14px] font-medium text-[var(--text-primary)]">
              Backup &amp; Import
            </p>
            <p className="text-[12px] text-[var(--text-secondary)]">
              Save a copy of your data or load a batch of digitized entries.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleImportFile}
            />
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] border border-[var(--border-hairline)] px-3.5 py-2 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] hig-transition"
            >
              <Download className="h-4 w-4" strokeWidth={1.75} />
              Export
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] border border-[var(--border-hairline)] px-3.5 py-2 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] hig-transition"
            >
              <Upload className="h-4 w-4" strokeWidth={1.75} />
              Import
            </button>
          </div>
        </div>

        {!isFirebaseConfigured && (
          <details className="border-t border-[var(--border-hairline)] pt-3 text-[12px] text-[var(--text-tertiary)]">
            <summary className="cursor-pointer select-none font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
              Advanced setup
            </summary>
            <p className="mt-2 leading-relaxed">
              This app runs completely offline by default. To enable optional cloud sync across devices, add your Firebase web config to <code className="rounded bg-[var(--bg-canvas)] px-1 py-0.5">.env</code> (see <code className="rounded bg-[var(--bg-canvas)] px-1 py-0.5">.env.example</code>) and rebuild.
            </p>
          </details>
        )}
      </section>

      {/* Recently Deleted (30-day recovery) */}
      <section className="surface-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
              Recently Deleted
            </h2>
            <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
              Deleted trackers and their entries are kept for 30 days before permanent removal.
            </p>
          </div>
          {deletedTrackers.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const allIds = deletedTrackers.map((d) => d.tracker.id);
                setExitingTrashIds(new Set(allIds));
                window.setTimeout(() => {
                  emptyDeletedTrackers();
                  setExitingTrashIds(new Set());
                }, 200);
              }}
              className="shrink-0 rounded-[10px] border border-[var(--border-hairline)] px-3 py-1.5 text-[12px] font-medium text-[var(--danger)] hover:bg-[var(--bg-hover)] hig-transition"
            >
              Empty
            </button>
          )}
        </div>

        {deletedTrackers.length === 0 ? (
          <p className="text-[13px] text-[var(--text-tertiary)]">
            No deleted trackers right now.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)]">
            {deletedTrackers.map((item) => {
              const daysLeft = Math.max(
                1,
                Math.ceil((item.expiresAt - Date.now()) / (24 * 60 * 60 * 1000)),
              );
              return (
                <div
                  key={item.tracker.id}
                  className={`flex flex-col gap-2.5 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between ${
                    exitingTrashIds.has(item.tracker.id) ? 'hig-item-exit' : ''
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.tracker.color }}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-medium text-[var(--text-primary)]">
                        {item.tracker.name}
                      </p>
                      <p className="text-[12px] text-[var(--text-tertiary)] tabular-nums">
                        {item.entries.length}{' '}
                        {item.entries.length === 1 ? 'entry' : 'entries'} · Permanently deletes in{' '}
                        {daysLeft} {daysLeft === 1 ? 'day' : 'days'}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const id = item.tracker.id;
                        setExitingTrashIds((prev) => new Set(prev).add(id));
                        window.setTimeout(() => {
                          void restoreDeletedTracker(id);
                          setExitingTrashIds((prev) => {
                            const next = new Set(prev);
                            next.delete(id);
                            return next;
                          });
                        }, 200);
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[10px] bg-[var(--accent)] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[var(--accent-hover)] hig-transition"
                    >
                      <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} />
                      Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const id = item.tracker.id;
                        setExitingTrashIds((prev) => new Set(prev).add(id));
                        window.setTimeout(() => {
                          permanentlyDeleteTracker(id);
                          setExitingTrashIds((prev) => {
                            const next = new Set(prev);
                            next.delete(id);
                            return next;
                          });
                        }, 200);
                      }}
                      aria-label={`Permanently delete ${item.tracker.name}`}
                      className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-[10px] border border-[var(--border-hairline)] text-[var(--danger)] hover:bg-[var(--bg-hover)] hig-transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* App Updates (OTA) */}
      {onCheckForUpdates && (
        <section className="surface-card p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                App Updates
              </h2>
              <p className="mt-1 text-[13px] text-[var(--text-secondary)] tabular-nums">
                Current version: {appVersionLabel} · Updates download directly over Wi-Fi and clean up old installers automatically.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCheckUpdates()}
              disabled={checkingUpdates}
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-60 hig-transition"
            >
              <RefreshCw
                className={`h-4 w-4 ${checkingUpdates ? 'animate-spin' : ''}`}
                strokeWidth={1.75}
              />
              {checkingUpdates ? 'Checking…' : 'Check for Updates'}
            </button>
          </div>
        </section>
      )}

      <ConfirmModal
        isOpen={confirmSignOut}
        title="Sign out of cloud backup?"
        description="Your expenses stay saved on this tablet. Cloud sync will pause until you sign back in."
        confirmLabel="Sign Out"
        destructive
        onCancel={() => setConfirmSignOut(false)}
        onConfirm={() => {
          setConfirmSignOut(false);
          void signOut();
        }}
      />
    </div>
  );
}
