// Co se liší mezi Androidem, Windows a prohlížečem: hlas, čtení nahlas, upozornění, widget a kalendář.
import { useSyncExternalStore } from 'react';
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { active, alive, briefing, change, currentNote, finish, get, groupHue, groupName, groupsOf, LOOSE, loose, putTasks, saveSettings, say, sorted, toggle, unfinished, whenCalendar } from './store';
import { czech } from './parse';
import { addDays, dueAt, iso, tasksWord, time, whenLabel } from './dates';
import type { Task } from './types';

export const ANDROID = Capacitor.getPlatform() === 'android', DESKTOP = !!globalThis.window?.ukolix;
export interface PhoneCalendar { id: string; name: string; account: string; google: boolean; primary: boolean; synced: boolean }
interface Native {
  listen(o: { language: string }): Promise<void>; stopListening(): Promise<void>; cancelListening(): Promise<void>;
  callNumber(o: { number: string }): Promise<void>; speak(o: { text: string }): Promise<void>; hush(): Promise<void>;
  setWidget(o: { json: string; colors?: string }): Promise<void>; takeQueue(): Promise<{ queue: string; back?: string }>; setWidgetKey(o: { url: string; key: string; owner: string }): Promise<void>; widgetOwner(): Promise<{ owner: string; key: string }>;
  calendars(o: { ask: boolean }): Promise<{ granted: boolean; list: PhoneCalendar[] }>; openAppSettings(): Promise<void>; keyboard(): Promise<void>; bars(o: { dark: boolean }): Promise<void>; sharedPhoto(): Promise<{ data: string }>; saveBackup(o: { name: string; json: string; keep: number }): Promise<{ where: string }>; addTile(): Promise<{ result: 'pridana' | 'je' | 'ne' | 'rucne' }>;
  saveEvent(o: { id?: string; calendar?: string; title: string; note: string; start: number; end: number; allDay: boolean }): Promise<{ id: string }>; removeEvent(o: { id: string }): Promise<void>;
  latest(): Promise<{ tag: string }>; prepareContent(o: { tag: string }): Promise<{ result: 'ok' | 'instalace' | 'vadna' }>; applyContent(): Promise<void>; contentOk(): Promise<void>; prepareUpdate(o: { tag: string }): Promise<void>; canInstall(): Promise<{ ok: boolean }>; update(o: { tag: string }): Promise<{ allow?: boolean }>; addListener(e: 'update', f: (d: { percent?: number }) => void): Promise<PluginListenerHandle>;
  addListener(e: 'speech', f: (d: { text?: string; final?: boolean; error?: string; level?: number }) => void): Promise<PluginListenerHandle>;
}
export const native = registerPlugin<Native>('Ukolix');

export interface Heard { text: string; audio?: string; mime?: string; blob?: Blob; error?: string }
export interface Ear { result: Promise<Heard>; stop(): void; cancel(): void }
export function listen(on: { text(t: string): void; level(n: number): void }): Ear { return ANDROID ? androidEar(on) : microphone(on); }

