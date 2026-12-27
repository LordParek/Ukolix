# Úkolix: jak to zprovoznit

Dělá se to jednou. Všechny tři služby jsou v základu zdarma.

## 1. Supabase (tam budou úkoly)
1. Na supabase.com založte účet a nový projekt, oblast Frankfurt. Heslo k databázi si uložte.
2. **SQL Editor**: vložte celý soubor `supabase/schema.sql` a dejte Run.
3. **Authentication > Sign In / Providers > Email**: vypněte *Confirm email*.
4. **Project Settings > API**: zkopírujte adresu projektu (URL) a veřejný klíč (anon nebo publishable). Patří do `src/config.ts`. Klíč *service_role* nikomu nedávejte. Kontrola: `node overit.mjs`.

## 2. Groq (rozumí češtině)
1. Na console.groq.com založte účet a vytvořte API klíč.
2. V Supabase otevřete **Edge Functions**, založte funkci `porozumet`, vložte do ní `supabase/functions/porozumet/index.ts` a nasaďte. V nastavení funkce vypněte *Verify JWT*, přihlášení si funkce ověřuje sama.
3. V Supabase v **Edge Functions > Secrets** přidejte `GROQ_API_KEY` s tím klíčem.

Groq není nutný. Bez něj se na počítači řeč přepisuje přímo v něm (čeština se jednou stáhne, asi 670 MB) a na Androidu ji přepisuje telefon. Aplikace pak jen rozumí jednodušším větám. Diktování ve webové verzi (iPhone) Groq potřebuje.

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
