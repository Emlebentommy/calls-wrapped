package de.callswrapped.app;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;

/**
 * Native Brücke für Calls Wrapped:
 *  - Berechtigungen „Anrufliste“ und „Kontakte“ (checkPermissions / requestPermissions sind eingebaut)
 *  - Anrufe eines Zeitraums lesen bzw. zählen
 *  - Nummern mit gespeicherten Kontakten abgleichen (Name, Profilbild)
 *  - Grafiken teilen (Teilen-Menü oder direkt an eine bestimmte App) und in der Galerie speichern
 *
 * Die App selbst sendet keine Daten: Gelesenes geht nur an die Oberfläche der App.
 */
@CapacitorPlugin(
    name = "CallsWrapped",
    permissions = {
        @Permission(alias = "callLog", strings = { Manifest.permission.READ_CALL_LOG }),
        @Permission(alias = "contacts", strings = { Manifest.permission.READ_CONTACTS }),
    }
)
public class CallsWrappedPlugin extends Plugin {

    private static final long DAY_MS = 24L * 60 * 60 * 1000;

    private boolean hasCallLogPermission() {
        return getPermissionState("callLog") == PermissionState.GRANTED;
    }

    private static Long readLong(PluginCall call, String key) {
        Object v = call.getData().opt(key);
        if (v instanceof Number) return ((Number) v).longValue();
        if (v instanceof String) {
            try {
                return Long.parseLong((String) v);
            } catch (NumberFormatException ignored) {
                return null;
            }
        }
        return null;
    }

    @PluginMethod
    public void countCalls(PluginCall call) {
        if (!hasCallLogPermission()) {
            call.reject("Kein Zugriff auf den Anrufverlauf.", "NOT_GRANTED");
            return;
        }
        Long from = readLong(call, "from");
        Long to = readLong(call, "to");
        if (from == null || to == null || to <= from) {
            call.reject("Ungültiger Zeitraum.", "BAD_REQUEST");
            return;
        }
        ContentResolver resolver = getContext().getContentResolver();
        getBridge().execute(() -> {
            try {
                JSObject ret = new JSObject();
                ret.put("count", CallLogReader.count(resolver, from, to));
                call.resolve(ret);
            } catch (SecurityException e) {
                call.reject("Kein Zugriff auf den Anrufverlauf.", "NOT_GRANTED", e);
            } catch (Exception e) {
                call.reject("Der Anrufverlauf konnte nicht gelesen werden.", "READ_FAILED", e);
            }
        });
    }

    @PluginMethod
    public void getCalls(PluginCall call) {
        if (!hasCallLogPermission()) {
            call.reject("Kein Zugriff auf den Anrufverlauf.", "NOT_GRANTED");
            return;
        }
        Long from = readLong(call, "from");
        Long to = readLong(call, "to");
        if (from == null || to == null || to <= from) {
            call.reject("Ungültiger Zeitraum.", "BAD_REQUEST");
            return;
        }
        ContentResolver resolver = getContext().getContentResolver();
        getBridge().execute(() -> {
            try {
                JSONArray calls = CallLogReader.read(resolver, from, to);
                JSObject ret = new JSObject();
                ret.put("calls", calls);
                call.resolve(ret);
            } catch (SecurityException e) {
                call.reject("Kein Zugriff auf den Anrufverlauf.", "NOT_GRANTED", e);
            } catch (Exception e) {
                call.reject("Der Anrufverlauf konnte nicht gelesen werden.", "READ_FAILED", e);
            }
        });
    }

    /** Gleicht Nummern mit den Kontakten ab: eingespeichert? Name? Profilbild? */
    @PluginMethod
    public void getContacts(PluginCall call) {
        if (getPermissionState("contacts") != PermissionState.GRANTED) {
            call.reject("Kein Zugriff auf die Kontakte.", "NOT_GRANTED");
            return;
        }
        JSArray numbers = call.getArray("numbers");
        if (numbers == null) {
            call.reject("Keine Nummern übergeben.", "BAD_REQUEST");
            return;
        }
        ContentResolver resolver = getContext().getContentResolver();
        getBridge().execute(() -> {
            try {
                JSONArray contacts = ContactLookup.lookup(resolver, numbers.toList(), 256);
                JSObject ret = new JSObject();
                ret.put("contacts", contacts);
                call.resolve(ret);
            } catch (SecurityException e) {
                call.reject("Kein Zugriff auf die Kontakte.", "NOT_GRANTED", e);
            } catch (Exception e) {
                call.reject("Die Kontakte konnten nicht gelesen werden.", "READ_FAILED", e);
            }
        });
    }

