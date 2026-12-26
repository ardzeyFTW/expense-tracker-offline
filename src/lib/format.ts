import type { CurrencyCode, DateFormat, ExpenseEntry, RunningTotalMode } from '../types';

export function formatCurrency(amount: number, currency: CurrencyCode = 'PHP'): string {
  const decimals = currency === 'JPY' ? 0 : 2;
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(amount);
}

export function getCurrencySymbol(currency: CurrencyCode): string {
  const map: Record<CurrencyCode, string> = {
    PHP: '₱',
    USD: '$',
    EUR: '€',
    JPY: '¥',
    GBP: '£',
    SGD: 'S$',
  };
  return map[currency];
}

export function formatCompactCurrency(amount: number, currency: CurrencyCode = 'PHP'): string {
  const symbol = getCurrencySymbol(currency);
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    return `${sign}${symbol}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (abs >= 10_000) {
    return `${sign}${symbol}${(abs / 1_000).toFixed(0)}k`;
  }
  if (abs >= 1_000) {
    return `${sign}${symbol}${(abs / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  if (Number.isInteger(abs)) {
    return `${sign}${symbol}${abs}`;
  }
  return `${sign}${symbol}${abs.toFixed(0)}`;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentTimeHHMM(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${min}`;
}

export function getMonthKey(dateISO: string): string {
  return dateISO.slice(0, 7);
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const dt = new Date(y, m - 1, 1);
  return dt.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

export function formatMonthLong(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const dt = new Date(y, m - 1, 1);
  return dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function formatDisplayDate(
  dateISO: string,
  format: DateFormat = 'MMM D, YYYY'
): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  if (!y || !m || !d) return dateISO;
  const mm = String(m).padStart(2, '0');
  const dd = String(d).padStart(2, '0');
  const yy = String(y).slice(-2);

  if (format === 'MM/DD/YY') return `${mm}/${dd}/${yy}`;
  if (format === 'DD/MM/YY') return `${dd}/${mm}/${yy}`;
  if (format === 'YYYY-MM-DD') return `${y}-${mm}-${dd}`;

  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatShortDate(dateISO: string): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  if (!y || !m || !d) return dateISO;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatDisplayTime(timeHHMM: string): string {
  const [hStr, mStr] = timeHHMM.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return timeHHMM;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(y, m - 1 + delta, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Computes running total per entry ID chronologically (date + time + createdAt)
 * so sorting the table by any column still shows accurate running sums.
 */
export function computeRunningTotals(
  entries: ExpenseEntry[],
  mode: RunningTotalMode
): Map<string, number> {
  const sorted = [...entries].sort((a, b) => {
    const dtA = `${a.date}T${a.time}`;
    const dtB = `${b.date}T${b.time}`;
    if (dtA !== dtB) return dtA.localeCompare(dtB);
    return a.createdAt - b.createdAt;
  });

  const totals = new Map<string, number>();
  let cumulative = 0;
  const monthAccum = new Map<string, number>();

  for (const entry of sorted) {
    if (mode === 'cumulative') {
      cumulative += entry.amount;
      totals.set(entry.id, cumulative);
    } else {
      const next = (monthAccum.get(entry.month) ?? 0) + entry.amount;
      monthAccum.set(entry.month, next);
      totals.set(entry.id, next);
    }
  }
  return totals;
}

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
