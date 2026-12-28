# Úkolix: jak to zprovoznit

Dělá se to jednou. Všechny tři služby jsou v základu zdarma.

## 1. Supabase (tam budou úkoly)
1. Na supabase.com založte účet a nový projekt, oblast Frankfurt. Heslo k databázi si uložte.
2. **SQL Editor**: vložte celý soubor `supabase/schema.sql` a dejte Run.
3. **Authentication > Sign In / Providers > Email**: vypněte *Confirm email*.
4. **Project Settings > API**: zkopírujte adresu projektu (URL) a veřejný klíč (anon nebo publishable). Patří do `src/config.ts`. Klíč *service_role* nikomu nedávejte. Kontrola: `node overit.mjs`.

## 2. Umělá inteligence (rozumí češtině)
Stačí jedna služba, obě mají bezplatnou úroveň.
- **Cloudflare Workers AI:** dash.cloudflare.com > Workers AI > Use REST API. Vytvořte token a zkopírujte Account ID. Do Supabase **Edge Functions > Secrets** přidejte `CF_API_TOKEN` a `CF_ACCOUNT_ID`.
- **Groq:** console.groq.com, API klíč uložte jako `GROQ_API_KEY`.

V Supabase v **Edge Functions** nasaďte funkci `porozumet` (obsah `supabase/functions/porozumet/index.ts`) a vypněte u ní Verify JWT.

Bez nich se na počítači řeč přepisuje přímo v něm (čeština se jednou stáhne, asi 670 MB) a na Androidu ji přepisuje telefon. Aplikace pak jen rozumí jednodušším větám. Diktování ve webové verzi (iPhone) jednu z těchto služeb potřebuje.

## 3. GitHub (vyrobí instalace)
1. Založte repozitář `ukolix` a nahrajte do něj tento projekt.
2. **Settings > Secrets and variables > Actions**
   - Secrets: `ANDROID_KEYSTORE`, `ANDROID_PASSWORD` (ze souboru s klíčem)
3. Po každé změně se samo sestaví nové vydání. Najdete ho v **Releases**: `Ukolix-Windows.exe` a `Ukolix-Android.apk`.

## 4. Webová verze pro iPhone
Ve veřejném repozitáři zapněte **Settings > Pages > Source: GitHub Actions** a přidejte proměnnou `WEB` s hodnotou `1`.
Adresu otevřete v Safari a dejte Sdílet > Přidat na plochu.

## 5. Nakonec
Až si oba založíte účet v aplikaci, vypněte v Supabase **Allow new users to sign up**. Nikdo cizí se pak nezaregistruje.

## Pro vývoj
`npm ci`, `npm test`, `npm run build`, `node tests/ui.mjs`. Je potřeba Node 24.

## Server a kalendáře
Server se nasazuje sám při každé změně, když jsou v GitHubu (Settings > Secrets and variables > Actions) tyhle tajné údaje:
- `SUPABASE_ACCESS_TOKEN`: supabase.com/dashboard/account/tokens
- `GOOGLE_CLIENT_ID` a `GOOGLE_CLIENT_SECRET`: Google Cloud, klient OAuth typu Webová aplikace. Adresa pro přesměrování: `https://iqffewaohetyunftlvcx.supabase.co/functions/v1/kalendar`. Rozsah: `calendar.app.created`. Zapnout Google Calendar API a aplikaci přepnout do produkce, jinak přihlášení po týdnu vyprší.
