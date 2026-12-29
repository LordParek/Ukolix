// Rozbor české věty přímo v zařízení. Používá se bez internetu, nebo když umělá inteligence neodpoví.
import { addDays, iso, nextDate, weekday } from './dates';
import type { Action, Repeat } from './types';

export const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export interface Ctx {
  now: Date; groups: string[]; tasks: { n: number; title: string; group: string }[];
  pending?: Action[]; current?: number;
}
const WD = [/^pondel/, /^uter/, /^stred[auyeo]/, /^ctvrt(ek|ku|ky|cich)$/, /^pat(ek|ku|ky|cich)$/, /^sobot/, /^nedel/];
const HOURS: Record<string, number> = { jednu: 1, jedne: 1, jedna: 1, dve: 2, dvou: 2, tri: 3, ctyri: 4, pet: 5, sest: 6, sedm: 7, osm: 8, devet: 9, deset: 10, jedenact: 11, dvanact: 12, trinact: 13, ctrnact: 14, patnact: 15, sestnact: 16, sedmnact: 17, osmnact: 18, devatenact: 19, dvacet: 20 };
const ORDH: Record<string, number> = { jedne: 1, druhe: 2, treti: 3, ctvrte: 4, pate: 5, seste: 6, sedme: 7, osme: 8, devate: 9, desate: 10, jedenacte: 11, dvanacte: 12 };
const MONTHS = ['led', 'unor', 'brez', 'dub', 'kvet', 'cervn', 'cervenc', 'srpn', 'zari', 'rijn', 'listopad', 'prosin'];
const two = (n: number) => String(n).padStart(2, '0');
const num = (w: string) => /^\d+$/.test(w) ? +w : HOURS[w] ?? (w === 'dva' ? 2 : w === 'jeden' || w === 'jednom' ? 1 : NaN);