    /** Öffnet die App-Einstellungen (wenn die Berechtigung dauerhaft abgelehnt wurde). */
    @PluginMethod
    public void openSettings(PluginCall call) {
        try {
            Intent intent = new Intent(
                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.fromParts("package", getContext().getPackageName(), null)
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject("Einstellungen konnten nicht geöffnet werden.", "UNAVAILABLE", e);
        }
    }

    /** Öffnet eine https-Adresse im Browser (z. B. die Datenschutzerklärung). */
    @PluginMethod
    public void openUrl(PluginCall call) {
        String url = call.getString("url", "");
        if (url == null || !url.startsWith("https://")) {
            call.reject("Nur https-Adressen sind erlaubt.", "BAD_REQUEST");
            return;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject("Kein Browser gefunden.", "UNAVAILABLE", e);
        }
    }

    /** Legt ein Bild (Base64) im Cache ab und gibt den Pfad zurück. */
    @PluginMethod
    public void writeShareFile(PluginCall call) {
        String data = call.getString("data");
        String filename = call.getString("filename", "calls-wrapped.png");
        if (data == null || data.isEmpty()) {
            call.reject("Keine Bilddaten.", "BAD_REQUEST");
            return;
        }
        Context context = getContext();
        getBridge().execute(() -> {
            try {
                File dir = ShareHelper.shareDir(context.getCacheDir());
                ShareHelper.cleanup(dir, DAY_MS, System.currentTimeMillis());
                File file = new File(dir, ShareHelper.safeName(filename));
                int comma = data.indexOf(',');
                String base64 = data.startsWith("data:") && comma > 0 ? data.substring(comma + 1) : data;
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                try (FileOutputStream out = new FileOutputStream(file)) {
                    out.write(bytes);
                }
                JSObject ret = new JSObject();
                ret.put("path", file.getAbsolutePath());
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Das Bild konnte nicht vorbereitet werden.", "WRITE_FAILED", e);
            }
        });
    }

    /** Teilt eine oder mehrere Bilddateien – optional direkt an eine bestimmte App. */
    @PluginMethod
    public void share(PluginCall call) {
        JSArray paths = call.getArray("paths");
        String text = call.getString("text", "");
        String title = call.getString("title", "Teilen");
        String target = call.getString("target");
        Context context = getContext();
        try {
            File dir = ShareHelper.shareDir(context.getCacheDir());
            List<Uri> uris = new ArrayList<>();
            for (Object p : paths == null ? new ArrayList<>() : paths.toList()) {
                File f = new File(String.valueOf(p));
                if (!f.isFile() || !ShareHelper.isInside(dir, f)) continue;
                uris.add(FileProvider.getUriForFile(context, context.getPackageName() + ".fileprovider", f));
            }
            if (uris.isEmpty()) {
                call.reject("Keine Datei zum Teilen gefunden.", "BAD_REQUEST");
                return;
            }
            Intent intent = ShareHelper.buildShareIntent(uris, text);
            boolean direct = ShareHelper.isKnownTarget(target) && ShareHelper.isInstalled(context.getPackageManager(), target);
            if (direct) {
                intent.setPackage(target);
            }
            Intent start = direct ? intent : Intent.createChooser(intent, title);
            start.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try {
                context.startActivity(start);
            } catch (ActivityNotFoundException e) {
                if (!direct) throw e;
                // Ziel-App kann das Bild nicht annehmen → normales Teilen-Menü
                Intent chooser = Intent.createChooser(ShareHelper.buildShareIntent(uris, text), title);
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(chooser);
                direct = false;
            }
            JSObject ret = new JSObject();
            ret.put("direct", direct);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Teilen ist fehlgeschlagen.", "SHARE_FAILED", e);
        }
    }

    /** Welche der bekannten Teilen-Ziele sind installiert? */
    @PluginMethod
    public void installedApps(PluginCall call) {
        JSArray installed = new JSArray();
        for (String pkg : ShareHelper.KNOWN_TARGETS) {
            if (ShareHelper.isInstalled(getContext().getPackageManager(), pkg)) installed.put(pkg);
        }
        JSObject ret = new JSObject();
        ret.put("installed", installed);
        call.resolve(ret);
    }

    /** Speichert eine geteilte Datei in der Galerie (Bilder/Calls Wrapped). Ab Android 10. */
    @PluginMethod
    public void saveToGallery(PluginCall call) {
        String path = call.getString("path");
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            call.reject("Speichern in der Galerie wird erst ab Android 10 unterstützt.", "UNSUPPORTED");
            return;
        }
        Context context = getContext();
        getBridge().execute(() -> {
            Uri uri = null;
            ContentResolver resolver = context.getContentResolver();
            try {
                File dir = ShareHelper.shareDir(context.getCacheDir());
                File file = new File(path == null ? "" : path);
                if (!file.isFile() || !ShareHelper.isInside(dir, file)) {
                    call.reject("Datei nicht gefunden.", "BAD_REQUEST");
                    return;
                }
                ContentValues values = new ContentValues();
                values.put(MediaStore.Images.Media.DISPLAY_NAME, file.getName());
                values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Calls Wrapped");
                values.put(MediaStore.Images.Media.IS_PENDING, 1);
                uri = resolver.insert(MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), values);
                if (uri == null) throw new IllegalStateException("insert failed");
                try (OutputStream out = resolver.openOutputStream(uri); InputStream in = new FileInputStream(file)) {
                    if (out == null) throw new IllegalStateException("no stream");
                    byte[] buf = new byte[64 * 1024];
                    int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                }
                values.clear();
                values.put(MediaStore.Images.Media.IS_PENDING, 0);
                resolver.update(uri, values, null, null);
                JSObject ret = new JSObject();
                ret.put("uri", uri.toString());
                call.resolve(ret);
            } catch (Exception e) {
                if (uri != null) resolver.delete(uri, null, null);
                call.reject("Speichern ist fehlgeschlagen.", "SAVE_FAILED", e);
            }
        });
    }
}
