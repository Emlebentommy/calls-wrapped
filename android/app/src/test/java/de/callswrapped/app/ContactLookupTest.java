package de.callswrapped.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import android.content.ContentProvider;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.net.Uri;
import android.provider.ContactsContract;
import android.util.Base64;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.GraphicsMode;
import org.robolectric.shadows.ShadowContentResolver;
import org.robolectric.Shadows;

@RunWith(RobolectricTestRunner.class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
public class ContactLookupTest {

    static final String PHOTO = "content://com.android.contacts/contacts/7/photo";

    /** Simuliert die Telefonnummern-Suche des Kontakte-Providers. */
    public static class FakeContactsProvider extends ContentProvider {
        static final List<String> QUERIED = new ArrayList<>();

        @Override
        public boolean onCreate() {
            return true;
        }

        @Override
        public Cursor query(Uri uri, String[] projection, String selection, String[] args, String sortOrder) {
            String number = uri.getLastPathSegment();
            QUERIED.add(number);
            MatrixCursor c = new MatrixCursor(projection);
            String digits = number.replaceAll("\\D", "");
            if (digits.endsWith("11111111")) c.addRow(new Object[] { 7L, "Mama", PHOTO, null });
            else if (digits.endsWith("22222222")) c.addRow(new Object[] { 8L, "Lisa", null, null });
            return c;
        }

        @Override
        public String getType(Uri uri) {
            return null;
        }

        @Override
        public Uri insert(Uri uri, ContentValues values) {
            return null;
        }

        @Override
        public int delete(Uri uri, String selection, String[] selectionArgs) {
            return 0;
        }

        @Override
        public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) {
            return 0;
        }
    }

    private ContentResolver resolver;

    @Before
    public void setUp() {
        FakeContactsProvider.QUERIED.clear();
        Robolectric.setupContentProvider(FakeContactsProvider.class, ContactsContract.AUTHORITY);
        resolver = RuntimeEnvironment.getApplication().getContentResolver();
        // Großes Querformat-Foto: wird beim Dekodieren verkleinert und quadratisch zugeschnitten
        Bitmap bmp = Bitmap.createBitmap(1800, 1200, Bitmap.Config.ARGB_8888);
        bmp.eraseColor(Color.MAGENTA);
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        bmp.compress(Bitmap.CompressFormat.PNG, 100, bos);
        byte[] png = bos.toByteArray();
        ShadowContentResolver shadow = Shadows.shadowOf(resolver);
        shadow.registerInputStreamSupplier(Uri.parse(PHOTO), () -> new ByteArrayInputStream(png));
    }

    @Test
    public void findsSavedContactsWithNameAndSquarePhoto() throws Exception {
        JSONArray res = ContactLookup.lookup(resolver, Arrays.asList("+49 151 11111111", "0151 22222222", "+49 170 99999999", "", "+49 151 11111111"), 256);
        assertEquals(2, res.length());
        // doppelte und leere Nummern werden nicht erneut abgefragt
        assertEquals(3, FakeContactsProvider.QUERIED.size());

        JSONObject mama = res.getJSONObject(0);
        assertEquals("Mama", mama.getString("name"));
        assertEquals(7, mama.getLong("contactId"));
        String photo = mama.getString("photo");
        assertTrue(photo.startsWith("data:image/jpeg;base64,"));
        byte[] jpeg = Base64.decode(photo.substring(photo.indexOf(',') + 1), Base64.DEFAULT);
        Bitmap decoded = BitmapFactory.decodeByteArray(jpeg, 0, jpeg.length);
        assertNotNull(decoded);
        assertEquals(256, decoded.getWidth());
        assertEquals(256, decoded.getHeight());

        JSONObject lisa = res.getJSONObject(1);
        assertEquals("Lisa", lisa.getString("name"));
        assertFalse(lisa.has("photo"));
    }

    @Test
    public void downsamplesLargePhotosBeforeDecoding() {
        assertEquals(1, ContactLookup.sampleSize(256, 256));
        assertEquals(1, ContactLookup.sampleSize(511, 256));
        assertEquals(2, ContactLookup.sampleSize(512, 256));
        assertEquals(4, ContactLookup.sampleSize(1200, 256));
        assertEquals(1, ContactLookup.sampleSize(96, 256));
    }
}
