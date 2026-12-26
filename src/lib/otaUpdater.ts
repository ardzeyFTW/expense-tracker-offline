import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export const UPDATE_MANIFEST_URL = 'https://tab-expenses-2026.web.app/releases/version.json';

export interface AppVersionInfo {
  versionCode: number;
  versionName: string;
}

export interface ReleaseManifest {
  versionCode: number;
  versionName: string;
  apkUrl: string;
  sha256: string;
  sizeBytes?: number;
  notes?: string;
  publishedAt?: string;
}

export interface DownloadProgressEvent {
  progress: number; // 0..100, or -1 if unknown total length
  downloadedBytes: number;
  totalBytes: number;
}

interface AppUpdaterPlugin {
  getAppVersion(): Promise<AppVersionInfo>;
  cleanupOldApks(): Promise<{ deletedCount: number }>;
  canRequestPackageInstalls(): Promise<{ allowed: boolean }>;
  openInstallPermissionSettings(): Promise<void>;
  cancelDownload(): Promise<void>;
  downloadAndVerify(options: {
    url: string;
    expectedSha256: string;
    versionCode: number;
  }): Promise<{ sha256: string; sizeBytes: number }>;
  installDownloadedApk(options: {
    versionCode: number;
  }): Promise<{ launched: boolean; needsPermission: boolean }>;
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (event: DownloadProgressEvent) => void
  ): Promise<PluginListenerHandle>;
}

export const AppUpdater = registerPlugin<AppUpdaterPlugin>('AppUpdater');

export const isOtaSupported = (): boolean => Capacitor.isNativePlatform();

export async function getInstalledVersion(): Promise<AppVersionInfo> {
  if (!isOtaSupported()) {
    return { versionCode: 0, versionName: 'Web' };
  }
  return AppUpdater.getAppVersion();
}

export async function cleanupOldOtaApks(): Promise<number> {
  if (!isOtaSupported()) return 0;
  try {
    const res = await AppUpdater.cleanupOldApks();
    return res.deletedCount ?? 0;
  } catch {
    return 0;
  }
}

export async function checkForOtaUpdate(): Promise<{
  available: boolean;
  current: AppVersionInfo;
  latest: ReleaseManifest | null;
}> {
  const current = await getInstalledVersion();
  if (!isOtaSupported()) {
    return { available: false, current, latest: null };
  }

  const res = await fetch(`${UPDATE_MANIFEST_URL}?t=${Date.now()}`, {
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Could not check for updates (HTTP ${res.status}).`);
  }

  const manifest = (await res.json()) as Partial<ReleaseManifest>;
  if (
    typeof manifest.versionCode !== 'number' ||
    typeof manifest.versionName !== 'string' ||
    typeof manifest.apkUrl !== 'string' ||
    !manifest.apkUrl.startsWith('https://')
  ) {
    throw new Error('Invalid update information received.');
  }

  const latest: ReleaseManifest = {
    versionCode: manifest.versionCode,
    versionName: manifest.versionName,
    apkUrl: manifest.apkUrl,
    sha256: typeof manifest.sha256 === 'string' ? manifest.sha256 : '',
    sizeBytes: typeof manifest.sizeBytes === 'number' ? manifest.sizeBytes : undefined,
    notes: typeof manifest.notes === 'string' ? manifest.notes : undefined,
    publishedAt: typeof manifest.publishedAt === 'string' ? manifest.publishedAt : undefined,
  };

  return {
    available: latest.versionCode > current.versionCode,
    current,
    latest,
  };
}
