import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  DEFAULT_TAGS,
  TRACKER_COLOR_PALETTE,
  type Tracker,
  type TrackerType,
} from '../../types';
import { SelectDropdown } from '../ui/SelectDropdown';

interface CreateTrackerModalProps {
  isOpen: boolean;
  editingTracker: Tracker | null;
  defaultFolderId?: string | null;
  onClose: () => void;
  onSaved?: (tracker: Tracker) => void;
}

function normalizeTag(raw: string): string {
  const lower = raw.trim().toLowerCase();
  if (lower === 'expense') return 'Expense';
  if (lower === 'income') return 'Income';
  if (lower === 'salary') return 'Salary';
  return raw.trim();
}

export function CreateTrackerModal({
  isOpen,
  editingTracker,
  defaultFolderId = null,
  onClose,
  onSaved,
}: CreateTrackerModalProps) {
  const { folders, settings, addFolder, addTracker, updateTracker, updateSettings } = useApp();
  const [name, setName] = useState('');
  const [invalidName, setInvalidName] = useState(false);
  const [shakeTick, setShakeTick] = useState(0);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const invalidTimerRef = useRef<number | null>(null);

  const triggerNameError = () => {
    setInvalidName(true);
    setShakeTick((t) => t + 1);
    nameInputRef.current?.focus();
    if (invalidTimerRef.current) window.clearTimeout(invalidTimerRef.current);
    invalidTimerRef.current = window.setTimeout(() => {
      setInvalidName(false);
      invalidTimerRef.current = null;
    }, 950);
  };
  const [folderId, setFolderId] = useState<string>('none');
  const [type, setType] = useState<TrackerType>('Expense');
  const [color, setColor] = useState(TRACKER_COLOR_PALETTE[0]);

  // Inline create folder state
  const [addingFolder, setAddingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  // Inline tag manager state
  const [managingTags, setManagingTags] = useState(false);
  const [newTagInput, setNewTagInput] = useState('');
  const [editingTagIdx, setEditingTagIdx] = useState<number | null>(null);
  const [editingTagText, setEditingTagText] = useState('');

  const availableTags = useMemo(() => {
    const base = settings.customTags?.length ? settings.customTags : DEFAULT_TAGS;
    const list = [...base];
    if (type && !list.some((t) => t.toLowerCase() === type.toLowerCase())) {
      list.push(type);
    }
    return list;
  }, [settings.customTags, type]);

  useEffect(() => {
    if (!isOpen) return;
    if (editingTracker) {
      setName(editingTracker.name);
      setFolderId(editingTracker.folderId ?? 'none');
      setType(normalizeTag(editingTracker.type || 'Expense'));
      setColor(editingTracker.color);
    } else {
      const firstTag = settings.customTags?.[0] || 'Expense';
      setName('');
      setFolderId(defaultFolderId ?? 'none');
      setType(firstTag);
      setColor(TRACKER_COLOR_PALETTE[Math.floor(Math.random() * 5)]);
    }
    setAddingFolder(false);
    setNewFolderName('');
    setManagingTags(false);
    setNewTagInput('');
    setEditingTagIdx(null);
    setEditingTagText('');
  }, [defaultFolderId, editingTracker, isOpen, settings.customTags]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCreateInlineFolder = async () => {
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    const created = await addFolder({
      name: trimmed,
      color: TRACKER_COLOR_PALETTE[folders.length % TRACKER_COLOR_PALETTE.length],
    });
    setFolderId(created.id);
    setNewFolderName('');
    setAddingFolder(false);
  };

  const handleAddTag = async () => {
    const trimmed = newTagInput.trim();
    if (!trimmed) return;
    const current = settings.customTags?.length ? settings.customTags : DEFAULT_TAGS;
    const existing = current.find((t) => t.toLowerCase() === trimmed.toLowerCase());
    if (existing) {
      setType(existing);
      setNewTagInput('');
      return;
    }
    const next = [...current, trimmed];
    await updateSettings({ customTags: next });
    setType(trimmed);
    setNewTagInput('');
  };

  const handleSaveEditedTag = async (idx: number) => {
    const trimmed = editingTagText.trim();
    if (!trimmed) {
      setEditingTagIdx(null);
      return;
    }
    const current = [...(settings.customTags?.length ? settings.customTags : DEFAULT_TAGS)];
    const oldTag = current[idx];
    if (!oldTag) {
      setEditingTagIdx(null);
      return;
    }
    current[idx] = trimmed;
    await updateSettings({ customTags: current });
    if (type.toLowerCase() === oldTag.toLowerCase()) {
      setType(trimmed);
    }
    setEditingTagIdx(null);
    setEditingTagText('');
  };

  const handleDeleteTag = async (idx: number) => {
    const current = settings.customTags?.length ? settings.customTags : DEFAULT_TAGS;
    if (current.length <= 1) return;
    const target = current[idx];
    const next = current.filter((_, i) => i !== idx);
    await updateSettings({ customTags: next });
    if (type.toLowerCase() === target.toLowerCase()) {
      setType(next[0]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      triggerNameError();
      return;
    }
    const resolvedFolderId = folderId === 'none' ? null : folderId;
    if (editingTracker) {
      await updateTracker(editingTracker.id, {
        name: trimmed,
        folderId: resolvedFolderId,
        type,
        color,
      });
      onSaved?.({ ...editingTracker, name: trimmed, folderId: resolvedFolderId, type, color });
    } else {
      const created = await addTracker({
        name: trimmed,
        folderId: resolvedFolderId,
        type,
        color,
      });
      onSaved?.(created);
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
      <div className="hig-animate-scale elevated-popover relative z-10 max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl p-6">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-[18px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
            {editingTracker ? 'Edit Tracker' : 'New Tracker'}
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

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {/* Tracker Name (no example clutter) */}
          <div>
            <label
              htmlFor="tracker-name"
              className="mb-1.5 block text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Tracker name
            </label>
            <input
              key={invalidName ? `tn-${shakeTick}` : 'tn'}
              ref={nameInputRef}
              id="tracker-name"
              type="text"
              maxLength={120}
              placeholder="Tracker name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={`hig-input h-10 w-full px-3.5 text-[14px] transition-[border-color,background-color,box-shadow] duration-500 ease-out ${
                invalidName
                  ? 'hig-shake !border-[var(--danger)] !bg-[var(--danger)]/10 !shadow-[0_0_0_3px_rgba(255,59,48,0.2)]'
                  : ''
              }`}
              autoFocus
            />
          </div>

          {/* Folder + Inline Create Folder */}
          <div>
            <span className="mb-1.5 block text-[13px] font-medium text-[var(--text-secondary)]">
              Folder (optional)
            </span>
            <div className="flex items-center gap-2">
              <SelectDropdown
                ariaLabel="Folder"
                value={folderId}
                options={[
                  { value: 'none', label: 'No folder' },
                  ...folders.map((f) => ({ value: f.id, label: f.name })),
                ]}
                onChange={setFolderId}
                fullWidth
                className="flex-1 min-w-0"
                buttonClassName="text-[14px] py-2"
              />
              <button
                type="button"
                onClick={() => setAddingFolder((v) => !v)}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] hig-transition"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                New
              </button>
            </div>

            {addingFolder && (
              <div className="mt-2 flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-2">
                <input
                  type="text"
                  maxLength={120}
                  placeholder="New folder name"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleCreateInlineFolder();
                    }
                  }}
                  className="hig-input h-9 flex-1 min-w-0 px-3 text-[13px]"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => void handleCreateInlineFolder()}
                  className="h-9 shrink-0 rounded-[9px] bg-[var(--accent)] px-3 text-[12px] font-medium text-white hover:bg-[var(--accent-hover)] hig-transition"
                >
                  Create
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddingFolder(false);
                    setNewFolderName('');
                  }}
                  aria-label="Cancel new folder"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>
            )}
          </div>

          {/* Type Tag Dropdown + Manage Tags */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[13px] font-medium text-[var(--text-secondary)]">
                Type tag
              </span>
              <button
                type="button"
                onClick={() => {
                  setManagingTags((v) => !v);
                  setEditingTagIdx(null);
                }}
                className="text-[12px] font-medium text-[var(--accent)] hover:underline"
              >
                {managingTags ? 'Done' : 'Edit tags'}
              </button>
            </div>

            <SelectDropdown
              ariaLabel="Type tag"
              value={type}
              options={availableTags.map((t) => ({ value: t, label: t }))}
              onChange={setType}
              fullWidth
              buttonClassName="text-[14px] py-2"
            />

            {managingTags && (
              <div className="mt-2 space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-2.5">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={40}
                    placeholder="Add new tag"
                    value={newTagInput}
                    onChange={(e) => setNewTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleAddTag();
                      }
                    }}
                    className="hig-input h-9 flex-1 min-w-0 px-3 text-[13px]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddTag()}
                    className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[9px] bg-[var(--accent)] px-3 text-[12px] font-medium text-white hover:bg-[var(--accent-hover)] hig-transition"
                  >
                    <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                    Add
                  </button>
                </div>

                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {(settings.customTags?.length ? settings.customTags : DEFAULT_TAGS).map(
                    (tag, idx, arr) => (
                      <div
                        key={`${tag}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-surface)] px-2.5 py-1.5 border border-[var(--border-hairline)]"
                      >
                        {editingTagIdx === idx ? (
                          <>
                            <input
                              type="text"
                              maxLength={40}
                              value={editingTagText}
                              onChange={(e) => setEditingTagText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void handleSaveEditedTag(idx);
                                }
                              }}
                              className="hig-input h-7 flex-1 min-w-0 px-2 text-[13px]"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => void handleSaveEditedTag(idx)}
                              aria-label="Save tag"
                              className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--accent)] hover:bg-[var(--bg-hover)]"
                            >
                              <Check className="h-3.5 w-3.5" strokeWidth={2.25} />
                            </button>
                          </>
                        ) : (
                          <>
                            <span className="truncate text-[13px] text-[var(--text-primary)]">
                              {tag}
                            </span>
                            <div className="flex shrink-0 items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingTagIdx(idx);
                                  setEditingTagText(tag);
                                }}
                                aria-label={`Edit ${tag}`}
                                className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-tertiary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                              >
                                <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                              </button>
                              <button
                                type="button"
                                disabled={arr.length <= 1}
                                onClick={() => void handleDeleteTag(idx)}
                                aria-label={`Delete ${tag}`}
                                className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-tertiary)] hover:bg-[var(--bg-hover)] hover:text-[var(--danger)] disabled:opacity-30"
                              >
                                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    )
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Color marker */}
          <div>
            <span className="mb-2 block text-[13px] font-medium text-[var(--text-secondary)]">
              Color marker
            </span>
            <div className="flex flex-wrap gap-2.5">
              {TRACKER_COLOR_PALETTE.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  aria-label={`Select color ${swatch}`}
                  onClick={() => setColor(swatch)}
                  className={`h-7 w-7 rounded-full hig-transition ${
                    color === swatch
                      ? 'ring-2 ring-offset-2 ring-[var(--accent)] ring-offset-[var(--bg-elevated)] scale-110'
                      : ''
                  }`}
                  style={{ backgroundColor: swatch }}
                />
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="h-11 w-full rounded-[10px] border border-[var(--border-hairline)] px-4 text-[14px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] hig-transition active:scale-[0.985]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-11 w-full rounded-[10px] bg-[var(--accent)] px-5 text-[14px] font-medium text-white hover:bg-[var(--accent-hover)] hig-transition active:scale-[0.985]"
            >
              {editingTracker ? 'Save' : 'Create'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
