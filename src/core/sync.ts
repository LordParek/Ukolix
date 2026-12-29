import { DESKTOP, transcribeHere, forgetWidget, useServer, useWidgetServer, type Heard } from './device';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { CLOUD, SUPABASE_KEY, SUPABASE_URL } from '../config';
import { fixesFor, addGroup, commitAdds, get, groupsOf, numbered, taskGroups, toBuy, open, say, set, whenChanged } from './store';
import { addDays, iso, SHORT, weekday } from './dates';
import type { Action, Group, Member, Task } from './types';

export const db: SupabaseClient | null = CLOUD ? createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } }) : null;
let busy: Promise<void> | null = null, again = false, timer: ReturnType<typeof setTimeout> | undefined;
export const syncSoon = (ms = 400) => { clearTimeout(timer); timer = setTimeout(sync, ms); };

export function sync(): Promise<void> {
  if (!db || !get().user) return Promise.resolve();
  if (busy) { again = true; return busy; }
  busy = run().catch((e) => { console.warn('sync', e); set({ online: false }, false); }).finally(() => { busy = null; if (again) { again = false; syncSoon(); } });
  return busy;
}
const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message); };
async function run() {
  const uid = get().user!.id, dirty = get().dirty, sent: Record<string, string> = {};
  const groups = Object.keys(dirty).filter((k) => dirty[k] === 'group').map((k) => get().groups[k]).filter(Boolean);
  const tasks = Object.keys(dirty).filter((k) => dirty[k] === 'task').map((k) => get().tasks[k]).filter(Boolean);
  const push = async (table: string, rows: { id: string; updated_at: string }[]) => {
    for (let i = 0; i < rows.length; i += 100) {
      const part = rows.slice(i, i + 100), { error } = await db!.from(table).upsert(part);
      if (!error) { part.forEach((r) => { sent[r.id] = r.updated_at; }); continue; }
      if (/fetch|network|timeout/i.test(error.message)) throw new Error(error.message);
      // Jeden odmítnutý řádek (třeba úkol ze skupiny, kde už nejste) nesmí zastavit ostatní.
      for (const r of part) { const one = await db!.from(table).upsert(r); if (one.error && /fetch|network|timeout/i.test(one.error.message)) throw new Error(one.error.message); if (one.error) console.warn('odmítnuto', table, r.id, one.error.message); sent[r.id] = r.updated_at; }
    }
  };
  // Smazané skupiny až po úkolech, aby se z nich úkoly stihly přesunout.
  await push('groups', groups.filter((g) => !g.deleted)); await push('tasks', tasks); await push('groups', groups.filter((g) => g.deleted));
  if (dirty.settings) { const s = get().settings; fail((await db!.from('user_settings').upsert({ id: uid, data: s, updated_at: s.updated_at })).error); sent.settings = s.updated_at; }

  const year = new Date(Date.now() - 365 * 864e5).toISOString();
  const all: Task[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db!.from('tasks').select('*').eq('deleted', false).or(`done_at.is.null,done_at.gt.${year}`).order('id').range(from, from + 999); fail(error);
    all.push(...(data as Task[])); if (data!.length < 1000) break;
  }
  const [g, m, p, s] = await Promise.all([db!.from('groups').select('*').eq('deleted', false), db!.from('group_members').select('*'), db!.from('profiles').select('*'), db!.from('user_settings').select('*').eq('id', uid).maybeSingle()]);
  [g, m, p, s].forEach((r) => fail(r.error)); if (get().user?.id !== uid) return;

  const now = get(), left = { ...now.dirty };
  Object.keys(sent).forEach((k) => { const cur = k === 'settings' ? now.settings.updated_at : (now.tasks[k] ?? now.groups[k])?.updated_at; if (cur === sent[k]) delete left[k]; });
  const merge = <T extends { id: string; updated_at: string }>(rows: T[], mine: Record<string, T>, kind: string) => {
    const out: Record<string, T> = {}; rows.forEach((r) => { out[r.id] = r; });
    Object.keys(left).forEach((k) => { if (left[k] === kind && mine[k]) out[k] = mine[k]; }); return out; };
  const tidy = all.map((t) => ({ ...t, created_at: new Date(t.created_at).toISOString(), updated_at: new Date(t.updated_at).toISOString() }));
  const remote = s.data?.data;
  set({ tasks: merge(tidy, now.tasks, 'task'), groups: merge(g.data as Group[], now.groups, 'group'), members: [...(m.data as Member[]), ...now.members.filter((x) => left[x.group_id])], names: Object.fromEntries((p.data ?? []).map((x) => [x.id, x.name])),
    settings: remote && !left.settings && remote.updated_at >= now.settings.updated_at ? { ...now.settings, ...remote } : now.settings, dirty: left, online: true, error: '' });
  if (Object.keys(left).length) again = true;
}

