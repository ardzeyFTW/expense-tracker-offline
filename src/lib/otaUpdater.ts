// Public offline edition: OTA updates are completely removed.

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
  progress: number;
  downloadedBytes: number;
  totalBytes: number;
}

export const isOtaSupported = (): boolean => false;

export async function getInstalledVersion(): Promise<AppVersionInfo> {
  return { versionCode: 0, versionName: 'Offline' };
}

export async function cleanupOldOtaApks(): Promise<number> {
  return 0;
}

export async function checkForOtaUpdate(): Promise<{
  available: boolean;
  current: AppVersionInfo;
  latest: ReleaseManifest | null;
}> {
  const current = await getInstalledVersion();
  return { available: false, current, latest: null };
}