/** Vytáhne z věty termín, skupinu, prioritu atd. Zbylá slova jsou název úkolu. */
export function read(text: string, ctx: Ctx) {
  const today = iso(ctx.now), a: Action = { type: 'add' }, rest: string[] = [];
  const W = text.trim().replace(/[.!?…]+$/, '').split(/\s+/).filter(Boolean);
  const w = W.map((x) => norm(x).replace(/^[„"(]+|[,;:“")]+$/g, ''));
  let part = '', repeating = false, rep: Repeat | null = null;
  const at = (h: number, m = 0) => { a.time = `${two(h)}:${two(m)}`; };
  const pm = (h: number, exact = false) => (part === 'pm' && h < 12) || (!exact && !part && h < 7) ? h + 12 : h;
  for (let k = 0; k < w.length; k++) { if (/^(odpoledne|vecer)$/.test(w[k])) part = 'pm'; if (/^(rano|dopoledne)$/.test(w[k])) part = 'am'; }
  const group = (x: string) => ctx.groups.find((g) => { const n = norm(g); return n === x || (n.length > 3 && x.length > 3 && x.startsWith(n.slice(0, n.length - 1)) && x.length <= n.length + 3); });

  for (let i = 0; i < w.length; i++) {
    const x = w[i], n = w[i + 1] ?? '', nn = w[i + 2] ?? '';
    const prep = /^(v|ve|na|do|od|ke|k)$/.test(x), y = prep ? n : x, skip = prep ? 1 : 0;
    let m: RegExpMatchArray | null;
    // opakování
    if (/^(kazd[a-z]*|vzdy)$/.test(x)) {
      const wd = WD.findIndex((r) => r.test(n));
      if (wd >= 0) { rep = { freq: 'weekly', days: [wd] }; i++;
        while (/^(a|i)$/.test(w[i + 1] ?? '') && WD.some((r) => r.test(w[i + 2] ?? ''))) { rep.days!.push(WD.findIndex((r) => r.test(w[i + 2]))); i += 2; }
        repeating = true; continue; }
      const f = /^(den|dne)$/.test(n) ? 'daily' : /^tyd/.test(n) ? 'weekly' : /^mesic/.test(n) ? 'monthly' : /^rok/.test(n) ? 'yearly' : null;
      if (f) { rep = { freq: f }; repeating = true; i++; continue; }
      if (/^(rano|vecer)$/.test(n)) { rep = { freq: 'daily' }; repeating = true; continue; }
    }
    if (/^(denne|tydne|mesicne|rocne)$/.test(x)) { rep = { freq: ({ denne: 'daily', tydne: 'weekly', mesicne: 'monthly', rocne: 'yearly' } as const)[x as 'denne'] }; repeating = true; continue; }
    // upozornění
    if (/^(upozorni|pripomen|upozorneni|pripominka)/.test(x) && w.slice(i, i + 5).includes('predem')) {
      const end = w.indexOf('predem', i), mid = w.slice(i + 1, end).filter((q) => !/^(mi|me|to|mne)$/.test(q));
      const q = Number.isNaN(num(mid[0])) ? 1 : num(mid[0]), u = mid[mid.length - 1] ?? '';
      a.remind = /^hod/.test(u) ? q * 60 : /^d(en|ny|ni)/.test(u) ? q * 1440 : q; i = end; continue;
    }
    if (x === 'bez' && /^upozor/.test(n)) { a.remind = -1; i++; continue; }
    if (x === 'bez' && /^termin/.test(n)) { a.clear_date = true; i++; continue; }
    if (x === 'bez' && /^skupin/.test(n)) { a.group = ''; i++; continue; }
    // dny
    if (/^(dnes|dneska|dnesek|dnesni)$/.test(y)) { a.date = today; i += skip; continue; }
    if (/^(zitra|zitrek|zejtra|zejtrek|zitrka)$/.test(y)) { a.date = addDays(today, 1); i += skip; continue; }
    if (/^(pozitri|pozitrek)$/.test(y)) { a.date = addDays(today, 2); i += skip; continue; }
    if (x === 'za') {
      const has = !Number.isNaN(num(n)), q = has ? num(n) : 1, u = has ? nn : n, step = has ? 2 : 1;
      if (/^(den|dny|dni)$/.test(u)) { a.date = addDays(today, q); i += step; continue; }
      if (/^tyd/.test(u)) { a.date = addDays(today, 7 * q); i += step; continue; }
      if (/^mesic/.test(u)) { const d = new Date(ctx.now); d.setMonth(d.getMonth() + q); a.date = iso(d); i += step; continue; }
      if (/^(hodin|minut)/.test(u) || /^pul$/.test(n)) {
        const d = new Date(ctx.now.getTime() + (/^pul$/.test(n) ? 30 : /^hodin/.test(u) ? q * 60 : q) * 6e4);
        a.date = iso(d); at(d.getHours(), d.getMinutes()); i += n === 'pul' ? 2 : step; continue; }
    }
    if (/^pristi$/.test(y) && /^tyd/.test(w[i + 1 + skip] ?? '')) { a.date = addDays(today, 7 - weekday(today)); i += 1 + skip; continue; }
    if (/^(pristi|tento|tuto|tenhle)$/.test(y)) {
      const wd = WD.findIndex((r) => r.test(w[i + 1 + skip] ?? ''));
      if (wd >= 0) { let d = addDays(today, ((wd - weekday(today) + 6) % 7) + 1); if (y === 'pristi' && weekday(d) > weekday(today)) d = addDays(d, 7); a.date = d; i += 1 + skip; continue; }
    }
    if (/^vikend/.test(y)) { a.date = addDays(today, (5 - weekday(today) + 7) % 7); i += skip; continue; }
    const wd = WD.findIndex((r) => r.test(y));
    if (wd >= 0) { a.date = addDays(today, ((wd - weekday(today) + 6) % 7) + 1); i += skip; continue; }
    // 5. ledna, 5.1., 5. 1.
    if ((m = y.match(/^(\d{1,2})\.(?:(\d{1,2})\.?)?$/)) && +m[1] >= 1 && +m[1] <= 31) {
      const q = w[i + 1 + skip] ?? '', name = MONTHS.findIndex((r) => q.startsWith(r)), second = q.match(/^(\d{1,2})\.?$/);
      const mon = m[2] ? +m[2] : name >= 0 ? name + 1 : second && +second[1] <= 12 && /\.$/.test(W[i + 1 + skip]) ? +second[1] : 0;
      if (mon >= 1 && mon <= 12) {
        const yr = ctx.now.getFullYear(); let d = `${yr}-${two(mon)}-${two(+m[1])}`; if (d < today) d = `${yr + 1}${d.slice(4)}`;
        a.date = d; i += skip + (m[2] ? 0 : 1); continue; }
      if (repeating && rep?.freq === 'monthly') { rep.day = +m[1]; i += skip + (/^(den|dne)$/.test(q) ? 1 : 0); continue; }
    }
    // hodiny
    if (/^(v|ve|od|na)$/.test(x) || /^\d{1,2}[:.]\d{2}$/.test(x)) {
      const clock = y.match(/^(\d{1,2})[:.](\d{2})$/);
      if (clock && +clock[1] < 24 && +clock[2] < 60) { at(part === 'pm' && +clock[1] < 12 ? +clock[1] + 12 : +clock[1], +clock[2]); i += skip; if (/^hod/.test(w[i + 1] ?? '')) i++; continue; }
      if (x !== 'na' && n === 'pul' && ORDH[nn]) { let h = ORDH[nn] - 1 || 12; h = part === 'pm' && h < 12 ? h + 12 : !part && h < 6 ? h + 12 : h; at(h % 24, 30); i += 2; continue; }
      if ((n === 'ctvrt' || n === 'trictvrte') && nn === 'na') {
        const h0 = num(w[i + 3] ?? ''); if (!Number.isNaN(h0)) { at(pm(h0) - 1, n === 'ctvrt' ? 15 : 45); i += 3; continue; } }
      if (/^(poledne)$/.test(n)) { at(12); i++; continue; }
      const h = num(n.replace(/\.$/, ''));
      if (prep && !Number.isNaN(h) && h < 24 && (x !== 'na' || /^hod/.test(nn))) {
        i++; let min = 0; if (/^hod/.test(w[i + 1] ?? '')) i++;
        const mm = num(w[i + 1] ?? ''); if (!Number.isNaN(mm) && mm >= 10 && mm < 60 && !/^\D/.test(w[i + 1])) { min = mm; i++; }
        at(pm(h), min); continue; }
    }
    if (/^(rano|dopoledne|odpoledne|vecer)$/.test(y)) { (a as any).soft = ({ rano: 8, dopoledne: 10, odpoledne: 15, vecer: 19 } as any)[y]; i += skip; continue; }
    // priorita
    if (/^(vysok|nizk|stredni)/.test(x) && (/^prior/.test(n) || /^prior/.test(w[i - 1] ?? '') || /,$/.test(W[i]) || i === w.length - 1 || /,$/.test(W[i - 1] ?? ''))) {
      a.priority = x[0] === 'v' ? 3 : x[0] === 'n' ? 1 : 2; if (/^prior/.test(n)) i++; continue; }
    if (/^priorit/.test(x) && /^(vysok|nizk|stredni)/.test(n)) continue;
    if (/^(dulezite|nalehave|spech[aá]?|urgentni)$/.test(x) && (i === w.length - 1 || /,$/.test(W[i]))) { a.priority = 3; continue; }
    // kalendář a skupina
    if (/^kalendar/.test(y)) { a.calendar = true; i += skip; continue; }
    if (/^skupin/.test(y) && group(w[i + 1 + skip] ?? '')) { a.group = group(w[i + 1 + skip])!; i += 1 + skip; continue; }
    const g = group(y), alone = w.length === 1 || i === w.length - 1 || /,$/.test(W[i]);
    if (g && ((x === 'do' && (i > 0 || w.length > 2)) || (!prep && alone && (i === 0 ? w.length === 1 || /,$/.test(W[0]) : /,$/.test(W[i - 1]))))) { a.group = g; i += skip; continue; }
    rest.push(W[i]);
  }
  if ((a as any).soft && !a.time) at((a as any).soft); delete (a as any).soft;
  if (rep) {
    if (rep.freq === 'weekly' && !rep.days) rep.days = [weekday(a.date ?? today)];
    if (rep.freq === 'monthly' && !rep.day) rep.day = +(a.date ?? today).slice(8);
    a.repeat = rep.freq; a.repeat_days = rep.days ?? null; a.repeat_day = rep.day ?? null;
    if (!a.date) a.date = rep.freq === 'daily' ? today : nextDate(rep, addDays(today, -1));
  }
  if (a.time && !a.date) a.date = `${two(ctx.now.getHours())}:${two(ctx.now.getMinutes())}` < a.time ? today : addDays(today, 1);
  a.title = rest.join(' ').replace(/^[,\s]+|[,\s]+$/g, '').replace(/\s+,/g, ',');
  return a;
}
const COPY = ['date', 'time', 'priority', 'group', 'calendar', 'remind', 'repeat', 'repeat_days', 'repeat_day', 'clear_date'] as const;
const FILL = /^(a |tak )?(dej|pridej|zapis|hod|napis|je|bude|at|to|mi|prosim|jeste|priorita|s|v|na|do)( (to|mi|je|tam|prosim|ho|ji|i|taky|dej|bude|s|v|do))*$/;
const verb = (s: string) => { const q = norm(s).replace(/^(a|taky|jeste|pak|potom) /, '').split(/\s+/)[0]; return /^[a-z]{2,}t(i|se)?$/.test(q) && !/^(let|chut|byt|svet|kabat|salat|test|dort|sport|ctvrt|rohlikat)$/.test(q); };
const cap = (s: string) => s && s[0].toUpperCase() + s.slice(1);