let live: ReturnType<SupabaseClient['channel']> | null = null;
function listen(on: boolean) {
  if (live) { db!.removeChannel(live); live = null; }
  if (!on) return;
  live = db!.channel('zmeny'); (['tasks', 'groups', 'group_members'] as const).forEach((table) => live!.on('postgres_changes', { event: '*', schema: 'public', table }, () => syncSoon(250)));
  live.subscribe();
}
export async function start() {
  if (!db) { open({ id: 'mistni', email: '' }); if (import.meta.env.VITE_DEMO) sample(); return; }
  whenChanged(() => syncSoon());
  const use = (u: { id: string; email?: string } | null | undefined) => {
    if (u?.id === get().user?.id && get().ready) return;
    open(u ? { id: u.id, email: u.email ?? '' } : null); listen(!!u); if (u) syncSoon(0);
  };
  const { data } = await db.auth.getSession(); use(data.session?.user);
  db.auth.onAuthStateChange((_e, session) => setTimeout(() => use(session?.user), 0));
  setInterval(() => { if (document.visibilityState === 'visible' || window.ukolix) sync(); }, 60_000);
  addEventListener('online', () => sync()); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });
}
export async function signIn(email: string, password: string, name: string | null): Promise<string> {
  const said = (m: string) => /invalid login/i.test(m) ? 'E-mail nebo heslo nesedí.' : /already registered/i.test(m) ? 'Tenhle e-mail už účet má. Přihlaste se.' : /at least|weak/i.test(m) ? 'Heslo musí mít aspoň 8 znaků.' : /signups? not allowed|disabled/i.test(m) ? 'Zakládání nových účtů je vypnuté.' : /fetch|network/i.test(m) ? 'Nejde se připojit k internetu.' : m;
  if (name === null) { const { error } = await db!.auth.signInWithPassword({ email, password }); return error ? said(error.message) : ''; }
  const { data, error } = await db!.auth.signUp({ email, password }); if (error) return said(error.message);
  if (!data.session) return 'Účet je založený, ale čeká na potvrzení e-mailu. Vypněte v Supabase volbu Confirm email.';
  await db!.from('profiles').upsert({ id: data.user!.id, name: name.trim() || email.split('@')[0] }); return '';
}
export async function signOut() { await sync(); if (Object.keys(get().dirty).length && !confirm('Některé změny se ještě neodeslaly. Opravdu se odhlásit?')) return; await forgetWidget().catch(() => {}); await db!.auth.signOut(); }
export async function invite(group: string): Promise<string> { await sync(); const { data, error } = await db!.rpc('create_invite', { g: group }); if (error) throw new Error(error.message); return data as string; }
export async function join(code: string): Promise<string> { const { data, error } = await db!.rpc('accept_invite', { c: code }); if (error) throw new Error(error.message); await sync(); return data as string; }
export async function leave(group: string) { const { error } = await db!.from('group_members').delete().eq('group_id', group).eq('user_id', get().user!.id); if (error) throw new Error(error.message); await sync(); }

