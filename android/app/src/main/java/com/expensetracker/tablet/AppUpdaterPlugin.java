package com.expensetracker.tablet;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {

    private static final String UPDATES_DIR = "updates";
    private static final String PART_FILE = "update.apk.part";

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean cancelled = new AtomicBoolean(false);

    @Override
    public void load() {
        super.load();
        cleanupUpdatesDir();
    }

    @Override
    protected void handleOnDestroy() {
        cancelled.set(true);
        executor.shutdownNow();
        super.handleOnDestroy();
    }

    private File getUpdatesDir() {
        File dir = new File(getContext().getCacheDir(), UPDATES_DIR);
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        return dir;
    }

    private int cleanupUpdatesDir() {
        File dir = new File(getContext().getCacheDir(), UPDATES_DIR);
        if (!dir.exists()) return 0;
        File[] files = dir.listFiles();
        if (files == null) return 0;
        int deleted = 0;
        for (File f : files) {
            if (f != null && f.isFile() && f.delete()) {
                deleted++;
            }
        }
        return deleted;
    }

    private static String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format(Locale.US, "%02x", b & 0xff));
        }
        return sb.toString();
    }

    @PluginMethod
    public void getAppVersion(PluginCall call) {
        try {
            PackageManager pm = getContext().getPackageManager();
            PackageInfo info = pm.getPackageInfo(getContext().getPackageName(), 0);
            long versionCode = Build.VERSION.SDK_INT >= 28
                    ? info.getLongVersionCode()
                    : info.versionCode;
            String versionName = info.versionName != null ? info.versionName : "1.0.0";

            JSObject ret = new JSObject();
            ret.put("versionCode", versionCode);
            ret.put("versionName", versionName);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Could not read app version: " + e.getMessage());
        }
    }

    @PluginMethod
    public void cleanupOldApks(PluginCall call) {
        int deletedCount = cleanupUpdatesDir();
        JSObject ret = new JSObject();
        ret.put("deletedCount", deletedCount);
        call.resolve(ret);
    }

    @PluginMethod
    public void canRequestPackageInstalls(PluginCall call) {
        boolean allowed = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            allowed = getContext().getPackageManager().canRequestPackageInstalls();
        }
        JSObject ret = new JSObject();
        ret.put("allowed", allowed);
        call.resolve(ret);
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Intent intent = new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getContext().getPackageName())
                );
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not open install permission settings: " + e.getMessage());
        }
    }

    @PluginMethod
    public void cancelDownload(PluginCall call) {
        cancelled.set(true);
        call.resolve();
    }

    @PluginMethod
    public void downloadAndVerify(PluginCall call) {
        String urlStr = call.getString("url");
        String expectedSha256 = call.getString("expectedSha256", "");
        Integer versionCodeObj = call.getInt("versionCode");

        if (urlStr == null || urlStr.trim().isEmpty()) {
            call.reject("Missing update URL.");
            return;
        }
        if (versionCodeObj == null || versionCodeObj <= 0) {
            call.reject("Missing target version code.");
            return;
        }

        final int versionCode = versionCodeObj;
        cancelled.set(false);

        executor.execute(() -> {
            HttpURLConnection conn = null;
            File updatesDir = getUpdatesDir();
            cleanupUpdatesDir();

            File partFile = new File(updatesDir, PART_FILE);
            File finalFile = new File(updatesDir, "expense-tracker-v" + versionCode + ".apk");

            try {
                URL url = new URL(urlStr.trim());
                conn = (HttpURLConnection) url.openConnection();
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(30000);
                conn.setInstanceFollowRedirects(true);
                conn.setRequestProperty("Cache-Control", "no-cache");
                conn.connect();

                int status = conn.getResponseCode();
                if (status != HttpURLConnection.HTTP_OK) {
                    call.reject("Download failed (HTTP " + status + "). Please try again.");
                    return;
                }

                long totalBytes = conn.getContentLengthLong();
                long downloadedBytes = 0;
                long lastEmitMs = 0;
                MessageDigest digest = MessageDigest.getInstance("SHA-256");

                try (InputStream in = new BufferedInputStream(conn.getInputStream());
                     FileOutputStream out = new FileOutputStream(partFile)) {

                    byte[] buffer = new byte[16384];
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        if (cancelled.get()) {
                            //noinspection ResultOfMethodCallIgnored
                            partFile.delete();
                            call.reject("Download cancelled.");
                            return;
                        }
                        out.write(buffer, 0, read);
                        digest.update(buffer, 0, read);
                        downloadedBytes += read;

                        long now = System.currentTimeMillis();
                        if (now - lastEmitMs >= 100 || (totalBytes > 0 && downloadedBytes >= totalBytes)) {
                            lastEmitMs = now;
                            int progress = totalBytes > 0
                                    ? (int) Math.min(100, Math.round((downloadedBytes * 100.0) / totalBytes))
                                    : -1;
                            JSObject ev = new JSObject();
                            ev.put("progress", progress);
                            ev.put("downloadedBytes", downloadedBytes);
                            ev.put("totalBytes", totalBytes);
                            notifyListeners("downloadProgress", ev);
                        }
                    }
                    out.flush();
                }

                String computedSha = toHex(digest.digest());
                String expected = expectedSha256 != null ? expectedSha256.trim().toLowerCase(Locale.US) : "";
                if (!expected.isEmpty() && !expected.equals(computedSha)) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                    call.reject("Download verification failed. Please retry.");
                    return;
                }

                if (finalFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    finalFile.delete();
                }
                if (!partFile.renameTo(finalFile)) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                    call.reject("Could not finalize downloaded update.");
                    return;
                }

                JSObject ret = new JSObject();
                ret.put("sha256", computedSha);
                ret.put("sizeBytes", finalFile.length());
                call.resolve(ret);
            } catch (Exception e) {
                if (partFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                }
                if (cancelled.get()) {
                    call.reject("Download cancelled.");
                } else {
                    call.reject("Download failed: " + (e.getMessage() != null ? e.getMessage() : "Network error"));
                }
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        });
    }

    @PluginMethod
    public void installDownloadedApk(PluginCall call) {
        Integer versionCodeObj = call.getInt("versionCode");
        if (versionCodeObj == null || versionCodeObj <= 0) {
            call.reject("Missing target version code.");
            return;
        }

        File apkFile = new File(getUpdatesDir(), "expense-tracker-v" + versionCodeObj + ".apk");
        if (!apkFile.exists() || apkFile.length() == 0) {
            call.reject("Downloaded update file not found. Please redownload.");
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && !getContext().getPackageManager().canRequestPackageInstalls()) {
            JSObject ret = new JSObject();
            ret.put("launched", false);
            ret.put("needsPermission", true);
            call.resolve(ret);
            return;
        }

        try {
            Uri uri = FileProvider.getUriForFile(
                    getContext(),
                    getContext().getPackageName() + ".fileprovider",
                    apkFile
            );
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);

            JSObject ret = new JSObject();
            ret.put("launched", true);
            ret.put("needsPermission", false);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Could not start installer: " + e.getMessage());
        }
    }
}
