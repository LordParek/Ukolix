# Vydáno 29. 12. 2026 večer
- Nákupní seznam: skupina s kind = list, položky jsou řádky v tasks bez termínu, mimo úkoly, widget a připomínky (alive() je vynechává, items() vrací). Jednoduché věty řeší shop.ts bez internetu, ostatní akce buy a bought od umělé inteligence.
- Vysypat hlavu (dump.tsx): až 5 minut nahrávky, vždy přes Whisper v cloudu, pokyny dumpRules. Nic se neukládá samo.
- Odkládání: tasks.moves, počítá se posun z dneška nebo dřívějška na pozdější den, od tří se zeptá stuck.tsx, každá odpověď nuluje.
- Záloha (backup.ts): týdně do Dokumenty/Úkolix zálohy (Windows) a Stažené/Ukolix (Android), 8 posledních; Google Disk přes drive.file (v Google Cloud musí být zapnuté Google Drive API). Obnova jen doplní chybějící.
- Zapomenuté heslo: hotové v aplikaci i nasazení, zapne se, až budou v GitHubu tajné údaje GMAIL_ADDRESS a GMAIL_APP_PASSWORD (vestavěná pošta Supabase píše jen členům projektu a u nových projektů nejde měnit text). Změna hesla v Nastavení funguje bez e-mailu.
- Dlaždice v rychlém panelu (DictateTile). Ze zamčeného telefonu se nejdřív odemyká.
- Uživatel odmítl plánování a přeplánování dne. Napojení na Jiru chce probrat později podrobně.
- Úkol z fotky: tlačítko Foto dole v mobilu (Nastavení se přesunulo dolů vpravo), na počítači ikona, Ctrl + V nebo přetažení. Čte Gemma-4 přes funkci porozumet (images), termín musí být doložený opsaným údajem, ukládá se až po potvrzení. Zkouška na smyšlených dokladech 10/10. Fotka se k úkolu neukládá. V Androidu jde fotku i sdílet do Úkolixu (galerie, WhatsApp). Kvůli fotoaparátu se změnil android/, takže tahle verze se musí jednou nainstalovat.
- Napojení na Claude, ChatGPT a Gemini: serverová funkce ai (protokol MCP, tajná adresa …/ai/<klíč>, v databázi jen otisk, jedna na člověka). V Nastavení část Claude, ChatGPT a Gemini. Umí vypsat, přidat, upravit, dokončit, vrátit a smazat úkol. Claude i zdarma, ChatGPT jen placený a možná jen čtení, Gemini v Evropě nejisté.
- Zatím jen v aplikaci: připomínku k úkolu od asistenta si telefon nastaví, až se Úkolix v telefonu otevře.

# Vydáno 29. 12. 2026 odpoledne
- Nový vzhled Klid (uživatel vybral z pěti návrhů): černobílý základ, červený mikrofon, písmo Instrument Sans, řádky bez karet, dnešek podle části dne, kroužek s počtem. Uložit zelené, Dokončeno modré. Ikona: ikony/kresli.py, nasazená varianta D (Ú, kde čárku tvoří červený mikrofon).
- Nápověda při diktování (hint.tsx), jde skrýt a zapamatuje si to.
- Android: výměna obsahu bez instalace (Content.java, Ukolix-Obsah.zip podepsaný klíčem aplikace, verze.json s otiskem části v telefonu). Když se změní cokoli v android/ nebo doplňky Capacitoru, otisk nesedí a nabídne se běžná instalace. Vadný obsah se sám vrátí.

# Vydáno 29. 12. 2026 dopoledne
- Připomínka bez reakce přijde ještě jednou (výchozí za hodinu, v Nastavení) a dost. Tlačítka Dokončeno, Posunout, Nechat být v mobilu i na Windows; Posunout: o 15 minut až 3 hodiny, na zítra, vlastní den a čas.
- Připomínky v mobilu vibrují (nový kanál pripominky, starý kanál ukoly vibrace neměl).
- Windows: v okénku po Ctrl + mezerník je tlačítko Otevřít Úkolix, stačí i Enter.
- Windows: Ctrl + Shift + mezerník otevře nebo schová okno (když je obsazená, vezme se další volná). V Nastavení jde zmáčknout vlastní. Uživatel nechce Ctrl + Shift + U a Ctrl + Alt + mezerník mu obsadil Claude.

