import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const HOSTING_BASE = 'https://tab-expenses-2026.web.app';
const APK_PUBLIC_URL = 'https://updates.zeylabs.dev/expense-tracker.apk';
const REMOTE_HOSTS = ['ardzey@192.168.1.103', 'ardzey@100.124.80.41'];
const REMOTE_DIR = '/home/ardzey/expense-tracker-releases';

const GRADLE_PATH = path.resolve('android/app/build.gradle');
const APK_SOURCE = path.resolve('android/app/build/outputs/apk/debug/app-debug.apk');
const RELEASES_DIR = path.resolve('dist/releases');
const STALE_APK_DEST = path.join(RELEASES_DIR, 'expense-tracker.apk');
const MANIFEST_DEST = path.join(RELEASES_DIR, 'version.json');

function parseArgs(argv) {
  let noBump = false;
  let notes = 'Bug fixes and improvements.';
  let skipBuild = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--no-bump') {
      noBump = true;
    } else if (arg === '--skip-build') {
      skipBuild = true;
    } else if (arg === '--notes' && argv[i + 1]) {
      notes = argv[i + 1];
      i++;
    }
  }
  return { noBump, notes, skipBuild };
}

function bumpGradleVersion(noBump) {
  const src = fs.readFileSync(GRADLE_PATH, 'utf8');
  const codeMatch = src.match(/versionCode\s+(\d+)/);
  const nameMatch = src.match(/versionName\s+"([^"]+)"/);

  if (!codeMatch || !nameMatch) {
    throw new Error('Could not find versionCode / versionName in android/app/build.gradle');
  }

  let versionCode = Number(codeMatch[1]);
  let versionName = nameMatch[1];

  if (!noBump) {
    versionCode += 1;
    const parts = versionName.split('.').map((p) => Number(p) || 0);
    if (parts.length === 2) parts.push(1);
    else parts[parts.length - 1] += 1;
    versionName = parts.join('.');

    const updated = src
      .replace(/versionCode\s+\d+/, `versionCode ${versionCode}`)
      .replace(/versionName\s+"[^"]+"/, `versionName "${versionName}"`);
    fs.writeFileSync(GRADLE_PATH, updated, 'utf8');
    console.log(`Bumped version to v${versionName} (code ${versionCode})`);
  } else {
    console.log(`Using current version v${versionName} (code ${versionCode})`);
  }

  return { versionCode, versionName };
}

function run(cmd, cwd = process.cwd()) {
  console.log(`\n> ${cmd}`);
  execSync(cmd, { stdio: 'inherit', cwd });
}

function uploadApkToServer(localApkPath) {
  let lastErr = null;
  for (const host of REMOTE_HOSTS) {
    try {
      run(`scp -o BatchMode=yes -o ConnectTimeout=8 "${localApkPath}" ${host}:${REMOTE_DIR}/expense-tracker.apk`);
      return host;
    } catch (err) {
      lastErr = err;
      console.warn(`Upload to ${host} failed, trying fallback...`);
    }
  }
  throw lastErr ?? new Error('Could not upload APK to natnatserver.');
}

function main() {
  const { noBump, notes, skipBuild } = parseArgs(process.argv.slice(2));
  const { versionCode, versionName } = bumpGradleVersion(noBump);

  if (!skipBuild) {
    run('npm.cmd run build');
    run('npx.cmd cap sync android');
    run('.\\gradlew.bat assembleDebug', path.resolve('android'));
  }

  if (!fs.existsSync(APK_SOURCE)) {
    throw new Error(`APK not found at ${APK_SOURCE}`);
  }

  // Ensure Spark-plan Firebase Hosting never sees a .apk file
  if (fs.existsSync(STALE_APK_DEST)) {
    fs.unlinkSync(STALE_APK_DEST);
  }

  const apkBuffer = fs.readFileSync(APK_SOURCE);
  const sha256 = crypto.createHash('sha256').update(apkBuffer).digest('hex');

  const manifest = {
    versionCode,
    versionName,
    apkUrl: APK_PUBLIC_URL,
    sha256,
    sizeBytes: apkBuffer.length,
    notes,
    publishedAt: new Date().toISOString(),
  };

  fs.mkdirSync(RELEASES_DIR, { recursive: true });
  fs.writeFileSync(MANIFEST_DEST, JSON.stringify(manifest, null, 2), 'utf8');
  console.log('\nWrote OTA manifest:', manifest);

  const uploadedHost = uploadApkToServer(APK_SOURCE);
  console.log(`Uploaded APK to ${uploadedHost}:${REMOTE_DIR}/expense-tracker.apk`);

  run('npx.cmd -y firebase-tools@latest deploy --only hosting --non-interactive');
  console.log(`\nOTA v${versionName} (code ${versionCode}) is live!`);
  console.log(`  Manifest: ${HOSTING_BASE}/releases/version.json`);
  console.log(`  APK:      ${APK_PUBLIC_URL}`);
}

main();
