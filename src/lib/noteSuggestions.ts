import type { ExpenseEntry, Tracker } from '../types';

interface SuggestNotesParams {
  entries: ExpenseEntry[];
  trackers: Tracker[];
  trackerId: string;
  dateISO: string;
  timeHHMM: string;
  amount: number | null;
  query: string;
  limit?: number;
}

function parseHour(hhmm: string): number | null {
  const parts = hhmm.split(':');
  if (parts.length < 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h + m / 60;
}

function circularHourDiff(a: number, b: number): number {
  const diff = Math.abs(a - b) % 24;
  return diff > 12 ? 24 - diff : diff;
}

interface ParsedDate {
  year: number;
  month: number;
  day: number;
  weekday: number;
  weekOfMonth: number; // 1..5 (e.g. 2nd week of month)
  daysFromMonthEnd: number; // 0 = last day of month (handles 28/30/31)
  isWeekend: boolean;
  epochDay: number;
}

function parseDateParts(iso: string): ParsedDate | null {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const [year, month, day] = parts;
  const d = new Date(year, month - 1, day);
  const daysInMonth = new Date(year, month, 0).getDate();
  const weekday = d.getDay();
  return {
    year,
    month,
    day,
    weekday,
    weekOfMonth: Math.ceil(day / 7),
    daysFromMonthEnd: Math.max(0, daysInMonth - day),
    isWeekend: weekday === 0 || weekday === 6,
    epochDay: Math.floor(Date.UTC(year, month - 1, day) / 86_400_000),
  };
}

/**
 * Silent multi-factor confidence engine for entry descriptions.
 * Correlates: tracker, parent folder, tracker type/tag, entered amount,
 * time-of-day, day-of-month, end-of-month (28/30/31), week-of-month,
 * Nth-weekday-of-month, biweekly cadence, day-of-week, weekend/weekday,
 * month-of-year, repeat frequency, and recency. Naturally falls back to
 * recent & frequently used notes when history is limited.
 */
export function getSmartNoteSuggestions({
  entries,
  trackers,
  trackerId,
  dateISO,
  timeHHMM,
  amount,
  query,
  limit = 5,
}: SuggestNotesParams): string[] {
  if (entries.length === 0) return [];

  const trackerMap = new Map(trackers.map((t) => [t.id, t]));
  const currentTracker = trackerMap.get(trackerId);
  const currentFolderId = currentTracker?.folderId ?? null;
  const currentType = currentTracker?.type?.toLowerCase() ?? null;

  const targetDate = parseDateParts(dateISO);
  const targetHour = parseHour(timeHHMM);
  const nowMs = Date.now();
  const normalizedQuery = query.trim().toLowerCase();

  const buckets = new Map<
    string,
    { label: string; latestTs: number; count: number; contextScore: number }
  >();

  for (const entry of entries) {
    const rawNote = entry.notes?.trim();
    if (!rawNote) continue;
    const key = rawNote.toLowerCase();

    if (normalizedQuery) {
      if (key === normalizedQuery) continue;
      if (!key.includes(normalizedQuery)) continue;
    }

    const entryTracker = trackerMap.get(entry.trackerId);
    const entryDate = parseDateParts(entry.date);
    const entryHour = parseHour(entry.time);
    const ts = entry.updatedAt || entry.createdAt || 0;
    const daysAgo = ts > 0 ? Math.max(0, (nowMs - ts) / 86_400_000) : 60;

    // 1. Base frequency + recency decay (fallback when history is limited)
    let weight = 1.0 + 1.5 / (1 + daysAgo / 30);

    // 2. Hierarchy correlation: exact tracker > sibling in same folder > same tag/type
    if (entry.trackerId === trackerId) {
      weight += 4.0;
    } else if (currentFolderId && entryTracker?.folderId === currentFolderId) {
      weight += 2.2;
    } else if (currentType && entryTracker?.type?.toLowerCase() === currentType) {
      weight += 0.8;
    } else {
      weight += 0.3;
    }

    // 3. Amount correlation (if user typed an amount first)
    if (amount !== null && amount > 0 && entry.amount > 0) {
      const ratioDiff = Math.abs(entry.amount - amount) / Math.max(entry.amount, amount);
      if (ratioDiff <= 0.1) weight += 2.5;
      else if (ratioDiff <= 0.25) weight += 1.2;
    }

    // 4. Time-of-day correlation (low strength — entries are often logged in batches at night)
    if (targetHour !== null && entryHour !== null) {
      const hDiff = circularHourDiff(targetHour, entryHour);
      if (hDiff <= 2) weight += 0.6;
      else if (hDiff <= 4) weight += 0.25;
    }

    // 5. Calendar & recurring-cadence correlations
    if (targetDate && entryDate) {
      // Exact day of month (e.g. every 5th, every 15th)
      const domDiff = Math.abs(targetDate.day - entryDate.day);
      if (domDiff <= 1) weight += 2.8;
      else if (domDiff <= 3) weight += 1.2;

      // End-of-month pattern (handles 28/29/30/31-day months)
      if (targetDate.daysFromMonthEnd <= 1 && entryDate.daysFromMonthEnd <= 1) {
        weight += 2.4;
      }

      // Week-of-month & Nth-weekday-of-month (e.g. 2nd week / 2nd Sunday)
      const sameWeekOfMonth = targetDate.weekOfMonth === entryDate.weekOfMonth;
      const sameWeekday = targetDate.weekday === entryDate.weekday;
      if (sameWeekOfMonth && sameWeekday) {
        weight += 2.4;
      } else if (sameWeekOfMonth) {
        weight += 1.2;
      } else if (sameWeekday) {
        weight += 1.8;
      }

      // Biweekly cadence (14, 28, 42… days apart)
      const dayGap = Math.abs(targetDate.epochDay - entryDate.epochDay);
      if (dayGap >= 13 && (dayGap % 14 <= 1 || dayGap % 14 >= 13)) {
        weight += 1.6;
      }

      // Weekend vs. weekday
      if (targetDate.isWeekend === entryDate.isWeekend) {
        weight += 0.5;
      }

      // Annual / seasonal month-of-year
      if (targetDate.month === entryDate.month) {
        weight += 1.2;
      }
    }

    const existing = buckets.get(key);
    if (!existing) {
      buckets.set(key, { label: rawNote, latestTs: ts, count: 1, contextScore: weight });
    } else {
      existing.count += 1;
      existing.contextScore += weight;
      if (ts >= existing.latestTs) {
        existing.label = rawNote;
        existing.latestTs = ts;
      }
    }
  }

  const ranked = Array.from(buckets.entries()).map(([key, item]) => {
    // Repeat-habit bonus + smooth confidence score (0..1)
    const habitBonus = Math.log1p(item.count) * 1.4;
    let rawScore = item.contextScore + habitBonus;
    if (normalizedQuery) {
      rawScore += key.startsWith(normalizedQuery) ? 5.0 : 1.8;
    }
    const confidence = 1 - Math.exp(-rawScore / 8);
    return { label: item.label, confidence, rawScore, latestTs: item.latestTs };
  });

  ranked.sort(
    (a, b) =>
      b.confidence - a.confidence ||
      b.rawScore - a.rawScore ||
      b.latestTs - a.latestTs,
  );
  return ranked.slice(0, limit).map((r) => r.label);
}
