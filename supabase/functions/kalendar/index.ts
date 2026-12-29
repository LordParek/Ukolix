// Úkolix: propojení s kalendářem. Google přes přihlášení (OAuth), iPhone a ostatní přes odběr kalendáře (ICS).
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const env = (k: string) => Deno.env.get(k)?.trim() ?? "";
const URL_ = env("SUPABASE_URL"), HERE = `${URL_}/functions/v1/kalendar`, ID = env("GOOGLE_CLIENT_ID"), SECRET = env("GOOGLE_CLIENT_SECRET");
const adminKey = () => { try { const k = JSON.parse(env("SUPABASE_SECRET_KEYS")); return (k.default ?? Object.values(k)[0]) as string; } catch { return env("SUPABASE_SERVICE_ROLE_KEY"); } };
const admin = createClient(URL_, adminKey(), { auth: { persistSession: false } });
// Jen kalendář, který si Úkolix sám založí. Do ostatních kalendářů člověka nevidí.
const SCOPE = "openid email https://www.googleapis.com/auth/calendar.app.created", DISK = "https://www.googleapis.com/auth/drive.file", API = "https://www.googleapis.com/calendar/v3"; // na Disku vidí jen soubory, které sám vytvořil
const cors = (req: Request) => ({ "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": req.headers.get("Access-Control-Request-Headers") ?? "authorization, x-client-info, apikey, content-type" });
const text = (t: string, status = 200) => new Response(t, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
class Say extends Error {}

const enc = new TextEncoder(), b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), un64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const secretKey = async (use: string, alg: "HMAC" | "AES-GCM") => { const raw = await crypto.subtle.digest("SHA-256", enc.encode(`${use}:${SECRET}`)); return crypto.subtle.importKey("raw", raw, alg === "HMAC" ? { name: "HMAC", hash: "SHA-256" } : "AES-GCM", false, alg === "HMAC" ? ["sign", "verify"] : ["encrypt", "decrypt"]); };
async function seal(s: string) { const iv = crypto.getRandomValues(new Uint8Array(12)); return b64(iv) + "." + b64(new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await secretKey("token", "AES-GCM"), enc.encode(s)))); }
async function unseal(s: string) { const [iv, d] = s.split(".").map(un64); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, await secretKey("token", "AES-GCM"), d)); }
async function state(user: string) { const p = b64(enc.encode(JSON.stringify({ u: user, t: Date.now() }))); return p + "." + b64(new Uint8Array(await crypto.subtle.sign("HMAC", await secretKey("state", "HMAC"), enc.encode(p)))); }
async function fromState(s: string): Promise<string | null> {
  try { const [p, sig] = s.split("."); if (!await crypto.subtle.verify("HMAC", await secretKey("state", "HMAC"), un64(sig), enc.encode(p))) return null; const o = JSON.parse(new TextDecoder().decode(un64(p))); return Date.now() - o.t < 10 * 60_000 ? o.u : null; } catch { return null; }
}
const token = async (body: Record<string, string>) => { const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ client_id: ID, client_secret: SECRET, ...body }) }); return { ok: r.ok, j: await r.json() }; };
const link = async (user: string) => { const { data, error } = await admin.from("calendar_links").select("*").eq("id", user).maybeSingle(); if (error) throw error; return data; };
const store = async (user: string, p: Record<string, unknown>) => { const { error } = await admin.from("calendar_links").upsert({ id: user, ...p, updated_at: new Date().toISOString() }); if (error) throw error; };

type Task = { id: string; title: string; note: string; due_date: string | null; due_time: string | null; calendar: boolean; deleted: boolean };
const wanted = (t?: Task) => !!t && t.calendar && !!t.due_date && !t.deleted;
const plus = (date: string, time: string, min: number) => { const d = new Date(`${date}T${time}:00Z`); d.setUTCMinutes(d.getUTCMinutes() + min); return d.toISOString().slice(0, 19); };