export function context(extra: { pending?: Action[]; current?: number; v_nakupu?: boolean } = {}, list = numbered()) {
  const now = new Date(), today = iso(now), t = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return { dnes: today, den: SHORT[weekday(today)], cas: t, groups: taskGroups().map((g) => g.name), nakup: toBuy().slice(0, 100).map((t) => t.title), slovnik: get().settings.words ?? [], ukoly: list.map((x, i) => ({ task: i + 1, title: x.title, group: x.group_id ? get().groups[x.group_id]?.name : null, date: x.due_date, time: x.due_time })), ...extra };
}
/** Úkoly přečtené z fotky. Uloží se až po potvrzení, fotka na serveru nezůstává. */
export async function readPhoto(image: string): Promise<Action[]> {
  const fake = import.meta.env.VITE_LOCAL && (window as any).zkouskaFotky; if (fake) return fake(image); // jen pro testy
  if (!db) throw new Error('Čtení fotek potřebuje přihlášení.'); if (!navigator.onLine) throw new Error('Čtení fotky potřebuje internet.');
  const { groups, dnes, cas } = context({}, []), stop = new Promise<never>((_, no) => setTimeout(() => no(new Error('Čtení trvá moc dlouho. Zkuste to znovu.')), 70_000));
  const { data, error } = await Promise.race([db.functions.invoke('porozumet', { body: { images: [image], context: { groups, dnes, cas } } }), stop]);
  if (error) { let m = ''; try { m = (await (error as any).context.json()).error; } catch { /* nic */ } throw new Error(m || 'Fotku se nepovedlo přečíst. Zkuste to znovu.'); }
  return ((data?.actions ?? []) as Action[]).filter((a) => a.type === 'add' && a.title);
}
/** Vysypaná hlava: dlouhá nahrávka nebo text na úkoly. */
export async function dump(from: { text: string } | Heard): Promise<{ text: string; actions: Action[] | null; error?: string }> {
  const fake = import.meta.env.VITE_LOCAL && (window as any).zkouskaHlava; if (fake) return fake(from); // jen pro testy
  if (!db) return { text: '', actions: null, error: 'Tohle potřebuje přihlášení.' }; if (!navigator.onLine) return { text: '', actions: null, error: 'Tohle potřebuje internet. Nahrávku si zatím pamatuju, zkuste to znovu, až budete připojený.' };
  const { groups, nakup, slovnik, dnes, cas, den } = context({}, []), sound = 'audio' in from && from.audio, stop = new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), 140_000));
  try {
    const { data, error } = await Promise.race([db.functions.invoke('porozumet', { body: { hlava: true, ...(sound ? { audio: from.audio, mime: (from as Heard).mime } : { text: from.text }), context: { groups, nakup, slovnik, dnes, cas, den } } }), stop]);
    if (error) { let m = ''; try { m = (await (error as any).context.json()).error; } catch { /* nic */ } return { text: '', actions: null, error: m || 'Server teď neodpovídá. Zkuste to znovu, nahrávka se neztratila.' }; }
    return data.actions ? data : { ...data, error: 'Roztřídit se to teď nepovedlo. Zkuste to znovu.' };
  } catch { return { text: '', actions: null, error: 'Trvá to moc dlouho. Zkuste to znovu, nahrávka se neztratila.' }; }
}
/** Návrh, jak odkládaný úkol rozdělit na malé kroky. Bez internetu nic nenavrhne. */
export async function steps(title: string, note: string): Promise<string[]> {
  const fake = import.meta.env.VITE_LOCAL && (window as any).zkouskaKroky; if (fake) return fake(title); // jen pro testy
  if (!db || !navigator.onLine) return []; const stop = new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), 25_000));
  try { const { data, error } = await Promise.race([db.functions.invoke('porozumet', { body: { kroky: { title, note } } }), stop]); return error ? [] : (data?.kroky ?? []); } catch { return []; }
}
/** Je zapnuté posílání e-mailů pro zapomenuté heslo? */
export async function canReset(): Promise<boolean> { if (!db) return false; try { return !!(await (await fetch(`${SUPABASE_URL}/functions/v1/ai/stav`)).json()).obnova; } catch { return false; } }
const why = (m: string) => /expired|invalid|not found/i.test(m) ? 'Kód nesedí nebo už neplatí. Nechte si poslat nový.' : /different from the old/i.test(m) ? 'Tohle heslo už máte. Zvolte jiné.' : /at least|weak/i.test(m) ? 'Heslo musí mít aspoň 8 znaků.' : /rate limit|security purposes|seconds/i.test(m) ? 'E-mail jste si nechal poslat před chvílí. Zkuste to za pár minut.' : /reauthenticat|nonce/i.test(m) ? 'Odhlaste se, znovu se přihlaste a pak heslo změňte.' : /fetch|network/i.test(m) ? 'Nejde se připojit k internetu.' : 'Nepovedlo se to. Zkuste to za chvíli.';
export async function sendCode(email: string): Promise<string> { const { error } = await db!.auth.resetPasswordForEmail(email); return error ? why(error.message) : ''; }
export async function newPassword(password: string): Promise<string> { const { error } = await db!.auth.updateUser({ password }); return error ? why(error.message) : ''; }
/** Kód z e-mailu rovnou přihlásí, heslo se změní hned potom. */
export async function resetWith(email: string, code: string, password: string): Promise<string> {
  const { error } = await db!.auth.verifyOtp({ email, token: code.replace(/\D/g, ''), type: 'recovery' }); if (error) return why(error.message);
  const e = await newPassword(password); say(e ? `Jste přihlášený, ale nové heslo se neuložilo. ${e} Změníte ho v Nastavení.` : 'Nové heslo platí.'); return '';
}
/** Adresa, přes kterou se k úkolům dostane Claude, ChatGPT nebo Gemini. */
export async function assistant(typ: 'stav' | 'novy' | 'zrusit'): Promise<{ ma: boolean; pouzito?: string | null; url?: string }> {
  if (!db) throw new Error('Ve zkušební verzi propojení nejde.'); if (!navigator.onLine) throw new Error('Teď nejde internet, zkuste to později.');
  const { data, error } = await db.functions.invoke('ai', { body: { typ } }); if (error) throw new Error('Server teď neodpovídá, zkuste to za chvíli.');
  return { ...data, url: data.klic && `${SUPABASE_URL}/functions/v1/ai/${data.klic}` };
}
/** Umělá inteligence v cloudu. Když není k dispozici, vrátí null a větu rozebere aplikace sama. */
export async function ask(body: { text?: string; alt?: string; audio?: string; mime?: string; context: unknown }): Promise<{ text: string; actions: Action[] | null; error?: string } | null> {
  const known = fixesFor(body.text ?? body.alt ?? ''); if (known.length) body = { ...body, context: { ...(body.context as object), priklady: known } };
  if (!db || !navigator.onLine) return null;
  try {
    const stop = new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), body.audio ? 28_000 : 18_000));
    const { data, error } = await Promise.race([db.functions.invoke('porozumet', { body }), stop]);
    if (error) { let m = ''; try { m = (await (error as any).context.json()).error; } catch { /* nic */ } return body.audio ? { text: '', actions: null, error: m || 'Přepis řeči teď nefunguje.' } : null; }
    return data;
  } catch { return body.audio ? { text: '', actions: null, error: 'Přepis řeči neodpovídá. Zkuste to znovu, nebo úkol napište.' } : null; }
}

