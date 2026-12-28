import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import {
  DEFAULT_SETTINGS,
  TRACKER_COLOR_PALETTE,
  type DeletedTrackerRecord,
  type ExpenseEntry,
  type Folder,
  type Tracker,
  type UserSettings,
} from '../types';
import { generateId, getCurrentTimeHHMM, getMonthKey } from '../lib/format';
import { createSeedData } from '../lib/seedData';
import type { SyncStatus } from '../lib/offlineSync';

const LS_KEYS = {
  folders: 'expense-tracker:folders',
  trackers: 'expense-tracker:trackers',
  entries: 'expense-tracker:entries',
  deletedTrackers: 'expense-tracker:deleted-trackers',
  settings: 'expense-tracker:settings',
  initialized: 'expense-tracker:initialized',
  migratedV2: 'expense-tracker:migrated-v2',
};

const TRASH_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

function pruneExpiredTrash(records: DeletedTrackerRecord[]): DeletedTrackerRecord[] {
  const now = Date.now();
  return records.filter((r) => r && r.tracker && r.expiresAt > now);
}

function readLS<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLS<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function normalizeDateFormat(val: unknown): UserSettings['dateFormat'] {
  if (
    val === 'MMM D, YYYY' ||
    val === 'MM/DD/YY' ||
    val === 'DD/MM/YY' ||
    val === 'YYYY-MM-DD'
  ) {
    return val;
  }
  return 'MMM D, YYYY';
}

function loadInitialLocalState() {
  const initialized = localStorage.getItem(LS_KEYS.initialized) === 'true';
  if (!initialized) {
    const seed = createSeedData();
    writeLS(LS_KEYS.folders, seed.folders);
    writeLS(LS_KEYS.trackers, seed.trackers);
    writeLS(LS_KEYS.entries, seed.entries);
    writeLS(LS_KEYS.settings, DEFAULT_SETTINGS);
    localStorage.setItem(LS_KEYS.initialized, 'true');
    localStorage.setItem(LS_KEYS.migratedV2, 'true');
    return { ...seed, settings: DEFAULT_SETTINGS };
  }
  const savedSettings = readLS<Partial<UserSettings>>(LS_KEYS.settings, {});
  const migratedV2 = localStorage.getItem(LS_KEYS.migratedV2) === 'true';
  const mergedSettings: UserSettings = {
    ...DEFAULT_SETTINGS,
    ...savedSettings,
    calculatorSide: savedSettings.calculatorSide === 'right' ? 'right' : 'left',
    dateFormat: normalizeDateFormat(savedSettings.dateFormat),
    customTags:
      Array.isArray(savedSettings.customTags) && savedSettings.customTags.length > 0
        ? savedSettings.customTags
        : DEFAULT_SETTINGS.customTags,
    dashboardWidgets: {
      ...DEFAULT_SETTINGS.dashboardWidgets,
      ...(savedSettings.dashboardWidgets ?? {}),
    },
  };
  if (!migratedV2) {
    mergedSettings.calendarStyle = 'heatmap';
    mergedSettings.showTime = false;
    writeLS(LS_KEYS.settings, mergedSettings);
    localStorage.setItem(LS_KEYS.migratedV2, 'true');
  }
  return {
    folders: readLS<Folder[]>(LS_KEYS.folders, []),
    trackers: readLS<Tracker[]>(LS_KEYS.trackers, []),
    entries: readLS<ExpenseEntry[]>(LS_KEYS.entries, []),
    settings: mergedSettings,
  };
}

export interface LocalUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

export interface ToastMessage {
  id: string;
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
}