// ---- návrat z přihlášení u Googlu
async function back(q: URLSearchParams) {
  if (q.get("error")) return text("Propojení jste zrušili. Vraťte se do Úkolixu.");
  const user = await fromState(q.get("state") ?? ""); if (!user) return text("Přihlášení trvalo moc dlouho. Vraťte se do Úkolixu a klikněte na Propojit znovu.", 400);
  const { ok, j } = await token({ grant_type: "authorization_code", code: q.get("code") ?? "", redirect_uri: HERE });
  if (!ok || !j.refresh_token) { console.error("google token", j.error); return text("Google propojení nepotvrdil. Zkuste to v Úkolixu znovu.", 400); }
  if (!String(j.scope ?? "").includes("calendar.app.created")) return text("Chybí povolení ke kalendáři. Zkuste to znovu a nechte políčko u kalendáře zaškrtnuté.", 400);
  let email = ""; try { email = JSON.parse(new TextDecoder().decode(un64(j.id_token.split(".")[1]))).email ?? ""; } catch { /* jen na ukázání */ }
  const had = await link(user); await store(user, { google_token: await seal(j.refresh_token), google_email: email, google_calendar: had?.google_email === email ? had.google_calendar : null, google_drive: String(j.scope ?? "").includes(DISK) });
  return text("Hotovo, Google je propojený. Tohle okno zavřete a vraťte se do Úkolixu.");
}

// ---- odběr kalendáře (iPhone, Outlook…)
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
function fold(line: string) { const out: string[] = []; let cur = "", size = 0; for (const c of line) { const n = enc.encode(c).length; if (size + n > 73) { out.push(cur); cur = " "; size = 1; } cur += c; size += n; } return [...out, cur].join("\r\n"); }
async function ics(key: string) {
  if (!/^[0-9a-f]{48}$/.test(key)) return text("Neplatná adresa.", 404);
  const { data: l } = await admin.from("calendar_links").select("id").eq("ics_key", key).maybeSingle(); if (!l) return text("Neplatná adresa.", 404);
  const { data: m } = await admin.from("group_members").select("group_id").eq("user_id", l.id), groups = (m ?? []).map((x: { group_id: string }) => x.group_id), from = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
  const pick = () => admin.from("tasks").select("id,title,note,due_date,due_time,calendar,deleted,updated_at").eq("calendar", true).eq("deleted", false).gte("due_date", from).limit(500);
  const [a, b] = await Promise.all([pick().is("group_id", null).eq("owner", l.id), groups.length ? pick().in("group_id", groups) : { data: [], error: null }]); if (a.error || b.error) return text("Zkuste to později.", 503);
  const z = (s: string) => new Date(s).toISOString().replace(/[-:]|\.\d+/g, ""), d = (s: string) => s.replace(/[-:]/g, "");
  const events = [...a.data!, ...b.data!].flatMap((t: Task & { updated_at: string }) => ["BEGIN:VEVENT", `UID:${t.id}@ukolix`, `DTSTAMP:${z(t.updated_at)}`, `LAST-MODIFIED:${z(t.updated_at)}`,
    ...(t.due_time ? [`DTSTART:${d(plus(t.due_date!, t.due_time.slice(0, 5), 0))}`, `DTEND:${d(plus(t.due_date!, t.due_time.slice(0, 5), 30))}`] : [`DTSTART;VALUE=DATE:${d(t.due_date!)}`, `DTEND;VALUE=DATE:${d(plus(t.due_date!, "00:00", 1440).slice(0, 10))}`]),
    `SUMMARY:${esc(t.title)}`, ...(t.note ? [`DESCRIPTION:${esc(t.note)}`] : []), "END:VEVENT"]);
  return new Response(["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Ukolix//CS", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:Úkolix", "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H", ...events, "END:VCALENDAR", ""].map(fold).join("\r\n"), { headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, max-age=300" } });
}

