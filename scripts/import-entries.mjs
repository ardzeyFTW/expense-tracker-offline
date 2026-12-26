import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { collection, doc, getDocs, getFirestore, setDoc } from 'firebase/firestore';

function loadEnv(envPath) {
  if (!fs.existsSync(envPath)) {
    throw new Error(`Missing .env file at ${envPath}`);
  }
  const env = {};
  for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim();
    env[key] = val;
  }
  return env;
}

const DEFAULT_COLORS = ['#0071E3', '#34C759', '#FF9F0A', '#5856D6', '#AF52DE', '#00C7BE'];

async function main() {
  const batchFile = process.argv[2];
  if (!batchFile) {
    console.error('Usage: IMPORT_EMAIL=... IMPORT_PASSWORD=... node scripts/import-entries.mjs <batch.json>');
    process.exit(1);
  }

  const email = process.env.IMPORT_EMAIL;
  const password = process.env.IMPORT_PASSWORD;
  if (!email || !password) {
    console.error('Missing IMPORT_EMAIL or IMPORT_PASSWORD environment variables.');
    process.exit(1);
  }

  const rootDir = process.cwd();
  const env = loadEnv(path.join(rootDir, '.env'));
  const batch = JSON.parse(fs.readFileSync(path.resolve(batchFile), 'utf8'));

  const app = initializeApp({
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: env.VITE_FIREBASE_APP_ID,
  });

  const auth = getAuth(app);
  const db = getFirestore(app);
  const cred = await signInWithEmailAndPassword(auth, email, password);
  const uid = cred.user.uid;

  // Load existing folders and trackers
  const existingFolders = new Map();
  const foldersSnap = await getDocs(collection(db, 'users', uid, 'folders'));
  foldersSnap.forEach((d) => {
    const data = d.data();
    existingFolders.set(String(data.name).toLowerCase(), { id: d.id, ...data });
  });

  const existingTrackers = new Map();
  const trackersSnap = await getDocs(collection(db, 'users', uid, 'trackers'));
  trackersSnap.forEach((d) => {
    const data = d.data();
    existingTrackers.set(String(data.name).toLowerCase(), { id: d.id, ...data });
  });

  let createdFolders = 0;
  let createdTrackers = 0;
  let importedEntries = 0;
  const now = Date.now();

  for (const f of batch.folders ?? []) {
    const name = String(f.name ?? '').trim();
    if (!name || existingFolders.has(name.toLowerCase())) continue;
    const id = crypto.randomUUID();
    const docData = {
      name,
      color: f.color || '#FF9F0A',
      sortOrder: existingFolders.size,
      createdAt: now + createdFolders,
    };
    await setDoc(doc(db, 'users', uid, 'folders', id), docData);
    existingFolders.set(name.toLowerCase(), { id, ...docData });
    createdFolders++;
  }

  for (const t of batch.trackers ?? []) {
    const name = String(t.name ?? '').trim();
    if (!name || existingTrackers.has(name.toLowerCase())) continue;
    const folderId = t.folderName
      ? existingFolders.get(String(t.folderName).toLowerCase())?.id ?? null
      : t.folderId ?? null;
    const id = crypto.randomUUID();
    const docData = {
      name,
      folderId,
      type: t.type === 'salary' || t.type === 'income' ? t.type : 'expense',
      color: t.color || DEFAULT_COLORS[existingTrackers.size % DEFAULT_COLORS.length],
      sortOrder: existingTrackers.size,
      createdAt: now + createdTrackers,
    };
    await setDoc(doc(db, 'users', uid, 'trackers', id), docData);
    existingTrackers.set(name.toLowerCase(), { id, ...docData });
    createdTrackers++;
  }

  for (const e of batch.entries ?? []) {
    const trackerName = String(e.trackerName ?? 'General Expenses').trim();
    let tracker = existingTrackers.get(trackerName.toLowerCase());
    if (!tracker) {
      const id = crypto.randomUUID();
      const docData = {
        name: trackerName,
        folderId: null,
        type: 'expense',
        color: DEFAULT_COLORS[existingTrackers.size % DEFAULT_COLORS.length],
        sortOrder: existingTrackers.size,
        createdAt: now + createdTrackers,
      };
      await setDoc(doc(db, 'users', uid, 'trackers', id), docData);
      tracker = { id, ...docData };
      existingTrackers.set(trackerName.toLowerCase(), tracker);
      createdTrackers++;
    }

    const amount = Math.round((Number(e.amount) + Number.EPSILON) * 100) / 100;
    if (!e.date || !/^\d{4}-\d{2}-\d{2}$/.test(e.date) || !(amount > 0)) {
      console.warn('Skipping invalid entry:', e);
      continue;
    }

    const ts = now + importedEntries;
    const entryId = e.id || crypto.randomUUID();
    const entryData = {
      trackerId: tracker.id,
      date: e.date,
      time: /^\d{2}:\d{2}$/.test(e.time ?? '') ? e.time : '12:00',
      month: e.date.slice(0, 7),
      amount,
      notes: String(e.notes ?? '').trim().slice(0, 1000),
      createdAt: ts,
      updatedAt: ts,
    };
    await setDoc(doc(db, 'users', uid, 'entries', entryId), entryData);
    importedEntries++;
  }

  console.log(
    JSON.stringify({
      ok: true,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      uid,
      createdFolders,
      createdTrackers,
      importedEntries,
    })
  );
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