/** Co z nového úkolu už ve větě zaznělo. Jen pro odškrtávání v nápovědě, úkol z toho nevzniká. */
export function heard(text: string, groups: string[], now = new Date()) {
  const t = norm(text), a = t.trim().includes(' ') ? parse(text, { now, groups, tasks: [] }).find((x) => x.type === 'add') : undefined, has = (r: RegExp) => r.test(t);
  return { title: !!a?.title, when: !!(a?.date || a?.time), group: !!a?.group || has(/\bskupin/), priority: !!a?.priority || has(/dulezit|nalehav|spech|urgent|priorit/), remind: typeof a?.remind === 'number' || has(/\bpredem\b|upozorn|pripomen/), note: !!a?.note || has(/\bpopis|poznamk/), repeat: (!!a?.repeat && a.repeat !== 'none') || has(/\bkazd/), calendar: !!a?.calendar || has(/kalend/) };
}
export function parseAdd(text: string, ctx: Ctx): Action[] {
  const clean = text.replace(/^\s*(prosím\s+)?(přidej|zapiš|napiš|připomeň|přidat)( mi)?( prosím)?( nový)?( úkol(y)?)?[:,]?\s+/i, (m) => (/^\s*přidat\s+\S+\s*$/i.test(text) ? m : ''));
  const out: Action[] = [];
  clean.split(/[;\n]|,\s*|\.\s+(?=\p{Lu})|\s+a\s+(?:taky\s+|ještě\s+|pak\s+)?|\s+(?:potom|pak)\s+/u).forEach((raw) => {
    if (!raw.trim()) return;
    const r = read(raw, ctx), last = out[out.length - 1], own = r.title && !FILL.test(norm(r.title));
    if (!last || (own && verb(raw))) { out.push(r); return; }
    COPY.forEach((k) => { if (r[k] !== undefined && r[k] !== null) (last as any)[k] = r[k]; });
    if (own) { const sep = clean.slice(0, clean.indexOf(raw)).match(/\s+a\s+$/) ? ' a ' : ', '; last.title = last.title ? last.title + sep + r.title : r.title; }
  });
  return out.filter((r) => r.title).map((r) => ({ ...r, title: cap(r.title!) }));
}
const same = (a: string, b: string) => { let n = 0; while (n < a.length && n < b.length && a[n] === b[n]) n++; return n >= 4 || (n >= 3 && Math.min(a.length, b.length) <= 5) || n === Math.min(a.length, b.length) ? n : 0; };
const STOP = /^(oznac|odskrt|hotov|splnen|udelan|jako|uz|je|mam|jsem|za|presun|odloz|posun|zmen|dej|hod|pridej|zapis|smaz|vymaz|odstran|zrus|ukol|ukolu|prosim|ten|to|se|si|na|do|do|priorit|prejmenuj|i|a)$|^(oznac|odskrt|hotov|splnen|presun|odloz|posun|smaz|vymaz|odstran)/;