// ---- zápis do Googlu. Vychází se vždy z databáze, takže dvě zařízení nic nezdvojí ani nepřepíšou starším.
async function access(user: string) {
  const l = await link(user); if (!l?.google_token) throw new Say("Google není propojený.");
  let refresh: string; try { refresh = await unseal(l.google_token); } catch { throw new Say("Propojení s Googlem přestalo platit. Propojte ho znovu."); }
  const { ok, j } = await token({ grant_type: "refresh_token", refresh_token: refresh });
  if (!ok) { if (j.error === "invalid_grant") { await store(user, { google_token: null }); throw new Say("Propojení s Googlem přestalo platit. Propojte ho znovu."); } throw new Error(`google ${j.error}`); }
  return { l, j };
}
/** Záloha na Google Disk do složky Úkolix zálohy. Nechává osm posledních. */
async function backup(user: string, name: string, data: string) {
  const { l, j } = await access(user); if (!l.google_drive) throw new Say("Google Disk není povolený. Zapněte ho v Nastavení.");
  const D = "https://www.googleapis.com/drive/v3/files", go = async (url: string, o: RequestInit = {}) => { const r = await fetch(url, { ...o, headers: { Authorization: `Bearer ${j.access_token}`, ...o.headers } }); if (r.ok) return r.status === 204 ? {} : await r.json(); const t = await r.text(); console.error("disk", r.status, t.slice(0, 200)); throw new Say(/SERVICE_DISABLED|accessNotConfigured/.test(t) ? "V Google Cloud ještě není zapnuté Google Drive API." : /storageQuota/.test(t) ? "Google Disk je plný." : "Zálohu na Google Disk se nepovedlo uložit."); };
  const list = (q: string) => go(`${D}?${new URLSearchParams({ q, fields: "files(id,name)", orderBy: "name desc", pageSize: "100" })}`), dir = (await list("mimeType='application/vnd.google-apps.folder' and name='Úkolix zálohy' and trashed=false")).files[0]?.id ?? (await go(D, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "Úkolix zálohy", mimeType: "application/vnd.google-apps.folder" }) })).id;
  const had = (await list(`'${dir}' in parents and trashed=false`)).files as { id: string; name: string }[], cut = "ukolix" + crypto.randomUUID().replace(/-/g, "");
  await go("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart", { method: "POST", headers: { "Content-Type": `multipart/related; boundary=${cut}` }, body: `--${cut}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [dir], mimeType: "application/json" })}\r\n--${cut}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${data}\r\n--${cut}--` });
  for (const f of [...had.filter((x) => x.name === name), ...had.filter((x) => x.name !== name).slice(7)]) await go(`${D}/${f.id}`, { method: "DELETE" }).catch(() => {}); // stará až po úspěšném uložení nové
}
async function write(user: string, mine: ReturnType<typeof createClient>, ids: string[], zone: string) {
  const { l, j } = await access(user);
  const call = (method: string, path: string, body?: unknown) => fetch(API + path, { method, headers: { Authorization: `Bearer ${j.access_token}`, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const create = async () => { const r = await call("POST", "/calendars", { summary: "Úkolix", timeZone: zone }); if (!r.ok) throw new Error(`kalendář ${r.status} ${(await r.text()).slice(0, 200)}`); const id = (await r.json()).id; await store(user, { google_calendar: id }); return id as string; };
  let cal: string = l.google_calendar ?? ""; if (cal) { const r = await call("GET", `/calendars/${encodeURIComponent(cal)}`); if (r.status === 404 || r.status === 410) cal = ""; } if (!cal) cal = await create();
  const { data, error } = await mine.from("tasks").select("id,title,note,due_date,due_time,calendar,deleted").in("id", ids); if (error) throw error;
  const rows = new Map((data as unknown as Task[]).map((t) => [t.id, t])), base = `/calendars/${encodeURIComponent(cal)}/events`;
  for (const id of ids) {
    const t = rows.get(id), key = id.replace(/-/g, "");
    if (!wanted(t)) { const r = await call("DELETE", `${base}/${key}`); if (!r.ok && r.status !== 404 && r.status !== 410) throw new Error(`smazání ${r.status}`); continue; }
    const time = t!.due_time?.slice(0, 5), when = (min: number) => time ? { dateTime: plus(t!.due_date!, time, min), timeZone: zone } : { date: min ? plus(t!.due_date!, "00:00", 1440).slice(0, 10) : t!.due_date! };
    const ev = { summary: t!.title, description: t!.note, start: when(0), end: when(30), status: "confirmed" };
    let r = await call("PUT", `${base}/${key}`, ev); if (r.status === 404 || r.status === 410) r = await call("POST", base, { id: key, ...ev });
    if (!r.ok) { console.error("zápis", r.status, (await r.text()).slice(0, 200)); throw new Say(r.status === 403 || r.status === 429 ? "Google teď zápis odmítl, zkusím to později." : "Zápis do Google kalendáře se nepovedl."); }
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(`ok 1 ${ID && SECRET ? "google" : ""}`.trim(), { headers: cors(req) });
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json" } });
  try {
    if (req.method === "GET") { const q = new URL(req.url).searchParams; return q.has("ics") ? await ics(q.get("ics")!) : q.has("state") || q.has("error") ? await back(q) : text("Úkolix"); }
    const auth = req.headers.get("Authorization") ?? "", mine = createClient(URL_, req.headers.get("apikey") ?? "", { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data } = await mine.auth.getUser(auth.replace("Bearer ", "")); if (!data.user) return reply({ error: "Nejste přihlášený." }, 401); const user = data.user.id;
    const b = await req.json();
    if (b.typ === "stav") { const l = await link(user); return reply({ moznost: !!(ID && SECRET), google: !!l?.google_token, email: l?.google_email ?? "", disk: !!l?.google_token && !!l?.google_drive, ics: l?.ics_key ? `${HERE}?ics=${l.ics_key}` : "" }); }
    if (b.typ === "google") { if (!ID || !SECRET) throw new Say("Přihlášení přes Google ještě není zapnuté."); return reply({ url: "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({ client_id: ID, redirect_uri: HERE, response_type: "code", scope: b.disk || (await link(user))?.google_drive ? `${SCOPE} ${DISK}` : SCOPE, access_type: "offline", prompt: "consent select_account", state: await state(user) }) }); }
    if (b.typ === "zapsat") { const ids = [...new Set((Array.isArray(b.ids) ? b.ids : []).filter((x: unknown) => typeof x === "string" && /^[0-9a-f-]{36}$/.test(x)))].slice(0, 20) as string[]; let zone = "Europe/Prague"; try { zone = new Intl.DateTimeFormat("cs", { timeZone: String(b.zona) }).resolvedOptions().timeZone; } catch { /* výchozí */ } if (ids.length) await write(user, mine, ids, zone); return reply({ ok: true }); }
    if (b.typ === "zaloha") { if (typeof b.data !== "string" || b.data.length > 20_000_000 || !/^Ukolix-zaloha-\d{4}-\d\d-\d\d\.json$/.test(b.nazev)) return reply({ error: "Neplatná záloha." }, 400); await backup(user, b.nazev, b.data); return reply({ ok: true }); }
    if (b.typ === "odpojit") { const l = await link(user); if (l?.google_token) { try { await fetch("https://oauth2.googleapis.com/revoke", { method: "POST", body: new URLSearchParams({ token: await unseal(l.google_token) }) }); } catch { /* stačí zapomenout */ } await store(user, { google_token: null, google_drive: false }); } return reply({ ok: true }); }
    if (b.typ === "ics") { const l = await link(user), key = l?.ics_key && !b.nova ? l.ics_key : [...crypto.getRandomValues(new Uint8Array(24))].map((x) => x.toString(16).padStart(2, "0")).join(""); if (key !== l?.ics_key) await store(user, { ics_key: key }); return reply({ ics: `${HERE}?ics=${key}` }); }
    if (b.typ === "ics-zrusit") { await store(user, { ics_key: null }); return reply({ ok: true }); }
    return reply({ error: "Neznámý požadavek." }, 400);
  } catch (e) { if (e instanceof Say) return reply({ error: e.message }, 409); console.error(e); return reply({ error: "Něco se pokazilo, zkusím to později." }, 500); }
});
