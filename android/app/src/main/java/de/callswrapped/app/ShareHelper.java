package de.callswrapped.app;

import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import java.io.File;
import java.util.ArrayList;
import java.util.List;

/** Hilfen fürs Teilen der erzeugten Grafiken. */
final class ShareHelper {

    /** Erlaubte Direkt-Ziele (Paketnamen der Apps). */
    static final String[] KNOWN_TARGETS = {
        "com.instagram.android",
        "com.whatsapp",
        "com.whatsapp.w4b",
        "com.zhiliaoapp.musically",
        "com.ss.android.ugc.trill",
        "com.snapchat.android",
        "com.facebook.katana",
        "com.twitter.android",
        "org.telegram.messenger",
    };

    private ShareHelper() {}

    /** Unterordner im Cache, aus dem geteilt wird (siehe res/xml/file_paths.xml). */
    static File shareDir(File cacheDir) {
        File dir = new File(cacheDir, "shared");
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        return dir;
    }

    /** Alte geteilte Bilder entfernen (älter als maxAgeMs). */
    static void cleanup(File dir, long maxAgeMs, long now) {
        File[] files = dir.listFiles();
        if (files == null) return;
        for (File f : files) {
            if (f.isFile() && now - f.lastModified() > maxAgeMs) {
                //noinspection ResultOfMethodCallIgnored
                f.delete();
            }
        }
    }

    /** Dateiname ohne Pfadanteile und Sonderzeichen. */
    static String safeName(String name) {
        String base = name == null ? "" : name.replaceAll(".*[/\\\\]", "");
        base = base.replaceAll("[^A-Za-z0-9._-]", "_");
        if (base.isEmpty() || base.startsWith(".")) base = "calls-wrapped" + base;
        if (!base.toLowerCase().endsWith(".png")) base = base + ".png";
        return base.length() > 120 ? base.substring(base.length() - 120) : base;
    }

    /** true, wenn file wirklich in dir liegt (Schutz vor Pfadtricks). */
    static boolean isInside(File dir, File file) {
        try {
            String d = dir.getCanonicalPath() + File.separator;
            return file.getCanonicalPath().startsWith(d);
        } catch (Exception e) {
            return false;
        }
    }

    static boolean isKnownTarget(String pkg) {
        if (pkg == null) return false;
        for (String t : KNOWN_TARGETS) if (t.equals(pkg)) return true;
        return false;
    }

    @SuppressWarnings("deprecation")
    static boolean isInstalled(PackageManager pm, String pkg) {
        try {
            if (Build.VERSION.SDK_INT >= 33) {
                pm.getPackageInfo(pkg, PackageManager.PackageInfoFlags.of(0));
            } else {
                pm.getPackageInfo(pkg, 0);
            }
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    /** Baut den Teilen-Intent für ein oder mehrere Bilder. */
    static Intent buildShareIntent(List<Uri> uris, String text) {
        Intent intent;
        if (uris.size() == 1) {
            intent = new Intent(Intent.ACTION_SEND);
            intent.putExtra(Intent.EXTRA_STREAM, uris.get(0));
        } else {
            intent = new Intent(Intent.ACTION_SEND_MULTIPLE);
            intent.putParcelableArrayListExtra(Intent.EXTRA_STREAM, new ArrayList<>(uris));
        }
        intent.setType("image/png");
        if (text != null && !text.isEmpty()) intent.putExtra(Intent.EXTRA_TEXT, text);
        ClipData clip = ClipData.newRawUri("", uris.get(0));
        for (int i = 1; i < uris.size(); i++) clip.addItem(new ClipData.Item(uris.get(i)));
        intent.setClipData(clip);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        return intent;
    }
}