function find(words: string, ctx: Ctx): { task?: number; question?: string } {
  const ws = norm(words).split(/[^a-z0-9]+/).filter((x) => x.length > 2 && !STOP.test(x));
  const rank = ctx.tasks.map((t) => ({ t, s: ws.reduce((s, x) => s + Math.max(0, ...norm(t.title).split(/[^a-z0-9]+/).map((q) => same(x, q))), 0) })).filter((r) => r.s).sort((a, b) => b.s - a.s);
  if (!rank.length) return { question: 'Takový úkol tu není. Zkuste ho říct jinak.' };
  const tie = rank.filter((r) => r.s === rank[0].s);
  if (tie.length > 1) return { question: `Který myslíte: ${tie.slice(0, 3).map((r) => r.t.title).join(', nebo ')}?` };
  return { task: rank[0].t.n };
}
const CMD = /^(oznac|odskrtni|presun|odloz|posun|smaz|vymaz|odstran|zrus|zmen|prejmenuj)/;

/** Slova, na kterých záleží. Když přepis řeči vynechá nebo splete písmeno, vrátíme je. */
const KEY = 'zítra pozítří dneska pondělí úterý středu čtvrtek pátek sobotu neděli odpoledne dopoledne večer hodin priorita termín skupina kalendáře každý přesuň označ hotový'.split(' ');
const VERBS = 'uklidit koupit nakoupit zavolat zaplatit vyzvednout objednat poslat odeslat napsat připravit vyřídit zařídit opravit umýt vyprat vyluxovat vyčistit uvařit odnést přinést vynést zabalit domluvit zkontrolovat odevzdat dokončit vyměnit schůzka'.split(' ');
/** Chybí v slově právě jedno písmeno? */
const lacks = (w: string, full: string) => { if (w.length !== full.length - 1) return false; let i = 0; while (i < w.length && w[i] === full[i]) i++; return w.slice(i) === full.slice(i + 1); };
const typo = (w: string, full: string) => { if (lacks(w, full) || lacks(full, w)) return true; if (w.length !== full.length) return false; const d = [...w].map((c, i) => (c !== full[i] ? i : -1)).filter((i) => i >= 0); return d.length === 1 || (d.length === 2 && d[1] === d[0] + 1 && w[d[0]] === full[d[1]] && w[d[1]] === full[d[0]]); };
const keep = new Set('hodit hodiny hodina hodinu vecere veceri vecera patek patku stredy streda sobota soboty nedele kazda kazde kazdou skupinu skupiny terminy terminu priority prioritu vecery hotova hotove hotovo hotovy oznac'.split(' '));
export function tidy(text: string): string {
  const fixed = text.split(/(\s+)/).map((raw) => {
    const m = raw.match(/^([„"(]*)(.*?)([.,;:!?“")]*)$/)!, x = norm(m[2]); if (/^(zíta|zítr|ztra|zíra)$/.test(m[2])) return m[1] + 'zítra' + m[3]; if (x.length < 5 || keep.has(x)) return raw;
    const put = (to: string) => m[1] + (m[2][0] !== m[2][0].toLowerCase() ? to[0].toUpperCase() + to.slice(1) : to) + m[3];
    const glued = x.match(/^(dnes|dneska|zitra|pozitri|pondeli|utery|stredu|ctvrtek|patek|sobotu|nedeli|rano|vecer)(v|ve)$/); if (glued) return m[1] + m[2].slice(0, glued[1].length) + ' ' + glued[2] + m[3];
    if ([...KEY, ...VERBS].some((k) => norm(k) === x)) return raw;
    const key = KEY.find((k) => typo(x, norm(k))); if (key) return put(key);
    const verbs = VERBS.filter((k) => lacks(x, norm(k))); return verbs.length === 1 ? put(verbs[0]) : raw;
  }).join('');
  return fixed
    .replace(/(^|\s)(dnes(?:ka)?|zítra|pozítří|pondělí|úterý|středu|čtvrtek|pátek|sobotu|neděli)\s+(jednu|dvě|tři|čtyři|pět|šest|sedm|osm|devět|deset|jedenáct|dvanáct)(?=[\s.,]|$)(?!\s+(?!hodin|ráno|večer|odpoledne)[\p{L}])/giu, '$1$2 v $3')
    .replace(/[,.;]?\s*(?:a\s+)?(?:s\s+)?term[ií]n(?:em)?\s*(?:bude|je|dej|nastav|má být|:)?\s+(?=(?:na |v |ve |do |za )?(?:dnes|zítra|pozítří|pond|úter|střed|čtvrt|pát|sobot|neděl|příští|víkend|\d|den|týden|měsíc|dva |tři ))/giu, ', ')
    .replace(/(^|[,.]\s*|\s)priorita\s+(?:bude|je|:)\s+/giu, '$1priorita ')
    .replace(/^\s*(?:(?:tak|hele|prosím|ještě)[, ]+)*(?:nový |další )?úkol(?:\s+(?:je|bude|zní))?[:,.]?\s+(?=\p{L})/iu, '')
    .replace(/^\s*,\s*/, '');
}

