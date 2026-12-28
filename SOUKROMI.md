# Úkolix: ochrana soukromí
Platí od 28. prosince 2026.

Úkolix je aplikace na úkoly pro počítač a mobil. Data slouží jen k tomu, aby aplikace fungovala. Neprodávají se, nejsou v ní reklamy a nikdo podle nich nesestavuje profily.

## Co se ukládá
- **Účet:** jméno, e-mail a heslo v nečitelné podobě.
- **Úkoly:** názvy, popisy, termíny, skupiny, historie a nastavení. Úkoly ve sdílené skupině vidí její členové.
- **Propojení kalendáře:** jen když si ho zapnete (viz níže).

Účet a úkoly jsou uložené ve službě Supabase. Kopie úkolů je i v zařízení, aby aplikace fungovala bez internetu. Widget na Androidu má vlastní klíč, se kterým načítá a odškrtává jen vaše úkoly; odhlášením přestane platit.

## Diktování
- Na Androidu převádí řeč na text služba rozpoznávání řeči v telefonu, obvykle od Googlu.
- Na počítači se řeč přepisuje v něm. U delších vět se nahrávka pošle i na server k druhému přepisu.
- Text, případně nahrávku, zpracuje služba Cloudflare Workers AI. Spolu s ním dostane seznam nedokončených úkolů, názvy skupin a vaše slova z nastavení, aby poznala, o čem mluvíte. Když nový úkol před uložením ručně opravíte, aplikace si větu a opravu zapamatuje ve vašem účtu a u podobné věty ji přiloží. V Nastavení to jde smazat. Úkolix nahrávky neukládá.

## Google kalendář
Když se přihlásíte přes Google, Úkolix dostane váš e-mail a povolení založit v Google kalendáři vlastní kalendář „Úkolix“ a spravovat události v něm. Do ostatních kalendářů nevidí.
- Zapisuje jen úkoly, u kterých jste kalendář zapnuli.
- Přístupový klíč je na serveru uložený zašifrovaně a aplikace ho nikdy nedostane.
- Propojení zrušíte v Úkolixu v Nastavení tlačítkem Odpojit, nebo na [myaccount.google.com/permissions](https://myaccount.google.com/permissions).
- Údaje z Googlu se používají jen k zápisu do kalendáře. Nepředávají se nikomu dalšímu a neslouží k reklamě ani k trénování umělé inteligence.

Nakládání s údaji získanými z rozhraní Googlu dodržuje [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), včetně požadavků Limited Use.

## Odběr kalendáře (iPhone, Outlook)
Když si vytvoříte adresu pro odběr, uvidí každý, kdo ji má, vaše úkoly zapnuté pro kalendář. Adresu můžete v Nastavení kdykoli zrušit.

## Aktualizace
Aplikace zjišťuje nové verze na GitHubu a jazykový model pro počítač stahuje ze služby Hugging Face. Tyto služby přitom vidí vaši IP adresu, ne vaše úkoly.

## Smazání a dotazy
Úkoly můžete mazat v aplikaci. O výpis nebo úplné smazání účtu a dat požádejte přes [GitHub](https://github.com/LordParek/Ukolix/issues). Zprávy tam jsou veřejné, nepište do nich proto osobní údaje, domluvíme se jinak.

---

## Privacy policy (English summary)
Úkolix is a to-do app. It stores your account (name, email, hashed password) and your tasks in Supabase, only to provide the app. Dictated text, and on desktop sometimes the recording, is processed by Cloudflare Workers AI together with your open tasks, group names, custom words and similar earlier corrections you made; recordings are not stored by Úkolix.

If you sign in with Google, Úkolix receives your email address and permission to create its own secondary calendar and manage events on that calendar only (`calendar.app.created`). It cannot see your other calendars. The access token is stored encrypted on the server. You can disconnect in Settings or at myaccount.google.com/permissions. Google user data is used only to write your tasks to that calendar. It is not sold, shared, used for advertising or used to train AI models.

Úkolix's use and transfer of information received from Google APIs adheres to the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements.
