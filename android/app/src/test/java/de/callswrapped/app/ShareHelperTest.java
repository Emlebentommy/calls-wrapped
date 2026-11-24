package de.callswrapped.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import android.content.Intent;
import android.net.Uri;
import java.io.File;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Arrays;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;

@RunWith(RobolectricTestRunner.class)
public class ShareHelperTest {

    @Test
    public void buildsSingleImageShareIntentWithReadPermission() {
        Uri uri = Uri.parse("content://de.callswrapped.app.fileprovider/shared/a.png");
        Intent intent = ShareHelper.buildShareIntent(Arrays.asList(uri), "Mein Wrapped");
        assertEquals(Intent.ACTION_SEND, intent.getAction());
        assertEquals("image/png", intent.getType());
        assertEquals(uri, intent.getParcelableExtra(Intent.EXTRA_STREAM));
        assertEquals("Mein Wrapped", intent.getStringExtra(Intent.EXTRA_TEXT));
        assertTrue((intent.getFlags() & Intent.FLAG_GRANT_READ_URI_PERMISSION) != 0);
        assertNotNull(intent.getClipData());
    }

    @Test
    public void buildsMultiImageShareIntent() {
        ArrayList<Uri> uris = new ArrayList<>();
        uris.add(Uri.parse("content://x/1.png"));
        uris.add(Uri.parse("content://x/2.png"));
        Intent intent = ShareHelper.buildShareIntent(uris, "");
        assertEquals(Intent.ACTION_SEND_MULTIPLE, intent.getAction());
        assertEquals(2, intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM).size());
        assertEquals(2, intent.getClipData().getItemCount());
        assertFalse(intent.hasExtra(Intent.EXTRA_TEXT));
    }

    @Test
    public void sanitizesFileNamesAndRejectsPathTricks() throws Exception {
        assertEquals("calls-wrapped-2026-minuten-story.png", ShareHelper.safeName("calls-wrapped-2026-minuten-story.png"));
        assertEquals("evil.png", ShareHelper.safeName("../../evil.png"));
        assertEquals("a_b.png", ShareHelper.safeName("a b"));
        assertEquals("calls-wrapped.png", ShareHelper.safeName(""));

        File base = Files.createTempDirectory("cw").toFile();
        File dir = ShareHelper.shareDir(base);
        assertTrue(ShareHelper.isInside(dir, new File(dir, "a.png")));
        assertFalse(ShareHelper.isInside(dir, new File(dir, "../a.png")));
        assertFalse(ShareHelper.isInside(dir, new File("/etc/passwd")));
    }

    @Test
    public void onlyKnownAppsAreDirectTargets() {
        assertTrue(ShareHelper.isKnownTarget("com.instagram.android"));
        assertTrue(ShareHelper.isKnownTarget("com.whatsapp"));
        assertFalse(ShareHelper.isKnownTarget("com.example.evil"));
        assertFalse(ShareHelper.isKnownTarget(null));
    }
}