/** „Název bude…, popis bude…“: co člověk výslovně pojmenuje, to platí. */
const NEXT = String.raw`(?=[,.;]?\s*(?:a\s+)?(?:popis|do popisu|název|připome[nň]|upozorn|termín|skupin|priorit|(?:vysok|nízk|středn)\S+ priorit|(?:dej|přidej|hoď|zařaď) (?:mi )?(?:to|ho|ji)\b|(?:mi )?udělej|na zítra|na dnes)|[.;]?\s*$)`;
function named(text: string, ctx: Ctx): Action[] | null {
  const add = text.match(/^\s*(?:přidej|dej|napiš|dopiš|zapiš)\s+(?:mi\s+)?(?:do|k|ke)\s+(.+?)\s+(?:do\s+)?popisu?[:,]?\s+(?:že\s+)?(.+)$/iu);
  if (add && !/^popisu?$/i.test(add[1])) { const hit = find(add[1], ctx); return [hit.task ? { type: 'update', task: hit.task, note: cap(add[2].replace(/[.\s]+$/, '')) } : { type: 'ask', question: hit.question }]; }
  if (!/název\S*\s+(bude|je|úkolu)|popisu?\s*(bude|je|dej|napiš|úkolu|že|[:,])|do popisu/iu.test(text)) return null;
  let rest = text, title = '', note = '';
  rest = rest.replace(new RegExp(String.raw`(?:bude\s+)?(?:(?:s|jeho)\s+)?název(?:em)?(?:\s+(?:bude|je|úkolu))*[:,]?\s+(.+?)(?=[,.;]|\s+(?:a\s+)?popis|\s*$)`, 'iu'), (_m, x) => { title = x; return ' '; });
  rest = rest.replace(new RegExp(String.raw`(?:a\s+)?(?:do\s+)?popisu?(?:\s+(?:bude|je|dej|napiš|úkolu))*[:,]?\s+(?:že\s+)?(.+?)` + NEXT, 'iu'), (_m, x) => { note = x; return ' '; });
  if (!title && !note) return null;
  rest = rest.replace(/(?:udělej|vytvoř|založ|přidej|zapiš)\s+(?:mi\s+)?(?:nový\s+)?úkol/giu, ' ').replace(/\s*[,.;…]+\s*/g, ' ').trim();
  const r = read(rest, ctx), t = title || r.title; if (!t) return null;
  return [{ ...r, type: 'add', title: cap(t.trim()), ...(note ? { note: cap(note.replace(/,?\s*dej tam\s+/giu, ', ').replace(/[,.\s]+$/, '').trim()) } : {}) }];
}

