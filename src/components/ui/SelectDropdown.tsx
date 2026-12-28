import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Plus } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectDropdownProps {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  ariaLabel: string;
  className?: string;
  buttonClassName?: string;
  fullWidth?: boolean;
  matchTriggerWidth?: boolean;
  footerAction?: {
    label: string;
    onClick: () => void;
  };
}

export function SelectDropdown({
  value,
  options,
  onChange,
  ariaLabel,
  className = '',
  buttonClassName = '',
  fullWidth = false,
  matchTriggerWidth = false,
  footerAction,
}: SelectDropdownProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; minWidth: number }>({
    top: 0,
    left: 0,
    minWidth: 180,
  });

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onResize = () => setOpen(false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  const selectedLabel = options.find((o) => o.value === value)?.label ?? value;

  const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (open) {
      setOpen(false);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const minWidth = matchTriggerWidth ? rect.width : Math.max(rect.width, 180);
    const estimatedHeight = Math.min(
      options.length * 40 + 16 + (footerAction ? 44 : 0),
      268
    );
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - minWidth - 8));
    const fitsBelow = rect.bottom + estimatedHeight + 10 <= window.innerHeight;
    const top = fitsBelow
      ? rect.bottom + 6
      : Math.max(8, rect.top - estimatedHeight - 6);
    setCoords({ top, left, minWidth });
    setOpen(true);
  };

  return (
    <div className={`${fullWidth ? 'w-full' : 'inline-block'} ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={handleToggle}
        className={`hig-input inline-flex min-h-[40px] items-center justify-between gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium active:scale-[0.985] ${
          fullWidth ? 'w-full' : ''
        } ${buttonClassName}`}
      >
        <span className="truncate">{selectedLabel}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
          strokeWidth={1.75}
        />
      </button>

      {open &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-[100]"
              onClick={() => setOpen(false)}
              aria-hidden="true"
            />
            <div
              role="listbox"
              aria-label={ariaLabel}
              style={
                matchTriggerWidth
                  ? { top: coords.top, left: coords.left, width: coords.minWidth }
                  : { top: coords.top, left: coords.left, minWidth: coords.minWidth }
              }
              className="hig-animate-scale elevated-popover fixed z-[101] max-h-64 overflow-y-auto rounded-xl p-1.5"
            >
              {options.map((opt) => {
                const selected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`flex min-h-[38px] w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-[14px] hig-transition hover:bg-[var(--bg-hover)] ${
                      selected
                        ? 'bg-[var(--accent-soft)]/60 font-medium text-[var(--accent)]'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {selected && (
                      <Check className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={2.25} />
                    )}
                  </button>
                );
              })}
              {footerAction && (
                <div className="mt-1 border-t border-[var(--border-hairline)] pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      footerAction.onClick();
                    }}
                    className="flex min-h-[38px] w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[14px] font-medium text-[var(--accent)] hig-transition hover:bg-[var(--bg-hover)]"
                  >
                    <Plus className="h-4 w-4 shrink-0" strokeWidth={2} />
                    <span className="truncate">{footerAction.label}</span>
                  </button>
                </div>
              )}
            </div>
          </>,
          document.body
        )}
    </div>
  );
}
