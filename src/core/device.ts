// Co se liší mezi Androidem, Windows a prohlížečem: hlas, čtení nahlas, upozornění, widget a kalendář.
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { active, alive, briefing, currentNote, finish, get, groupName, putTasks, saveSettings, sorted, unfinished, whenCalendar } from './store';
import { czech } from './parse';
import { addDays, dueAt, iso, tasksWord, time } from './dates';
import type { Task } from './types';

export const ANDROID = Capacitor.getPlatform() === 'android', DESKTOP = !!globalThis.window?.ukolix;
interface Native {
  listen(o: { language: string }): Promise<void>; stopListening(): Promise<void>; cancelListening(): Promise<void>;
  speak(o: { text: string }): Promise<void>; hush(): Promise<void>;
  setWidget(o: { json: string }): Promise<void>; takeQueue(): Promise<{ queue: string }>;
  saveEvent(o: { id?: string; title: string; note: string; start: number; end: number; allDay: boolean }): Promise<{ id: string }>; removeEvent(o: { id: string }): Promise<void>;
  update(o: { tag: string }): Promise<void>; addListener(e: 'update', f: (d: { percent: number }) => void): Promise<PluginListenerHandle>;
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
function microphone(on: { level(n: number): void }): Ear {
  let done!: (h: Heard) => void, rec: MediaRecorder | undefined, stream: MediaStream | undefined, ctx: AudioContext | undefined, raf = 0, quit = false, over = false;
  const result = new Promise<Heard>((r) => { done = (h) => { if (over) return; over = true; clearInterval(raf); stream?.getTracks().forEach((t) => t.stop()); ctx?.close(); r(h); }; });
  const stop = () => { if (rec?.state === 'recording') rec.stop(); else if (!rec) { quit = true; done({ text: '' }); } };
  (async () => {
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); }
    catch { done({ text: '', error: import.meta.env.VITE_DEMO ? 'Zkušební verze mikrofon nemá. Větu napište, jako byste ji řekl.' : 'Nemám přístup k mikrofonu. Povolte ho v nastavení.' }); return; }
    if (quit) { stream.getTracks().forEach((t) => t.stop()); return; }
    const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg'].find((m) => MediaRecorder.isTypeSupported(m)) ?? '', parts: Blob[] = [];
    rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: DESKTOP ? 96000 : 32000 });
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
export interface Alarm { id: string; at: Date; title: string; body: string; go: string; task?: string }
export function alarms(now = new Date(), days = 7): Alarm[] {
  const s = get().settings, out: Alarm[] = [], today = iso(now), limit = new Date(now.getTime() + 60 * 864e5);
  active().forEach((t) => {
    const due = dueAt(t); if (!due || t.remind === null) return; const at = new Date(due.getTime() - t.remind * 6e4); if (at <= now || at > limit) return;
    const lead = t.remind === 0 ? 'Teď' : t.remind === 60 ? 'Za hodinu' : t.remind === 1440 ? `Zítra v ${time(t.due_time!)}` : t.remind < 60 ? `Za ${t.remind} minut` : `V ${time(t.due_time!)}`;
    out.push({ id: 'u' + t.id, at, title: `${lead}: ${t.title}`, body: groupName(t.group_id) + (t.note ? '. ' + t.note.slice(0, 80) : ''), go: 'ukol/' + t.id, task: t.id });
  });
  const daily = (hm: string | null, go: string, make: (d: string) => { title: string; body: string } | null) => { if (!hm) return;
    for (let i = 0; i < days; i++) { const d = addDays(today, i), at = new Date(`${d}T${hm}:00`), m = at > now ? make(d) : null; if (m) out.push({ id: go + d, at, go, ...m }); } };
  daily(s.morning, 'rano', (d) => { const b = briefing(now, d); return b.today.length || b.late.length ? { title: 'Dobré ráno', body: b.head + (b.first.length ? ' Nejdřív: ' + b.first.map((t) => t.title).join(', ') + '.' : '') } : null; });
  daily(s.evening, 'vecer', (d) => { const n = active().filter((t) => t.due_date && t.due_date <= d).length; return n ? { title: 'Večerní úklid', body: `Zbývá ${tasksWord(n)}. Ťukněte a projdeme je.` } : null; });
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}
const num = (s: string) => { let h = 7; for (const c of s) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0; return Math.abs(h) || 1; };
let asked = false;
async function androidAlarms() {
  if (!asked) {
    asked = true; await LocalNotifications.requestPermissions();
    await LocalNotifications.createChannel({ id: 'ukoly', name: 'Úkoly', importance: 4, visibility: 1 });
    await LocalNotifications.registerActionTypes({ types: [{ id: 'ukol', actions: [{ id: 'hotovo', title: 'Hotovo' }, { id: 'zitra', title: 'Odložit na zítra' }] }] });
  }
  const want = alarms().slice(0, 60), had = await LocalNotifications.getPending();
  if (had.notifications.length) await LocalNotifications.cancel({ notifications: had.notifications.map((n) => ({ id: n.id })) });
  if (want.length) await LocalNotifications.schedule({ notifications: want.map((a) => ({ id: num(a.id), title: a.title, body: a.body, channelId: 'ukoly', smallIcon: 'ic_stat_ukolix', actionTypeId: a.task ? 'ukol' : undefined, extra: { go: a.go, task: a.task }, schedule: { at: a.at, allowWhileIdle: true } })) });
}
let checked = new Date();
function desktopAlarms() { // běží, dokud je aplikace u hodin
  const from = checked, now = new Date(); checked = now;
  if (now.getTime() - from.getTime() > 12 * 36e5) return;
  alarms(from, 1).filter((a) => a.at <= now).forEach((a) => window.ukolix!.notify({ id: a.id, title: a.title, body: a.body, go: a.go }));
}

