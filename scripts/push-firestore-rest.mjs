import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PROJECT_ID = 'tab-expenses-2026';

function toFirestoreValue(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val)
      ? { integerValue: String(val) }
      : { doubleValue: val };
  }
  throw new Error(`Unsupported value type: ${typeof val}`);
}

function toFirestoreFields(obj) {
  const fields = {};
  for (const [k, v] of Object.entries(obj)) {
    fields[k] = toFirestoreValue(v);
  }
  return fields;
}

async function main() {
  const [batchFile, uid] = process.argv.slice(2);
  if (!batchFile || !uid) {
    console.error('Usage: node scripts/push-firestore-rest.mjs <batch.json> <uid>');
    process.exit(1);
  }

  const cfgPath = path.join(os.homedir(), '.config', 'configstore', 'firebase-tools.json');
  if (!fs.existsSync(cfgPath)) {
    throw new Error('Firebase CLI credentials not found.');
  }
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  const accessToken = cfg?.tokens?.access_token;
  if (!accessToken) {
    throw new Error('Missing Firebase CLI access token.');
  }

  const batch = JSON.parse(fs.readFileSync(path.resolve(batchFile), 'utf8'));
  const docRoot = `projects/${PROJECT_ID}/databases/(default)/documents/users/${uid}`;
  const now = Date.now();
  const writes = [];

  for (const [i, f] of (batch.folders ?? []).entries()) {
    writes.push({
      update: {
        name: `${docRoot}/folders/${f.id}`,
        fields: toFirestoreFields({
          name: String(f.name).trim(),
          color: f.color || '#FF9F0A',
          sortOrder: Number.isInteger(f.sortOrder) ? f.sortOrder : i,
          createdAt: now + i,
        }),
      },
    });
  }

  for (const [i, t] of (batch.trackers ?? []).entries()) {
    writes.push({
      update: {
        name: `${docRoot}/trackers/${t.id}`,
        fields: toFirestoreFields({
          name: String(t.name).trim(),
          folderId: t.folderId ?? null,
          type: String(t.type || 'Expense').trim(),
          color: t.color || '#FF9F0A',
          sortOrder: Number.isInteger(t.sortOrder) ? t.sortOrder : i,
          createdAt: now + i,
        }),
      },
    });
  }

  for (const [i, e] of (batch.entries ?? []).entries()) {
    const amount = Math.round((Number(e.amount) + Number.EPSILON) * 100) / 100;
    const date = String(e.date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !(amount > 0)) {
      throw new Error(`Invalid entry at index ${i}: ${JSON.stringify(e)}`);
    }
    const ts = now + i;
    writes.push({
      update: {
        name: `${docRoot}/entries/${e.id}`,
        fields: toFirestoreFields({
          trackerId: String(e.trackerId),
          date,
          time: /^\d{2}:\d{2}$/.test(e.time ?? '') ? e.time : '12:00',
          month: date.slice(0, 7),
          amount,
          notes: String(e.notes ?? '').trim().slice(0, 1000),
          createdAt: ts,
          updatedAt: ts,
        }),
      },
    });
  }

  const commitUrl = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents:commit`;
  const chunkSize = 500;
  let committed = 0;

  for (let offset = 0; offset < writes.length; offset += chunkSize) {
    const chunk = writes.slice(offset, offset + chunkSize);
    const res = await fetch(commitUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ writes: chunk }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Firestore commit failed (${res.status}): ${errText}`);
    }
    committed += chunk.length;
  }

  console.log(
    JSON.stringify({
      ok: true,
      projectId: PROJECT_ID,
      uid,
      folders: (batch.folders ?? []).length,
      trackers: (batch.trackers ?? []).length,
      entries: (batch.entries ?? []).length,
      totalWrites: committed,
    })
  );
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