function sample() {
  if (Object.keys(get().tasks).length || groupsOf().length) return; const d = (n: number) => addDays(iso(new Date()), n);
  ['Práce', 'Domov', 'Pošta'].forEach((g) => addGroup(g));
  commitAdds([{ type: 'add', title: 'Zavolat instalatérovi', group: 'Domov', priority: 3, date: d(0), time: '21:30' }, { type: 'add', title: 'Nakoupit na zítra', group: 'Domov', date: d(0), checklist: ['Mléko', 'Chleba'] }, { type: 'add', title: 'Poslat podklady kolegovi', group: 'Práce', date: d(1), time: '10:00' }, { type: 'add', title: 'Připravit prezentaci', group: 'Práce', priority: 3, date: d(4), time: '09:00' }, { type: 'add', title: 'Zabalit balík k odeslání', group: 'Pošta', priority: 3, date: d(-1) }, { type: 'add', title: 'Vynést koš', group: 'Domov', date: d(2), time: '19:00', repeat: 'weekly' }]);
  say('Tohle jsou ukázkové úkoly, můžete je smazat.');
}

/** Nahrávka na text. V počítači se nejdřív přepíše na místě a hned ukáže. Krátké odpovědi tím končí,
 *  u delších vět server udělá druhý přepis a umělá inteligence porovná oba. */
export async function toText(h: Heard, ctx: unknown, seen?: (text: string) => boolean): Promise<{ text: string; actions?: Action[] | null; error?: string }> {
  let here: Heard | undefined;
  if (DESKTOP && await window.ukolix!.speechReady()) { here = await transcribeHere(h.blob!); if (here.text && seen?.(here.text)) return { text: here.text }; }
  const r = await ask({ audio: here?.audio ?? h.audio, mime: here?.audio ? here.mime : h.mime, alt: here?.text || undefined, context: ctx }); if (r && (r.text || !r.error)) return r.text ? r : here ?? r;
  if (here) return here; if (DESKTOP) return transcribeHere(h.blob!); // češtinu si poprvé stáhne
  return r ?? { text: '', error: 'Přepis řeči potřebuje internet a přihlášení. Úkol můžete napsat.' };
}
/** Probudí server, zatímco člověk teprve mluví. */
export function wake() { if (db && navigator.onLine) fetch(`${SUPABASE_URL}/functions/v1/porozumet`, { method: 'OPTIONS' }).catch(() => {}); }

useServer(async (body) => {
  if (!db) throw new Error('Ve zkušební verzi propojení nejde.'); if (!navigator.onLine) throw new Error('Teď nejde internet, zapíše se to později.');
  const { data, error } = await db.functions.invoke('kalendar', { body }); if (!error) return data;
  let m = ''; try { m = (await (error as any).context.json()).error; } catch { /* nic */ } throw new Error(m || 'Server kalendáře neodpovídá, zkusím to později.');
});
useWidgetServer(async (body) => { if (!db) throw new Error('bez serveru'); const { data, error } = await db.functions.invoke('widget', { body }); if (error) throw error; return { url: `${SUPABASE_URL}/functions/v1/widget`, ...data }; });
