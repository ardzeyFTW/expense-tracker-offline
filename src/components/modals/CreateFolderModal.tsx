import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { TRACKER_COLOR_PALETTE, type Folder } from '../../types';

interface CreateFolderModalProps {
  isOpen: boolean;
  editingFolder: Folder | null;
  onClose: () => void;
}

export function CreateFolderModal({
  isOpen,
  editingFolder,
  onClose,
}: CreateFolderModalProps) {
  const { addFolder, updateFolder } = useApp();
  const [name, setName] = useState('');
  const [color, setColor] = useState(TRACKER_COLOR_PALETTE[2]);

  useEffect(() => {
    if (!isOpen) return;
    if (editingFolder) {
      setName(editingFolder.name);
      setColor(editingFolder.color);
    } else {
      setName('');
      setColor(TRACKER_COLOR_PALETTE[2]);
    }
  }, [editingFolder, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    if (editingFolder) {
      await updateFolder(editingFolder.id, { name: trimmed, color });
    } else {
      await addFolder({ name: trimmed, color });
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div
        className="hig-animate-fade fixed inset-0 bg-black/25 backdrop-blur-[3px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="hig-animate-scale elevated-popover relative z-10 w-full max-w-md rounded-2xl p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-[18px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
            {editingFolder ? 'Rename Folder' : 'New Folder'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            <X className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="folder-name"
              className="mb-1.5 block text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Folder name
            </label>
            <input
              id="folder-name"
              type="text"
              maxLength={120}
              placeholder="e.g. Payroll & Staff, Household"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="hig-input w-full px-3.5 py-2.5 text-[14px]"
              autoFocus
              required
            />
          </div>

          <div>
            <span className="mb-2 block text-[13px] font-medium text-[var(--text-secondary)]">
              Folder color
            </span>
            <div className="flex flex-wrap gap-2.5">
              {TRACKER_COLOR_PALETTE.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  aria-label={`Select color ${swatch}`}
                  onClick={() => setColor(swatch)}
                  className={`h-7 w-7 rounded-full hig-transition ${
                    color === swatch ? 'ring-2 ring-offset-2 ring-[var(--accent)] ring-offset-[var(--bg-elevated)] scale-110' : ''
                  }`}
                  style={{ backgroundColor: swatch }}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-[10px] border border-[var(--border-hairline)] px-4 py-2 text-[14px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] hig-transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-[10px] bg-[var(--accent)] px-5 py-2 text-[14px] font-medium text-white hover:bg-[var(--accent-hover)] hig-transition active:scale-[0.985]"
            >
              {editingFolder ? 'Save' : 'Create'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
