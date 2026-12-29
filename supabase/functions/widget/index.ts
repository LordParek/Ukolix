// Úkolix: widget v telefonu, když je aplikace zavřená. Má vlastní klíč, který umí jen přečíst úkoly a odškrtnout je.
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const env = (k: string) => Deno.env.get(k)?.trim() ?? "", URL_ = env("SUPABASE_URL");
const adminKey = () => { try { const k = JSON.parse(env("SUPABASE_SECRET_KEYS")); return (k.default ?? Object.values(k)[0]) as string; } catch { return env("SUPABASE_SERVICE_ROLE_KEY"); } };
const admin = createClient(URL_, adminKey(), { auth: { persistSession: false } });
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const hash = async (s: string) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))));
type Row = { id: string; group_id: string | null; owner: string; title: string; priority: number; due_date: string | null; due_time: string | null; repeat: { freq: string; days?: number[]; day?: number } | null; checklist: { t: string; d: boolean }[]; done_at: string | null; created_at: string } & Record<string, unknown>;

const add = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }, wd = (d: string) => (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7;
const make = (y: number, m: number, want: number) => { const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); return new Date(Date.UTC(y, m, Math.min(want, last), 12)).toISOString().slice(0, 10); };
/** Stejně jako nextDate v aplikaci (hlídá to test). */
export function nextDate(r: { freq: string; days?: number[]; day?: number }, from: string): string {
  if (r.freq === "daily") return add(from, 1);
  if (r.freq === "weekly") { const days = r.days?.length ? r.days : [wd(from)]; for (let i = 1; i <= 7; i++) { const x = add(from, i); if (days.includes(wd(x))) return x; } }
  const [y, m, d] = from.split("-").map(Number);
  if (r.freq === "monthly") for (let i = 0; i < 3; i++) { const x = make(y, m - 1 + i, r.day ?? d); if (x > from) return x; }
  return make(y + 1, m - 1, d);
}
/** Stejně jako derived v aplikaci: další opakování má id odvozené z předchozího, takže ho dvě zařízení nezaloží dvakrát. */
export function nextId(id: string, date: string): string {
  const h = (seed: number) => { let a = 0xdeadbeef ^ seed, b = 0x41c6ce57 ^ seed; for (const c of id + date) { const n = c.charCodeAt(0); a = Math.imul(a ^ n, 2654435761); b = Math.imul(b ^ n, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (b >>> 0).toString(16).padStart(8, "0") + (a >>> 0).toString(16).padStart(8, "0"); };
  const x = h(1) + h(2); return `${x.slice(0, 8)}-${x.slice(8, 12)}-4${x.slice(13, 16)}-a${x.slice(17, 20)}-${x.slice(20, 32)}`;
}

Deno.serve(async (req) => {
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": req.headers.get("Access-Control-Request-Headers") ?? "authorization, x-client-info, apikey, content-type" };
  if (req.method === "OPTIONS") return new Response("ok 1", { headers: cors });
  const reply = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });
  try {
    const b = await req.json();
    if (b.typ === "klic") { // vydá ho jen přihlášené aplikaci
      const auth = (req.headers.get("Authorization") ?? "").replace("Bearer ", ""), { data } = await createClient(URL_, req.headers.get("apikey") ?? "", { auth: { persistSession: false } }).auth.getUser(auth); if (!data.user) return reply({ error: "Nejste přihlášený." }, 401);
      const key = hex(crypto.getRandomValues(new Uint8Array(32))), { error } = await admin.from("widget_keys").insert({ hash: await hash(key), user_id: data.user.id }); if (error) throw error;
      return reply({ klic: key });
    }
    if (typeof b.klic !== "string" || !/^[0-9a-f]{64}$/.test(b.klic)) return reply({ error: "Neplatný klíč." }, 401);
    const h = await hash(b.klic), { data: k, error: ke } = await admin.from("widget_keys").select("user_id").eq("hash", h).maybeSingle(); if (ke) throw ke; if (!k) return reply({ error: "Neplatný klíč." }, 401);
    if (b.typ === "zrusit") { await admin.from("widget_keys").delete().eq("hash", h); return reply({ ok: true }); }
    const user = k.user_id as string, day = /^\d{4}-\d\d-\d\d$/.test(b.den) ? b.den as string : new Date().toISOString().slice(0, 10), since = typeof b.od === "string" && !isNaN(Date.parse(b.od)) ? new Date(b.od).toISOString() : `${day}T00:00:00Z`;
    const { data: m, error: me } = await admin.from("group_members").select("group_id").eq("user_id", user); if (me) throw me; const member = (m ?? []).map((x: { group_id: string }) => x.group_id);
    const { data: g, error: ge } = member.length ? await admin.from("groups").select("id,name,deleted,kind").in("id", member) : { data: [], error: null }; if (ge) throw ge; const shop = new Set((g ?? []).filter((x: { kind?: string }) => x.kind === "list").map((x: { id: string }) => x.id)), groups = member.filter((x: string) => !shop.has(x)); // nákupní seznam do widgetu nepatří
    const load = async (done: boolean): Promise<Row[]> => {
      const q = () => { const x = admin.from("tasks").select("*").eq("deleted", false).limit(500); return done ? x.gte("done_at", since) : x.is("done_at", null); };
      const [a, c] = await Promise.all([q().is("group_id", null).eq("owner", user), groups.length ? q().in("group_id", groups) : { data: [], error: null }]); if (a.error || c.error) throw a.error ?? c.error; return [...a.data!, ...c.data!] as Row[];
    };
    let open = await load(false), done = await load(true); const list = (x: unknown) => (Array.isArray(x) ? x.filter((i) => typeof i === "string").slice(0, 50) : []) as string[], now = new Date().toISOString(), write: Partial<Row>[] = [];
    const copy = async (t: Row) => { const { data, error } = await admin.from("tasks").select("*").eq("id", nextId(t.id, t.due_date ?? "x")).maybeSingle(); if (error) throw error; return data as Row | null; };
    for (const id of list(b.hotovo)) { const t = open.find((x) => x.id === id); if (!t) continue; write.push({ ...t, done_at: now, done_by: user, updated_at: now });
      if (t.repeat) { let next = nextDate(t.repeat, t.due_date ?? day); while (next < day) next = nextDate(t.repeat, next); const had = await copy(t); if (!had || had.deleted) write.push({ ...t, id: nextId(t.id, t.due_date ?? "x"), due_date: next, done_at: null, done_by: null, deleted: false, moves: 0, checklist: (t.checklist ?? []).map((c) => ({ ...c, d: false })), created_at: now, updated_at: now }); } }
    for (const id of list(b.zpet)) { const t = done.find((x) => x.id === id); if (!t) continue; write.push({ ...t, done_at: null, done_by: null, updated_at: now });
      if (t.repeat) { const n = await copy(t); if (n && !n.done_at && !n.deleted) write.push({ ...n, deleted: true, updated_at: now }); } }
    if (write.length) { const { error } = await admin.from("tasks").upsert(write); if (error) throw error; [open, done] = [await load(false), await load(true)]; }
    const names = new Map((g ?? []).filter((x: { deleted: boolean }) => !x.deleted).map((x: { id: string; name: string }) => [x.id, x.name]));
    open.sort((x, y) => (x.due_date ?? "9999").localeCompare(y.due_date ?? "9999") || y.priority - x.priority || (x.due_time ?? "99").localeCompare(y.due_time ?? "99") || x.created_at.localeCompare(y.created_at));
    const out = (t: Row) => { const time = t.due_time ? t.due_time.slice(0, 5).replace(/^0/, "") : ""; return { id: t.id, date: t.due_date ?? "", time, title: t.title, info: (names.get(t.group_id ?? "") ?? "Nezařazené") + (time ? ", " + time : ""), priority: t.priority, ...(t.done_at ? { done: true } : {}) }; };
    return reply({ ukoly: [...open.slice(0, 100), ...done.filter((t) => t.due_date && t.due_date <= day).slice(0, 20)].map(out) });
  } catch (e) { console.error(e); return reply({ error: "Zkusím to později." }, 500); }
});
