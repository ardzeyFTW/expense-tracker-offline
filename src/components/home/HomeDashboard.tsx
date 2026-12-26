import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { getTodayISO } from '../../lib/format';
import type { ExpenseEntry } from '../../types';
import { AnalyticsCharts } from './AnalyticsCharts';
import { ExpenseCalendar } from './ExpenseCalendar';
import { RecentEntries } from './RecentEntries';

interface HomeDashboardProps {
  onAddEntry: (prefillDate?: string) => void;
  onEditEntry: (entry: ExpenseEntry) => void;
}

export function HomeDashboard({ onAddEntry, onEditEntry }: HomeDashboardProps) {
  const { entries, settings } = useApp();
  const currentMonthKey = getTodayISO().slice(0, 7);
  const [calendarMonth, setCalendarMonth] = useState<string>(currentMonthKey);

  const monthEntries = useMemo(
    () => entries.filter((e) => e.month === calendarMonth),
    [entries, calendarMonth]
  );

  return (
    <div className="hig-animate-fade mx-auto max-w-6xl space-y-5">
      {/* Calendar First */}
      {settings.dashboardWidgets.calendar && (
        <ExpenseCalendar
          entries={entries}
          monthKey={calendarMonth}
          onMonthChange={(next) => setCalendarMonth(next)}
          onAddEntryForDate={(dateISO) => onAddEntry(dateISO)}
          onEditEntry={onEditEntry}
        />
      )}

      {/* Charts */}
      <AnalyticsCharts
        entries={monthEntries}
        allFilteredByTracker={entries}
        selectedMonth={calendarMonth}
      />

      {/* Recent Entries */}
      {settings.dashboardWidgets.recentEntries && (
        <RecentEntries onEditEntry={onEditEntry} />
      )}
    </div>
  );
}
