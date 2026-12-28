// Skript, který si člověk vloží do svého účtu Google. Zapisuje do jeho kalendáře a poslouchá jen toho, kdo zná klíč.
export const script = (key: string) => `// Úkolix: zápis úkolů do vašeho Google kalendáře. Klíč nikomu neposílejte.
const KLIC = '${key}';

function doGet() { return ContentService.createTextOutput('Úkolix je připravený. Tuhle adresu vložte do aplikace.'); }

function doPost(e) {
  const zamek = LockService.getScriptLock();
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.klic !== KLIC) return odpoved({ chyba: 'Skript má jiný klíč. Zkopírujte ho z aplikace znovu a nasaďte.' });
    const kalendar = CalendarApp.getDefaultCalendar();
    if (d.typ === 'test') return odpoved({ ok: true, kalendar: kalendar.getName() });
    zamek.waitLock(20000);
    const pamet = PropertiesService.getScriptProperties(), kde = 'u:' + d.id, zapis = JSON.parse(pamet.getProperty(kde) || 'null');
    let udalost = zapis ? kalendar.getEventById(zapis.e) : null;
    if (d.typ === 'smazat') {
      if (udalost) { try { udalost.deleteEvent(); } catch (x) { /* už je smazaná */ } }
      pamet.deleteProperty(kde);
      return odpoved({ ok: true });
    }
    if (d.typ !== 'zapsat') return odpoved({ chyba: 'Neznámý požadavek.' });
    if (zapis && zapis.t > d.zmena) return odpoved({ ok: true }); // novější změna už tu je
    const c = d.den.split('-').map(Number), den = new Date(c[0], c[1] - 1, c[2]), od = new Date(d.od), az = new Date(d.az);
    if (udalost) {
      try {
        udalost.setTitle(d.nazev); udalost.setDescription(d.popis);
        if (d.od) udalost.setTime(od, az); else udalost.setAllDayDate(den);
      } catch (x) { udalost = null; } // v kalendáři ji někdo smazal
    }
    if (!udalost) udalost = d.od ? kalendar.createEvent(d.nazev, od, az, { description: d.popis }) : kalendar.createAllDayEvent(d.nazev, den, { description: d.popis });
    pamet.setProperty(kde, JSON.stringify({ e: udalost.getId(), t: d.zmena }));
    return odpoved({ ok: true });
  } catch (x) {
    return odpoved({ chyba: String(x && x.message || x) });
  } finally { zamek.releaseLock(); }
}

function odpoved(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
`;