# Vydáno 28. 12. 2026 odpoledne
- Aktualizace v mobilu: stáhne se předem v aplikaci a otevře se běžné instalační okno. Tlačítko „V prohlížeči“ zrušené. Vyzkoušeno na emulátoru i bez povolení instalace a po zrušení.
- Co je nového: src/novinky.json, nový záznam (s vlastním id) přidat nahoru při každé verzi. Ukáže se jen to, co člověk ještě nemá.
- Widget ukazuje skupinu v její barvě.
- Po diktování a po odchodu z aplikace se uvolní rozpoznávání řeči (uživateli přestalo fungovat Hey Google).

# Vydáno 28. 12. 2026
Další úpravy se zase sbírají ve větvi priste a vydají se najednou, až to uživatel řekne.
- Popis v náhledu při diktování (jeden i víc úkolů), dlouhý přepis se zmenší.
- Každá skupina má svou barvu (štítek, záložky, nadpisy sloupců) a jde změnit ve Skupinách.
- Náhled před uložením jde celý upravit ručně: název, popis, skupina, priorita, termín, upozornění, kalendář, opakování. U víc úkolů jde některý vynechat.
- Živý widget na Androidu: odškrtnutí se odešle a změny se stáhnou i bez otevřené aplikace (vyzkoušeno na emulátoru). Po vydání ověřit funkci widget.
- Připomínka úkolů bez termínu: v Nastavení denně, týdně nebo měsíčně, den a hodina (výchozí neděle 18:00), procházení i hlasem.
- V upozornění na Androidu tlačítko Za hodinu.
- Porozumění: nové pokyny a příklady, kratší odpovědi, na počítači se přemýšlí souběžně s druhým přepisem, učení z ručních oprav.
- V úkolu je vidět celý popis. Telefon z popisu se ukáže ve vlastním řádku a v mobilu ťuknutí otevře vytáčení s vyplněným číslem. Uživatel nechce, aby se volalo rovnou.
- V úkolu zelené Uložit a výrazné modré Dokončeno místo Hotovo.

# Co přidat příště
Odsouhlasené, začne se, až bude na počítači i v mobilu verze 1.0.12 s aktualizacemi:
1. Úkol pro druhého člověka ve sdílené skupině: kdo ho má na starost, i hlasem, a kdo ho splnil.
   Upozornění na iPhonu vyžaduje spuštěnou webovou verzi přidanou na plochu a web push.
   Na Androidu upozornění na cizí změnu při zavřené aplikaci zatím nechodí.
2. Tlačítka v upozornění na Windows (na Androidu jsou Hotovo, Za hodinu a Na zítra).
3. Šablony úkolů: jednou uložený checklist, potom stačí říct „kolaudace podle šablony“. Uživatel chtěl nechat na potom.

Známé omezení: upozornění na úkol přidaný z počítače se v telefonu naplánuje, až se v něm aplikace otevře.

Jen nápady, bez rozhodnutí: připomínka podle místa, fotka k úkolu.

# Před vydáním do světa (zatím jen seznam)
- Google: ověření aplikace (nad 100 lidí), k němu vlastní web a zásady ochrany osobních údajů.
- iPhone: vlastní aplikace, placený vývojářský účet Apple. Zápis rovnou do iCloudu, bez zpoždění odběru.
- Android: Obchod Play. Tam se nesmí používat vlastní aktualizace ze stránky (oprávnění REQUEST_INSTALL_PACKAGES).
- Windows: podpis aplikace, aby zmizelo modré varování.
- Účty: potvrzování e-mailem, zapomenuté heslo, smazání účtu v aplikaci. Bezplatné limity Supabase a Cloudflare.
