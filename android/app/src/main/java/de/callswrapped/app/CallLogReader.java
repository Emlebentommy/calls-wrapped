package de.callswrapped.app;

import android.content.ContentResolver;
import android.database.Cursor;
import android.provider.BaseColumns;
import android.provider.CallLog;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Liest den Anrufverlauf – bewusst sparsam: nur die Spalten, die für das Wrapped
 * gebraucht werden, und nur Anrufe aus dem angefragten Zeitraum (ein Kalenderjahr).
 */
public final class CallLogReader {

    /** Nur diese Spalten werden gelesen. */
    static final String[] PROJECTION = {
        CallLog.Calls.DATE,
        CallLog.Calls.DURATION,
        CallLog.Calls.TYPE,
        CallLog.Calls.NUMBER,
        CallLog.Calls.CACHED_NAME,
        CallLog.Calls.NUMBER_PRESENTATION,
    };

    static final String SELECTION = CallLog.Calls.DATE + " >= ? AND " + CallLog.Calls.DATE + " < ?";

    private CallLogReader() {}

    /** Anrufe mit Startzeit im Bereich [from, to) (Millisekunden seit 1970). */
    public static JSONArray read(ContentResolver resolver, long from, long to) throws JSONException {
        JSONArray out = new JSONArray();
        String[] args = { String.valueOf(from), String.valueOf(to) };
        try (Cursor c = resolver.query(CallLog.Calls.CONTENT_URI, PROJECTION, SELECTION, args, CallLog.Calls.DATE + " ASC")) {
            if (c == null) return out;
            int iDate = c.getColumnIndex(CallLog.Calls.DATE);
            int iDuration = c.getColumnIndex(CallLog.Calls.DURATION);
            int iType = c.getColumnIndex(CallLog.Calls.TYPE);
            int iNumber = c.getColumnIndex(CallLog.Calls.NUMBER);
            int iName = c.getColumnIndex(CallLog.Calls.CACHED_NAME);
            int iPresentation = c.getColumnIndex(CallLog.Calls.NUMBER_PRESENTATION);
            while (c.moveToNext()) {
                if (iDate < 0 || c.isNull(iDate)) continue;
                JSONObject o = new JSONObject();
                o.put("date", c.getLong(iDate));
                o.put("duration", iDuration >= 0 && !c.isNull(iDuration) ? Math.max(0, c.getLong(iDuration)) : 0);
                o.put("type", iType >= 0 && !c.isNull(iType) ? c.getInt(iType) : 0);
                int presentation = iPresentation >= 0 && !c.isNull(iPresentation)
                    ? c.getInt(iPresentation)
                    : CallLog.Calls.PRESENTATION_ALLOWED;
                o.put("presentation", presentation);
                String number = iNumber >= 0 && !c.isNull(iNumber) ? c.getString(iNumber) : "";
                o.put("number", presentation == CallLog.Calls.PRESENTATION_ALLOWED ? number : "");
                String name = iName >= 0 && !c.isNull(iName) ? c.getString(iName) : null;
                if (name != null && !name.trim().isEmpty()) o.put("name", name.trim());
                out.put(o);
            }
        }
        return out;
    }

    /** Anzahl der Anrufe im Zeitraum – ohne Inhalte zu lesen. */
    public static int count(ContentResolver resolver, long from, long to) {
        String[] args = { String.valueOf(from), String.valueOf(to) };
        try (Cursor c = resolver.query(CallLog.Calls.CONTENT_URI, new String[] { BaseColumns._ID }, SELECTION, args, null)) {
            return c == null ? 0 : c.getCount();
        }
    }
}