export function parse(text: string, ctx: Ctx): Action[] {
  text = tidy(text);
  const low = norm(text).trim().replace(/[.!?…]+$/, '');
  if (!low) return [];
  if (ctx.current !== undefined) {
    const r = read(text, ctx);
    if (/bez termin/.test(low)) return [{ type: 'update', task: ctx.current, clear_date: true }];
    if (/^(smaz|vymaz|zahod)/.test(low)) return [{ type: 'delete', task: ctx.current }];
    if (/^(vrat|zpet)/.test(low)) return [{ type: 'undo' }];
    if (r.date) return [{ type: 'update', task: ctx.current, date: r.date, time: r.time }];
    if (/nech|preskoc|dal[sš]i|nic/.test(low)) return [{ type: 'keep', task: ctx.current }];
    if (/^(ne|neni|jeste ne)\b/.test(low)) return [{ type: 'keep', task: ctx.current }];
    if (/hotov|udelal|splnen|^ano|^jo|mam to/.test(low)) return [{ type: 'done', task: ctx.current }];
    return [{ type: 'unknown' }];
  }
  if (/^(ano|jo|jasne|uloz|ulozit|potvrd|potvrzuji|potvrzuju|dobre|v poradku|presne|souhlasim|ok)( to| tak| ano| je to ono| prosim| to)*$/.test(low)) return [{ type: 'yes' }];
  if (/^(ne|zrus|zrusit|nic|neukladej|storno|neni to ono)( to| dekuji| neni to ono| neukladej)*$/.test(low.replace(/,/g, ''))) return [{ type: 'no' }];
  if (/^(ne[, ]+)?(vrat|zpet)/.test(low)) return [{ type: 'undo' }];
  if (/^(co|precti|jak[ey]|shrn|rekni)/.test(low) && /(dnes|plan|ceka|ukoly)/.test(low)) return [{ type: 'brief' }];
  if (/vecerni uklid|uklidit den|uklid dne/.test(low)) return [{ type: 'evening' }];
  if (!ctx.pending?.length) { const n = named(text, ctx); if (n) return n; }
  if (ctx.pending?.length) {
    const r = read(text.replace(/^\s*ne[, ]+(až\s+)?/i, ''), ctx), fixes = COPY.some((k) => r[k] !== undefined);
    if (fixes && (!r.title || !verb(r.title) || /^(zmen|dej|ne)/.test(low))) return ctx.pending.map((p, i, all) => {
      if (i < all.length - 1 && all.length > 1) return p;
      const n = { ...p }; COPY.forEach((k) => { if (r[k] !== undefined) (n as any)[k] = r[k]; }); return n; });
  }
  text = text.replace(/^\s*ne[,.]?\s+(?=\p{L}+(?:t|ct)(?:\s|$))/iu, '').replace(/^(\p{L}+t) úkol(?=,|$)/iu, '$1');
  const parts = text.split(/(?:[,.;]\s*|\s+a\s+)(?=(?:označ|odškrtni|přesuň|odlož|posuň|smaž|vymaž|odstraň|změň|dej|hoď)\s)/i);
  const calendar = /^(dej|pridej|zapis|hod)\s+(?!to\b)(.+)\s+do kalendar/, shove = /^(dej|hod)\s+(?!to\b)/;
  const cmds = parts.map((p) => {
    const l = norm(p).trim();
    const move = shove.test(l) && !calendar.test(l) && (() => { const r = read(p, ctx); return !!r.date || !!r.group; })() && !find(read(p, ctx).title ?? '', ctx).question;
    if (!CMD.test(l) && !calendar.test(l) && !move && !/ (je|mam) (uz )?hotov/.test(' ' + l) && !/ (hod|presun|odloz|posun) (na|do) /.test(' ' + l)) return null;
    const r = read(p, ctx), hit = find(r.title ?? '', ctx);
    if (hit.question) return { type: 'ask', question: hit.question } as Action;
    const task = hit.task!;
    if (/^(smaz|vymaz|odstran|zrus)/.test(l)) return { type: 'delete', task } as Action;
    if (/(oznac|odskrt).*|hotov/.test(l) && !r.date) return { type: /nehotov|nesplnen/.test(l) ? 'undone' : 'done', task } as Action;
    if (calendar.test(l)) return { type: 'update', task, calendar: true, date: r.date, time: r.time } as Action;
    const u: Action = { type: 'update', task }; COPY.forEach((k) => { if (r[k] !== undefined) (u as any)[k] = r[k]; });
    if (Object.keys(u).length === 2) return { type: 'ask', question: 'Co s tím úkolem mám udělat? Řekněte třeba „na pátek“.' } as Action;
    return u;
  });
  if (cmds[0]) return cmds.map((c, i) => c ? [c] : parseAdd(parts[i], ctx)).flat();
  const add = parseAdd(text, ctx);
  return add.length ? add : [{ type: 'unknown' }];
}

