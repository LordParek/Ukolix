package cz.ukolix.app;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.CalendarContract;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;
import java.util.Locale;
import java.util.TimeZone;

/** Diktování, čtení nahlas, widget a kalendář. */
@CapacitorPlugin(
    name = "Ukolix",
    permissions = {
        @Permission(alias = "mic", strings = { Manifest.permission.RECORD_AUDIO }),
        @Permission(alias = "calendar", strings = { Manifest.permission.READ_CALENDAR, Manifest.permission.WRITE_CALENDAR })
    }
)
public class UkolixPlugin extends Plugin {

    private SpeechRecognizer recognizer;
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private boolean hidden = false;
    private PluginCall speaking;

    // ---- diktování
    @PluginMethod
    public void listen(PluginCall call) {
        if (getPermissionState("mic") != PermissionState.GRANTED) {
            requestPermissionForAlias("mic", call, "micResult");
            return;
        }
        startListening(call);
    }

    @PermissionCallback
    private void micResult(PluginCall call) {
        if (getPermissionState("mic") == PermissionState.GRANTED) startListening(call);
        else call.reject("Bez přístupu k mikrofonu nejde diktovat. Povolte ho v nastavení telefonu.");
    }

    private void startListening(PluginCall call) {
        if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
            call.reject("V telefonu chybí rozpoznávání řeči. Nainstalujte aplikaci Google.");
            return;
        }
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, call.getString("language", "cs-CZ"));
        intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getContext().getPackageName());
        intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1800L);
        intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1800L);
        getActivity().runOnUiThread(() -> {
            if (hidden) {
                call.reject("Diktovat jde jen v otevřené aplikaci.");
                return;
            }
            try {
                release();
                recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
                recognizer.setRecognitionListener(new Listener(recognizer));
                recognizer.startListening(intent);
                call.resolve();
            } catch (Exception e) {
                call.reject("Diktování se nepodařilo spustit.", e);
            }
        });
    }

    @PluginMethod
    public void stopListening(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (recognizer != null) recognizer.stopListening();
            call.resolve();
        });
    }

    @PluginMethod
    public void cancelListening(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            release();
            call.resolve();
        });
    }

    /** Uvolní mikrofon i spojení s rozpoznáváním řeči. Jinak by mohlo přestat reagovat „Hey Google“. */
    private void release() {
        if (recognizer != null) {
            recognizer.cancel();
            recognizer.destroy();
            recognizer = null;
        }
    }

    private class Listener implements RecognitionListener {

        private final SpeechRecognizer mine;

        Listener(SpeechRecognizer mine) {
            this.mine = mine;
        }

        private void send(JSObject data) {
            if (mine == recognizer) notifyListeners("speech", data);
        }

        private void end() {
            if (mine == recognizer) release();
        }

        private String first(Bundle b) {
            ArrayList<String> list = b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            return list == null || list.isEmpty() || list.get(0) == null ? "" : list.get(0);
        }

        @Override
        public void onReadyForSpeech(Bundle params) {}

        @Override
        public void onBeginningOfSpeech() {}

        @Override
        public void onRmsChanged(float db) {
            JSObject o = new JSObject();
            o.put("level", Math.max(0.0, Math.min(1.0, db / 10.0)));
            send(o);
        }

        @Override
        public void onBufferReceived(byte[] buffer) {}

        @Override
        public void onEndOfSpeech() {}

        @Override
        public void onPartialResults(Bundle b) {
            String text = first(b);
            if (!text.isEmpty()) {
                JSObject o = new JSObject();
                o.put("text", text);
                send(o);
            }
        }

        @Override
        public void onResults(Bundle b) {
            JSObject o = new JSObject();
            o.put("text", first(b));
            o.put("final", true);
            send(o);
            end();
        }

        @Override
        public void onError(int code) {
            String text;
            if (code == SpeechRecognizer.ERROR_NO_MATCH || code == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) text = "Nic jsem neslyšel.";
            else if (code == SpeechRecognizer.ERROR_NETWORK || code == SpeechRecognizer.ERROR_NETWORK_TIMEOUT || code == SpeechRecognizer.ERROR_SERVER) text =
                "Diktování teď nemá internet. Pro diktování bez signálu si v aplikaci Google stáhněte češtinu.";
            else if (code == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) text = "Povolte Úkolixu mikrofon v nastavení telefonu.";
            else text = "Diktování se přerušilo. Zkuste to znovu.";
            JSObject o = new JSObject();
            o.put("error", text);
            send(o);
            end();
        }

        @Override
        public void onEvent(int type, Bundle params) {}
    }

    // ---- čtení nahlas
    @PluginMethod
    public void speak(PluginCall call) {
        endSpeech();
        speaking = call;
        if (ttsReady) {
            say(call);
            return;
        }
        if (tts != null) return; // hlas se právě připravuje, přečte poslední požadavek
        tts = new TextToSpeech(getContext(), (status) -> {
            if (status != TextToSpeech.SUCCESS) {
                endSpeech();
                tts = null;
                return;
            }
            ttsReady = true;
            tts.setLanguage(new Locale("cs", "CZ"));
            tts.setOnUtteranceProgressListener(
                new UtteranceProgressListener() {
                    @Override
                    public void onStart(String id) {}

                    @Override
                    public void onDone(String id) {
                        if (speaking != null && id.equals(speaking.getCallbackId())) endSpeech();
                    }

                    @Override
                    public void onError(String id) {
                        endSpeech();
                    }
                }
            );
            if (speaking != null) say(speaking);
        });
    }

    private void say(PluginCall call) {
        if (tts.speak(call.getString("text", ""), TextToSpeech.QUEUE_FLUSH, null, call.getCallbackId()) != TextToSpeech.SUCCESS) endSpeech();
    }

    private void endSpeech() {
        PluginCall c = speaking;
        speaking = null;
        if (c != null) c.resolve();
    }

    @PluginMethod
    public void hush(PluginCall call) {
        if (tts != null && ttsReady) tts.stop();
        endSpeech();
        call.resolve();
    }

    // ---- widget
    /** Otevře vytáčení s vyplněným číslem. Zavolá až člověk sám, aplikace volat nesmí. */
    @PluginMethod
    public void callNumber(PluginCall call) {
        String number = call.getString("number", "");
        if (number == null || !number.matches("\\+?\\d{9,15}")) {
            call.reject("Tohle není telefonní číslo.");
            return;
        }
        try {
            getActivity().startActivity(new Intent(Intent.ACTION_DIAL, android.net.Uri.parse("tel:" + number)));
            call.resolve();
        } catch (Exception e) {
            call.reject("V tomhle zařízení nejde volat.");
        }
    }

    @PluginMethod
    public void setWidget(PluginCall call) {
        WidgetData.setColors(getContext(), call.getString("colors", "{}"));
        WidgetData.save(getContext(), call.getString("json", "[]"));
        call.resolve();
    }

    @PluginMethod
    public void takeQueue(PluginCall call) {
        JSObject o = new JSObject();
        o.put("queue", WidgetData.takeQueue(getContext(), "queue"));
        o.put("back", WidgetData.takeQueue(getContext(), "back"));
        call.resolve(o);
    }

    // ---- kalendář v telefonu (synchronizuje se do Googlu sám)
    /** Kalendáře, do kterých jde zapisovat. S ask=true si nejdřív řekne o povolení. */
    @PluginMethod
    public void calendars(PluginCall call) {
        if (getPermissionState("calendar") != PermissionState.GRANTED && Boolean.TRUE.equals(call.getBoolean("ask", false))) {
            requestPermissionForAlias("calendar", call, "calendarsResult");
            return;
        }
        calendarsResult(call);
    }

    @PermissionCallback
    private void calendarsResult(PluginCall call) {
        boolean granted = getPermissionState("calendar") == PermissionState.GRANTED;
        JSObject o = new JSObject();
        o.put("granted", granted);
        JSArray list = new JSArray();
        if (granted) {
            String[] want = { "_id", CalendarContract.Calendars.CALENDAR_DISPLAY_NAME, CalendarContract.Calendars.ACCOUNT_NAME, CalendarContract.Calendars.ACCOUNT_TYPE, CalendarContract.Calendars.IS_PRIMARY, CalendarContract.Calendars.SYNC_EVENTS };
            String where = CalendarContract.Calendars.CALENDAR_ACCESS_LEVEL + ">=" + CalendarContract.Calendars.CAL_ACCESS_CONTRIBUTOR;
            try (Cursor c = getContext().getContentResolver().query(CalendarContract.Calendars.CONTENT_URI, want, where, null, "_id")) {
                while (c != null && c.moveToNext()) {
                    JSObject k = new JSObject();
                    k.put("id", c.getString(0));
                    k.put("name", c.getString(1));
                    k.put("account", c.getString(2));
                    k.put("google", "com.google".equals(c.getString(3)));
                    k.put("primary", c.getInt(4) == 1);
                    k.put("synced", c.getInt(5) == 1);
                    list.put(k);
                }
            } catch (Exception e) {
                call.reject("Kalendáře v telefonu nejdou přečíst.", e);
                return;
            }
        }
        o.put("list", list);
        call.resolve(o);
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        getActivity().startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName())));
        call.resolve();
    }

    /** Požádá telefon, ať nový záznam pošle do Googlu hned. */
    private void push(ContentResolver r, long calendar) {
        String[] want = { CalendarContract.Calendars.ACCOUNT_NAME, CalendarContract.Calendars.ACCOUNT_TYPE };
        try (Cursor c = r.query(ContentUris.withAppendedId(CalendarContract.Calendars.CONTENT_URI, calendar), want, null, null, null)) {
            if (c == null || !c.moveToFirst() || !"com.google".equals(c.getString(1))) return;
            Bundle b = new Bundle();
            b.putBoolean(ContentResolver.SYNC_EXTRAS_MANUAL, true);
            b.putBoolean(ContentResolver.SYNC_EXTRAS_EXPEDITED, true);
            ContentResolver.requestSync(new android.accounts.Account(c.getString(0), c.getString(1)), CalendarContract.AUTHORITY, b);
        } catch (Exception ignored) {
            // telefon to pošle sám později
        }
    }

    @PluginMethod
    public void saveEvent(PluginCall call) {
        if (getPermissionState("calendar") != PermissionState.GRANTED) {
            requestPermissionForAlias("calendar", call, "calendarResult");
            return;
        }
        writeEvent(call);
    }

    @PermissionCallback
    private void calendarResult(PluginCall call) {
        if (getPermissionState("calendar") == PermissionState.GRANTED) writeEvent(call);
        else call.reject("Bez povolení nejde zapisovat do kalendáře.");
    }

    private void writeEvent(PluginCall call) {
        try {
            ContentResolver r = getContext().getContentResolver();
            boolean allDay = Boolean.TRUE.equals(call.getBoolean("allDay", false));
            ContentValues v = new ContentValues();
            v.put(CalendarContract.Events.TITLE, call.getString("title", ""));
            v.put(CalendarContract.Events.DESCRIPTION, call.getString("note", ""));
            v.put(CalendarContract.Events.DTSTART, call.getData().getLong("start"));
            v.put(CalendarContract.Events.DTEND, call.getData().getLong("end"));
            v.put(CalendarContract.Events.ALL_DAY, allDay ? 1 : 0);
            v.put(CalendarContract.Events.EVENT_TIMEZONE, allDay ? "UTC" : TimeZone.getDefault().getID());
            String id = call.getString("id", null);
            if (id == null || r.update(event(id), v, null, null) == 0) {
                String chosen = call.getString("calendar", null);
                long calendar = chosen == null ? findCalendar(r) : Long.parseLong(chosen);
                if (calendar < 0) {
                    call.reject("V telefonu není kalendář, do kterého by šlo zapisovat.");
                    return;
                }
                v.put(CalendarContract.Events.CALENDAR_ID, calendar);
                Uri made = r.insert(CalendarContract.Events.CONTENT_URI, v);
                if (made == null) {
                    call.reject("Zápis do kalendáře se nepovedl.");
                    return;
                }
                id = made.getLastPathSegment();
                push(r, calendar);
            }
            JSObject o = new JSObject();
            o.put("id", id);
            call.resolve(o);
        } catch (Exception e) {
            call.reject("Zápis do kalendáře se nepovedl.", e);
        }
    }

    private static Uri event(String id) {
        return ContentUris.withAppendedId(CalendarContract.Events.CONTENT_URI, Long.parseLong(id));
    }

    private long findCalendar(ContentResolver r) {
        String[] want = { CalendarContract.Calendars._ID, CalendarContract.Calendars.ACCOUNT_TYPE, CalendarContract.Calendars.IS_PRIMARY };
        long best = -1;
        int score = -1;
        try (
            Cursor c = r.query(
                CalendarContract.Calendars.CONTENT_URI,
                want,
                CalendarContract.Calendars.VISIBLE + "=1 AND " + CalendarContract.Calendars.CALENDAR_ACCESS_LEVEL + ">=" + CalendarContract.Calendars.CAL_ACCESS_CONTRIBUTOR,
                null,
                CalendarContract.Calendars._ID
            )
        ) {
            while (c != null && c.moveToNext()) {
                int s = ("com.google".equals(c.getString(1)) ? 2 : 0) + (c.getInt(2) == 1 ? 1 : 0);
                if (s > score) {
                    score = s;
                    best = c.getLong(0);
                }
            }
        }
        return best;
    }

    @PluginMethod
    public void removeEvent(PluginCall call) {
        try {
            if (getPermissionState("calendar") == PermissionState.GRANTED) getContext().getContentResolver().delete(event(call.getString("id", "-1")), null, null);
            call.resolve();
        } catch (Exception e) {
            call.reject("Událost se nepodařilo smazat.", e);
        }
    }

    /** Vysune klávesnici k políčku, které si stránka právě vybrala. */
    /** Nabídne přidání dlaždice do rychlého panelu. Umí to Android 13 a novější. */
    @PluginMethod
    public void addTile(PluginCall call) {
        JSObject out = new JSObject();
        if (android.os.Build.VERSION.SDK_INT < 33) {
            call.resolve(out.put("result", "rucne"));
            return;
        }
        android.app.StatusBarManager m = getContext().getSystemService(android.app.StatusBarManager.class);
        m.requestAddTileService(new android.content.ComponentName(getContext(), DictateTile.class), getContext().getString(R.string.tile_label), android.graphics.drawable.Icon.createWithResource(getContext(), R.drawable.ic_tile_mic), getContext().getMainExecutor(),
            (r) -> call.resolve(out.put("result", r == 2 ? "pridana" : r == 1 ? "je" : r == 0 ? "ne" : "rucne")));
    }

    /** Záloha do Stažených souborů, složka Úkolix. Nechá jen několik posledních. */
    @PluginMethod
    public void saveBackup(PluginCall call) {
        String name = call.getString("name", ""), json = call.getString("json", "");
        int keep = Math.max(2, call.getInt("keep", 8));
        if (!name.matches("Ukolix-zaloha-[0-9-]{10}[.]json") || json.isEmpty()) {
            call.reject("Neplatná záloha.");
            return;
        }
        new Thread(() -> {
            JSObject out = new JSObject();
            try {
                byte[] data = json.getBytes(java.nio.charset.StandardCharsets.UTF_8);
                if (android.os.Build.VERSION.SDK_INT < 29) {
                    java.io.File dir = getContext().getExternalFilesDir("zalohy");
                    try (java.io.OutputStream o = new java.io.FileOutputStream(new java.io.File(dir, name))) {
                        o.write(data);
                    }
                    call.resolve(out.put("where", "složka aplikace Úkolix"));
                    return;
                }
                ContentResolver r = getContext().getContentResolver();
                Uri all = android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI;
                ContentValues v = new ContentValues();
                v.put("_display_name", name);
                v.put("mime_type", "application/json");
                v.put("relative_path", "Download/Ukolix/");
                v.put("is_pending", 1);
                Uri had = null; // druhá záloha za den přepíše tu první
                try (Cursor c = r.query(all, new String[] { "_id" }, "relative_path = ? AND _display_name = ?", new String[] { "Download/Ukolix/", name }, null)) {
                    if (c != null && c.moveToFirst()) had = ContentUris.withAppendedId(all, c.getLong(0));
                }
                Uri to = had != null ? had : r.insert(all, v);
                try (java.io.OutputStream o = r.openOutputStream(to, "wt")) {
                    o.write(data);
                } catch (Exception e) {
                    if (had == null) r.delete(to, null, null);
                    throw e;
                }
                ContentValues done = new ContentValues();
                done.put("is_pending", 0);
                r.update(to, done, null, null);
                try (Cursor c = r.query(all, new String[] { "_id" }, "relative_path = ? AND _display_name LIKE ?", new String[] { "Download/Ukolix/", "Ukolix-zaloha-%" }, "date_added DESC, _id DESC")) {
                    for (int n = 0; c != null && c.moveToNext(); n++) if (n >= keep) r.delete(ContentUris.withAppendedId(all, c.getLong(0)), null, null);
                }
                call.resolve(out.put("where", "Stažené soubory, složka Ukolix"));
            } catch (Exception e) {
                call.reject("Zálohu se nepovedlo uložit.");
            }
        }).start();
    }

    static final String SHARED_PHOTO = "sdilena-fotka";

    /** Vydá sdílenou fotku jednou a hned ji smaže. */
    @PluginMethod
    public void sharedPhoto(PluginCall call) {
        new Thread(() -> {
            java.io.File f = new java.io.File(getContext().getCacheDir(), SHARED_PHOTO);
            JSObject out = new JSObject();
            try (java.io.InputStream in = new java.io.FileInputStream(f)) {
                java.io.ByteArrayOutputStream all = new java.io.ByteArrayOutputStream();
                byte[] part = new byte[65536];
                for (int n; (n = in.read(part)) > 0; ) all.write(part, 0, n);
                out.put("data", android.util.Base64.encodeToString(all.toByteArray(), android.util.Base64.NO_WRAP));
            } catch (Exception e) {
                out.put("data", "");
            }
            f.delete();
            call.resolve(out);
        }).start();
    }

    /** Pruhy nahoře a dole mají stejnou barvu jako aplikace, i když si člověk vybere jiný vzhled než telefon. */
    @PluginMethod
    public void bars(PluginCall call) {
        boolean dark = Boolean.TRUE.equals(call.getBoolean("dark", false));
        getActivity().runOnUiThread(() -> {
            android.view.Window w = getActivity().getWindow();
            w.setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(dark ? 0xFF151619 : 0xFFFFFFFF));
            androidx.core.view.WindowInsetsControllerCompat c = androidx.core.view.WindowCompat.getInsetsController(w, w.getDecorView());
            c.setAppearanceLightStatusBars(!dark);
            c.setAppearanceLightNavigationBars(!dark);
            call.resolve();
        });
    }

    @PluginMethod
    public void keyboard(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            android.view.View web = getBridge().getWebView();
            web.requestFocus();
            android.view.inputmethod.InputMethodManager m = (android.view.inputmethod.InputMethodManager) getContext().getSystemService(android.content.Context.INPUT_METHOD_SERVICE);
            if (m != null) m.showSoftInput(web, 0);
            call.resolve();
        });
    }

    /** Klíč, se kterým widget synchronizuje sám. Prázdný ho vypne (odhlášení). */
    @PluginMethod
    public void setWidgetKey(PluginCall call) {
        String url = call.getString("url", ""), key = call.getString("key", "");
        boolean debug = (getContext().getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        if (key.isEmpty()) {
            WidgetSync.stop(getContext());
            WidgetData.setKey(getContext(), null, null, null);
        } else if (url.startsWith("https://") || debug) {
            WidgetData.setKey(getContext(), url, key, call.getString("owner", ""));
            WidgetSync.start(getContext());
        }
        call.resolve();
    }

    @PluginMethod
    public void widgetOwner(PluginCall call) {
        String[] key = WidgetData.key(getContext());
        if (key != null) WidgetSync.start(getContext());
        call.resolve(new JSObject().put("owner", key == null ? "" : key[2]).put("key", key == null ? "" : key[1]));
    }

    // ---- aktualizace
    /** Nejnovější verze podle přesměrování na GitHubu. Na rozdíl od jeho rozhraní nemá limit dotazů. */
    @PluginMethod
    public void latest(PluginCall call) {
        new Thread(() -> {
            try {
                java.net.HttpURLConnection http = (java.net.HttpURLConnection) new java.net.URL("https://github.com/LordParek/Ukolix/releases/latest").openConnection();
                http.setInstanceFollowRedirects(false);
                http.setConnectTimeout(15000);
                http.setReadTimeout(15000);
                String to = http.getHeaderField("Location");
                http.disconnect();
                if (to == null || !to.matches(".*/releases/tag/v\\d+\\.\\d+\\.\\d+")) throw new java.io.IOException("Bez verze");
                call.resolve(new JSObject().put("tag", to.substring(to.lastIndexOf('/') + 1)));
            } catch (Exception e) {
                call.reject("Nejde zjistit nová verze.", e);
            }
        }).start();
    }

    @Override
    public void load() {
        if (Content.trial(getContext())) watch();
    }

    /** Připraví výměnu obsahu bez instalace. Výsledek: ok, instalace, vadna. */
    @PluginMethod
    public void prepareContent(PluginCall call) {
        String tag = call.getString("tag", "");
        if (tag == null || !tag.matches("v\\d+\\.\\d+\\.\\d{1,8}")) {
            call.reject("Neplatná verze.");
            return;
        }
        new Thread(() -> {
            try {
                call.resolve(new JSObject().put("result", Content.prepare(getContext(), tag)));
            } catch (Exception e) {
                call.reject("Aktualizaci se nepodařilo stáhnout. Zkontrolujte internet a zkuste to znovu.", e);
            }
        }).start();
    }

    /** Načte připravený obsah hned. Jinak se použije při příštím otevření. */
    @PluginMethod
    public void applyContent(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (!Content.swap(getContext())) {
                call.reject("Nová verze ještě není připravená.");
                return;
            }
            call.resolve();
            showContent();
            watch();
        });
    }

    @PluginMethod
    public void contentOk(PluginCall call) {
        Content.ok(getContext());
        call.resolve();
    }

    private void showContent() {
        String path = Content.path(getContext());
        getContext().getSharedPreferences(com.getcapacitor.plugin.WebView.WEBVIEW_PREFS_NAME, android.content.Context.MODE_PRIVATE).edit().putString(com.getcapacitor.plugin.WebView.CAP_SERVER_PATH, path).commit();
        bridge.getWebView().clearCache(true);
        if (path.isEmpty()) bridge.setServerAssetPath("public");
        else bridge.setServerBasePath(path);
    }

    /** Když se nový obsah do chvíle neukáže, vrátí se předchozí. */
    private void watch() {
        bridge.getWebView().postDelayed(() -> {
            if (!Content.trial(getContext())) return;
            if (hidden) {
                watch();
                return;
            }
            Content.back(getContext());
            showContent();
        }, 25000);
    }

    /** Stáhne novou verzi předem, aby ťuknutí na Aktualizovat rovnou otevřelo instalaci. */
    @PluginMethod
    public void prepareUpdate(PluginCall call) {
        get(call, (file) -> call.resolve());
    }

    @PluginMethod
    public void canInstall(PluginCall call) {
        call.resolve(new JSObject().put("ok", getContext().getPackageManager().canRequestPackageInstalls()));
    }

    /** Otevře běžné instalační okno telefonu. Bez povolení instalovat nejdřív to správné místo v nastavení. */
    @PluginMethod
    public void update(PluginCall call) {
        if (!getContext().getPackageManager().canRequestPackageInstalls()) {
            getActivity().startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName())));
            call.resolve(new JSObject().put("allow", true));
            return;
        }
        get(call, (file) -> getActivity().runOnUiThread(() -> {
            try {
                getActivity().startActivity(Updater.open(getContext(), file));
                call.resolve(new JSObject());
            } catch (RuntimeException e) {
                call.reject("Telefon instalaci neotevřel. Zkuste to znovu.", e);
            }
        }));
    }

    private void get(PluginCall call, java.util.function.Consumer<java.io.File> then) {
        String tag = call.getString("tag", "");
        if (tag == null || !tag.matches("v\\d+\\.\\d+\\.\\d+")) {
            call.reject("Neplatná verze.");
            return;
        }
        new Thread(() -> {
            java.io.File file;
            try {
                file = Updater.download(getContext(), tag, (percent) -> notifyListeners("update", new JSObject().put("percent", percent)));
            } catch (Exception e) {
                call.reject("Aktualizaci se nepodařilo stáhnout. Zkontrolujte internet a zkuste to znovu.", e);
                return;
            }
            then.accept(file);
        }).start();
    }

    @Override
    protected void handleOnStart() {
        super.handleOnStart();
        hidden = false;
    }

    /** Po odchodu z aplikace se nikdy neposlouchá. */
    @Override
    protected void handleOnStop() {
        hidden = true;
        if (recognizer != null) {
            release();
            notifyListeners("speech", new JSObject().put("error", "Diktování skončilo, protože jste odešli z aplikace."));
        }
        super.handleOnStop();
    }

    @Override
    protected void handleOnDestroy() {
        release();
        if (tts != null) tts.shutdown();
        super.handleOnDestroy();
    }
}
