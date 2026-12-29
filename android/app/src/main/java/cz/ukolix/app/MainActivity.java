package cz.ukolix.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        Content.start(this);
        registerPlugin(UkolixPlugin.class);
        boolean again = savedInstanceState != null || (getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        if (Intent.ACTION_SEND.equals(getIntent().getAction())) setIntent(again ? new Intent(Intent.ACTION_MAIN) : shared(getIntent()));
        super.onCreate(savedInstanceState);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(shared(intent));
    }

    /** Fotku sdílenou z galerie nebo zprávy si hned zkopíruje, protože právo číst ji platí jen teď. */
    private Intent photo(Intent intent) {
        Uri uri = androidx.core.content.IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri.class);
        if (uri == null || !"content".equals(uri.getScheme()) || String.valueOf(uri.getAuthority()).startsWith(getPackageName())) return new Intent(Intent.ACTION_MAIN);
        java.io.File to = new java.io.File(getCacheDir(), UkolixPlugin.SHARED_PHOTO);
        try (java.io.InputStream in = getContentResolver().openInputStream(uri); java.io.OutputStream out = new java.io.FileOutputStream(to)) {
            byte[] part = new byte[65536];
            long all = 0;
            for (int n; (n = in.read(part)) > 0; ) {
                all += n;
                if (all > 25_000_000L) throw new java.io.IOException("moc velká");
                out.write(part, 0, n);
            }
        } catch (Exception e) {
            android.util.Log.w("Ukolix", "sdílená fotka: " + e.getClass().getSimpleName());
            to.delete();
        }
        return new Intent(Intent.ACTION_VIEW, Uri.parse("ukolix://sdilenafotka"));
    }

    /** Text sdílený z jiné aplikace předá dál jako odkaz ukolix://sdilet?text=… */
    private Intent shared(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return intent;
        if (intent.getType() != null && intent.getType().startsWith("image/")) return photo(intent);
        CharSequence text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        String all = ((subject == null ? "" : subject + "\n") + (text == null ? "" : text)).trim();
        if (all.isEmpty()) return new Intent(Intent.ACTION_MAIN);
        if (all.length() > 2000) all = all.substring(0, 2000);
        return new Intent(Intent.ACTION_VIEW, Uri.parse("ukolix://sdilet?text=" + Uri.encode(all)));
    }
}