interface AppContextValue {
  user: LocalUser | null;
  authLoading: boolean;
  authError: string | null;
  clearAuthError: () => void;
  isCloudMode: boolean;
  isFirebaseConfigured: boolean;
  isOnline: boolean;
  syncStatus: SyncStatus;
  pendingCount: number;
  lastSyncedAt: number | null;
  folders: Folder[];
  trackers: Tracker[];
  entries: ExpenseEntry[];
  recentlyAddedEntryIds: Set<string>;
  deletedTrackers: DeletedTrackerRecord[];
  settings: UserSettings;
  toast: ToastMessage | null;
  showToast: (message: string, options?: { undoLabel?: string; onUndo?: () => void }) => void;
  dismissToast: () => void;
  syncNow: () => Promise<void>;
  signInWithGoogle: () => Promise<boolean>;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  signUpWithEmail: (email: string, password: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  exportBackupJson: () => string;
  importBackupJson: (
    raw: string
  ) => Promise<{ folders: number; trackers: number; entries: number }>;
  addFolder: (input: { name: string; color: string }) => Promise<Folder>;
  updateFolder: (id: string, patch: Partial<Pick<Folder, 'name' | 'color' | 'sortOrder'>>) => Promise<void>;
  deleteFolder: (id: string) => Promise<void>;
  addTracker: (input: {
    name: string;
    folderId: string | null;
    type: Tracker['type'];
    color: string;
  }) => Promise<Tracker>;
  updateTracker: (
    id: string,
    patch: Partial<Pick<Tracker, 'name' | 'folderId' | 'type' | 'color' | 'sortOrder'>>
  ) => Promise<void>;
  deleteTracker: (id: string) => Promise<void>;
  restoreDeletedTracker: (trackerId: string) => Promise<void>;
  permanentlyDeleteTracker: (trackerId: string) => void;
  emptyDeletedTrackers: () => void;
  addEntry: (input: {
    trackerId: string;
    date: string;
    time: string;
    amount: number;
    notes: string;
  }) => Promise<ExpenseEntry>;
  updateEntry: (
    id: string,
    patch: Partial<Pick<ExpenseEntry, 'trackerId' | 'date' | 'time' | 'amount' | 'notes'>>
  ) => Promise<void>;
  deleteEntry: (id: string) => Promise<void>;
  duplicateEntry: (id: string) => Promise<ExpenseEntry | null>;
  moveEntry: (id: string, targetTrackerId: string) => Promise<void>;
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  updateWidgets: (patch: Partial<UserSettings['dashboardWidgets']>) => Promise<void>;
  resetDemoData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const initialLocal = useMemo(() => loadInitialLocalState(), []);

  const [folders, setFolders] = useState<Folder[]>(initialLocal.folders);
  const [trackers, setTrackers] = useState<Tracker[]>(initialLocal.trackers);
  const [entries, setEntries] = useState<ExpenseEntry[]>(initialLocal.entries);
  const [recentlyAddedEntryIds, setRecentlyAddedEntryIds] = useState<Set<string>>(() => new Set());
  const markEntryRecentlyAdded = useCallback((id: string) => {
    setRecentlyAddedEntryIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
    window.setTimeout(() => {
      setRecentlyAddedEntryIds((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }, 1400);
  }, []);
  const [deletedTrackers, setDeletedTrackers] = useState<DeletedTrackerRecord[]>(() => {
    const raw = readLS<DeletedTrackerRecord[]>(LS_KEYS.deletedTrackers, []);
    const pruned = pruneExpiredTrash(raw);
    if (pruned.length !== raw.length) {
      writeLS(LS_KEYS.deletedTrackers, pruned);
    }
    return pruned;
  });
  const [settings, setSettings] = useState<UserSettings>(initialLocal.settings);

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const foldersRef = useRef(folders);
  const trackersRef = useRef(trackers);
  const entriesRef = useRef(entries);
  const deletedTrackersRef = useRef(deletedTrackers);
  const settingsRef = useRef(settings);

  foldersRef.current = folders;
  trackersRef.current = trackers;
  entriesRef.current = entries;
  deletedTrackersRef.current = deletedTrackers;
  settingsRef.current = settings;

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback(
    (message: string, options?: { undoLabel?: string; onUndo?: () => void }) => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      const id = generateId();
      setToast({
        id,
        message,
        undoLabel: options?.undoLabel,
        onUndo: options?.onUndo,
      });
      toastTimerRef.current = window.setTimeout(() => {
        setToast((current) => (current?.id === id ? null : current));
        toastTimerRef.current = null;
      }, 5000);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Sync theme class on <html> and native Android status bar
  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');

    const apply = () => {
      const useDark =
        settings.theme === 'dark' || (settings.theme === 'system' && mq.matches);
      root.classList.toggle('dark', useDark);

      if (Capacitor.isNativePlatform()) {
        StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});
        StatusBar.setStyle({ style: useDark ? Style.Dark : Style.Light }).catch(() => {});
        StatusBar.setBackgroundColor({ color: useDark ? '#000000' : '#F5F5F7' }).catch(() => {});
      }
    };

    apply();
    if (settings.theme === 'system') {
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
    return undefined;
  }, [settings.theme]);

  useEffect(() => {
    writeLS(LS_KEYS.folders, folders);
  }, [folders]);

  useEffect(() => {
    writeLS(LS_KEYS.trackers, trackers);
  }, [trackers]);

  useEffect(() => {
    writeLS(LS_KEYS.entries, entries);
  }, [entries]);

  useEffect(() => {
    writeLS(LS_KEYS.settings, settings);
  }, [settings]);

  const clearAuthError = useCallback(() => {}, []);
  const syncNow = useCallback(async () => {}, []);
  const signInWithGoogle = useCallback(async () => false, []);
  const signInWithEmail = useCallback(async () => false, []);
  const signUpWithEmail = useCallback(async () => false, []);
  const signOut = useCallback(async () => {}, []);

  const exportBackupJson = useCallback((): string => {
    return JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        folders: foldersRef.current,
        trackers: trackersRef.current,
        entries: entriesRef.current,
        settings: settingsRef.current,
      },
      null,
      2
    );
  }, []);

  const importBackupJson = useCallback(
    async (
      raw: string
    ): Promise<{ folders: number; trackers: number; entries: number }> => {
      const parsed = JSON.parse(raw) as {
        folders?: Array<{ id?: string; name: string; color?: string; sortOrder?: number; createdAt?: number }>;
        trackers?: Array<{
          id?: string;
          name: string;
          folderId?: string | null;
          folderName?: string | null;
          type?: Tracker['type'];
          color?: string;
          sortOrder?: number;
          createdAt?: number;
        }>;
        entries?: Array<{
          id?: string;
          trackerId?: string;
          trackerName?: string;
          date: string;
          time?: string;
          amount: number;
          notes?: string;
          createdAt?: number;
          updatedAt?: number;
        }>;
      };

      const now = Date.now();
      const nextFolders = [...foldersRef.current];
      const nextTrackers = [...trackersRef.current];
      const nextEntries = [...entriesRef.current];

      const folderById = new Map(nextFolders.map((f) => [f.id, f]));
      const folderByName = new Map(nextFolders.map((f) => [f.name.toLowerCase(), f]));
      const trackerById = new Map(nextTrackers.map((t) => [t.id, t]));
      const trackerByName = new Map(nextTrackers.map((t) => [t.name.toLowerCase(), t]));
      const entryIds = new Set(nextEntries.map((e) => e.id));

      let addedFolders = 0;
      let addedTrackers = 0;
      let addedEntries = 0;

      for (const f of parsed.folders ?? []) {
        if (!f?.name?.trim()) continue;
        const existing =
          (f.id && folderById.get(f.id)) || folderByName.get(f.name.trim().toLowerCase());
        if (existing) continue;
        const folder: Folder = {
          id: f.id || generateId(),
          name: f.name.trim(),
          color: f.color || TRACKER_COLOR_PALETTE[2],
          sortOrder: f.sortOrder ?? nextFolders.length,
          createdAt: f.createdAt || now,
        };
        nextFolders.push(folder);
        folderById.set(folder.id, folder);
        folderByName.set(folder.name.toLowerCase(), folder);
        addedFolders++;
      }

      for (const t of parsed.trackers ?? []) {
        if (!t?.name?.trim()) continue;
        const existing =
          (t.id && trackerById.get(t.id)) || trackerByName.get(t.name.trim().toLowerCase());
        if (existing) continue;
        let resolvedFolderId: string | null = t.folderId ?? null;
        if (!resolvedFolderId && t.folderName) {
          resolvedFolderId = folderByName.get(t.folderName.trim().toLowerCase())?.id ?? null;
        }
        const tracker: Tracker = {
          id: t.id || generateId(),
          name: t.name.trim(),
          folderId: resolvedFolderId,
          type: t.type && t.type.trim() ? t.type.trim() : 'Expense',
          color: t.color || TRACKER_COLOR_PALETTE[addedTrackers % TRACKER_COLOR_PALETTE.length],
          sortOrder: t.sortOrder ?? nextTrackers.length,
          createdAt: t.createdAt || now,
        };
        nextTrackers.push(tracker);
        trackerById.set(tracker.id, tracker);
        trackerByName.set(tracker.name.toLowerCase(), tracker);
        addedTrackers++;
      }

      for (const e of parsed.entries ?? []) {
        if (!e?.date || !(Number(e.amount) > 0)) continue;
        if (e.id && entryIds.has(e.id)) continue;

        let targetTracker =
          (e.trackerId && trackerById.get(e.trackerId)) ||
          (e.trackerName && trackerByName.get(e.trackerName.trim().toLowerCase())) ||
          null;

        if (!targetTracker && e.trackerName?.trim()) {
          targetTracker = {
            id: generateId(),
            name: e.trackerName.trim(),
            folderId: null,
            type: 'Expense',
            color: TRACKER_COLOR_PALETTE[nextTrackers.length % TRACKER_COLOR_PALETTE.length],
            sortOrder: nextTrackers.length,
            createdAt: now,
          };
          nextTrackers.push(targetTracker);
          trackerById.set(targetTracker.id, targetTracker);
          trackerByName.set(targetTracker.name.toLowerCase(), targetTracker);
          addedTrackers++;
        }

        if (!targetTracker) continue;

        const entry: ExpenseEntry = {
          id: e.id || generateId(),
          trackerId: targetTracker.id,
          date: e.date,
          time: e.time || getCurrentTimeHHMM(),
          month: getMonthKey(e.date),
          amount: Math.round((Number(e.amount) + Number.EPSILON) * 100) / 100,
          notes: (e.notes ?? '').trim(),
          createdAt: e.createdAt || now + addedEntries,
          updatedAt: e.updatedAt || now + addedEntries,
        };
        nextEntries.push(entry);
        entryIds.add(entry.id);
        addedEntries++;
      }

      foldersRef.current = nextFolders;
      trackersRef.current = nextTrackers;
      entriesRef.current = nextEntries;
      writeLS(LS_KEYS.folders, nextFolders);
      writeLS(LS_KEYS.trackers, nextTrackers);
      writeLS(LS_KEYS.entries, nextEntries);
      setFolders(nextFolders);
      setTrackers(nextTrackers);
      setEntries(nextEntries);

      showToast(
        `Imported ${addedEntries} ${addedEntries === 1 ? 'entry' : 'entries'}${
          addedTrackers > 0 ? ` and ${addedTrackers} new tracker(s)` : ''
        }.`
      );
      return { folders: addedFolders, trackers: addedTrackers, entries: addedEntries };
    },
    [showToast]
  );

  const addFolder = useCallback(
    async (input: { name: string; color: string }): Promise<Folder> => {
      const now = Date.now();
      const minSort = foldersRef.current.reduce((m, f) => Math.min(m, f.sortOrder), 0);
      const folder: Folder = {
        id: generateId(),
        name: input.name.trim(),
        color: input.color,
        sortOrder: foldersRef.current.length === 0 ? 0 : minSort - 1,
        createdAt: now,
      };
      const next = [folder, ...foldersRef.current];
      foldersRef.current = next;
      writeLS(LS_KEYS.folders, next);
      setFolders(next);
      return folder;
    },
    []
  );

  const updateFolder = useCallback(
    async (id: string, patch: Partial<Pick<Folder, 'name' | 'color' | 'sortOrder'>>) => {
      const next = foldersRef.current.map((f) => (f.id === id ? { ...f, ...patch } : f));
      foldersRef.current = next;
      writeLS(LS_KEYS.folders, next);
      setFolders(next);
    },
    []
  );

  const deleteFolder = useCallback(
    async (id: string) => {
      const affected = trackersRef.current.filter((t) => t.folderId === id);
      const removedFolder = foldersRef.current.find((f) => f.id === id);
      const nextTrackers = trackersRef.current.map((t) =>
        t.folderId === id ? { ...t, folderId: null } : t
      );
      const nextFolders = foldersRef.current.filter((f) => f.id !== id);
      trackersRef.current = nextTrackers;
      foldersRef.current = nextFolders;
      writeLS(LS_KEYS.trackers, nextTrackers);
      writeLS(LS_KEYS.folders, nextFolders);
      setTrackers(nextTrackers);
      setFolders(nextFolders);

      if (removedFolder) {
        const affectedIds = new Set(affected.map((t) => t.id));
        showToast(`Folder "${removedFolder.name}" removed.`, {
          undoLabel: 'Undo',
          onUndo: () => {
            const restoredFolder: Folder = { ...removedFolder };
            const nextF = foldersRef.current.some((f) => f.id === restoredFolder.id)
              ? foldersRef.current
              : [...foldersRef.current, restoredFolder];
            const nextT = trackersRef.current.map((t) =>
              affectedIds.has(t.id) ? { ...t, folderId: restoredFolder.id } : t,
            );
            foldersRef.current = nextF;
            trackersRef.current = nextT;
            writeLS(LS_KEYS.folders, nextF);
            writeLS(LS_KEYS.trackers, nextT);
            setFolders(nextF);
            setTrackers(nextT);
          },
        });
      }
    },
    [showToast]
  );

  const addTracker = useCallback(
    async (input: {
      name: string;
      folderId: string | null;
      type: Tracker['type'];
      color: string;
    }): Promise<Tracker> => {
      const now = Date.now();
      const siblings = trackersRef.current.filter((t) => t.folderId === input.folderId);
      const minSort = siblings.reduce((m, t) => Math.min(m, t.sortOrder), 0);
      const tracker: Tracker = {
        id: generateId(),
        name: input.name.trim(),
        folderId: input.folderId,
        type: input.type,
        color: input.color,
        sortOrder: siblings.length === 0 ? 0 : minSort - 1,
        createdAt: now,
      };
      const next = [tracker, ...trackersRef.current];
      trackersRef.current = next;
      writeLS(LS_KEYS.trackers, next);
      setTrackers(next);
      return tracker;
    },
    []
  );

  const updateTracker = useCallback(
    async (
      id: string,
      patch: Partial<Pick<Tracker, 'name' | 'folderId' | 'type' | 'color' | 'sortOrder'>>
    ) => {
      const next = trackersRef.current.map((t) => (t.id === id ? { ...t, ...patch } : t));
      trackersRef.current = next;
      writeLS(LS_KEYS.trackers, next);
      setTrackers(next);
    },
    []
  );

  const restoreDeletedTracker = useCallback(
    async (trackerId: string) => {
      const currentTrash = pruneExpiredTrash(deletedTrackersRef.current);
      const record = currentTrash.find((r) => r.tracker.id === trackerId);
      if (!record) return;

      const now = Date.now();
      const folderExists =
        record.tracker.folderId &&
        foldersRef.current.some((f) => f.id === record.tracker.folderId);
      const restoredTracker: Tracker = {
        ...record.tracker,
        folderId: folderExists ? record.tracker.folderId : null,
      };
      const restoredEntries: ExpenseEntry[] = record.entries.map((e) => ({
        ...e,
        updatedAt: now,
      }));

      const nextTrackers = trackersRef.current.some((t) => t.id === restoredTracker.id)
        ? trackersRef.current
        : [...trackersRef.current, restoredTracker];
      const existingEntryIds = new Set(entriesRef.current.map((e) => e.id));
      const nextEntries = [
        ...entriesRef.current,
        ...restoredEntries.filter((e) => !existingEntryIds.has(e.id)),
      ];
      const nextTrash = currentTrash.filter((r) => r.tracker.id !== trackerId);

      trackersRef.current = nextTrackers;
      entriesRef.current = nextEntries;
      deletedTrackersRef.current = nextTrash;
      writeLS(LS_KEYS.trackers, nextTrackers);
      writeLS(LS_KEYS.entries, nextEntries);
      writeLS(LS_KEYS.deletedTrackers, nextTrash);
      setTrackers(nextTrackers);
      setEntries(nextEntries);
      setDeletedTrackers(nextTrash);

      showToast(`Restored "${restoredTracker.name}"`);
    },
    [showToast]
  );

  const permanentlyDeleteTracker = useCallback(
    (trackerId: string) => {
      const nextTrash = deletedTrackersRef.current.filter((r) => r.tracker.id !== trackerId);
      deletedTrackersRef.current = nextTrash;
      writeLS(LS_KEYS.deletedTrackers, nextTrash);
      setDeletedTrackers(nextTrash);
      showToast('Tracker permanently deleted');
    },
    [showToast]
  );

  const emptyDeletedTrackers = useCallback(() => {
    deletedTrackersRef.current = [];
    writeLS(LS_KEYS.deletedTrackers, []);
    setDeletedTrackers([]);
    showToast('Recently Deleted emptied');
  }, [showToast]);

  const deleteTracker = useCallback(
    async (id: string) => {
      const now = Date.now();
      const affectedEntries = entriesRef.current.filter((e) => e.trackerId === id);
      const removed = trackersRef.current.find((t) => t.id === id);
      const nextEntries = entriesRef.current.filter((e) => e.trackerId !== id);
      const nextTrackers = trackersRef.current.filter((t) => t.id !== id);
      entriesRef.current = nextEntries;
      trackersRef.current = nextTrackers;
      writeLS(LS_KEYS.entries, nextEntries);
      writeLS(LS_KEYS.trackers, nextTrackers);
      setEntries(nextEntries);
      setTrackers(nextTrackers);

      if (removed) {
        const trashRecord: DeletedTrackerRecord = {
          tracker: removed,
          entries: affectedEntries,
          deletedAt: now,
          expiresAt: now + TRASH_RETENTION_MS,
        };
        const nextTrash = [
          trashRecord,
          ...pruneExpiredTrash(deletedTrackersRef.current).filter(
            (r) => r.tracker.id !== removed.id,
          ),
        ];
        deletedTrackersRef.current = nextTrash;
        writeLS(LS_KEYS.deletedTrackers, nextTrash);
        setDeletedTrackers(nextTrash);
      }
      if (removed) {
        showToast(`Moved "${removed.name}" to Recently Deleted (30 days)`, {
          undoLabel: 'Undo',
          onUndo: () => {
            void restoreDeletedTracker(removed.id);
          },
        });
      }
    },
    [restoreDeletedTracker, showToast]
  );

  const addEntry = useCallback(
    async (input: {
      trackerId: string;
      date: string;
      time: string;
      amount: number;
      notes: string;
    }): Promise<ExpenseEntry> => {
      const now = Date.now();
      const entry: ExpenseEntry = {
        id: generateId(),
        trackerId: input.trackerId,
        date: input.date,
        time: input.time,
        month: getMonthKey(input.date),
        amount: Math.max(0.01, Number(input.amount)),
        notes: input.notes.trim(),
        createdAt: now,
        updatedAt: now,
      };
      const next = [...entriesRef.current, entry];
      entriesRef.current = next;
      writeLS(LS_KEYS.entries, next);
      setEntries(next);
      markEntryRecentlyAdded(entry.id);
      return entry;
    },
    [markEntryRecentlyAdded]
  );

  const updateEntry = useCallback(
    async (
      id: string,
      patch: Partial<Pick<ExpenseEntry, 'trackerId' | 'date' | 'time' | 'amount' | 'notes'>>
    ) => {
      const now = Date.now();
      const updates: Partial<ExpenseEntry> = {
        ...patch,
        updatedAt: now,
      };
      if (patch.date) {
        updates.month = getMonthKey(patch.date);
      }
      if (typeof patch.notes === 'string') {
        updates.notes = patch.notes.trim();
      }
      const next = entriesRef.current.map((e) => (e.id === id ? { ...e, ...updates } : e));
      entriesRef.current = next;
      writeLS(LS_KEYS.entries, next);
      setEntries(next);
    },
    []
  );

  const deleteEntry = useCallback(
    async (id: string) => {
      const target = entriesRef.current.find((e) => e.id === id);
      if (!target) return;

      const next = entriesRef.current.filter((e) => e.id !== id);
      entriesRef.current = next;
      writeLS(LS_KEYS.entries, next);
      setEntries(next);

      showToast('Entry deleted', {
        undoLabel: 'Undo',
        onUndo: () => {
          const restoreTs = Date.now();
          const restored: ExpenseEntry = { ...target, updatedAt: restoreTs };
          const restoredList = entriesRef.current.some((e) => e.id === restored.id)
            ? entriesRef.current
            : [...entriesRef.current, restored];
          entriesRef.current = restoredList;
          writeLS(LS_KEYS.entries, restoredList);
          setEntries(restoredList);
          markEntryRecentlyAdded(restored.id);
        },
      });
    },
    [markEntryRecentlyAdded, showToast]
  );

  const duplicateEntry = useCallback(
    async (id: string): Promise<ExpenseEntry | null> => {
      const source = entriesRef.current.find((e) => e.id === id);
      if (!source) return null;
      const created = await addEntry({
        trackerId: source.trackerId,
        date: source.date,
        time: source.time,
        amount: source.amount,
        notes: source.notes,
      });
      showToast('Entry duplicated');
      return created;
    },
    [addEntry, showToast]
  );

  const moveEntry = useCallback(
    async (id: string, targetTrackerId: string) => {
      const targetTracker = trackersRef.current.find((t) => t.id === targetTrackerId);
      await updateEntry(id, { trackerId: targetTrackerId });
      if (targetTracker) {
        showToast(`Moved to "${targetTracker.name}"`);
      }
    },
    [showToast, updateEntry]
  );

  const updateSettings = useCallback(async (patch: Partial<UserSettings>) => {
    const next: UserSettings = {
      ...settingsRef.current,
      ...patch,
      dashboardWidgets: {
        ...settingsRef.current.dashboardWidgets,
        ...(patch.dashboardWidgets ?? {}),
      },
    };
    settingsRef.current = next;
    writeLS(LS_KEYS.settings, next);
    setSettings(next);
  }, []);

  const updateWidgets = useCallback(
    async (patch: Partial<UserSettings['dashboardWidgets']>) => {
      await updateSettings({
        dashboardWidgets: {
          ...settingsRef.current.dashboardWidgets,
          ...patch,
        },
      });
    },
    [updateSettings]
  );

  const resetDemoData = useCallback(() => {
    const seed = createSeedData();
    foldersRef.current = seed.folders;
    trackersRef.current = seed.trackers;
    entriesRef.current = seed.entries;
    settingsRef.current = DEFAULT_SETTINGS;
    setFolders(seed.folders);
    setTrackers(seed.trackers);
    setEntries(seed.entries);
    setSettings(DEFAULT_SETTINGS);
    writeLS(LS_KEYS.folders, seed.folders);
    writeLS(LS_KEYS.trackers, seed.trackers);
    writeLS(LS_KEYS.entries, seed.entries);
    writeLS(LS_KEYS.settings, DEFAULT_SETTINGS);
    localStorage.setItem(LS_KEYS.initialized, 'true');
    showToast('Default data restored');
  }, [showToast]);

  const value = useMemo<AppContextValue>(
    () => ({
      user: null,
      authLoading: false,
      authError: null,
      clearAuthError,
      isCloudMode: false,
      isFirebaseConfigured: false,
      isOnline: false,
      syncStatus: 'saved_local',
      pendingCount: 0,
      lastSyncedAt: null,
      folders,
      trackers,
      entries,
      recentlyAddedEntryIds,
      deletedTrackers,
      settings,
      toast,
      showToast,
      dismissToast,
      syncNow,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      signOut,
      exportBackupJson,
      importBackupJson,
      addFolder,
      updateFolder,
      deleteFolder,
      addTracker,
      updateTracker,
      deleteTracker,
      restoreDeletedTracker,
      permanentlyDeleteTracker,
      emptyDeletedTrackers,
      addEntry,
      updateEntry,
      deleteEntry,
      duplicateEntry,
      moveEntry,
      updateSettings,
      updateWidgets,
      resetDemoData,
    }),
    [
      clearAuthError,
      folders,
      trackers,
      entries,
      recentlyAddedEntryIds,
      deletedTrackers,
      settings,
      toast,
      showToast,
      dismissToast,
      syncNow,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      signOut,
      exportBackupJson,
      importBackupJson,
      addFolder,
      updateFolder,
      deleteFolder,
      addTracker,
      updateTracker,
      deleteTracker,
      restoreDeletedTracker,
      permanentlyDeleteTracker,
      emptyDeletedTrackers,
      addEntry,
      updateEntry,
      deleteEntry,
      duplicateEntry,
      moveEntry,
      updateSettings,
      updateWidgets,
      resetDemoData,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