/** Model v počítači občas přepíše české slovo slovensky. U slov, na kterých záleží, to vrátíme. */
const SK: [RegExp, string][] = [[/zajtra/, 'zítra'], [/pozajtra/, 'pozítří'], [/piat(ok|ku)/, 'pátek'], [/štvrt(ok|ku)/, 'čtvrtek'], [/utor(ok|ku)/, 'úterý'], [/pondel(ok|ku)/, 'pondělí'], [/stred(a|u)/, 'střed$1'], [/nedeľ[aeu]/, 'neděli'], [/kúpiť/, 'koupit'], [/zaplatiť/, 'zaplatit'], [/zavolať/, 'zavolat'], [/uložiť/, 'uložit'], [/áno/, 'ano'], [/presuň/, 'přesuň'], [/zmaž/, 'smaž'], [/každú/, 'každou'], [/hodín/, 'hodin'], [/kalendára/, 'kalendáře']];
export function czech(text: string): string {
  return text.replace(/[\p{L}]+/gu, (w) => { const l = w.toLowerCase(); for (const [r, to] of SK) { const m = l.match(new RegExp(`^(?:${r.source})$`, 'u')); if (m) { const out = l.replace(new RegExp(`^(?:${r.source})$`, 'u'), to); return w[0] !== l[0] ? out[0].toUpperCase() + out.slice(1) : out; } }
    return w.replace(/ľ/g, 'l').replace(/ô/g, 'ů').replace(/ť$/, 't'); });
}
