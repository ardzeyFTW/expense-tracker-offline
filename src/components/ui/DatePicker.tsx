import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  formatDisplayDate,
  formatMonthLong,
  getTodayISO,
  shiftMonthKey,
} from '../../lib/format';
import type { DateFormat } from '../../types';

interface DatePickerProps {
  id?: string;
  value: string; // YYYY-MM-DD
  onChange: (dateISO: string) => void;
  dateFormat?: DateFormat;
  ariaLabel?: string;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export function DatePicker({
  id,
  value,
  onChange,
  dateFormat = 'MMM D, YYYY',
  ariaLabel = 'Date',
}: DatePickerProps) {
  const todayISO = getTodayISO();
  const [open, setOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState(() => (value ? value.slice(0, 7) : todayISO.slice(0, 7)));
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  useEffect(() => {
    if (!open) return;
    setViewMonth(value ? value.slice(0, 7) : todayISO.slice(0, 7));
  }, [open, todayISO, value]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    const onResize = () => setOpen(false);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  const calendarCells = useMemo(() => {
    const prevMonth = shiftMonthKey(viewMonth, -1);
    const nextMonth = shiftMonthKey(viewMonth, 1);

    const [y, m] = viewMonth.split('-').map(Number);
    const startWeekday = new Date(y, m - 1, 1).getDay();
    const daysInMonth = new Date(y, m, 0).getDate();

    const [prevY, prevM] = prevMonth.split('-').map(Number);
    const daysInPrev = new Date(prevY, prevM, 0).getDate();

    const cells: Array<{ dateISO: string; day: number; outside: boolean }> = [];

    for (let i = startWeekday - 1; i >= 0; i--) {
      const d = daysInPrev - i;
      cells.push({
        dateISO: `${prevMonth}-${String(d).padStart(2, '0')}`,
        day: d,
        outside: true,
      });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        dateISO: `${viewMonth}-${String(d).padStart(2, '0')}`,
        day: d,
        outside: false,
      });
    }
    let nd = 1;
    while (cells.length % 7 !== 0) {
      cells.push({
        dateISO: `${nextMonth}-${String(nd).padStart(2, '0')}`,
        day: nd,
        outside: true,
      });
      nd++;
    }
    return cells;
  }, [viewMonth]);

  const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (open) {
      setOpen(false);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const width = 296;
    const height = 340;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const fitsBelow = rect.bottom + height + 10 <= window.innerHeight;
    const top = fitsBelow
      ? rect.bottom + 6
      : Math.max(8, Math.min(rect.top - height - 6, window.innerHeight - height - 8));
    setCoords({ top, left });
    setOpen(true);
  };

  return (
    <div className="w-full">
      <button
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={handleToggle}
        className="hig-input flex h-10 w-full items-center justify-between gap-2 px-3 text-left text-[14px] font-medium text-[var(--text-primary)] tabular-nums active:scale-[0.985]"
      >
        <span className="truncate">
          {value ? formatDisplayDate(value, dateFormat) : 'Select date'}
        </span>
        <Calendar className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={1.75} />
      </button>

      {open &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-[109]"
              onClick={() => setOpen(false)}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-label="Choose date"
              style={{ top: coords.top, left: coords.left }}
              className="hig-animate-scale elevated-popover fixed z-[110] w-[296px] rounded-2xl p-3.5"
            >
              {/* Month Header */}
              <div className="mb-3 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setViewMonth((m) => shiftMonthKey(m, -1))}
                  aria-label="Previous month"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] hig-transition"
                >
                  <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
                </button>
                <span className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                  {formatMonthLong(viewMonth)}
                </span>
                <button
                  type="button"
                  onClick={() => setViewMonth((m) => shiftMonthKey(m, 1))}
                  aria-label="Next month"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] hig-transition"
                >
                  <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              {/* Weekdays */}
              <div className="mb-1 grid grid-cols-7 gap-1">
                {WEEKDAYS.map((wd) => (
                  <div
                    key={wd}
                    className="py-1 text-center text-[11px] font-semibold text-[var(--text-tertiary)]"
                  >
                    {wd}
                  </div>
                ))}
              </div>

              {/* Days Grid */}
              <div className="grid grid-cols-7 gap-1">
                {calendarCells.map((cell) => {
                  const isSelected = cell.dateISO === value;
                  const isToday = cell.dateISO === todayISO;
                  return (
                    <button
                      key={cell.dateISO}
                      type="button"
                      onClick={() => {
                        onChange(cell.dateISO);
                        setOpen(false);
                      }}
                      className={`flex h-9 w-full items-center justify-center rounded-lg text-[13px] tabular-nums hig-transition active:scale-[0.94] ${
                        isSelected
                          ? 'bg-[var(--accent)] font-semibold text-white'
                          : isToday
                          ? 'border border-[var(--accent)] font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)]'
                          : cell.outside
                          ? 'text-[var(--text-tertiary)] opacity-55 hover:opacity-100 hover:bg-[var(--bg-hover)]'
                          : 'font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>

              {/* Footer */}
              <div className="mt-3 flex items-center justify-between border-t border-[var(--border-hairline)] pt-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onChange(todayISO);
                    setOpen(false);
                  }}
                  className="rounded-lg px-2.5 py-1.5 text-[12px] font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)] hig-transition"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hig-transition"
                >
                  Close
                </button>
              </div>
            </div>
          </>,
          document.body
        )}
    </div>
  );
}
