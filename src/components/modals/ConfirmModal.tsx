import { useEffect } from 'react';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  isOpen,
  title,
  description,
  confirmLabel = 'Confirm',
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-desc"
    >
      <div
        className="hig-animate-fade fixed inset-0 bg-black/25 backdrop-blur-[3px]"
        onClick={onCancel}
        aria-hidden="true"
      />
      <div className="hig-animate-scale elevated-popover relative z-10 w-full max-w-sm rounded-2xl p-6">
        <h2
          id="confirm-title"
          className="text-[17px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]"
        >
          {title}
        </h2>
        <p
          id="confirm-desc"
          className="mt-2 text-[14px] leading-relaxed text-[var(--text-secondary)]"
        >
          {description}
        </p>

        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[40px] rounded-[10px] border border-[var(--border-hairline)] px-4 py-2 text-[14px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] hig-transition active:scale-[0.985]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`min-h-[40px] rounded-[10px] px-5 py-2 text-[14px] font-medium text-white hig-transition active:scale-[0.985] ${
              destructive
                ? 'bg-[var(--danger)] hover:opacity-90'
                : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
