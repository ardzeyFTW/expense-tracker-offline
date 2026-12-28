export type TrackerType = string;

export type CalendarStyle = 'totals' | 'heatmap' | 'dots';

export type RunningTotalMode = 'cumulative' | 'monthly';

export type CurrencyCode = 'PHP' | 'USD' | 'EUR' | 'JPY' | 'GBP' | 'SGD';

export type ThemeMode = 'light' | 'dark' | 'system';

export type CalculatorSide = 'left' | 'right';

export type DateFormat = 'MMM D, YYYY' | 'MM/DD/YY' | 'DD/MM/YY' | 'YYYY-MM-DD';

export const DATE_FORMAT_OPTIONS: { code: DateFormat; label: string }[] = [
  { code: 'MMM D, YYYY', label: 'Dec 26, 2026' },
  { code: 'MM/DD/YY', label: '12/26/26 (MM/DD/YY)' },
  { code: 'DD/MM/YY', label: '26/12/26 (DD/MM/YY)' },
  { code: 'YYYY-MM-DD', label: '2026-12-26 (YYYY-MM-DD)' },
];

export type SortField = 'date' | 'amount' | 'totalSum' | 'month' | 'notes';

export type SortDirection = 'asc' | 'desc';

export interface Folder {
  id: string;
  name: string;
  color: string;
  sortOrder: number;
  createdAt: number;
}

export interface Tracker {
  id: string;
  name: string;
  folderId: string | null;
  type: TrackerType;
  color: string;
  sortOrder: number;
  createdAt: number;
}

export interface ExpenseEntry {
  id: string;
  trackerId: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  month: string; // YYYY-MM
  amount: number;
  notes: string;
  createdAt: number;
  updatedAt: number;
}

export interface DashboardWidgets {
  kpis: boolean;
  calendar: boolean;
  monthlyBar: boolean;
  breakdownDonut: boolean;
  trendLine: boolean;
  recentEntries: boolean;
}

export interface UserSettings {
  currency: CurrencyCode;
  theme: ThemeMode;
  calendarStyle: CalendarStyle;
  runningTotalMode: RunningTotalMode;
  calculatorSide: CalculatorSide;
  dateFormat: DateFormat;
  showTime: boolean;
  groupGaps: boolean;
  customTags: string[];
  dashboardWidgets: DashboardWidgets;
}

export interface DeletedTrackerRecord {
  tracker: Tracker;
  entries: ExpenseEntry[];
  deletedAt: number;
  expiresAt: number;
}

export type ActiveView =
  | { kind: 'home' }
  | { kind: 'tracker'; trackerId: string }
  | { kind: 'settings' };

export const CURRENCY_OPTIONS: { code: CurrencyCode; label: string; symbol: string }[] = [
  { code: 'PHP', label: 'Philippine Peso', symbol: '₱' },
  { code: 'USD', label: 'US Dollar', symbol: '$' },
  { code: 'EUR', label: 'Euro', symbol: '€' },
  { code: 'JPY', label: 'Japanese Yen', symbol: '¥' },
  { code: 'GBP', label: 'British Pound', symbol: '£' },
  { code: 'SGD', label: 'Singapore Dollar', symbol: 'S$' },
];

export const TRACKER_COLOR_PALETTE = [
  '#0071E3',
  '#34C759',
  '#FF9F0A',
  '#FF3B30',
  '#5856D6',
  '#AF52DE',
  '#00C7BE',
  '#6E6E73',
];

export const DEFAULT_TAGS: string[] = ['Expense', 'Income'];

export const DEFAULT_SETTINGS: UserSettings = {
  currency: 'PHP',
  theme: 'light',
  calendarStyle: 'heatmap',
  runningTotalMode: 'cumulative',
  calculatorSide: 'left',
  dateFormat: 'MMM D, YYYY',
  showTime: false,
  groupGaps: true,
  customTags: DEFAULT_TAGS,
  dashboardWidgets: {
    kpis: true,
    calendar: true,
    monthlyBar: true,
    breakdownDonut: true,
    trendLine: false,
    recentEntries: true,
  },
};

export const TRACKER_TYPE_META: Record<string, { label: string; dotColor: string }> = {
  expense: { label: 'Expense', dotColor: '#FF3B30' },
  Expense: { label: 'Expense', dotColor: '#FF3B30' },
  salary: { label: 'Salary / Payout', dotColor: '#FF9F0A' },
  Salary: { label: 'Salary / Payout', dotColor: '#FF9F0A' },
  income: { label: 'Income', dotColor: '#34C759' },
  Income: { label: 'Income', dotColor: '#34C759' },
};
