package cz.ukolix.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.SigningInfo;
import com.getcapacitor.plugin.WebView;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.PublicKey;
import java.security.Signature;
import java.security.cert.CertificateFactory;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import org.json.JSONObject;

/**
 * Obsah aplikace (obrazovky a chování) se umí vyměnit bez instalace. Přijme se jen balíček podepsaný stejným klíčem jako
 * aplikace a jen když sedí k nainstalované části. Dokud se nový obsah v pořádku neukáže, je na zkoušku a umí se vrátit.
 */
final class Content {
    private Content() {}

    private static SharedPreferences store(Context c) {
        return c.getSharedPreferences("ukolix_obsah", Context.MODE_PRIVATE);
    }

    private static File root(Context c) {
        return new File(c.getFilesDir(), "obsah");
    }

    private static File dir(Context c, int build) {
        return new File(root(c), String.valueOf(build));
    }

    /** Před načtením okna: použije připravený obsah, nebo se vrátí, když se nový dvakrát neukázal. */
    static synchronized void start(Context c) {
        SharedPreferences s = store(c);
        int apk = BuildConfig.VERSION_CODE;
        if (s.getInt("apk", 0) != apk) { // nová instalace má vlastní, novější obsah
            wipe(root(c));
            s.edit().clear().putInt("apk", apk).commit();
        }
        if (s.getInt("next", 0) > 0) swap(c);
        else if (s.getBoolean("trial", false)) {
            int tries = s.getInt("tries", 0) + 1;
            if (tries > 2) back(c);
            else s.edit().putInt("tries", tries).commit();
        }
        int now = s.getInt("now", 0);
        if (now > 0 && !new File(dir(c, now), "index.html").exists()) {
            now = 0;
            s.edit().putInt("now", 0).putInt("good", 0).putBoolean("trial", false).commit();
        }
        c.getSharedPreferences(WebView.WEBVIEW_PREFS_NAME, Context.MODE_PRIVATE).edit().putString(WebView.CAP_SERVER_PATH, path(c)).commit();
    }

    /** Složka s obsahem, prázdné znamená ten z instalace. */
    static String path(Context c) {
        int now = store(c).getInt("now", 0);
        return now > 0 ? dir(c, now).getPath() : "";
    }

    static boolean trial(Context c) {
        return store(c).getBoolean("trial", false);
    }

    static synchronized boolean swap(Context c) {
        SharedPreferences s = store(c);
        int next = s.getInt("next", 0);
        if (next == 0) return false;
        s.edit().putInt("now", next).putInt("next", 0).putBoolean("trial", true).putInt("tries", 0).commit();
        return true;
    }

    static synchronized void back(Context c) {
        SharedPreferences s = store(c);
        s.edit().putInt("bad", s.getInt("now", 0)).putInt("now", s.getInt("good", 0)).putBoolean("trial", false).putInt("tries", 0).commit();
    }

    /** Nový obsah se ukázal, starší už není potřeba. */
    static synchronized void ok(Context c) {
        SharedPreferences s = store(c);
        if (!s.getBoolean("trial", false)) return;
        int now = s.getInt("now", 0);
        s.edit().putInt("good", now).putBoolean("trial", false).putInt("tries", 0).commit();
        File[] all = root(c).listFiles();
        if (all != null) for (File f : all) if (!f.getName().equals(String.valueOf(now)) && !f.getName().equals(String.valueOf(s.getInt("next", 0)))) wipe(f);
    }

