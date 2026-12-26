export type SyncEntity = 'folders' | 'trackers' | 'entries' | 'settings';

export type SyncStatus =
  | 'saved_local'
  | 'offline_queued'
  | 'syncing'
  | 'synced'
  | 'sync_error';

export interface PendingOp {
  id: string;
  entity: SyncEntity;
  docId: string;
  action: 'upsert' | 'delete';
  timestamp: number;
}

export interface SyncMeta {
  pendingOps: PendingOp[];
  localTimestamps: Record<string, number>; // key: `${entity}:${docId}`
  lastSyncedAt: number | null;
}

const SYNC_META_KEY = 'expense-tracker:sync-meta';

const EMPTY_META: SyncMeta = {
  pendingOps: [],
  localTimestamps: {},
  lastSyncedAt: null,
};

export function loadSyncMeta(): SyncMeta {
  try {
    const raw = localStorage.getItem(SYNC_META_KEY);
    if (!raw) return { ...EMPTY_META, pendingOps: [], localTimestamps: {} };
    const parsed = JSON.parse(raw) as Partial<SyncMeta>;
    return {
      pendingOps: Array.isArray(parsed.pendingOps) ? parsed.pendingOps : [],
      localTimestamps:
        parsed.localTimestamps && typeof parsed.localTimestamps === 'object'
          ? parsed.localTimestamps
          : {},
      lastSyncedAt: typeof parsed.lastSyncedAt === 'number' ? parsed.lastSyncedAt : null,
    };
  } catch {
    return { ...EMPTY_META, pendingOps: [], localTimestamps: {} };
  }
}

export function saveSyncMeta(meta: SyncMeta): void {
  try {
    localStorage.setItem(SYNC_META_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota errors
  }
}

export function makeEntityKey(entity: SyncEntity, docId: string): string {
  return `${entity}:${docId}`;
}

/**
 * Enqueues a single local change for offline-first sync.
 * Collapses redundant ops for the same entity/docId so the queue stays minimal.
 */
export function enqueueOp(
  meta: SyncMeta,
  entity: SyncEntity,
  docId: string,
  action: 'upsert' | 'delete',
  timestamp: number = Date.now()
): SyncMeta {
  const key = makeEntityKey(entity, docId);
  const filtered = meta.pendingOps.filter(
    (op) => !(op.entity === entity && op.docId === docId)
  );
  const next: SyncMeta = {
    pendingOps: [
      ...filtered,
      {
        id: `${entity}-${docId}-${timestamp}`,
        entity,
        docId,
        action,
        timestamp,
      },
    ],
    localTimestamps: {
      ...meta.localTimestamps,
      [key]: timestamp,
    },
    lastSyncedAt: meta.lastSyncedAt,
  };
  saveSyncMeta(next);
  return next;
}

/**
 * Removes completed operations from the pending queue after a successful flush.
 */
export function removeCompletedOps(meta: SyncMeta, completedIds: Set<string>): SyncMeta {
  const next: SyncMeta = {
    pendingOps: meta.pendingOps.filter((op) => !completedIds.has(op.id)),
    localTimestamps: meta.localTimestamps,
    lastSyncedAt: Date.now(),
  };
  saveSyncMeta(next);
  return next;
}

/**
 * Last-Write-Wins (LWW) merge between local records and remote Firestore records.
 * - Preserves locally created/edited items still queued in pendingOps.
 * - Respects local offline deletes until flushed to Firestore.
 * - When both local and remote have an item, compares updatedAt / localTimestamp.
 */
export function mergeRecordsLWW<
  T extends { id: string; updatedAt?: number; createdAt?: number }
>(
  entity: SyncEntity,
  localItems: T[],
  remoteItems: T[],
  pendingOps: PendingOp[],
  localTimestamps: Record<string, number>
): T[] {
  const pendingForEntity = new Map<string, PendingOp>();
  for (const op of pendingOps) {
    if (op.entity === entity) pendingForEntity.set(op.docId, op);
  }

  const localMap = new Map(localItems.map((item) => [item.id, item]));
  const remoteMap = new Map(remoteItems.map((item) => [item.id, item]));
  const allIds = new Set<string>([...localMap.keys(), ...remoteMap.keys()]);

  const merged: T[] = [];

  for (const id of allIds) {
    const localItem = localMap.get(id);
    const remoteItem = remoteMap.get(id);
    const op = pendingForEntity.get(id);

    // Local offline delete wins until it finishes syncing
    if (op?.action === 'delete') {
      continue;
    }

    // Only exists remotely
    if (!localItem && remoteItem) {
      merged.push(remoteItem);
      continue;
    }

    // Only exists locally (keep if pending upsert)
    if (localItem && !remoteItem) {
      if (op?.action === 'upsert') {
        merged.push(localItem);
      }
      continue;
    }

    // Exists in both: compare timestamps (Last-Write-Wins)
    if (localItem && remoteItem) {
      const localTs = Math.max(
        localTimestamps[makeEntityKey(entity, id)] ?? 0,
        localItem.updatedAt ?? localItem.createdAt ?? 0
      );
      const remoteTs = remoteItem.updatedAt ?? remoteItem.createdAt ?? 0;

      if (op?.action === 'upsert' && localTs >= remoteTs) {
        merged.push(localItem);
      } else if (remoteTs >= localTs) {
        merged.push(remoteItem);
      } else {
        merged.push(localItem);
      }
    }
  }

  return merged;
}

export function formatLastSynced(ts: number | null): string {
  if (!ts) return 'Not synced yet';
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 15) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const dt = new Date(ts);
  return dt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}