function androidEar(on: { text(t: string): void; level(n: number): void }): Ear {
  let done!: (h: Heard) => void, last = '', over = false, handle: PluginListenerHandle | undefined;
  const result = new Promise<Heard>((r) => { done = (h) => { if (over) return; over = true; handle?.remove(); r(h); }; });
  (async () => {
    handle = await native.addListener('speech', (d) => {
      if (over) return;
      if (typeof d.level === 'number') on.level(d.level);
      if (d.text) { last = d.text; on.text(d.text); }
      if (d.final) done({ text: last }); else if (d.error) done(last ? { text: last } : { text: '', error: d.error });
    });
    try { await native.listen({ language: 'cs-CZ' }); } catch (e) { done({ text: '', error: String((e as Error).message ?? e) }); }
  })();
  return { result, stop: () => { native.stopListening(); setTimeout(() => done({ text: last }), 2500); }, cancel: () => { native.cancelListening(); done({ text: '' }); } };
}
/** Dlouhá nahrávka: ticho ji neukončí, skončí tlačítkem nebo po pěti minutách. */
export const record = (on: { level(n: number): void }): Ear => microphone(on, true);
function microphone(on: { level(n: number): void }, long = false): Ear {
  let done!: (h: Heard) => void, rec: MediaRecorder | undefined, stream: MediaStream | undefined, ctx: AudioContext | undefined, raf = 0, quit = false, over = false;
  const result = new Promise<Heard>((r) => { done = (h) => { if (over) return; over = true; clearInterval(raf); stream?.getTracks().forEach((t) => t.stop()); ctx?.close(); r(h); }; });
  const stop = () => { if (rec?.state === 'recording') rec.stop(); else if (!rec) { quit = true; done({ text: '' }); } };
  (async () => {
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); }
    catch { done({ text: '', error: import.meta.env.VITE_DEMO ? 'Zkušební verze mikrofon nemá. Větu napište, jako byste ji řekl.' : 'Nemám přístup k mikrofonu. Povolte ho v nastavení.' }); return; }
    if (quit) { stream.getTracks().forEach((t) => t.stop()); return; }
    const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg'].find((m) => MediaRecorder.isTypeSupported(m)) ?? '', parts: Blob[] = [];
    rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: DESKTOP && !long ? 96000 : 32000 });
    rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    let spoke = false;
    rec.onstop = async () => {
      if (quit || !spoke) { done({ text: '', error: quit ? undefined : 'Nic jsem neslyšel.' }); return; }
      const blob = new Blob(parts), bytes = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
      done({ text: '', audio: btoa(s), mime: rec!.mimeType, blob });
    };
    ctx = new AudioContext(); const an = ctx.createAnalyser(); an.fftSize = 1024; ctx.createMediaStreamSource(stream).connect(an); const buf = new Float32Array(an.fftSize);
    const t0 = Date.now(); let quiet = t0, floor = 0.01;
    rec.start(250);
    raf = window.setInterval(() => { // konec poznáme podle ticha
      an.getFloatTimeDomainData(buf); let sum = 0; for (const v of buf) sum += v * v; const rms = Math.sqrt(sum / buf.length), now = Date.now();
      if (now - t0 < 300) floor = Math.max(0.004, Math.min(0.02, rms)); on.level(Math.min(1, rms * 9));
      if (rms > Math.max(0.012, floor * 2.2)) { if (now - t0 > 250) spoke = true; quiet = now; }
      if (long) { if (now - t0 > 300_000) stop(); return; }
      if ((spoke && now - quiet > 1400) || (!spoke && now - t0 > 8000) || now - t0 > 45_000) stop();
    }, 50);
  })();
  return { result, stop, cancel: () => { quit = true; if (rec?.state === 'recording') rec.stop(); done({ text: '' }); } };
}

/** Je v počítači stažená čeština? Při otevření diktování ji rovnou načte do paměti, ať se pak nečeká. */
export async function warmUp(): Promise<void> { if (DESKTOP && await window.ukolix!.speechReady()) window.ukolix!.transcribe(null); }
/** 16 kHz mono WAV v base64: malý a rozumí mu každá služba. */
function wav(pcm: Float32Array): string {
  const v = new DataView(new ArrayBuffer(44 + pcm.length * 2)), str = (o: number, x: string) => [...x].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, pcm.length * 2, true);
  pcm.forEach((x, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true));
  const b = new Uint8Array(v.buffer); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s);
}
/** Přepis přímo v počítači, bez internetu a bez účtu. */
export async function transcribeHere(blob: Blob): Promise<Heard> {
  try {
    const ctx = new AudioContext(), sound = await ctx.decodeAudioData(await blob.arrayBuffer()); ctx.close();
    const off = new OfflineAudioContext(1, Math.ceil(sound.duration * 16000), 16000), src = off.createBufferSource(); src.buffer = sound; src.connect(off.destination); src.start();
    const pcm = (await off.startRendering()).getChannelData(0), r = await window.ukolix!.transcribe(pcm.slice().buffer as ArrayBuffer);
    return { text: czech(r.text), error: r.error, audio: wav(pcm), mime: 'audio/wav' };
  } catch { return { text: '', error: 'Přepis řeči se nepovedl. Zkuste to znovu.' }; }
}
export async function speak(text: string): Promise<void> {
  if (ANDROID) { try { await native.speak({ text }); } catch { /* bez hlasu */ } return; }
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'cs-CZ';
  const cs = speechSynthesis.getVoices().find((v) => v.lang.startsWith('cs')); if (cs) u.voice = cs;
  await new Promise<void>((r) => { u.onend = () => r(); u.onerror = () => r(); setTimeout(r, 3000 + text.length * 110); speechSynthesis.speak(u); });
}
export const hush = () => { if (ANDROID) native.hush().catch(() => {}); else globalThis.speechSynthesis?.cancel(); };