// ---- widget a kalendář (Android)
async function widget() {
  const until = addDays(iso(new Date()), 7), list = sorted(active()).filter((t) => t.due_date && t.due_date <= until).slice(0, 100);
  await native.setWidget({ json: JSON.stringify(list.map((t) => ({ id: t.id, date: t.due_date, title: t.title, info: groupName(t.group_id) + (t.due_time ? ', ' + time(t.due_time) : ''), priority: t.priority }))) });
}
export async function takeWidgetTicks() {
  if (!ANDROID) return; const { queue } = await native.takeQueue(); const ids = JSON.parse(queue || '[]') as string[];
  const rows = ids.flatMap((id) => { const t = get().tasks[id]; return t && !t.done_at && !t.deleted ? finish(t, true) : []; }); if (rows.length) putTasks(rows);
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
async function calendar() {
  if (get().settings.calendar === 'web') return;
  const key = 'ukolix:kalendar:' + get().user?.id, saved: Saved = JSON.parse(localStorage.getItem(key) ?? '{}'), want = alive().filter((t) => t.calendar && t.due_date && !get().settings.calWeb?.includes(t.id)), keep = new Set(want.map((t) => t.id)); let dirty = false;
  for (const t of want) {
    const sum = [t.title, t.note, t.due_date, t.due_time].join('|'); if (saved[t.id]?.sum === sum || (t.done_at && !saved[t.id])) continue;
    const at = dueAt(t), start = at ? at.getTime() : Date.parse(t.due_date + 'T00:00:00Z');
    try { const { id } = await native.saveEvent({ id: saved[t.id]?.event, title: t.title, note: t.note, start, end: start + (at ? 30 * 6e4 : 864e5), allDay: !at }); saved[t.id] = { event: id, sum }; dirty = true; } catch (e) { console.warn('kalendář', e); break; }
  }
  for (const id of Object.keys(saved)) if (!keep.has(id)) { try { await native.removeEvent({ id: saved[id].event }); } catch { /* už tam není */ } delete saved[id]; dirty = true; }
  if (dirty) localStorage.setItem(key, JSON.stringify(saved));
}
let timer: ReturnType<typeof setTimeout> | undefined, chain = Promise.resolve();
/** Po každé změně srovná upozornění, widget a kalendář. */
export function refreshDevice() {
  clearTimeout(timer); timer = setTimeout(() => {
    if (window.ukolix) window.ukolix.badge(unfinished().length);
    if (ANDROID && get().user) chain = chain.then(async () => { for (const f of [androidAlarms, widget, calendar]) try { await f(); } catch (e) { console.warn(e); } });
  }, 700);
}
export function startDevice() {
  if (DESKTOP) whenCalendar((t) => { if (get().settings.calendar !== 'phone') openCalendar(t); });
  if (DESKTOP && !location.hash.startsWith('#rychle')) setInterval(desktopAlarms, 15_000); refreshDevice(); }
export { currentNote };
