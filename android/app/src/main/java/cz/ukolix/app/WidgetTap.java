package cz.ukolix.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;

/** Ťuknutí do seznamu ve widgetu. Nic nezobrazuje: kolečko úkol odškrtne, název ho otevře v aplikaci. */
public class WidgetTap extends Activity {

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        String tick = getIntent().getStringExtra("id"), open = getIntent().getStringExtra("open");
        if (tick != null) WidgetData.toggle(this, tick);
        else if (open != null) startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("ukolix://ukol/" + open), this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        finish();
    }
}
