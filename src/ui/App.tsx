import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { App as Native } from '@capacitor/app';
import { LocalNotifications } from '@capacitor/local-notifications';
import { ANDROID, native, react, refreshDevice, sharedPhoto, startDevice, takeWidgetTicks } from '../core/device';
import { bucket, iso, tasksWord, whenLabel, type Bucket } from '../core/dates';
import { active, addGroup, alive, get, groupName, groupsOf, inGroup, isList, isShared, items, moveGroup, stuck, NONE, partners, saveSettings, sorted, subscribe, toggle, useStore } from '../core/store';
import { startUpdates } from '../core/update';
import { canReset, db, resetWith, sendCode, signIn, start, sync } from '../core/sync';
import { PRIO, type Task } from '../core/types';
import { Icon, Ring, NoteCard, postpone, Seg, Dot, GroupTag, TaskRow, Tick, Toast, UpdateBar, type Go } from './bits';
import { Detail, Reminder, Groups, History, Settings, Write } from './panels';
import { Dump } from './dump';
import { ShopList } from './shop';
import { Stuck } from './stuck';
import { weekly } from '../core/backup';
import { Photo, imageFrom, Brief, Dictate, Evening, typed } from './voice';

const NAMES: Record<Bucket, string> = { late: 'Po termínu', today: 'Dnes', tomorrow: 'Zítra', later: 'Později', none: 'Bez termínu' };
const sections = (list: Task[], now: Date) => (Object.keys(NAMES) as Bucket[]).map((k) => ({ k, name: NAMES[k], items: list.filter((t) => bucket(t, now) === k) })).filter((x) => x.items.length);
/** V mobilu se dnešek dělí podle části dne. */
const parts = (list: Task[], now: Date) => sections(list, now).flatMap((x) => (x.k !== 'today' ? [{ ...x, key: x.k as string }] : ([['Dnes ráno', 0, 12], ['Dnes odpoledne', 12, 18], ['Dnes večer', 18, 24], ['Dnes kdykoli', -1, -1]] as const).map(([name, from, to]) => ({ k: x.k, key: name, name, items: x.items.filter((t) => { const h = t.due_time ? +t.due_time.slice(0, 2) : -1; return from < 0 ? h < 0 : h >= from && h < to; }) })).filter((p) => p.items.length)));
/** Hotové úkoly zůstanou do konce dne přeškrtnuté na svém místě. */
const shown = (s = get()) => sorted(alive(s).filter((t) => !t.done_at || (iso(new Date(t.done_at)) === iso(new Date()) && t.due_date !== null && t.due_date <= iso(new Date()))));
const useWide = () => { const q = '(min-width: 900px)', [w, set] = useState(matchMedia(q).matches); useEffect(() => { const m = matchMedia(q), f = () => set(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []); return w; };
const useNow = () => { const [n, set] = useState(() => new Date()); useEffect(() => { const i = setInterval(() => set(new Date()), 30_000); return () => clearInterval(i); }, []); return n; };

function Composer({ group, go }: { group: string | null; go: Go }) {
  const [v, set] = useState(''), [busy, setBusy] = useState(false);
  return <form className="comp" onSubmit={async (e) => { e.preventDefault(); const t = v.trim(); if (!t || busy) return; set(''); setBusy(true); try { await typed(t, group, go); } finally { setBusy(false); } }}><input className="in" value={v} onChange={(e) => set(e.target.value)} placeholder={busy ? 'Zapisuji' : 'Napsat úkol nebo příkaz'} aria-label="Napsat úkol nebo příkaz" enterKeyHint="done" /></form>;
}
const Empty = ({ first }: { first?: boolean }) => <p className="empty">{first ? 'Zatím tu nic není. Ťukněte na mikrofon a řekněte třeba „zavolat instalatérovi zítra v deset“.' : 'Žádné úkoly.'}</p>;

function Phone({ go }: { go: Go }) {
  const s = useStore(), now = useNow(), [tab, setTab] = useState<string>('*'), [page, setPage] = useState<'ukoly' | 'historie'>('ukoly'), groups = groupsOf(s), all = shown(s), loose = active(s).some((t) => inGroup(t, NONE, s));
  const tabs: [string, string][] = [['*', 'Vše'], ...groups.map((g) => [g.id, g.name] as [string, string]), ...(loose ? [[NONE, 'Nezařazené'] as [string, string]] : [])], cur = tabs.some(([k]) => k === tab) ? tab : '*', list = cur === '*' ? all : all.filter((t) => inGroup(t, cur, s)), shop = cur !== '*' && isList(cur, s), board = cur !== '*' && s.settings.boards.includes(cur || 'none');
  const setBoard = (b: boolean) => { const k = cur || 'none'; saveSettings({ boards: b ? [...new Set([...s.settings.boards, k])] : s.settings.boards.filter((x) => x !== k) }); };
  const title = page === 'historie' ? 'Historie' : cur === '*' ? 'Dnes' : tabs.find(([k]) => k === cur)![1], due = list.filter((t) => t.due_date !== null && t.due_date <= iso(now)), done = due.filter((t) => t.done_at).length, day = now.toLocaleDateString('cs-CZ', { weekday: 'long', day: 'numeric', month: 'long' }), mine = cur === '*' || cur === NONE || page === 'historie' ? '' : '/' + cur;
  const sub = page === 'historie' ? 'Hotové úkoly a hledání' : cur === '*' ? `${day[0].toUpperCase()}${day.slice(1)}` : cur === NONE ? 'Úkoly bez skupiny' : shop ? (isShared(cur, s) ? `Nákup, sdílíte: ${partners(cur, s).join(', ')}` : 'Nákupní seznam') : isShared(cur, s) ? `Sdílíte: ${partners(cur, s).join(', ')}` : 'Jen vaše skupina';
  return <main className="phone">
    <header className="row sp"><div className="grow"><h1 className={`h1 ${title.length > 9 ? 'long' : ''}`}>{title}</h1><p className="mut">{sub}</p></div>
      <button className="icon" aria-label="Hledat" onClick={() => setPage('historie')}><Icon n="search" /></button>{page === 'ukoly' && due.length > 0 && <Ring done={done} all={due.length} />}</header>
    {page === 'ukoly' && <div className="tabs" role="group" aria-label="Co zobrazit">{tabs.map(([k, n]) => <button key={k} className="chip" aria-pressed={k === cur} onClick={(e) => { setTab(k); e.currentTarget.scrollIntoView({ inline: 'center', block: 'nearest' }); }}><Dot id={k} />{n}{isList(k, s) ? ` ${items(k, s).filter((t) => !t.done_at).length || ''}` : ''}</button>)}<button className="chip" aria-label="Skupiny, pořadí a sdílení" onClick={() => go('skupiny')}><Icon n="plus" s={20} /></button></div>}
    <div className="list stack">{page === 'historie' ? <History go={go} /> : shop ? <ShopList id={cur} /> : <>
      {cur !== '*' && <Seg label="Způsob zobrazení" v={board ? 'b' : 's'} set={(v) => setBoard(v === 'b')} opts={[['s', 'Seznam'], ['b', 'Nástěnka']]} />}
      {!list.length ? <Empty first={!all.length} /> : board ? <div className="board">{list.map((t) => <NoteCard key={t.id} t={t} go={go} />)}</div>
        : <div>{parts(list, now).map((x) => <section key={x.key} className="sec"><h2 className={x.k === 'late' ? 'red' : ''}>{x.name}</h2>{x.items.map((t) => <TaskRow key={t.id} t={t} go={go} showGroup={cur === '*'} short />)}</section>)}</div>}
      {cur === '*' && <div className="two"><button className="btn s out" style={{ padding: 0, fontSize: 15 }} onClick={() => go('rano-cti')}><Icon n="sound" s={20} />Co mám dnes?</button><button className="btn s out" style={{ padding: 0, fontSize: 15 }} onClick={() => go('vecer')}><Icon n="moon" s={18} />Večerní úklid</button><button className="btn s out" style={{ padding: 0, fontSize: 15, gridColumn: '1 / -1' }} onClick={() => go('hlava')}><Icon n="head" s={20} />Vysypat hlavu</button></div>}</>}</div>
    <div className="foot"><UpdateBar /><Toast /></div>
    <nav className="dock">{page === 'ukoly' ? <button onClick={() => setPage('historie')}><i><Icon n="clock" /></i>Historie</button> : <button onClick={() => { setTab('*'); setPage('ukoly'); }}><i><Icon n="list" /></i>Úkoly</button>}<button onClick={() => go('foto' + mine)}><i><Icon n="photo" /></i>Foto</button><button className="mic" aria-label="Diktovat" onClick={() => go('diktovat' + mine)}><Icon n="mic" s={32} /></button><button onClick={() => (shop && page === 'ukoly' ? document.getElementById('nakup')?.focus() : go('napsat' + mine))}><i><Icon n="plus" /></i>Napsat</button><button onClick={() => go('nastaveni')}><i><Icon n="cog" /></i>Nastavení</button></nav>
  </main>;
}

function Desk({ go }: { go: Go }) {
  const s = useStore(), now = useNow(), [view, setView] = useState<'cols' | 'sum' | 'find' | 'hist'>('cols'), [ng, setNg] = useState<string | null>(null), groups = groupsOf(s), loose = active(s).some((t) => inGroup(t, NONE, s)), all = shown(s);
  const cols = [...groups.map((g) => ({ id: g.id, name: g.name })), ...(loose || !groups.length ? [{ id: NONE, name: 'Nezařazené' }] : [])], key = (id: string) => id || 'none', on = cols.filter((c) => !s.settings.hidden.includes(key(c.id)));
  const flip = (list: 'hidden' | 'boards', id: string, v: boolean) => saveSettings({ [list]: v ? [...new Set([...s.settings[list], key(id)])] : s.settings[list].filter((x) => x !== key(id)) });
  return <main className="pc">
    <header><h1 style={{ fontSize: 28 }}><button className="home" title="Hlavní stránka" onClick={() => { setView('cols'); scrollTo({ top: 0 }); }}>Úkolix</button></h1><Seg main label="Pohled" v={view as 'cols'} set={setView} opts={[['cols', 'Skupiny vedle sebe'], ['sum' as 'cols', 'Souhrn']]} /><Composer group={null} go={go} /><button className="btn s hot" onClick={() => go('diktovat')}><Icon n="mic" s={20} />Diktovat</button><button className="icon" aria-label="Úkol z fotky" title="Úkol z fotky" onClick={() => go('foto')}><Icon n="photo" /></button>
      <button className="plain" aria-current={view === 'find' ? 'page' : undefined} onClick={() => setView('find')}>Hledat</button><button className="plain" aria-current={view === 'hist' ? 'page' : undefined} onClick={() => setView('hist')}>Historie</button><button className="plain" onClick={() => go('nastaveni')}>Nastavení</button></header>
    <UpdateBar /><Toast />
    {(view === 'cols' || view === 'sum') && <div className="row wrap" role="group" aria-label="Zobrazit skupiny">{cols.map((c) => <label className="check" key={c.id}><input type="checkbox" checked={on.includes(c)} onChange={(e) => flip('hidden', c.id, !e.target.checked)} /><Dot id={c.id} />{c.name}</label>)}
      {ng === null ? <button className="link" onClick={() => setNg('')}>Nová skupina</button> : <form onSubmit={(e) => { e.preventDefault(); if (addGroup(ng)) setNg(null); }}><input className="in" style={{ minHeight: 44, width: 220 }} autoFocus value={ng} onChange={(e) => setNg(e.target.value)} onBlur={() => !ng && setNg(null)} placeholder="Název a Enter" aria-label="Název nové skupiny" /></form>}<button className="link" onClick={() => go('skupiny')}>Sdílení</button>
      <span className="row wrap" style={{ marginLeft: 'auto' }}><button className="btn s out" onClick={() => go('hlava')}><Icon n="head" s={20} />Vysypat hlavu</button><button className="btn s out" onClick={() => go('rano-cti')}><Icon n="sound" s={20} />Co mám dnes?</button><button className="btn s out" onClick={() => go('vecer')}><Icon n="moon" s={18} />Večerní úklid</button></span></div>}
    {view === 'cols' && <div className="cols">{on.map((c) => { const items = all.filter((t) => inGroup(t, c.id, s)), b = s.settings.boards.includes(key(c.id)), i = groups.findIndex((g) => g.id === c.id); const shop = isList(c.id, s); return <section className="colm" key={c.id} aria-label={c.name}>
      <div className="row sp wrap"><div className="grow"><h2 style={{ fontSize: 22, lineHeight: '28px' }}><Dot id={c.id} />{c.name}</h2><p className="mut small">{shop ? 'Nákupní seznam' : tasksWord(items.filter((t) => !t.done_at).length)}{c.id && isShared(c.id, s) ? `, ${partners(c.id, s).join(', ')}` : ''}</p></div>{!shop && <Seg small label="Způsob zobrazení" v={b ? 'b' : 's'} set={(v) => flip('boards', c.id, v === 'b')} opts={[['s', 'Seznam'], ['b', 'Nástěnka']]} />}{c.id && <span className="row" style={{ gap: 0 }}><button className="icon bare" style={{ width: 34 }} aria-label={`Posunout ${c.name} doleva`} disabled={i < 1} onClick={() => moveGroup(c.id, -1)}><Icon n="left" s={19} /></button><button className="icon bare" style={{ width: 34 }} aria-label={`Posunout ${c.name} doprava`} disabled={i === groups.length - 1} onClick={() => moveGroup(c.id, 1)}><Icon n="right" s={19} /></button></span>}</div>
      {shop ? <ShopList id={c.id} /> : <>{b ? <div className="board">{items.map((t) => <NoteCard key={t.id} t={t} go={go} />)}</div> : items.map((t) => <TaskRow key={t.id} t={t} go={go} />)}<ColumnAdd id={c.id} go={go} /></>}</section>; })}</div>}
    {view === 'sum' && (() => { const list = all.filter((t) => on.some((c) => inGroup(t, c.id, s))); return list.length ? <div className="stack">{sections(list, now).map((x) => <section className="day" key={x.k}><h2 className={x.k === 'late' ? 'red' : ''}>{x.name}</h2><div className="box">{x.items.map((t) => <div className={`tr ${t.done_at ? 'done' : ''}`} key={t.id}><Tick t={t} /><button className="open" onClick={() => go('ukol/' + t.id)}>{t.title}</button><span className="g"><GroupTag id={t.group_id} /></span><span className="w">{x.k === 'today' || x.k === 'tomorrow' ? t.due_time?.replace(/^0/, '') ?? 'kdykoli' : whenLabel(t, iso(now))}</span><span className={`pr p${t.priority}`}>{PRIO[t.priority]}</span></div>)}</div></section>)}</div> : <Empty first={!all.length} />; })()}
    {view === 'hist' && <><h2 className="h2">Historie hotových úkolů</h2><History go={go} /></>}{view === 'find' && <><h2 className="h2">Hledat ve všech úkolech</h2><History key="f" find go={go} /></>}
  </main>;
}
function ColumnAdd({ id, go }: { id: string; go: Go }) { const [v, set] = useState(''); return <form onSubmit={(e) => { e.preventDefault(); const t = v.trim(); set(''); if (t) typed(t, id || null, go); }}><input className="in" value={v} onChange={(e) => set(e.target.value)} placeholder="Přidat úkol sem" aria-label="Přidat úkol do skupiny" /></form>; }

/** Zapomenuté heslo: kód z e-mailu a rovnou nové heslo. */
function Reset({ back }: { back: () => void }) {
  const [email, setEmail] = useState(''), [sent, setSent] = useState(false), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  return <main className="log stack"><h1 className="h1">Nové heslo</h1><p className="mut">{sent ? `Na ${email} jsme poslali kód. Podívejte se i do spamu. Když nepřijde, zkontrolujte, že je to e-mail, kterým se přihlašujete.` : 'Pošleme vám e-mailem kód, se kterým si nastavíte nové heslo.'}</p>
    <form key={String(sent)} className="stack" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); setBusy(true); const m = sent ? await resetWith(email, String(f.get('kod')), String(f.get('heslo'))) : await sendCode(email.trim()); setBusy(false); setMsg(m); if (!m && !sent) setSent(true); }}>
      {!sent ? <label className="h3">E-mail<input className="in" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        : <><label className="h3">Kód z e-mailu<input className="in" name="kod" inputMode="numeric" autoComplete="one-time-code" required minLength={6} /></label><label className="h3">Nové heslo<input className="in" name="heslo" type="password" minLength={8} autoComplete="new-password" required /></label></>}
      {msg && <p role="alert" className="red h3">{msg}</p>}<button className="btn" disabled={busy}>{sent ? 'Nastavit nové heslo' : 'Poslat kód'}</button></form><button className="link" onClick={back}>Zpět na přihlášení</button></main>;
}
function Login() {
  const [lost, setLost] = useState(false), [can, setCan] = useState(false); useEffect(() => { canReset().then(setCan); }, []);
  const [make, setMake] = useState(false), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  if (lost) return <Reset back={() => setLost(false)} />;
  return <main className="log stack"><h1 className="h1">Úkolix</h1><p className="mut">Na mobilu i na počítači se přihlaste stejným e-mailem. Úkoly pak uvidíte na obou.</p>
    <form className="stack" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); setBusy(true); setMsg(await signIn(String(f.get('email')).trim(), String(f.get('password')), make ? String(f.get('name')) : null)); setBusy(false); }}>
      {make && <label className="h3">Jméno<input className="in" name="name" autoComplete="given-name" required /></label>}<label className="h3">E-mail<input className="in" name="email" type="email" autoComplete="email" required /></label><label className="h3">Heslo<input className="in" name="password" type="password" minLength={8} autoComplete={make ? 'new-password' : 'current-password'} required /></label>
      {msg && <p role="alert" className="red h3">{msg}</p>}<button className="btn" disabled={busy}>{make ? 'Založit účet' : 'Přihlásit se'}</button></form><button className="link" onClick={() => { setMake(!make); setMsg(''); }}>{make ? 'Účet už mám' : 'Založit nový účet'}</button>{!make && can && <button className="link" onClick={() => setLost(true)}>Zapomenuté heslo</button>}</main>;
}