// ---- upozornění
/** Za kolik minut připomenout znovu, když člověk nezareaguje. */
export const AGAIN = 60;
export interface Alarm { id: string; at: Date; title: string; body: string; go: string; task?: string }
const mine = <T,>(what: string): Record<string, T> => { try { return JSON.parse(localStorage.getItem(`ukolix:${what}:${get().user?.id}`) ?? '{}'); } catch { return {}; } };
const remember = <T,>(what: string, all: Record<string, T>, id: string, v: T, at: (v: T) => number) => localStorage.setItem(`ukolix:${what}:${get().user?.id}`, JSON.stringify(Object.fromEntries(Object.entries({ ...all, [id]: v }).filter(([, x]) => at(x) > Date.now() - 2 * 864e5))));
/** Odložené připomínky: kdy a pro jaký termín. Když se termín mezitím změní, odložení neplatí. */
type Nap = number | [number, string]; const napAt = (n: Nap) => (typeof n === 'number' ? n : n[0]), termin = (t: Task) => `${t.due_date} ${t.due_time}`;
/** Připomene úkol znovu, bez zadání za hodinu. Termín se nemění. */
export function nap(id: string, at = Date.now() + 36e5) { const t = get().tasks[id]; if (!t) return; remember<Nap>('odlozene', mine('odlozene'), id, [at, termin(t)], napAt); refreshDevice(); }
/** Kdy se úkol připomene poprvé: podle nastavení úkolu, nebo podle odložení. */
function firstAt(t: Task, all = mine<Nap>('odlozene')): number | null {
  const n = all[t.id], due = dueAt(t); if (n && (typeof n === 'number' || n[1] === termin(t))) return napAt(n);
  return due && t.remind !== null ? due.getTime() - t.remind * 6e4 : null;
}
/** Nechat být: termín zůstane a tahle připomínka se už neopakuje. */
export function leaveIt(id: string) { const t = get().tasks[id], at = t && firstAt(t); if (!at) return; remember<number>('nechat', mine('nechat'), id, at, (x) => x); refreshDevice(); say('Termín zůstává. Znovu už to nepřipomenu.'); }
/** Posune termín o pár minut od teď a v tu chvíli úkol připomene. */
export function moveBy(id: string, minutes: number) {
  const t = get().tasks[id], at = new Date(Math.ceil((Date.now() + minutes * 6e4) / 6e4) * 6e4), hm = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`; if (!t) return;
  change([{ ...t, due_date: iso(at), due_time: hm }], `Posunuto na ${iso(at) === iso(new Date()) ? '' : 'zítra '}${time(hm)}: ${t.title}`); nap(id, at.getTime());
}
/** Tlačítka v upozornění, stejná v mobilu i na počítači. Vrací obrazovku, která se má otevřít. */
export function react(kind: string, id: string): string | null {
  const t = get().tasks[id]; if (!t) return null;
  if (kind === 'hotovo') { if (!t.done_at) toggle(id); } else if (kind === 'nechat') leaveIt(id); else if (kind === 'hodina') nap(id); else return 'pripominka/' + id;
  return null;
}
export function alarms(now = new Date(), days = 7): Alarm[] {
  const s = get().settings, more = s.again === undefined ? AGAIN : s.again, all = mine<Nap>('odlozene'), left = mine<number>('nechat'), out: Alarm[] = [], today = iso(now), limit = new Date(now.getTime() + 60 * 864e5);
  active().forEach((t) => {
    const due = dueAt(t), first = firstAt(t, all); if (!first || first > limit.getTime()) return; const at = new Date(first), moved = !due || t.remind === null || first !== due.getTime() - t.remind * 6e4, common = { go: 'pripominka/' + t.id, task: t.id }, group = groupName(t.group_id);
    const lead = moved ? 'Připomínám' : t.remind === 0 ? 'Teď' : t.remind === 60 ? 'Za hodinu' : t.remind === 1440 ? `Zítra v ${time(t.due_time!)}` : t.remind! < 60 ? `Za ${t.remind} minut` : `V ${time(t.due_time!)}`;
    if (at > now) out.push({ id: 'u' + t.id, at, title: `${lead}: ${t.title}`, body: group + (t.note ? '. ' + t.note.slice(0, 80) : ''), ...common });
    const again = new Date(first + (more ?? 0) * 6e4); // bez reakce ještě jednou a dost
    if (more && again > now && left[t.id] !== first) out.push({ id: 'p' + t.id, at: again, title: `Nezapomněli jste? ${t.title}`, body: group + (t.due_date ? `. Termín ${whenLabel(t, iso(again))}` : ''), ...common });
  });
  const daily = (hm: string | null, go: string, make: (d: string) => { title: string; body: string } | null) => { if (!hm) return;
    for (let i = 0; i < days; i++) { const d = addDays(today, i), at = new Date(`${d}T${hm}:00`), m = at > now ? make(d) : null; if (m) out.push({ id: go + d, at, go, ...m }); } };
  daily(s.morning, 'rano', (d) => { const b = briefing(now, d); return b.today.length || b.late.length ? { title: 'Dobré ráno', body: b.head + (b.first.length ? ' Nejdřív: ' + b.first.map((t) => t.title).join(', ') + '.' : '') } : null; });
  daily(s.evening, 'vecer', (d) => { const n = active().filter((t) => t.due_date && t.due_date <= d).length; return n ? { title: 'Večerní úklid', body: `Zbývá ${tasksWord(n)}. Ťukněte a projdeme je.` } : null; });
  const l = s.loose === undefined ? LOOSE : s.loose, n = loose().length; // úkoly bez termínu nikdy nepípnou, tak se připomenou takhle
  if (l && n) for (let i = 0, made = 0; i < (days < 7 ? days : 40) && made < 5; i++) {
    const d = addDays(today, i), x = new Date(d + 'T12:00'), last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate(); if (l.freq === 'weekly' ? (x.getDay() + 6) % 7 !== l.day : l.freq === 'monthly' && x.getDate() !== Math.min(l.day, last)) continue;
    const at = new Date(`${d}T${l.time}:00`); if (at > now) { out.push({ id: 'bez' + d, at, go: 'bezterminu', title: 'Úkoly bez termínu', body: `Máte jich tu ${n}. Ťukněte a projdeme je.` }); made++; }
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}
const num = (s: string) => { let h = 7; for (const c of s) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0; return Math.abs(h) || 1; };
let asked = false;
async function androidAlarms() {
  if (!asked) {
    asked = true; await LocalNotifications.requestPermissions();
    await LocalNotifications.createChannel({ id: 'pripominky', name: 'Připomínky úkolů', importance: 4, visibility: 1, vibration: true }); LocalNotifications.deleteChannel({ id: 'ukoly' }).catch(() => {}); // starý kanál nevibroval a dodatečně to změnit nejde
    await LocalNotifications.registerActionTypes({ types: [{ id: 'ukol', actions: [{ id: 'hotovo', title: 'Dokončeno' }, { id: 'posunout', title: 'Posunout' }, { id: 'nechat', title: 'Nechat být' }] }] });
  }
  const want = alarms().slice(0, 60), had = await LocalNotifications.getPending();
  if (had.notifications.length) await LocalNotifications.cancel({ notifications: had.notifications.map((n) => ({ id: n.id })) });
  if (want.length) await LocalNotifications.schedule({ notifications: want.map((a) => ({ id: num(a.id), title: a.title, body: a.body, channelId: 'pripominky', smallIcon: 'ic_stat_ukolix', actionTypeId: a.task ? 'ukol' : undefined, extra: { go: a.go, task: a.task }, schedule: { at: a.at, allowWhileIdle: true } })) });
}
let checked = new Date();
function desktopAlarms() { // běží, dokud je aplikace u hodin
  const from = checked, now = new Date(); checked = now;
  if (now.getTime() - from.getTime() > 12 * 36e5) return;
  alarms(from, 1).filter((a) => a.at <= now).forEach((a) => window.ukolix!.notify({ id: a.id, title: a.title, body: a.body, go: a.go, task: a.task }));
}

// ---- widget a kalendář (Android)
async function widget() {
  const today = iso(new Date()), done = alive().filter((t) => t.done_at && t.due_date && t.due_date <= today && iso(new Date(t.done_at)) === today).slice(0, 20);
  await native.setWidget({ json: JSON.stringify([...sorted(active()).slice(0, 100), ...done].map((t) => ({ id: t.id, date: t.due_date ?? '', time: t.due_time ? time(t.due_time) : '', title: t.title, info: groupName(t.group_id) + (t.due_time ? ', ' + time(t.due_time) : ''), priority: t.priority, ...(t.done_at ? { done: true } : {}) }))), colors: JSON.stringify(Object.fromEntries(groupsOf().map((g) => [g.name, groupHue(g.id)]))) });
}
/** Widget dostane vlastní klíč, aby fungoval i se zavřenou aplikací. */
let keyed = false;
async function widgetKey() {
  const u = get().user?.id; if (keyed || !u) return;
  if (import.meta.env.VITE_LOCAL) { keyed = true; return native.setWidgetKey({ url: 'http://10.0.2.2:8787/', key: 'zkouska', owner: u }); }
  if (!get().online) return; if ((await native.widgetOwner()).owner === u) { keyed = true; return; }
  const { url, klic } = await widgetServer({ typ: 'klic' }); await native.setWidgetKey({ url, key: klic, owner: u }); keyed = true;
}
let widgetServer: (body: object) => Promise<any> = async () => { throw new Error('Bez přihlášení to nejde.'); };
export const useWidgetServer = (f: typeof widgetServer) => { widgetServer = f; };
/** Při odhlášení widget zapomene klíč i úkoly. */
export async function forgetWidget() { if (!ANDROID) return; keyed = false; const { key } = await native.widgetOwner(); await native.setWidgetKey({ url: '', key: '', owner: '' }); await native.takeQueue(); await native.setWidget({ json: '[]' }); if (key) await widgetServer({ typ: 'zrusit', klic: key }).catch(() => {}); }
export async function takeWidgetTicks() {
  if (!ANDROID) return; const { queue, back } = await native.takeQueue(); const ids = JSON.parse(queue || '[]') as string[];
  const rows = ids.flatMap((id) => { const t = get().tasks[id]; return t && !t.done_at && !t.deleted ? finish(t, true) : []; }).concat((JSON.parse(back || '[]') as string[]).flatMap((id) => { const t = get().tasks[id]; return t?.done_at && !t.deleted ? finish(t, false) : []; })); if (rows.length) putTasks(rows);
}
/** Předvyplněná stránka Google kalendáře. Stačí na ní dát Uložit. */
export function calendarLink(t: Task): string {
  const d = (s: string) => s.replace(/-/g, ''), at = dueAt(t), local = (x: Date) => `${d(iso(x))}T${String(x.getHours()).padStart(2, '0')}${String(x.getMinutes()).padStart(2, '0')}00`;
  const dates = at ? `${local(at)}/${local(new Date(at.getTime() + 30 * 6e4))}` : `${d(t.due_date!)}/${d(addDays(t.due_date!, 1))}`;
  return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: t.title, dates, details: t.note, ctz: Intl.DateTimeFormat().resolvedOptions().timeZone });
}
/** Co jde do kalendáře z počítače, telefon už podruhé nezapíše. */
export function openCalendar(t: Task) { saveSettings({ calWeb: [...(get().settings.calWeb ?? []).filter((x) => x !== t.id), t.id].slice(-300) }); window.open(calendarLink(t), '_blank'); }
type Saved = Record<string, { event: string; sum: string }>;
/** Co ukazuje nastavení: povolení, vybraný kalendář, kolik je zapsáno a co se nepovedlo. */
export interface CalendarState { known: boolean; granted: boolean; list: PhoneCalendar[]; chosen?: string; written: number; skipped: number; error: string }
let cal: CalendarState = { known: false, granted: false, list: [], written: 0, skipped: 0, error: '' }, askedCal = false; const calSubs = new Set<() => void>();
const setCal = (p: Partial<CalendarState>) => { cal = { ...cal, ...p }; calSubs.forEach((f) => f()); };
export const useCalendar = () => useSyncExternalStore((f) => (calSubs.add(f), () => calSubs.delete(f)), () => cal, () => cal);
const keep = (what: string) => `ukolix:${what}:${get().user?.id}`, readSaved = (): Saved => JSON.parse(localStorage.getItem(keep('kalendar')) ?? '{}');
const wantsCalendar = () => alive().filter((t) => t.calendar && t.due_date);
async function look(ask: boolean): Promise<boolean> {
  const { granted, list } = await native.calendars({ ask }), had = localStorage.getItem(keep('kalendar-id')) ?? '', rank = (c: PhoneCalendar) => +c.google * 4 + +c.synced * 2 + +c.primary;
  const chosen = list.find((c) => c.id === had)?.id ?? [...list].sort((a, b) => rank(b) - rank(a))[0]?.id;
  setCal({ known: true, granted, list, chosen, error: granted && !list.length ? 'V telefonu není žádný kalendář, do kterého by šlo zapisovat. Přidejte v nastavení telefonu účet Google.' : '' }); return granted && !!chosen;
}
// ---- přímo do Google kalendáře, z kteréhokoli zařízení
export interface Link { moznost: boolean; google: boolean; email: string; ics: string; disk?: boolean }
/** Server, který drží propojení. Dosadí ho sync.ts, aby se soubory nezacyklily. */
let server: (body: object) => Promise<any> = async () => { throw new Error('Bez přihlášení to nejde.'); };
export const useServer = (f: typeof server) => { server = f; };
export const calendarServer = (body: object) => server(body);
/** Zjistí stav propojení a sladí s ním nastavení. */
export async function googleState(): Promise<Link> {
  const l: Link = await server({ typ: 'stav' }), had = get().settings.gcal;
  if (l.google !== !!had?.linked || (l.google && (l.email !== had?.email || !!l.disk !== !!had?.disk))) { if (!l.google) localStorage.removeItem(keep('google')); saveSettings({ gcal: l.google ? { linked: true, email: l.email, disk: !!l.disk } : null }); if (l.google) soon(); } return l;
}
export async function unlinkGoogle() { await server({ typ: 'odpojit' }); localStorage.removeItem(keep('google')); saveSettings({ gcal: null }); setCal({ written: 0, skipped: 0, error: '' }); }
async function toGoogle() {
  const s = get().settings, all = wantsCalendar(), want = all.filter((t) => !s.calWeb?.includes(t.id)), ids = new Set(want.map((t) => t.id)), saved: Record<string, string> = JSON.parse(localStorage.getItem(keep('google')) ?? '{}'), sum = (t: Task) => [t.title, t.note, t.due_date, t.due_time].join('|');
  setCal({ skipped: all.filter((t) => !t.done_at && s.calWeb?.includes(t.id)).length, written: Object.keys(saved).length }); if (!get().online) return;
  // Server čte úkoly z databáze, proto jen ty, které už tam jsou.
  const fresh = want.filter((t) => saved[t.id] !== sum(t) && !(t.done_at && !saved[t.id])), todo = [...fresh.map((t) => t.id), ...Object.keys(saved).filter((id) => !ids.has(id))].filter((id) => !get().dirty[id]); let error = '';
  try {
    for (let i = 0; i < todo.length; i += 20) { const part = todo.slice(i, i + 20), was = new Map(part.map((id) => [id, ids.has(id) ? sum(get().tasks[id]) : null])); await server({ typ: 'zapsat', ids: part, zona: Intl.DateTimeFormat().resolvedOptions().timeZone }); was.forEach((v, id) => { if (v === null) delete saved[id]; else saved[id] = v; }); localStorage.setItem(keep('google'), JSON.stringify(saved)); }
  } catch (e) { error = (e as Error).message; if (/přestalo platit|není propojený/.test(error)) { saveSettings({ gcal: null }); } }
  if (ANDROID) { const old = readSaved(); if (Object.keys(old).length) { for (const k of Object.keys(old)) { try { await native.removeEvent({ id: old[k].event }); delete old[k]; } catch (e) { console.warn('úklid kopie', e); } } localStorage.setItem(keep('kalendar'), JSON.stringify(old)); } } // ať to tam není dvakrát; co nejde smazat, zkusí příště
  setCal({ written: Object.keys(saved).length, error });
}
let checkedLink = false;
async function calendar() {
  // Dokud nevíme od serveru, jestli je propojený Google, telefon do svého kalendáře nic nepíše. Jinak by tam vznikaly kopie.
  if (!checkedLink && get().user?.id !== 'mistni') { if (!get().online) return; try { await googleState(); checkedLink = true; } catch (e) { console.warn('propojení', e); if (ANDROID) return; } }
  const s = get().settings; if (s.gcal?.linked) return toGoogle(); if (!ANDROID || s.calendar === 'web') return;
  if (!s.calendar && get().online) saveSettings({ calendar: 'phone' }); // ať to počítač přestane dělat taky
  const all = wantsCalendar(), want = all.filter((t) => !s.calWeb?.includes(t.id)), ids = new Set(want.map((t) => t.id)), saved = readSaved(), ask = want.length > 0 && !askedCal; if (ask) askedCal = true;
  setCal({ skipped: all.filter((t) => !t.done_at && s.calWeb?.includes(t.id)).length }); if (!(await look(ask))) return;
  const store = () => localStorage.setItem(keep('kalendar'), JSON.stringify(saved)); let error = '';
  for (const t of want) {
    const sum = [t.title, t.note, t.due_date, t.due_time].join('|'); if (saved[t.id]?.sum === sum || (t.done_at && !saved[t.id])) continue;
    const at = dueAt(t), start = at ? at.getTime() : Date.parse(t.due_date + 'T00:00:00Z');
    try { const { id } = await native.saveEvent({ id: saved[t.id]?.event, calendar: cal.chosen, title: t.title, note: t.note, start, end: start + (at ? 30 * 6e4 : 864e5), allDay: !at }); saved[t.id] = { event: id, sum }; store(); } catch (e) { error = (e as Error).message; break; }
  }
  for (const id of Object.keys(saved)) if (!ids.has(id)) { try { await native.removeEvent({ id: saved[id].event }); } catch { /* už tam není */ } delete saved[id]; store(); }
  setCal({ written: Object.keys(saved).length, error });
}
export const soon = () => (chain = chain.then(calendar).catch((e) => setCal({ error: (e as Error).message })));
/** Tlačítko Propojit: řekne si o povolení a hned zapíše, co má. */
export async function connectCalendar() { saveSettings({ calendar: 'phone' }); askedCal = true; try { await look(true); } catch (e) { setCal({ known: true, error: (e as Error).message }); } await soon(); }
/** Jiný kalendář: události se ze starého přesunou. */
export async function pickCalendar(id: string) {
  await chain; const saved = readSaved(); for (const k of Object.keys(saved)) try { await native.removeEvent({ id: saved[k].event }); } catch { /* už tam není */ }
  localStorage.setItem(keep('kalendar'), '{}'); localStorage.setItem(keep('kalendar-id'), id); await soon();
}
/** Úkoly, které počítač jen otevřel ve stránce Googlu, zapíše telefon. */
export async function writeSkipped() { saveSettings({ calWeb: [] }); await soon(); }
let timer: ReturnType<typeof setTimeout> | undefined, chain = Promise.resolve();
/** Po každé změně srovná upozornění, widget a kalendář. */
export function refreshDevice() {
  clearTimeout(timer); timer = setTimeout(() => {
    if (window.ukolix) window.ukolix.badge(unfinished().length);
    if (!ANDROID && get().user && (get().settings.gcal?.linked || (!checkedLink && get().online)) && !location.hash.startsWith('#rychle')) soon();
    if (ANDROID && get().user) chain = chain.then(async () => { for (const f of [androidAlarms, widget, widgetKey, calendar]) try { await f(); } catch (e) { console.warn(e); } });
  }, 700);
}
export function startDevice() {
  if (DESKTOP) whenCalendar((t) => { if (!get().settings.gcal?.linked && get().settings.calendar !== 'phone') openCalendar(t); });
  if (DESKTOP && !location.hash.startsWith('#rychle')) setInterval(desktopAlarms, 15_000); refreshDevice(); }
export { currentNote };

/** Fotka poslaná do Úkolixu přes Sdílet v telefonu. */
export async function sharedPhoto(): Promise<File | null> {
  try { const { data } = await native.sharedPhoto(); return data ? new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], 'sdilena', { type: 'image/jpeg' }) : null; } catch { return null; }
}