    /** Stáhne a ověří obsah. Vrací "ok", "instalace" (změnila se i část v telefonu) nebo "vadna" (už se jednou neukázala). */
    static synchronized String prepare(Context c, String tag) throws Exception {
        SharedPreferences s = store(c);
        int build = Integer.parseInt(tag.substring(tag.lastIndexOf('.') + 1));
        if (s.getInt("bad", 0) == build) return "vadna";
        if (s.getInt("next", 0) == build) return "ok";
        if (s.getInt("full", 0) == build) return "instalace"; // už zjištěno, znovu se nestahuje
        root(c).mkdirs();
        File zip = new File(root(c), "stazeno.zip"), sig = new File(root(c), "stazeno.podpis"), part = new File(root(c), "rozbaleno");
        try {
            if (!Updater.fetch(c, tag, "Ukolix-Obsah.podpis", sig, null) || !Updater.fetch(c, tag, "Ukolix-Obsah.zip", zip, null)) return "instalace";
            if (!signed(c, zip, sig)) throw new IOException("Podpis nesedí");
            wipe(part);
            unzip(zip, part);
            JSONObject has = new JSONObject(read(new FileInputStream(new File(part, "verze.json")))), mine = new JSONObject(read(c.getAssets().open("public/verze.json")));
            if (has.getInt("build") != build || !new File(part, "index.html").exists()) throw new IOException("Balíček nesedí k verzi");
            if (!has.getString("native").equals(mine.getString("native"))) {
                s.edit().putInt("full", build).commit();
                return "instalace";
            }
            wipe(dir(c, build));
            if (!part.renameTo(dir(c, build))) throw new IOException("Nejde uložit");
            s.edit().putInt("next", build).commit();
            return "ok";
        } finally {
            zip.delete();
            sig.delete();
            wipe(part);
        }
    }

    /** Podpis musí být od stejného klíče, kterým je podepsaná nainstalovaná aplikace. */
    private static boolean signed(Context c, File zip, File sig) throws Exception {
        android.content.pm.Signature[] certs;
        PackageManager pm = c.getPackageManager();
        if (android.os.Build.VERSION.SDK_INT >= 28) {
            SigningInfo info = pm.getPackageInfo(c.getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES).signingInfo;
            certs = info == null ? null : info.getApkContentsSigners();
        } else {
            PackageInfo info = pm.getPackageInfo(c.getPackageName(), PackageManager.GET_SIGNATURES);
            certs = info.signatures;
        }
        if (certs == null || certs.length != 1) return false;
        PublicKey key = CertificateFactory.getInstance("X.509").generateCertificate(new ByteArrayInputStream(certs[0].toByteArray())).getPublicKey();
        Signature check = Signature.getInstance(key.getAlgorithm().equals("EC") ? "SHA256withECDSA" : "SHA256withRSA");
        check.initVerify(key);
        try (InputStream in = new FileInputStream(zip)) {
            byte[] b = new byte[65536];
            for (int n; (n = in.read(b)) > 0;) check.update(b, 0, n);
        }
        return check.verify(bytes(new FileInputStream(sig)));
    }

    private static void unzip(File zip, File to) throws IOException {
        String base = to.getCanonicalPath() + File.separator;
        long left = 60_000_000;
        try (ZipInputStream in = new ZipInputStream(new FileInputStream(zip))) {
            byte[] b = new byte[65536];
            for (ZipEntry e; (e = in.getNextEntry()) != null;) {
                File f = new File(to, e.getName());
                if (!f.getCanonicalPath().startsWith(base) && !e.isDirectory()) throw new IOException("Špatná cesta v balíčku");
                if (e.isDirectory()) continue;
                f.getParentFile().mkdirs();
                try (OutputStream out = new FileOutputStream(f)) {
                    for (int n; (n = in.read(b)) > 0;) {
                        if ((left -= n) < 0) throw new IOException("Moc velký balíček");
                        out.write(b, 0, n);
                    }
                }
            }
        }
    }

    private static byte[] bytes(InputStream from) throws IOException {
        try (InputStream in = from; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] b = new byte[8192];
            for (int n; (n = in.read(b)) > 0;) out.write(b, 0, n);
            return out.toByteArray();
        }
    }

    private static String read(InputStream in) throws IOException {
        return new String(bytes(in), StandardCharsets.UTF_8);
    }

    private static void wipe(File f) {
        File[] in = f.listFiles();
        if (in != null) for (File x : in) wipe(x);
        f.delete();
    }
}
