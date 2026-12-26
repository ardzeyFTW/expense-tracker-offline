import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import {
  DEFAULT_SETTINGS,
  TRACKER_COLOR_PALETTE,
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
  settings: 'expense-tracker:settings',
  initialized: 'expense-tracker:initialized',
  migratedV2: 'expense-tracker:migrated-v2',
};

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
  const [settings, setSettings] = useState<UserSettings>(initialLocal.settings);

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const foldersRef = useRef(folders);
  const trackersRef = useRef(trackers);
  const entriesRef = useRef(entries);
  const settingsRef = useRef(settings);

  foldersRef.current = folders;
  trackersRef.current = trackers;
  entriesRef.current = entries;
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
      const folder: Folder = {
        id: generateId(),
        name: input.name.trim(),
        color: input.color,
        sortOrder: foldersRef.current.length,
        createdAt: now,
      };
      const next = [...foldersRef.current, folder];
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
        showToast(`Folder "${removedFolder.name}" removed. Trackers kept at top level.`);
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
      const tracker: Tracker = {
        id: generateId(),
        name: input.name.trim(),
        folderId: input.folderId,
        type: input.type,
        color: input.color,
        sortOrder: siblings.length,
        createdAt: now,
      };
      const next = [...trackersRef.current, tracker];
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

  const deleteTracker = useCallback(
    async (id: string) => {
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
        showToast(`Deleted "${removed.name}"`);
      }
    },
    [showToast]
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
      return entry;
    },
    []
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
        },
      });
    },
    [showToast]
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
