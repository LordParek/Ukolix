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

    /** Text sdílený z jiné aplikace předá dál jako odkaz ukolix://sdilet?text=… */
    private Intent shared(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return intent;
        CharSequence text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        String all = ((subject == null ? "" : subject + "\n") + (text == null ? "" : text)).trim();
        if (all.isEmpty()) return new Intent(Intent.ACTION_MAIN);
        if (all.length() > 2000) all = all.substring(0, 2000);
        return new Intent(Intent.ACTION_VIEW, Uri.parse("ukolix://sdilet?text=" + Uri.encode(all)));
    }
}
