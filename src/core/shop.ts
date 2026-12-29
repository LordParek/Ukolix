/** Nákupní seznam: jednoduché věty vyřídí aplikace hned sama a bez internetu, zbytek dostane umělá inteligence. */
import { norm } from './parse';
import type { Action } from './types';

const FILL = /^(a|i|taky|take|jeste|uz|no|tak|hele|prosim|to|ty|ten|tu|te|jsem|jsme|si|mi|nam|v|ve|do|na|z|ze|ks|kus|kusy|kusu|odskrtni|odskrtnout|odskrtnete|odskrtnul|skrtni|vyskrtni|mam|mame|koupil|koupila|koupili|koupeno|koupene|vzal|vzala|vzali|beru|je|jsou|tam|kosiku|kosik|kosi|nakup|nakupu|nakupniho|nakupnim|seznam|seznamu|hotovo|hotove)$/;
const words = (s: string) => norm(s).split(/[^a-z0-9]+/).filter((w) => w && !/^\d+x?$/.test(w));
/** Stejné slovo v jiném pádě: chleba a chleb ano, máslo a maso ne. */
const near = (a: string, b: string) => { if (a === b) return 2; const max = Math.max(a.length, b.length); let n = 0; while (n < Math.min(a.length, b.length) && a[n] === b[n]) n++; return max >= 4 && n >= (max >= 7 ? max - 2 : max - 1) ? 1 : 0; };
/** Které položky zazněly a která slova k žádné nepatří. */
export function matchItems<T extends { title: string }>(said: string, items: T[]): { hit: T[]; left: string[] } {
  const w = words(said).filter((x) => !FILL.test(x)), used = new Set<string>(), hit: T[] = [];
  const all = items.map((t) => ({ t, w: words(t.title).filter((x) => !FILL.test(x)) })).filter((x) => x.w.length);
  for (const need of [2, 1]) for (const x of all) { if (hit.includes(x.t)) continue; const by = x.w.map((q) => w.find((y) => near(y, q) >= need && (need === 2 || !used.has(y)))); if (by.every(Boolean)) { hit.push(x.t); by.forEach((y) => used.add(y!)); } }
  for (const y of w) { if (used.has(y)) continue; const some = all.filter((x) => !hit.includes(x.t) && x.w.some((q) => near(y, q))); if (some.length === 1) { hit.push(some[0].t); used.add(y); } } // „papír“ stačí na toaletní papír
  return { hit: items.filter((t) => hit.includes(t)), left: w.filter((y) => !used.has(y)) };
}
const nice = (s: string) => { const t = s.trim().replace(/^(a|i|ještě|taky)\s+/i, '').replace(/[.!?…]+$/, '').trim(); return t && t[0].toUpperCase() + t.slice(1, 200); };
/** Položky oddělené čárkou, novým řádkem nebo spojkou a. */
export const splitItems = (s: string) => [...new Set(s.split(/[\n;•]+|,(?!\d)|\s+a\s+(?:taky\s+|ještě\s+)?/i).map(nice).filter(Boolean))].slice(0, 60);

const CHECK = /\b(odskrt\w*|vyskrt\w*|skrtni)\b/, HAVE = /^(no |tak |hele |a |uz )*(mam|mame|koupil\w*|vzal\w*|beru|v kosiku)\b/, PLACE = /\s*\b(?:do|na)\s+(?:nákup\p{L}*(?:\s+seznam\p{L}*)?|nákupn\p{L}*\s+seznam\p{L}*)(?!\p{L})[:,]?\s*/iu;
/** null znamená, že větě nerozumí a má se zeptat umělé inteligence. */
export function shopping(text: string, items: { title: string }[], here: boolean): Action[] | null {
  const l = norm(text).trim();
  if (CHECK.test(l) || (here && HAVE.test(l))) {
    if (here && /\b(vsechno|vse|vsechny)\b/.test(l) && !/\bkrome\b/.test(l)) return items.length ? [{ type: 'bought', checklist: items.map((t) => t.title) }] : null;
    if (/\bkrome\b/.test(l)) return null; const { hit, left } = matchItems(text, items); return hit.length && !left.length ? [{ type: 'bought', checklist: hit.map((t) => t.title) }] : null;
  }
  const place = PLACE.test(text); if (!place && !here) return null;
  if (/\b(smaz|vymaz|odeber|zrus|presun|zmen|vrat|co|kolik|zitra|dnes|pripomen)\w*/.test(l)) return null;
  const rest = text.replace(PLACE, ' ').replace(/^\s*(?:(?:prosím|tak|hele|ještě|taky)[, ]+)*(?:přidej|přidat|dej|napiš|zapiš|hoď|připiš|kup|koupit|koupíme|potřebuj\p{L}*|chci)(?!\p{L})(?:\s+(?:mi|nám|tam|ještě|taky))*\s*/iu, '').trim(); if (!rest) return null;
  const list = splitItems(rest); return list.length > 1 || rest.split(/\s+/).length <= 2 ? [{ type: 'buy', checklist: list }] : null; // víc slov bez čárek rozdělí až umělá inteligence
}
