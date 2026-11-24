package de.callswrapped.app;

import android.content.ContentResolver;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.provider.ContactsContract;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Gleicht Nummern aus dem Anrufverlauf mit den gespeicherten Kontakten ab:
 * ob die Nummer eingespeichert ist, unter welchem Namen und mit welchem Profilbild.
 * Abgefragt werden nur die übergebenen Nummern – nicht das ganze Adressbuch.
 */
public final class ContactLookup {

    static final String[] PROJECTION = {
        ContactsContract.PhoneLookup._ID,
        ContactsContract.PhoneLookup.DISPLAY_NAME,
        ContactsContract.PhoneLookup.PHOTO_URI,
        ContactsContract.PhoneLookup.PHOTO_THUMBNAIL_URI,
    };

    private ContactLookup() {}

    /** Liefert für jede gefundene Nummer {number, contactId, name, photo?}. */
    public static JSONArray lookup(ContentResolver resolver, List<?> numbers, int photoPx) throws JSONException {
        JSONArray out = new JSONArray();
        Map<Long, String> photoCache = new HashMap<>();
        Set<String> seen = new HashSet<>();
        for (Object raw : numbers) {
            if (raw == null) continue;
            String number = String.valueOf(raw).trim();
            if (number.isEmpty() || !seen.add(number)) continue;
            Uri uri = Uri.withAppendedPath(ContactsContract.PhoneLookup.CONTENT_FILTER_URI, Uri.encode(number));
            try (Cursor c = resolver.query(uri, PROJECTION, null, null, null)) {
                if (c == null || !c.moveToFirst()) continue;
                long contactId = c.getLong(0);
                String name = c.isNull(1) ? null : c.getString(1);
                String photoUri = c.isNull(2) ? null : c.getString(2);
                if (photoUri == null && !c.isNull(3)) photoUri = c.getString(3);

                JSONObject o = new JSONObject();
                o.put("number", number);
                o.put("contactId", contactId);
                if (name != null && !name.trim().isEmpty()) o.put("name", name.trim());
                if (photoUri != null) {
                    String photo;
                    if (photoCache.containsKey(contactId)) {
                        photo = photoCache.get(contactId);
                    } else {
                        photo = encodePhoto(resolver, Uri.parse(photoUri), photoPx);
                        photoCache.put(contactId, photo);
                    }
                    if (photo != null) o.put("photo", photo);
                }
                out.put(o);
            } catch (IllegalArgumentException e) {
                // Ungültige Nummer für die Suche – überspringen
            }
        }
        return out;
    }

    /**
     * Profilbild quadratisch zuschneiden, verkleinern und als JPEG-Data-URL zurückgeben.
     * Große Fotos werden schon beim Dekodieren verkleinert; ein kaputtes oder zu großes
     * Bild führt nur dazu, dass dieser Kontakt Initialen statt Foto bekommt.
     */
    static String encodePhoto(ContentResolver resolver, Uri uri, int px) {
        Bitmap bmp = null;
        Bitmap square = null;
        Bitmap scaled = null;
        try {
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            try (InputStream in = resolver.openInputStream(uri)) {
                if (in == null) return null;
                BitmapFactory.decodeStream(in, null, bounds);
            }
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null;
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inSampleSize = sampleSize(Math.min(bounds.outWidth, bounds.outHeight), px);
            try (InputStream in = resolver.openInputStream(uri)) {
                if (in == null) return null;
                bmp = BitmapFactory.decodeStream(in, null, opts);
            }
            if (bmp == null) return null;
            int w = bmp.getWidth();
            int h = bmp.getHeight();
            int side = Math.min(w, h);
            square = Bitmap.createBitmap(bmp, (w - side) / 2, (h - side) / 2, side, side);
            scaled = side > px ? Bitmap.createScaledBitmap(square, px, px, true) : square;
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            scaled.compress(Bitmap.CompressFormat.JPEG, 82, bos);
            return "data:image/jpeg;base64," + Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
        } catch (Exception | OutOfMemoryError e) {
            return null;
        } finally {
            recycle(scaled, square, bmp);
        }
    }

    /** Größte Zweierpotenz, bei der die kürzere Seite noch mindestens {@code px} groß bleibt. */
    static int sampleSize(int side, int px) {
        int s = 1;
        while (side / (s * 2) >= px) s *= 2;
        return s;
    }

    private static void recycle(Bitmap... bitmaps) {
        for (int i = 0; i < bitmaps.length; i++) {
            Bitmap b = bitmaps[i];
            if (b == null || b.isRecycled()) continue;
            boolean seen = false;
            for (int j = 0; j < i; j++) seen |= bitmaps[j] == b;
            if (!seen) b.recycle();
        }
    }
}