export default function App() {
  const s = useStore(), wide = useWide(), quick = location.hash.startsWith('#rychle'), [at, setAt] = useState<string | null>(null), [round, setRound] = useState(0);
  const dropped = useRef<File | null>(null), sharedAt = useRef(0);
  const go: Go = useCallback((to) => { if (location.hash.startsWith('#rychle') && to) { window.ukolix?.openMain(to); window.ukolix?.hideQuick(); return; } if (to === 'sdilenafotka') { if (Date.now() - sharedAt.current < 3000) return; sharedAt.current = Date.now(); /* Android ohlásí totéž otevření dvakrát */ void sharedPhoto().then((f) => { dropped.current = f; setAt(f ? 'foto/vlozena/' + Date.now() : 'foto'); }); return; } setAt(to); }, []), close = useCallback(() => { setAt(null); }, []), hide = useCallback(() => window.ukolix?.hideQuick(), []);
  useEffect(() => { start().then(startDevice); if (!quick) startUpdates(); const off = subscribe(refreshDevice); return off; }, []);
  useEffect(() => { const m = matchMedia('(prefers-color-scheme: dark)'), f = () => { const dark = s.settings.theme === 'dark' || (s.settings.theme === 'auto' && m.matches); document.documentElement.classList.toggle('dark', dark); if (ANDROID) native.bars({ dark }).catch(() => {}); }; f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [s.settings.theme]);
  useEffect(() => { if (quick) return; const take = (f: File | null) => { if (!f || !get().user) return false; dropped.current = f; setAt('foto/vlozena/' + Date.now()); return true; };
    const paste = (e: ClipboardEvent) => { if (take(imageFrom(e.clipboardData))) e.preventDefault(); }, over = (e: DragEvent) => e.preventDefault(), drop = (e: DragEvent) => { e.preventDefault(); take(imageFrom(e.dataTransfer)); };
    addEventListener('paste', paste); addEventListener('dragover', over); addEventListener('drop', drop); return () => { removeEventListener('paste', paste); removeEventListener('dragover', over); removeEventListener('drop', drop); }; }, [quick]);
  const alarm = useCallback((to: string) => to.startsWith('akce-') ? void react(...(to.slice(5).split('/') as [string, string])) : go(to === 'rano' && get().settings.readAloud ? 'rano-cti' : ['vecer', 'bezterminu'].includes(to) && get().settings.readAloud ? to + '-cti' : to), [go]);
  useEffect(() => { window.ukolix?.onGo(alarm); window.ukolix?.onQuick(() => setRound((n) => n + 1)); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (quick) hide(); else setAt(null); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  useEffect(() => { if (!ANDROID || !s.user) return; const offs = [
    Native.addListener('appUrlOpen', ({ url }) => go(url.replace(/^ukolix:\/\//, '').replace(/\/$/, '') || null)), Native.addListener('resume', () => { takeWidgetTicks().then(() => sync()); refreshDevice(); }),
    Native.addListener('backButton', () => setAt((x) => { if (x === null) Native.minimizeApp(); return null; })),
    LocalNotifications.addListener('localNotificationActionPerformed', ({ actionId, notification: n }) => { if (n.extra?.task && actionId !== 'tap') { const to = react(actionId === 'zitra' ? 'posunout' : actionId, n.extra.task); if (to) go(to); } else if (n.extra?.go) alarm(n.extra.go); })];
    takeWidgetTicks(); Native.getLaunchUrl().then((u) => u?.url && go(u.url.replace(/^ukolix:\/\//, '').replace(/\/$/, '') || null));
    return () => { offs.forEach((o) => o.then((h) => h.remove())); }; }, [s.user?.id]);
  const waiting = !quick && !at && !!s.user && stuck().length > 0; useEffect(() => { if (!waiting) return; const i = setTimeout(() => setAt((x) => x ?? 'odklad'), 1500); return () => clearTimeout(i); }, [waiting]); // až se zavře, co má člověk otevřené
  useEffect(() => { if (quick || !s.user) return; const a = setTimeout(weekly, 30_000), i = setInterval(weekly, 6 * 36e5); return () => { clearTimeout(a); clearInterval(i); }; }, [s.user?.id]);
  useEffect(() => { if (!import.meta.env.VITE_LOCAL) return; const f = (e: Event) => go((e as CustomEvent).detail); addEventListener('ukolix-zkouska', f); return () => removeEventListener('ukolix-zkouska', f); }, [go]); // jen pro testy
  const layer = useMemo(() => { if (!at) return null; const [a, b] = at.split('/');
    return a === 'ukol' ? <Detail key={b} id={b} close={close} /> : a === 'pripominka' ? <Reminder key={b} id={b} close={close} go={go} /> : a === 'hlava' ? <Dump close={close} /> : a === 'odklad' ? <Stuck close={close} /> : a === 'skupiny' ? <Groups close={close} /> : a === 'nastaveni' ? <Settings close={close} go={go} /> : a === 'napsat' ? <Write key={at} group={b} go={go} close={close} /> : a.startsWith('sdilet?') ? <Dictate key={at} close={close} go={go} shared={new URLSearchParams(at.slice(7)).get('text') ?? ''} /> : a === 'foto' ? <Photo key={at} group={b === 'vlozena' ? null : b ?? null} go={go} close={close} first={b === 'vlozena' ? dropped.current : null} /> : a === 'diktovat' ? <Dictate close={close} go={go} group={b ?? null} /> : a.startsWith('rano') ? <Brief key={at} close={close} read={a === 'rano-cti'} /> : a.startsWith('bezterminu') ? <Evening key={at} loose close={close} read={a === 'bezterminu-cti'} /> : a.startsWith('vecer') ? <Evening key={at} close={close} read={a === 'vecer-cti'} /> : null; }, [at]);
  if (!s.ready) return null; if (!s.user && db) return quick ? <main className="log"><p>Nejdřív se přihlaste v hlavním okně.</p></main> : <Login />;
  if (quick) return round ? <Dictate key={round} quick close={hide} go={go} /> : null;
  return <>{wide ? <Desk go={go} /> : <Phone go={go} />}{layer}</>;
}
