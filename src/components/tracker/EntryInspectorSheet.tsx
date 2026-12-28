import { useEffect, useMemo, useRef, useState } from 'react';
import { Delete, Trash2, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  evaluateExpression,
  formatExpressionDisplay,
  formatNumericResult,
} from '../../lib/calculator';
import {
  formatCurrency,
  formatMonthLabel,
  getCurrencySymbol,
  getCurrentTimeHHMM,
  getMonthKey,
  getTodayISO,
} from '../../lib/format';
import { getSmartNoteSuggestions } from '../../lib/noteSuggestions';
import { TRACKER_COLOR_PALETTE, type ExpenseEntry } from '../../types';
import { DatePicker } from '../ui/DatePicker';
import { SelectDropdown } from '../ui/SelectDropdown';

interface EntryInspectorSheetProps {
  isOpen: boolean;
  entry: ExpenseEntry | null;
  defaultTrackerId?: string | null;
  defaultDate?: string | null;
  onClose: () => void;
}

const KEY_BASE =
  'flex min-h-[44px] h-full select-none items-center justify-center rounded-xl text-[17px] font-medium tabular-nums hig-transition active:scale-[0.96] border border-[var(--border-hairline)]';

export function EntryInspectorSheet({
  isOpen,
  entry,
  defaultTrackerId,
  defaultDate,
  onClose,
}: EntryInspectorSheetProps) {
  const { trackers, entries, settings, addTracker, addEntry, updateEntry, deleteEntry, showToast } = useApp();

  const [trackerId, setTrackerId] = useState('');
  const [addingTracker, setAddingTracker] = useState(false);
  const [newTrackerName, setNewTrackerName] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [time, setTime] = useState(getCurrentTimeHHMM());
  const [expression, setExpression] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [invalidField, setInvalidField] = useState<'amount' | 'tracker' | null>(null);
  const [shakeTick, setShakeTick] = useState(0);
  const invalidTimerRef = useRef<number | null>(null);
  const [showUnsavedPrompt, setShowUnsavedPrompt] = useState(false);

  const triggerFieldError = (field: 'amount' | 'tracker') => {
    setInvalidField(field);
    setShakeTick((t) => t + 1);
    if (invalidTimerRef.current) window.clearTimeout(invalidTimerRef.current);
    invalidTimerRef.current = window.setTimeout(() => {
      setInvalidField(null);
      invalidTimerRef.current = null;
    }, 950);
  };
  const finalAmountRef = useRef<HTMLInputElement | null>(null);
  const notesRef = useRef<HTMLTextAreaElement | null>(null);
  const autoRouteActiveRef = useRef<boolean>(false);

  const [initialState, setInitialState] = useState<{
    trackerId: string;
    date: string;
    time: string;
    expression: string;
    notes: string;
  }>({
    trackerId: '',
    date: '',
    time: '',
    expression: '',
    notes: '',
  });

  useEffect(() => {
    if (!isOpen) return;
    if (entry) {
      const next = {
        trackerId: entry.trackerId,
        date: entry.date,
        time: entry.time,
        expression: formatNumericResult(entry.amount),
        notes: entry.notes,
      };
      setTrackerId(next.trackerId);
      setDate(next.date);
      setTime(next.time);
      setExpression(next.expression);
      setNotes(next.notes);
      setInitialState(next);
    } else {
      const next = {
        trackerId: defaultTrackerId || trackers[0]?.id || '',
        date: defaultDate || getTodayISO(),
        time: getCurrentTimeHHMM(),
        expression: '',
        notes: '',
      };
      setTrackerId(next.trackerId);
      setDate(next.date);
      setTime(next.time);
      setExpression(next.expression);
      setNotes(next.notes);
      setInitialState(next);
    }
    setError(null);
    setInvalidField(null);
    setShowUnsavedPrompt(false);
    setAddingTracker(false);
    setNewTrackerName('');
    autoRouteActiveRef.current = !entry;
    // Intentionally omit `trackers` so real-time sync updates never reset the user's open form
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultDate, defaultTrackerId, entry?.id, isOpen]);

  // Auto-focus Final Amount whenever Add/Edit Entry opens
  useEffect(() => {
    if (!isOpen) return;
    const raf = window.requestAnimationFrame(() => {
      const el = finalAmountRef.current;
      if (!el) return;
      el.focus();
      if (entry) el.select();
    });
    return () => window.cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, entry?.id]);

  const isDirty = useMemo(() => {
    return (
      trackerId !== initialState.trackerId ||
      date !== initialState.date ||
      (settings.showTime && time !== initialState.time) ||
      expression.trim() !== initialState.expression.trim() ||
      notes !== initialState.notes
    );
  }, [date, expression, initialState, notes, settings.showTime, time, trackerId]);

  const handleAttemptClose = () => {
    if (isDirty) {
      setShowUnsavedPrompt(true);
    } else {
      onClose();
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (addingTracker) {
          setAddingTracker(false);
          setNewTrackerName('');
        } else if (showUnsavedPrompt) {
          setShowUnsavedPrompt(false);
        } else if (isDirty) {
          setShowUnsavedPrompt(true);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [addingTracker, isDirty, isOpen, onClose, showUnsavedPrompt]);

  const evalResult = useMemo(() => evaluateExpression(expression), [expression]);
  const isPlainNumeric = /^\d*\.?\d*$/.test(expression);

  const noteSuggestions = useMemo(
    () =>
      getSmartNoteSuggestions({
        entries,
        trackers,
        trackerId,
        dateISO: date,
        timeHHMM: time,
        amount: evalResult.value,
        query: notes,
        limit: 5,
      }),
    [date, entries, evalResult.value, notes, time, trackerId, trackers],
  );

  if (!isOpen) return null;

  const derivedMonth = date ? getMonthKey(date) : '';

  const appendToken = (token: string) => {
    if (error) setError(null);
    setExpression((prev) => {
      const operators = ['+', '-', '*', '/'];
      if (operators.includes(token)) {
        if (!prev) return token === '-' ? '-' : prev;
        const last = prev[prev.length - 1];
        if (operators.includes(last)) {
          return prev.slice(0, -1) + token;
        }
        return prev + token;
      }
      if (token === '.') {
        // Prevent duplicate decimal points in the current number segment
        const parts = prev.split(/[+\-*/()]/);
        const current = parts[parts.length - 1] ?? '';
        if (current.includes('.')) return prev;
        return current === '' ? `${prev}0.` : `${prev}.`;
      }
      return prev + token;
    });
  };

  const handleClear = () => {
    setExpression('');
    if (error) setError(null);
  };

  const handleBackspace = () => {
    setExpression((prev) => prev.slice(0, -1));
    if (error) setError(null);
  };

  const handleEquals = () => {
    if (evalResult.error) {
      setError(evalResult.error);
      return;
    }
    if (evalResult.value !== null) {
      setExpression(formatNumericResult(evalResult.value));
      if (error) setError(null);
    }
  };

  const saveEntry = async (): Promise<boolean> => {
    if (!trackerId) {
      triggerFieldError('tracker');
      return false;
    }
    if (evalResult.error || evalResult.value === null || evalResult.value <= 0) {
      triggerFieldError('amount');
      finalAmountRef.current?.focus();
      return false;
    }

    const resolvedTime = settings.showTime
      ? time || getCurrentTimeHHMM()
      : entry?.time || getCurrentTimeHHMM();

    if (entry) {
      await updateEntry(entry.id, {
        trackerId,
        date,
        time: resolvedTime,
        amount: evalResult.value,
        notes,
      });
      if (trackerId !== entry.trackerId) {
        const dest = trackers.find((t) => t.id === trackerId);
        if (dest) showToast(`Moved to "${dest.name}"`);
      }
    } else {
      await addEntry({
        trackerId,
        date,
        time: resolvedTime,
        amount: evalResult.value,
        notes,
      });
    }
    onClose();
    return true;
  };

  const handleCreateInlineTracker = async () => {
    const trimmed = newTrackerName.trim();
    if (!trimmed) return;
    const created = await addTracker({
      name: trimmed,
      folderId: null,
      type: settings.customTags?.[0] || 'Expense',
      color: TRACKER_COLOR_PALETTE[trackers.length % TRACKER_COLOR_PALETTE.length],
    });
    setTrackerId(created.id);
    setNewTrackerName('');
    setAddingTracker(false);
    if (error) setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveEntry();
  };

  const handleDelete = async () => {
    if (!entry) return;
    await deleteEntry(entry.id);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="entry-modal-title"
    >
      <div
        className="hig-animate-fade fixed inset-0 bg-black/30 backdrop-blur-[4px]"
        onClick={handleAttemptClose}
        aria-hidden="true"
      />

      <form
        onSubmit={handleSubmit}
        className="hig-animate-scale elevated-popover relative z-10 flex max-h-[94dvh] sm:max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5 sm:px-6">
          <h2
            id="entry-modal-title"
            className="text-[17px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]"
          >
            {entry ? 'Edit Entry' : 'Add Entry'}
          </h2>
          <button
            type="button"
            onClick={handleAttemptClose}
            aria-label="Close popup"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            <X className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>
        </div>

        {/* 2-Column Body: Calculator position controlled by Settings */}
        <div
          className={`grid flex-1 grid-cols-1 overflow-y-auto ${
            settings.calculatorSide === 'right'
              ? 'md:grid-cols-[1fr_1.05fr]'
              : 'md:grid-cols-[1.05fr_1fr]'
          }`}
        >
          {/* Calculator Column */}
          <div
            className={`flex flex-col gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/55 p-4 sm:p-5 md:border-b-0 ${
              settings.calculatorSide === 'right'
                ? 'md:order-2 md:border-l'
                : 'md:order-1 md:border-r'
            }`}
          >
            {/* Expression + Live Total Display */}
            <div
              onClick={(e) => {
                if ((e.target as HTMLElement).id === 'calc-expression') return;
                autoRouteActiveRef.current = false;
                const el = finalAmountRef.current;
                if (!el) return;
                el.focus();
                const len = el.value.length;
                el.setSelectionRange(len, len);
              }}
              className="cursor-text rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-3 hig-transition hover:border-[var(--border-strong)]"
            >
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="calc-expression"
                  className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-tertiary)]"
                >
                  Calculator
                </label>
                {evalResult.isExpression && evalResult.value !== null && !evalResult.error && (
                  <span className="text-[11px] font-medium text-[var(--accent)] tabular-nums">
                    = {formatCurrency(evalResult.value, settings.currency)}
                  </span>
                )}
              </div>

              <input
                id="calc-expression"
                type="text"
                inputMode="decimal"
                placeholder="0"
                value={formatExpressionDisplay(expression)}
                onChange={(e) => {
                  const next = e.target.value
                    .replace(/×/g, '*')
                    .replace(/÷/g, '/');
                  setExpression(next);
                  if (error) setError(null);
                }}
                className="mt-1 w-full bg-transparent text-right text-[20px] font-medium text-[var(--text-secondary)] placeholder:text-[14px] placeholder:font-normal placeholder:text-[var(--text-tertiary)] focus:outline-none tabular-nums"
              />

              <div className="mt-1 truncate text-right text-[28px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] tabular-nums">
                {evalResult.value !== null
                  ? formatCurrency(evalResult.value, settings.currency)
                  : formatCurrency(0, settings.currency)}
              </div>
            </div>

            {/* Standard Calculator Keypad */}
            <div className="grid flex-1 grid-cols-4 grid-rows-5 gap-2">
              <button
                type="button"
                onClick={handleClear}
                className={`${KEY_BASE} bg-[var(--bg-surface)] text-[var(--danger)] hover:bg-[var(--bg-hover)]`}
              >
                C
              </button>
              <button
                type="button"
                onClick={() => appendToken('00')}
                className={`${KEY_BASE} bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] text-[15px]`}
              >
                00
              </button>
              <button
                type="button"
                onClick={handleBackspace}
                aria-label="Backspace"
                className={`${KEY_BASE} bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]`}
              >
                <Delete className="h-[18px] w-[18px]" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                onClick={() => appendToken('/')}
                aria-label="Divide"
                className={`${KEY_BASE} bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-90`}
              >
                ÷
              </button>

              {['7', '8', '9'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => appendToken(d)}
                  className={`${KEY_BASE} bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]`}
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => appendToken('*')}
                aria-label="Multiply"
                className={`${KEY_BASE} bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-90`}
              >
                ×
              </button>

              {['4', '5', '6'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => appendToken(d)}
                  className={`${KEY_BASE} bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]`}
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => appendToken('-')}
                aria-label="Subtract"
                className={`${KEY_BASE} bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-90`}
              >
                −
              </button>

              {['1', '2', '3'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => appendToken(d)}
                  className={`${KEY_BASE} bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]`}
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => appendToken('+')}
                aria-label="Add"
                className={`${KEY_BASE} bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-90`}
              >
                +
              </button>

              <button
                type="button"
                onClick={() => appendToken('0')}
                className={`${KEY_BASE} col-span-2 bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]`}
              >
                0
              </button>
              <button
                type="button"
                onClick={() => appendToken('.')}
                className={`${KEY_BASE} bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]`}
              >
                .
              </button>
              <button
                type="button"
                onClick={handleEquals}
                aria-label="Calculate total"
                className={`${KEY_BASE} bg-[var(--accent)] text-white border-transparent hover:bg-[var(--accent-hover)]`}
              >
                =
              </button>
            </div>
          </div>

          {/* Entry Details Column */}
          <div
            className={`flex min-w-0 flex-col justify-between p-4 sm:p-5 space-y-4 ${
              settings.calculatorSide === 'right' ? 'md:order-1' : 'md:order-2'
            }`}
          >
            <div className="min-w-0 space-y-3.5">
              <div>
                <label
                  htmlFor="final-amount"
                  className="mb-1.5 block text-[13px] font-medium text-[var(--text-secondary)]"
                >
                  Final Amount
                </label>
                <div
                  key={invalidField === 'amount' ? `amt-${shakeTick}` : 'amt'}
                  className={`hig-input flex h-11 items-center gap-2 px-3.5 transition-[border-color,background-color,box-shadow] duration-500 ease-out focus-within:border-[var(--accent)] focus-within:shadow-[0_0_0_3px_var(--accent-soft)] ${
                    invalidField === 'amount'
                      ? 'hig-shake !border-[var(--danger)] !bg-[var(--danger)]/10 !shadow-[0_0_0_3px_rgba(255,59,48,0.2)]'
                      : ''
                  }`}
                >
                  <span className="text-[16px] font-semibold text-[var(--text-tertiary)]">
                    {getCurrencySymbol(settings.currency)}
                  </span>
                  <input
                    ref={finalAmountRef}
                    id="final-amount"
                    type="text"
                    inputMode="decimal"
                    placeholder="0.00"
                    value={
                      isPlainNumeric
                        ? expression
                        : evalResult.value !== null
                        ? formatNumericResult(evalResult.value)
                        : ''
                    }
                    onPointerDown={() => {
                      autoRouteActiveRef.current = false;
                    }}
                    onKeyDown={(e) => {
                      if (
                        autoRouteActiveRef.current &&
                        !expression &&
                        !e.ctrlKey &&
                        !e.metaKey &&
                        !e.altKey &&
                        e.key.length === 1 &&
                        /[a-zA-Z]/.test(e.key)
                      ) {
                        e.preventDefault();
                        autoRouteActiveRef.current = false;
                        setNotes((prev) => prev + e.key);
                        window.requestAnimationFrame(() => {
                          const el = notesRef.current;
                          if (!el) return;
                          el.focus();
                          const len = el.value.length;
                          el.setSelectionRange(len, len);
                        });
                      } else if (e.key.length === 1 && /[0-9.]/.test(e.key)) {
                        autoRouteActiveRef.current = false;
                      }
                    }}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/[^0-9.]/g, '');
                      const firstDot = raw.indexOf('.');
                      const clean =
                        firstDot === -1
                          ? raw
                          : raw.slice(0, firstDot + 1) + raw.slice(firstDot + 1).replace(/\./g, '');
                      setExpression(clean);
                      if (error) setError(null);
                    }}
                    className="w-full bg-transparent text-[18px] font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none tabular-nums"
                  />
                </div>
              </div>

              <div
                key={invalidField === 'tracker' ? `trk-${shakeTick}` : 'trk'}
                className={invalidField === 'tracker' ? 'hig-shake' : ''}
              >
                <span className="mb-1.5 block text-[13px] font-medium text-[var(--text-secondary)]">
                  Tracker
                </span>
                <SelectDropdown
                  ariaLabel="Tracker"
                  value={trackerId}
                  options={trackers.map((t) => ({ value: t.id, label: t.name }))}
                  onChange={setTrackerId}
                  fullWidth
                  buttonClassName={`text-[14px] py-2.5 transition-[border-color,background-color] duration-500 ease-out ${
                    invalidField === 'tracker'
                      ? '!border-[var(--danger)] !bg-[var(--danger)]/10'
                      : ''
                  }`}
                  footerAction={{
                    label: 'New Tracker',
                    onClick: () => setAddingTracker(true),
                  }}
                />
                {addingTracker && (
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      type="text"
                      value={newTrackerName}
                      onChange={(e) => setNewTrackerName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleCreateInlineTracker();
                        }
                      }}
                      placeholder="New tracker name"
                      maxLength={60}
                      autoFocus
                      className="hig-input h-9 flex-1 px-3 text-[13px]"
                    />
                    <button
                      type="button"
                      onClick={() => void handleCreateInlineTracker()}
                      disabled={!newTrackerName.trim()}
                      className="h-9 shrink-0 rounded-[10px] bg-[var(--accent)] px-3 text-[13px] font-medium text-white hig-transition hover:bg-[var(--accent-hover)] disabled:opacity-45"
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingTracker(false);
                        setNewTrackerName('');
                      }}
                      aria-label="Cancel new tracker"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                    >
                      <X className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                  </div>
                )}
              </div>

              <div className={`grid gap-3 ${settings.showTime ? 'grid-cols-2' : 'grid-cols-1'}`}>
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label
                      htmlFor="inspector-date"
                      className="text-[13px] font-medium text-[var(--text-secondary)]"
                    >
                      Date
                    </label>
                    {derivedMonth && !settings.showTime && (
                      <span className="text-[12px] text-[var(--text-tertiary)] tabular-nums">
                        {formatMonthLabel(derivedMonth)}
                      </span>
                    )}
                  </div>
                  <DatePicker
                    id="inspector-date"
                    value={date}
                    onChange={setDate}
                    dateFormat={settings.dateFormat}
                    ariaLabel="Date"
                  />
                </div>
                {settings.showTime && (
                  <div>
                    <label
                      htmlFor="inspector-time"
                      className="mb-1.5 block text-[13px] font-medium text-[var(--text-secondary)]"
                    >
                      Time
                    </label>
                    <input
                      id="inspector-time"
                      type="time"
                      value={time}
                      onChange={(e) => setTime(e.target.value)}
                      className="hig-input h-10 w-full px-3 text-[14px] tabular-nums"
                    />
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="inspector-notes"
                  className="mb-1.5 block text-[13px] font-medium text-[var(--text-secondary)]"
                >
                  Notes (optional)
                </label>
                <textarea
                  ref={notesRef}
                  id="inspector-notes"
                  rows={3}
                  maxLength={1000}
                  placeholder="Add description, recipient, or reference…"
                  value={notes}
                  onPointerDown={() => {
                    autoRouteActiveRef.current = false;
                  }}
                  onChange={(e) => setNotes(e.target.value)}
                  className="hig-input w-full resize-none px-3.5 py-2.5 text-[14px]"
                />
                <div
                  style={
                    noteSuggestions.length > 0
                      ? {
                          maskImage: 'linear-gradient(to right, black 84%, transparent 100%)',
                          WebkitMaskImage:
                            'linear-gradient(to right, black 84%, transparent 100%)',
                        }
                      : undefined
                  }
                  className="mt-2 flex h-7 items-center gap-1.5 overflow-x-auto pr-6 no-scrollbar"
                >
                  {noteSuggestions.map((suggestion) => {
                    const displayLabel =
                      suggestion.length > 18
                        ? `${suggestion.slice(0, 17).trimEnd()}…`
                        : suggestion;
                    return (
                      <button
                        key={suggestion}
                        type="button"
                        title={suggestion}
                        onClick={() => {
                          setNotes(suggestion);
                          notesRef.current?.focus();
                        }}
                        className="shrink-0 whitespace-nowrap rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[12px] text-[var(--text-secondary)] hig-transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] active:scale-[0.97]"
                      >
                        {displayLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 border-t border-[var(--border-hairline)] pt-4">
              {entry ? (
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  className="inline-flex h-11 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--danger)]/25 bg-[var(--danger)]/10 px-3 text-[14px] font-medium text-[var(--danger)] hover:bg-[var(--danger)]/15 hig-transition active:scale-[0.985]"
                >
                  <Trash2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  Delete
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleAttemptClose}
                  className="inline-flex h-11 w-full items-center justify-center whitespace-nowrap rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-[14px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] hig-transition active:scale-[0.985]"
                >
                  Cancel
                </button>
              )}

              <button
                type="submit"
                className="inline-flex h-11 w-full items-center justify-center whitespace-nowrap rounded-[10px] bg-[var(--accent)] px-3 text-[14px] font-medium text-white hover:bg-[var(--accent-hover)] hig-transition active:scale-[0.985]"
              >
                {entry ? 'Save' : 'Add Entry'}
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Unsaved changes confirmation popup */}
      {showUnsavedPrompt && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="unsaved-title"
          aria-describedby="unsaved-desc"
        >
          <div
            className="hig-animate-fade fixed inset-0 bg-black/30 backdrop-blur-[2px]"
            onClick={() => setShowUnsavedPrompt(false)}
            aria-hidden="true"
          />
          <div className="hig-animate-scale elevated-popover relative z-10 w-full max-w-sm rounded-2xl p-6">
            <div className="flex items-start justify-between gap-2">
              <h3
                id="unsaved-title"
                className="text-[17px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]"
              >
                Unsaved changes
              </h3>
              <button
                type="button"
                onClick={() => setShowUnsavedPrompt(false)}
                aria-label="Keep editing"
                className="-mt-1 -mr-1 flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              >
                <X className="h-[18px] w-[18px]" strokeWidth={1.75} />
              </button>
            </div>
            <p
              id="unsaved-desc"
              className="mt-2 text-[14px] leading-relaxed text-[var(--text-secondary)]"
            >
              Do you want to save your changes before closing?
            </p>

            <div className="mt-6 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowUnsavedPrompt(false);
                  onClose();
                }}
                className="inline-flex h-11 w-full items-center justify-center whitespace-nowrap rounded-[10px] border border-[var(--danger)]/25 bg-[var(--danger)]/10 px-3 text-[14px] font-medium text-[var(--danger)] hover:bg-[var(--danger)]/15 hig-transition active:scale-[0.985]"
              >
                Discard
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await saveEntry();
                  if (!ok) setShowUnsavedPrompt(false);
                }}
                className="inline-flex h-11 w-full items-center justify-center whitespace-nowrap rounded-[10px] bg-[var(--accent)] px-3 text-[14px] font-medium text-white hover:bg-[var(--accent-hover)] hig-transition active:scale-[0.985]"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
