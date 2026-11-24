package de.callswrapped.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.provider.CallLog;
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

@RunWith(RobolectricTestRunner.class)
public class CallLogReaderTest {

    /** Simuliert den Anrufverlauf-Provider und wertet Projektion und Zeitfilter aus. */
    public static class FakeCallLogProvider extends ContentProvider {
        static final List<Object[]> ROWS = new ArrayList<>();
        static String[] lastProjection;

        static final String[] ALL = {
            "_id",
            CallLog.Calls.DATE,
            CallLog.Calls.DURATION,
            CallLog.Calls.TYPE,
            CallLog.Calls.NUMBER,
            CallLog.Calls.CACHED_NAME,
            CallLog.Calls.NUMBER_PRESENTATION,
        };

        @Override
        public boolean onCreate() {
            return true;
        }

        @Override
        public Cursor query(Uri uri, String[] projection, String selection, String[] args, String sortOrder) {
            lastProjection = projection;
            long from = Long.parseLong(args[0]);
            long to = Long.parseLong(args[1]);
            List<String> all = Arrays.asList(ALL);
            MatrixCursor c = new MatrixCursor(projection);
            for (Object[] row : ROWS) {
                long date = (Long) row[1];
                if (date < from || date >= to) continue;
                Object[] out = new Object[projection.length];
                for (int i = 0; i < projection.length; i++) out[i] = row[all.indexOf(projection[i])];
                c.addRow(out);
            }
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

    private static final long JAN_1_2026 = 1767225600000L; // 2026-01-01 00:00 UTC
    private static final long JAN_1_2027 = 1798761600000L; // 2027-01-01 00:00 UTC

    @Before
    public void setUp() {
        FakeCallLogProvider.ROWS.clear();
        Robolectric.setupContentProvider(FakeCallLogProvider.class, CallLog.AUTHORITY);
        FakeCallLogProvider.ROWS.add(new Object[] { 1L, JAN_1_2026 - 1000, 60L, 1, "+4915100000000", "Vorjahr", 1 });
        FakeCallLogProvider.ROWS.add(new Object[] { 2L, JAN_1_2026 + 5000, 125L, 2, "+4915111111111", "Mama", 1 });
        FakeCallLogProvider.ROWS.add(new Object[] { 3L, JAN_1_2026 + 9000, 0L, 3, "0151 2222222", null, 1 });
        FakeCallLogProvider.ROWS.add(new Object[] { 4L, JAN_1_2026 + 9500, 12L, 1, "-2", "  ", 2 });
        FakeCallLogProvider.ROWS.add(new Object[] { 5L, JAN_1_2027, 30L, 2, "+4915133333333", "Nächstes Jahr", 1 });
    }

    @Test
    public void readsOnlyTheRequestedYearAndOnlyNeededColumns() throws Exception {
        JSONArray calls = CallLogReader.read(RuntimeEnvironment.getApplication().getContentResolver(), JAN_1_2026, JAN_1_2027);
        assertEquals(3, calls.length());
        assertEquals(Arrays.asList(CallLogReader.PROJECTION), Arrays.asList(FakeCallLogProvider.lastProjection));

        JSONObject mama = calls.getJSONObject(0);
        assertEquals(JAN_1_2026 + 5000, mama.getLong("date"));
        assertEquals(125, mama.getLong("duration"));
        assertEquals(2, mama.getInt("type"));
        assertEquals("+4915111111111", mama.getString("number"));
        assertEquals("Mama", mama.getString("name"));

        JSONObject missed = calls.getJSONObject(1);
        assertEquals(3, missed.getInt("type"));
        assertFalse(missed.has("name"));

        // Unterdrückte Nummer: keine Nummer, kein leerer Name
        JSONObject hidden = calls.getJSONObject(2);
        assertEquals("", hidden.getString("number"));
        assertEquals(2, hidden.getInt("presentation"));
        assertFalse(hidden.has("name"));
    }

    @Test
    public void countsWithoutReadingContent() {
        int n = CallLogReader.count(RuntimeEnvironment.getApplication().getContentResolver(), JAN_1_2026, JAN_1_2027);
        assertEquals(3, n);
        assertEquals(1, FakeCallLogProvider.lastProjection.length);
        assertTrue(FakeCallLogProvider.lastProjection[0].equals("_id"));
    }
}
