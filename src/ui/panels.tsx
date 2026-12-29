import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { typed } from './voice';
import { AGAIN, ANDROID, connectCalendar, DESKTOP, calendarServer, googleState, leaveIt, type Link, moveBy, native, soon, unlinkGoogle, openCalendar, pickCalendar, useCalendar, writeSkipped } from '../core/device';
import { norm, parse } from '../core/parse';
import { addDays, DAYS, iso, remindLabel, repeatLabel, SHORT, tasksWord, weekday, whenLabel } from '../core/dates';
import { addGroup, active, alive, change, commitAdds, doneThisWeek, editGroup, get, groupHue, groupName, groupsOf, isShared, items, shopList, taskGroups, learn, LOOSE, loose, moveGroup, partners, patch, saveSettings, say, toggle, useStore } from '../core/store';
import { checkUpdate, current, installUpdate, updateText, useNews, useUpdate, version } from '../core/update';
import { compare, last, restore, saveDisk, saveFile, type Found } from '../core/backup';
import { assistant, db, newPassword, invite, join, leave, signOut } from '../core/sync';
import { PRIO, type Action, type Freq, type Task } from '../core/types';
import { GroupTag, Grow, HUES, Icon, NewsList, num, opt, Phones, REMIND, Seg, Sheet, Switch, Tick, type Go } from './bits';


/** Po ťuknutí na upozornění: dokončit, posunout, nebo nechat být. */
export function Reminder({ id, close, go }: { id: string; close: () => void; go: Go }) {
  const s = useStore(), t = s.tasks[id], today = iso(new Date()), [d, setD] = useState(addDays(today, 1)), [hm, setHm] = useState(t?.due_time?.slice(0, 5) ?? '09:00');
  if (!t || t.deleted || t.done_at) return <Sheet title="Připomínka" close={close}><p>{t?.done_at ? 'Tenhle úkol už je dokončený.' : 'Tenhle úkol už neexistuje.'}</p></Sheet>;
  const move = (due_date: string, due_time: string | null) => { change([{ ...t, due_date, due_time }], `Posunuto na ${whenLabel({ due_date, due_time }, today)}: ${t.title}`); close(); }, past = new Date(`${d}T${hm}`) <= new Date();
  return <Sheet title="Připomínka" close={close}><section className="card" style={{ background: 'var(--td)', padding: 20 }}><h2 className="h2">{t.title}</h2><p>{groupName(t.group_id)}, {whenLabel(t, today)}</p>{t.note && <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{t.note}</p>}<Phones text={`${t.title}\n${t.note}`} /></section>
    <div className="two"><button className="btn fin" onClick={() => { toggle(id); close(); }}>✓ Dokončeno</button><button className="btn alt" onClick={() => { leaveIt(id); close(); }}>Nechat být</button></div>
    <section className="card stack" style={{ gap: 12 }}><h2 className="h3">Posunout</h2><div className="chips">{([[15, 'Za 15 minut'], [30, 'Za 30 minut'], [60, 'Za hodinu'], [120, 'Za 2 hodiny'], [180, 'Za 3 hodiny']] as const).map(([m, label]) => <button key={m} className="chip" onClick={() => { moveBy(id, m); close(); }}>{label}</button>)}<button className="chip" onClick={() => move(addDays(today, 1), t.due_time)}>Na zítra</button></div>
      <div className="two"><label style={{ minWidth: 0 }}><span className="mut small">Vlastní den</span><input className="in" type="date" min={today} value={d} onChange={(e) => e.target.value && setD(e.target.value)} /></label><label style={{ minWidth: 0 }}><span className="mut small">Čas</span><input className="in" style={{ minWidth: 0 }} type="time" value={hm} onChange={(e) => e.target.value && setHm(e.target.value)} /></label></div>
      <button className="btn" disabled={past} onClick={() => move(d, hm)}>{past ? 'Tenhle čas už byl' : `Posunout na ${whenLabel({ due_date: d, due_time: hm }, today)}`}</button></section>
    <button className="link" onClick={() => go('ukol/' + id)}>Otevřít celý úkol</button></Sheet>;
}
export function Detail({ id, close }: { id: string; close: () => void }) {
  const s = useStore(), t = s.tasks[id], [item, setItem] = useState(''), [title, setTitle] = useState(t?.title ?? ''), [note, setNote] = useState(t?.note ?? ''), [sure, setSure] = useState(false);
  useEffect(() => { if (t) setTitle(t.title); }, [t?.title]); useEffect(() => { if (t) setNote(t.note); }, [t?.note]);
  if (!t || t.deleted) return <Sheet title="Úkol" close={close}><p>Tenhle úkol už neexistuje.</p></Sheet>;
  const up = (p: Partial<Task>) => patch(id, p), today = iso(new Date()), tomorrow = addDays(today, 1), r = t.repeat, at = t.due_date ?? today;
  const save = () => { const p: Partial<Task> = {}; if (title.trim() && title.trim() !== t.title) p.title = title.trim().slice(0, 500); if (note !== t.note) p.note = note; if (p.title) learn(t.title, p.title); if (Object.keys(p).length) up(p); };
  const due = (d: string | null) => up(d ? { due_date: d } : { due_date: null, due_time: null, calendar: false, repeat: null });
  const freq = (f: Freq | '') => up({ due_date: f ? at : t.due_date, repeat: !f ? null : f === 'weekly' ? { freq: f, days: [weekday(at)] } : f === 'monthly' ? { freq: f, day: +at.slice(8) } : { freq: f } });
  return <Sheet title="Úkol" close={() => { save(); close(); }} label="Zpět">
    <textarea className="in h2" rows={1} style={{ fontSize: 24, lineHeight: '30px', fieldSizing: 'content' } as object} aria-label="Název úkolu" value={title} onChange={(e) => setTitle(e.target.value.replace(/\n/g, ' '))} onBlur={save} />
    <Grow className="in" min={116} aria-label="Popis úkolu" placeholder="Přidat popis" value={note} onChange={(e) => setNote(e.target.value)} onBlur={save} />
    <div className="prio" role="group" aria-label="Priorita">{([1, 2, 3] as const).map((p) => <button key={p} className={`p${p}`} aria-pressed={t.priority === p} onClick={() => up({ priority: p })}>{PRIO[p]}</button>)}</div>
    <div className="card" style={{ padding: '4px 16px' }}><Phones text={`${title}\n${note}`} />
      <label className="line"><span className="mut">Skupina</span><select value={t.group_id && s.groups[t.group_id] ? t.group_id : ''} onChange={(e) => up({ group_id: e.target.value || null })}><option value="">Nezařazené</option>{taskGroups(s).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
      <div className="line"><span className="mut">Termín</span><b>{whenLabel(t, today)}</b></div>
      <div className="stack" style={{ gap: 8, paddingBottom: 12 }}>
        <div className="chips"><button className="chip" aria-pressed={t.due_date === today} onClick={() => due(today)}>Dnes</button><button className="chip" aria-pressed={t.due_date === tomorrow} onClick={() => due(tomorrow)}>Zítra</button><button className="chip" aria-pressed={!t.due_date} onClick={() => due(null)}>Bez termínu</button></div>
        <div className="row wrap"><label className="small mut grow">Den<br /><input className="in" style={{ minHeight: 44 }} type="date" value={t.due_date ?? ''} onChange={(e) => due(e.target.value || null)} /></label><label className="small mut grow">Čas<br /><input className="in" style={{ minHeight: 44 }} type="time" value={t.due_time ?? ''} onChange={(e) => up({ due_time: e.target.value || null, due_date: t.due_date ?? today })} /></label></div>
      </div>
      <label className="line"><span className="mut">Upozornění</span>{t.due_time ? <select value={String(t.remind)} onChange={(e) => up({ remind: num(e.target.value) })}>{opt(REMIND, t.remind)}</select> : <b>{t.due_date ? 'žádné, chybí čas' : 'žádné'}</b>}</label>
      <div className="line"><span className="mut">{t.due_date ? 'Přidat do kalendáře' : 'Do kalendáře jen s termínem'}</span><Switch label="Přidat do kalendáře" on={t.calendar} off={!t.due_date} set={(v) => { save(); up({ calendar: v }); }} /></div>
      {t.calendar && t.due_date && !ANDROID && s.settings.calendar !== 'phone' && !s.settings.gcal?.linked && <button className="link" onClick={() => openCalendar({ ...t, title: title.trim() || t.title, note })}>Otevřít v Google kalendáři</button>}
      <div className="line"><span className="mut">Opakovaný úkol</span><Switch label="Opakovaný úkol" on={!!r} set={(v) => freq(v ? 'weekly' : '')} /></div>
      {r && <div className="stack" style={{ gap: 10, paddingBottom: 14 }}><Seg small label="Jak často" v={r.freq} set={(f) => freq(f)} opts={[['daily', 'Denně'], ['weekly', 'Týdně'], ['monthly', 'Měsíčně'], ['yearly', 'Ročně']]} />
        {r.freq === 'weekly' && <div className="days" role="group" aria-label="Dny v týdnu">{SHORT.map((n, i) => <button key={n} aria-label={DAYS[i]} aria-pressed={!!r.days?.includes(i)} onClick={() => { const d = r.days?.includes(i) ? r.days.filter((x) => x !== i) : [...(r.days ?? []), i].sort(); if (d.length) up({ repeat: { ...r, days: d } }); }}>{n}</button>)}</div>}
        {r.freq === 'monthly' && <div className="days" role="group" aria-label="Den v měsíci">{Array.from({ length: 31 }, (_, i) => <button key={i} aria-pressed={r.day === i + 1} onClick={() => up({ repeat: { ...r, day: i + 1 } })}>{i + 1}</button>)}</div>}
        <p className="small" style={{ color: 'var(--acc)', fontWeight: 600 }}>{repeatLabel(r)}{(r.day ?? 0) > 28 ? '. V kratším měsíci poslední den.' : ''}</p></div>}
    </div>
    <div className="card"><h2 className="h3">Checklist{t.checklist.length ? `, hotovo ${t.checklist.filter((c) => c.d).length} z ${t.checklist.length}` : ''}</h2>
      {t.checklist.map((c, i) => <div className="row" key={i}><label className="row grow" style={{ minHeight: 44 }}><input type="checkbox" checked={c.d} style={{ width: 20, height: 20, accentColor: 'var(--btn)' }} onChange={() => up({ checklist: t.checklist.map((x, j) => (j === i ? { ...x, d: !x.d } : x)) })} /><span style={{ textDecoration: c.d ? 'line-through' : undefined }}>{c.t}</span></label><button className="link small" aria-label={`Odebrat ${c.t}`} onClick={() => up({ checklist: t.checklist.filter((_, j) => j !== i) })}>Odebrat</button></div>)}
      <form onSubmit={(e) => { e.preventDefault(); if (item.trim()) { up({ checklist: [...t.checklist, { t: item.trim(), d: false }] }); setItem(''); } }}><input className="in" style={{ marginTop: 8 }} value={item} onChange={(e) => setItem(e.target.value)} placeholder="Přidat položku a Enter" aria-label="Přidat položku" /></form></div>
    {!sure && <button className="link red" onClick={() => setSure(true)}>Smazat</button>}
    {sure && <div className="card stack" role="alertdialog" aria-label="Smazat úkol" style={{ gap: 10 }} ref={(e) => e?.scrollIntoView({ block: 'nearest' })}><b>Opravdu smazat úkol {t.title}?</b><div className="two"><button className="btn" style={{ background: '#C2331A', color: '#fff' }} autoFocus onClick={() => { change([{ ...t, deleted: true }], 'Smazáno: ' + t.title); close(); }}>Ano, smazat</button><button className="btn alt" onClick={() => setSure(false)}>Ne</button></div></div>}
    {t.done_at && <p className="mut small">Dokončeno {new Date(t.done_at).toLocaleString('cs-CZ', { dateStyle: 'medium', timeStyle: 'short' })}{t.done_by && t.done_by !== s.user?.id ? `, ${s.names[t.done_by] || 'druhý člověk'}` : ''}</p>}
    {!sure && <div className="keep two"><button className="btn fin" onClick={() => { save(); toggle(id); close(); }}>{t.done_at ? 'Vrátit mezi úkoly' : <><span aria-hidden style={{ marginRight: 8 }}>✓</span>Dokončeno</>}</button><button className="btn go" onClick={() => { save(); say('Uloženo: ' + (title.trim() || t.title)); close(); }}>Uložit</button></div>}
  </Sheet>;
}

export function Groups({ close }: { close: () => void }) {
  const s = useStore(), list = groupsOf(s), [name, setName] = useState(''), [code, setCode] = useState(''), [made, setMade] = useState<{ id: string; code: string } | null>(null), [msg, setMsg] = useState(''), [ren, setRen] = useState<string | null>(null), [sure, setSure] = useState<string | null>(null), [pal, setPal] = useState<string | null>(null);
  const twice = (id: string, text: string, run: () => void) => { if (sure === id) { setSure(null); setMsg(''); run(); } else { setSure(id); setMsg(text); } };
  const share = async (id: string) => { setMsg(''); try { setMade({ id, code: await invite(id) }); } catch (e) { setMsg((e as Error).message); } };
  const text = (c: string) => `${c.slice(0, 5)}-${c.slice(5)}`;
  const send = async (id: string, c: string) => { const t = `Přidej se ke mně v Úkolixu do skupiny ${groupName(id)}. Kód pozvánky: ${text(c)}`; try { if (navigator.share && !DESKTOP) await navigator.share({ text: t }); else { await navigator.clipboard.writeText(t); setMsg('Pozvánka je zkopírovaná, stačí ji vložit do zprávy.'); } } catch { /* zavřeno */ } };
  return <Sheet title="Skupiny" close={close} label="Hotovo">
    <p className="mut small">Šipkami změníte pořadí, ťuknutím na kolečko barvu. Platí to na mobilu i na počítači.</p>{msg && <p role="status" className="h3">{msg}</p>}
    {list.map((g, i) => <div className="card" key={g.id} style={{ padding: '10px 8px 10px 16px' }}><div className="row"><div className="grow"><h2 className="h3" style={{ fontSize: 18 }}><button className="dot" style={{ '--h': groupHue(g.id, s) } as React.CSSProperties} aria-label={`Barva skupiny ${g.name}`} aria-expanded={pal === g.id} onClick={() => setPal(pal === g.id ? null : g.id)} />{g.name}</h2><p className="mut small">{g.kind === 'list' ? 'Nákupní seznam' : tasksWord(active(s).filter((t) => t.group_id === g.id).length)}{isShared(g.id, s) ? `, s vámi ${partners(g.id, s).join(', ')}` : ', jen vy'}</p></div>
      <button className="icon bare" aria-label={`Posunout ${g.name} výš`} disabled={!i} onClick={() => moveGroup(g.id, -1)}><Icon n="up" /></button><button className="icon bare" aria-label={`Posunout ${g.name} níž`} disabled={i === list.length - 1} onClick={() => moveGroup(g.id, 1)}><Icon n="down" /></button></div>
      <div className="row wrap" style={{ gap: 16 }}>{db && <button className="link" onClick={() => share(g.id)}>Sdílet</button>}<button className="link" onClick={() => setRen(ren === g.id ? null : g.id)}>Přejmenovat</button><button className="link" onClick={() => setPal(pal === g.id ? null : g.id)}>Barva</button>{g.kind !== 'list' && /^nakup/.test(norm(g.name)) && !shopList(s) && <button className="link" onClick={() => twice(g.id, `Změnit ${g.name} na nákupní seznam? Zmizí termíny a priority, zůstanou položky k odškrtnutí. Potvrďte druhým ťuknutím.`, () => editGroup(g.id, { kind: 'list' }))}>{sure === g.id ? 'Opravdu změnit' : 'Změnit na nákupní seznam'}</button>}{g.owner === s.user?.id ? <button className="link red" onClick={() => { const n = active(s).filter((t) => t.group_id === g.id).length; twice(g.id, `Smazat skupinu ${g.name}?${g.kind === 'list' ? ' Smaže se i s položkami.' : n ? ` Úkoly z ní (${n}) se přesunou do Nezařazených${isShared(g.id, s) ? ' u vás, druhému zmizí' : ''}.` : ''} Potvrďte druhým ťuknutím.`, () => editGroup(g.id, { deleted: true })); }}>{sure === g.id ? 'Opravdu smazat' : 'Smazat'}</button> : <button className="link red" onClick={() => twice(g.id, `Odejít ze skupiny ${g.name}? Potvrďte druhým ťuknutím.`, () => { leave(g.id).catch((e) => setMsg(e.message)); })}>{sure === g.id ? 'Opravdu odejít' : 'Odejít'}</button>}</div>
      {pal === g.id && <div className="pal" role="group" aria-label={`Barva skupiny ${g.name}`}>{HUES.map(([h, n]) => <button key={h} className="dot big" style={{ '--h': h } as React.CSSProperties} aria-label={n} title={n} aria-pressed={groupHue(g.id, s) === h} onClick={() => { saveSettings({ colors: { ...s.settings.colors, [g.id]: h } }); setPal(null); }} />)}</div>}
      {ren === g.id && <form style={{ paddingRight: 8 }} onSubmit={(e) => { e.preventDefault(); const v = new FormData(e.currentTarget).get('n') as string; if (v.trim()) editGroup(g.id, { name: v.trim().slice(0, 60) }); setRen(null); }}><input className="in" name="n" defaultValue={g.name} autoFocus aria-label="Nový název skupiny" /></form>}
      {made?.id === g.id && <div className="stack" style={{ gap: 8, padding: '8px 8px 6px 0' }}><p>Kód pozvánky: <b style={{ fontSize: 20, letterSpacing: 1 }}>{text(made.code)}</b></p><p className="mut small">Platí 7 dní. Druhý ho zadá tady ve Skupinách. Uvidí jen tuhle skupinu.</p><button className="btn s out" onClick={() => send(g.id, made.code)}>Poslat pozvánku</button></div>}
    </div>)}
    {!shopList(s) && <button className="btn alt" onClick={() => { addGroup(list.some((g) => norm(g.name) === 'nakup') ? 'Nákupní seznam' : 'Nákup', 'list'); setMsg('Nákupní seznam je založený. Diktovat můžete „do nákupu mléko a chleba“.'); }}>Založit nákupní seznam</button>}
    <form onSubmit={(e) => { e.preventDefault(); if (addGroup(name)) setName(''); }}><input className="in" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nová skupina, napište název a Enter" aria-label="Název nové skupiny" /></form>
    {db && <form className="row" onSubmit={async (e) => { e.preventDefault(); try { const id = await join(code); setCode(''); setMsg(`Jste ve skupině ${groupName(id)}.`); } catch (x) { setMsg((x as Error).message); } }}><input className="in" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Mám kód pozvánky" aria-label="Kód pozvánky" autoCapitalize="characters" /><button className="btn s" disabled={code.replace(/[^a-z0-9]/gi, '').length < 10}>Přidat se</button></form>}
  </Sheet>;
}

function SpeechPack() {
  const [n, setN] = useState<number | null>(null), [msg, setMsg] = useState(''); useEffect(() => window.ukolix!.onProgress((x) => setN(x)), []);
  return <><p className="mut small" style={{ marginTop: 6 }}>Řeč se přepisuje přímo v počítači. Čeština se jednou stáhne, má asi 670 MB. Model NVIDIA Parakeet, licence CC BY 4.0.</p><button className="link" onClick={async () => { setMsg('Připravuji'); const r = await window.ukolix!.transcribe(null); setMsg(r.error ?? 'Čeština je připravená.'); setN(null); }}>{n !== null && n < 1 ? `Stahuji ${Math.round(n * 100)} %` : msg || 'Připravit češtinu'}</button></>;
}
/** Úkoly přímo v Claudovi, ChatGPT nebo Gemini. Adresa je tajná, ukáže se jen při vytvoření. */
function Assistants() {
  const [on, setOn] = useState<{ ma: boolean; pouzito?: string | null } | null>(null), [url, setUrl] = useState(''), [copied, setCopied] = useState(false), [sure, setSure] = useState(false), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { assistant('stav').then(setOn).catch(() => {}); }, []);
  const copy = async (u: string) => { try { await navigator.clipboard.writeText(u); setCopied(true); } catch { setCopied(false); } };
  const run = async (typ: 'novy' | 'zrusit') => { setBusy(true); setMsg(''); setSure(false); try { const r = await assistant(typ); setOn(r); setUrl(r.url ?? ''); setCopied(false); if (r.url) await copy(r.url); } catch (e) { setMsg((e as Error).message); } setBusy(false); };
  if (!on) return null;
  return <section className="card stack" style={{ gap: 10 }}><h2 className="h3">Claude, ChatGPT a Gemini</h2><p className="mut small">Zeptáte se přímo tam, třeba „co mám dnes v Úkolixu“, nebo řeknete „přidej úkol“.</p>
    {url ? <><p className="small" role="status" style={{ fontWeight: 600 }}>{copied ? 'Adresa je zkopírovaná.' : 'Adresa je hotová, zkopírujte si ji.'}</p><input className="in" readOnly aria-label="Adresa pro propojení" value={url} onFocus={(e) => e.target.select()} /><button className="btn" onClick={() => copy(url)}>{copied ? 'Zkopírovat znovu' : 'Zkopírovat adresu'}</button>
        <p className="small">V Claudovi na počítači najděte Konektory (Customize, Connectors) a přidejte vlastní konektor (Add custom connector). Jako název napište Úkolix, vložte adresu a zvolte, že se nepřihlašuje.</p><p className="small red">Kdo adresu má, vidí a mění vaše úkoly. Nikomu ji neposílejte.</p></>
      : on.ma ? <><p className="small" role="status" style={{ fontWeight: 600 }}>{on.pouzito ? 'Propojeno.' : 'Adresa je vytvořená, zatím ji nikdo nepoužil.'}</p><button className="link" disabled={busy} onClick={() => (sure ? run('novy') : setSure(true))}>{sure ? 'Stará adresa přestane platit. Opravdu vytvořit novou?' : 'Vytvořit novou adresu'}</button></>
      : <button className="btn" disabled={busy} onClick={() => run('novy')}>Vytvořit adresu</button>}
    {on.ma && <button className="link" disabled={busy} onClick={() => run('zrusit')}>Zrušit propojení</button>}
    {msg && <p className="small red" role="alert">{msg}</p>}</section>;
}
/** Kalendáře přes účet: Google přihlášením, iPhone a ostatní odběrem. Platí pro všechna zařízení. */
function Calendar() {
  const g = useStore().settings.gcal, c = useCalendar(), [l, setL] = useState<Link | null>(null), [wait, setWait] = useState(false), [sure, setSure] = useState(false), [msg, setMsg] = useState(''), [ics, setIcs] = useState(false), [copied, setCopied] = useState(false);
  const look = useCallback(async () => { try { const x = await googleState(); setL(x); if (x.google) setWait(false); } catch { /* server ještě není */ } }, []);
  useEffect(() => { look(); }, [look]);
  useEffect(() => { if (!wait) return; const i = setInterval(look, 3000), stop = setTimeout(() => setWait(false), 5 * 60_000); addEventListener('focus', look); return () => { clearInterval(i); clearTimeout(stop); removeEventListener('focus', look); }; }, [wait, look]);
  const run = async (f: () => Promise<unknown>) => { setMsg(''); try { await f(); } catch (e) { setMsg((e as Error).message); } };
  const link = () => run(async () => { const w = DESKTOP || ANDROID ? null : window.open('', '_blank'); const { url } = await calendarServer({ typ: 'google' }); if (w) w.location.href = url; else window.open(url, '_blank'); setWait(true); });
  const feed = () => run(async () => { const { ics } = await calendarServer({ typ: 'ics' }); setL((x) => ({ moznost: false, google: false, email: '', ...x, ics })); setIcs(true); });
  return <>{(g?.linked || l?.moznost) && <section className="card stack" style={{ gap: 10 }}><h2 className="h3">Google kalendář</h2>
    {g?.linked ? <><p className="small" role="status" style={{ fontWeight: 600 }}>{c.error || `Propojeno${g.email ? `: ${g.email}` : ''}. Zapsané úkoly: ${c.written}.`}</p><p className="mut small">Platí pro počítač i mobil. Úkoly najdete v Google kalendáři v kalendáři Úkolix. Zapíše se jen úkol s termínem, u kterého řeknete „přidej to do kalendáře“ nebo to zapnete.</p>
      {c.skipped > 0 && <><p className="small">Úkoly, které jste dřív otevřel ve stránce Googlu: {c.skipped}. Jestli v kalendáři chybí, zapište je teď.</p><button className="btn" onClick={writeSkipped}>Zapsat chybějící</button></>}
      {c.error && <button className="link" onClick={() => soon()}>Zkusit znovu</button>}<button className="link" onClick={() => (sure ? run(async () => { await unlinkGoogle(); setSure(false); }) : setSure(true))}>{sure ? 'Opravdu odpojit? Události v kalendáři zůstanou.' : 'Odpojit'}</button></>
    : <><p className="mut small">Přihlásíte se jednou a platí to pro počítač i mobil. Úkolix si založí vlastní kalendář, do vašich ostatních nevidí.</p><button className="btn" onClick={link}>{wait ? 'Čekám na přihlášení, otevřít znovu' : 'Přihlásit se přes Google'}</button></>}
    {msg && !ics && <p className="small red" role="alert">{msg}</p>}</section>}
    {l && <section className="card stack" style={{ gap: 10 }}><h2 className="h3">iPhone a další kalendáře</h2><p className="mut small">Kalendář v iPhonu, iPadu, Macu nebo Outlooku si úkoly z Úkolixu sám stahuje. Nové úkoly se tam objeví se zpožděním, podle nastavení telefonu.</p>
      {!ics || !l.ics ? <button className="btn alt" onClick={feed}>Připojit kalendář v iPhonu</button> : <><a className="btn out" style={{ textDecoration: 'none' }} href={l.ics.replace(/^https:/, 'webcal:')}>Otevřít v tomto zařízení</a><p className="small">Nebo pošlete adresu do iPhonu a otevřete ji tam. Kdo ji má, vidí vaše úkoly v kalendáři, neposílejte ji nikomu cizímu.</p><button className="link" onClick={async () => { try { await navigator.clipboard.writeText(l.ics.replace(/^https:/, 'webcal:')); setCopied(true); } catch { setMsg(l.ics.replace(/^https:/, 'webcal:')); } }}>{copied ? 'Adresa je zkopírovaná' : 'Zkopírovat adresu'}</button><button className="link" onClick={() => run(async () => { await calendarServer({ typ: 'ics-zrusit' }); setIcs(false); setCopied(false); setL({ ...l, ics: '' }); })}>Zrušit adresu</button></>}
      {msg && ics && <p className="small red" role="alert" style={{ overflowWrap: 'anywhere' }}>{msg}</p>}</section>}
    {!g?.linked && <DeviceCalendar />}</>;
}
function DeviceCalendar() {
  const v = useStore().settings, c = useCalendar(), [busy, setBusy] = useState(false), [tried, setTried] = useState(false), who = v.calendar ?? (ANDROID ? 'phone' : 'web'), run = async (f: () => Promise<unknown>) => { setBusy(true); try { await f(); } finally { setBusy(false); } };
  return <section className="card stack" style={{ gap: 10 }}><h2 className="h3">Kalendář v telefonu</h2><p className="mut small">Do kalendáře jde jen úkol, u kterého to řeknete nebo zapnete. Kdo ho tam má zapsat?</p>
    <Seg label="Kdo zapisuje do kalendáře" v={who} set={(calendar) => saveSettings({ calendar })} opts={[['web', 'Počítač'], ['phone', 'Telefon s Androidem']]} />
    {who === 'web' ? <p className="mut small">V počítači se otevře předvyplněný Google kalendář a dáte v něm Uložit. Pozdější změny úkolu se do kalendáře nepřenesou.</p>
      : !ANDROID ? <p className="mut small">Úkoly zapíše telefon, jakmile v něm otevřete Úkolix. Propojení s kalendářem se dělá v telefonu, v Nastavení.</p>
      : !c.granted ? <><p className="small" role="status">{tried ? 'Telefon přístup ke kalendáři nepovolil. Otevřete nastavení telefonu, dejte Oprávnění, Kalendář a Povolit. Pak se sem vraťte.' : 'Kalendář ještě není propojený.'}</p><button className="btn" disabled={busy} onClick={() => run(async () => { await connectCalendar(); setTried(true); })}>Propojit kalendář</button>{tried && <button className="link" onClick={() => native.openAppSettings()}>Otevřít nastavení telefonu</button>}</>
      : <><p className="small" role="status" style={{ fontWeight: 600 }}>{c.error || (busy ? 'Zapisuji' : `Propojeno. Zapsané úkoly: ${c.written}.`)}</p>
        {c.list.length > 0 && <label className="small mut">Zapisovat do<br /><select className="in" style={{ minHeight: 48 }} value={c.chosen} disabled={busy} onChange={(e) => { const id = e.target.value; run(() => pickCalendar(id)); }}>{c.list.map((k) => <option key={k.id} value={k.id}>{k.google ? 'Google: ' : 'Jen v telefonu: '}{k.name}{k.account && k.account !== k.name ? ` (${k.account})` : ''}</option>)}</select></label>}
        {c.skipped > 0 && <><p className="small">{c.skipped === 1 ? 'Jeden úkol dřív otevřel v kalendáři počítač, telefon ho proto nezapsal.' : `${tasksWord(c.skipped)} dřív otevřel v kalendáři počítač, telefon je proto nezapsal.`} Jestli v kalendáři chybí, zapište ho teď.</p><button className="btn" disabled={busy} onClick={() => run(writeSkipped)}>Zapsat chybějící</button></>}
        <button className="link" disabled={busy} onClick={() => run(connectCalendar)}>Zkusit zapsat znovu</button></>}
  </section>;
}
/** Ruční zápis, otevírá ho tlačítko plus ve widgetu. Údaje napsané ve větě platí taky, vybrané v políčkách mají přednost. */
export function Write({ close, group, go }: { close: () => void; group?: string; go: Go }) {
  const s = useStore(), box = useRef<HTMLInputElement>(null), [v, setV] = useState(''), [day, setDay] = useState<string | null>(null), [at, setAt] = useState(''), [g, setG] = useState(group ?? ''), [pr, setPr] = useState<1 | 2 | 3 | null>(null), today = iso(new Date()), tomorrow = addDays(today, 1);
  useEffect(() => { const i = setTimeout(() => { box.current?.focus(); if (ANDROID) native.keyboard().catch(() => {}); }, 250); return () => clearTimeout(i); }, []);
  const save = (again: boolean) => {
    const text = v.trim(); if (!text) return box.current?.focus(); const groups = taskGroups(s).map((x) => x.name), got = parse(text, { now: new Date(), groups, tasks: [] }), base: Action = got.length === 1 && got[0].type === 'add' ? got[0] : { type: 'add', title: text };
    if (!again && !day && !at && !pr && (got.length !== 1 || got[0].type !== 'add' || text.split(/\s+/).length > 5)) { close(); void typed(text, g || null, go); return; } // delší věta, víc úkolů nebo příkaz: stejné porozumění jako u diktování
    commitAdds([{ ...base, ...(day ? { date: day } : at && !base.date ? { date: today } : {}), ...(at ? { time: at } : {}), ...(pr ? { priority: pr } : {}), ...(g ? { group: groupName(g) } : {}) }]);
    if (again) { setV(''); box.current?.focus(); } else close();
  };
  return <Sheet title="Nový úkol" close={close}><form className="stack" onSubmit={(e) => { e.preventDefault(); save(false); }}>
    <input ref={box} className="in" style={{ minHeight: 56, fontSize: 19 }} value={v} onChange={(e) => setV(e.target.value)} placeholder="Co je potřeba udělat?" aria-label="Název nového úkolu" enterKeyHint="done" maxLength={500} />
    <div className="chips"><button type="button" className="chip" aria-pressed={day === today} onClick={() => setDay(day === today ? null : today)}>Dnes</button><button type="button" className="chip" aria-pressed={day === tomorrow} onClick={() => setDay(day === tomorrow ? null : tomorrow)}>Zítra</button></div>
    <div className="row wrap"><label className="small mut grow">Den<br /><input className="in" type="date" value={day ?? ''} onChange={(e) => setDay(e.target.value || null)} /></label><label className="small mut grow">Čas<br /><input className="in" type="time" value={at} onChange={(e) => setAt(e.target.value)} /></label></div>
    <label className="small mut">Skupina<br /><select className="in" value={g} onChange={(e) => setG(e.target.value)}><option value="">Nezařazené</option>{taskGroups(s).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
    <div className="prio" role="group" aria-label="Priorita">{([1, 2, 3] as const).map((p) => <button type="button" key={p} className={`p${p}`} aria-pressed={(pr ?? s.settings.priority) === p} onClick={() => setPr(p)}>{PRIO[p]}</button>)}</div>
    <button className="btn go">Uložit úkol</button><button type="button" className="link" onClick={() => save(true)}>Uložit a psát další</button>
  </form></Sheet>;
}
function Version() {
  const u = useUpdate(), news = useNews(), ready = u.state === 'ready', [show, setShow] = useState(false), [asked, setAsked] = useState(false); if (!ANDROID && !DESKTOP) return null;
  return <section className="card"><h2 className="h3">Verze {version()}</h2><p className="mut small" style={{ margin: '6px 0' }} role="status">{u.state === 'ready' || (ANDROID && u.state === 'installing') ? updateText(u) : u.state === 'loading' ? `Stahuji verzi ${u.version}: ${u.percent ?? 0} %` : u.state === 'installing' ? `Instaluji${u.percent ? ` ${u.percent} %` : ''}.` : u.state === 'error' ? u.error : asked ? 'Máte nejnovější verzi.' : 'Nové verze hlídá aplikace sama.'}</p>{ready ? news.length > 0 && <><b>Co je nového</b><NewsList items={news} /></> : <button className="link" aria-expanded={show} onClick={() => setShow(!show)}>Co je v téhle verzi</button>}{!ready && show && <NewsList items={current} />}{u.state === 'ready' ? <button className="btn" onClick={installUpdate}>Aktualizovat</button> : (u.state === 'none' || u.state === 'error') && <button className="link" onClick={async () => { setAsked(false); await checkUpdate(true); setAsked(true); }}>Zkontrolovat aktualizace</button>}</section>;
}
/** Zkratka na otevření okna. Změní se tak, že ji člověk zmáčkne. */
function OpenKey() {
  const [name, setName] = useState(''), [wait, setWait] = useState(false), [error, setError] = useState('');
  useEffect(() => { window.ukolix!.openKey().then((r) => setName(r.name)); }, []);
  useEffect(() => {
    if (!wait) return; let done = false; window.ukolix!.openKey('');
    const end = (key: string) => { if (done) return; done = true; setWait(false); window.ukolix!.openKey(key).then((r) => { setName(r.name); setError(r.error ?? ''); if (!r.error && key !== 'zpet') say(`Úkolix teď otevřete přes ${r.name}.`); }); };
    const press = (e: KeyboardEvent) => { e.preventDefault(); e.stopPropagation(); if (e.key === 'Escape') return end('zpet'); const k = e.code === 'Space' ? 'Space' : /^F\d+$/.test(e.code) ? e.code : e.code.startsWith('Digit') ? e.code.slice(5) : /^[a-z]$/i.test(e.key) ? e.key.toUpperCase() : /^Key[A-Z]$/.test(e.code) ? e.code.slice(3) : ''; if (k) end([e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift', k].filter(Boolean).join('+')); };
    const off = () => end('zpet'); addEventListener('keydown', press, true); addEventListener('blur', off); return () => { removeEventListener('keydown', press, true); removeEventListener('blur', off); off(); };
  }, [wait]);
  return <><div className="line"><span className="mut">Otevřít nebo schovat Úkolix</span><span className="row"><b>{wait ? 'Zmáčkněte novou zkratku' : name || 'žádná'}</b><button className="link" onClick={() => { setError(''); setWait(!wait); }}>{wait ? 'Zrušit' : 'Změnit'}</button></span></div>{error && <p className="small" role="alert">{error}</p>}</>;
}
/** Pravidelné projití úkolů bez termínu: jak často, který den a v kolik. */
function Loose({ go }: { go: Go }) {
  const s = useStore(), v = s.settings.loose === undefined ? LOOSE : s.settings.loose, set = (p: Partial<NonNullable<typeof v>>) => saveSettings({ loose: { ...LOOSE, ...v, ...p } }), n = loose().length;
  return <section className="card"><h2 className="h3">Úkoly bez termínu</h2><p className="mut small" style={{ margin: '6px 0' }}>Aplikace je připomene a projde je s vámi. Dáte jim den, necháte je být, nebo je smažete.</p>
    <div className="line"><span className="mut">Připomínat</span><Switch label="Připomínat úkoly bez termínu" on={!!v} set={(on) => saveSettings({ loose: on ? LOOSE : null })} /></div>
    {v && <><label className="line"><span className="mut">Jak často</span><select value={v.freq} onChange={(e) => { const freq = e.target.value as typeof v.freq; set({ freq, day: freq === 'monthly' ? 1 : 6 }); }}><option value="daily">každý den</option><option value="weekly">každý týden</option><option value="monthly">každý měsíc</option></select></label>
      {v.freq !== 'daily' && <label className="line"><span className="mut">Který den</span><select value={v.day} onChange={(e) => set({ day: +e.target.value })}>{v.freq === 'weekly' ? DAYS.map((d, i) => <option key={d} value={i}>{d}</option>) : Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}.{i > 27 ? ' (nebo poslední den)' : ''}</option>)}</select></label>}
      <label className="line"><span className="mut">V kolik</span><input className="in" style={{ width: 'auto', minHeight: 44 }} type="time" value={v.time} onChange={(e) => e.target.value && set({ time: e.target.value })} /></label></>}
    <button className="link" disabled={!n} onClick={() => go('bezterminu')}>{n ? `Projít teď (${n})` : 'Teď žádné nemáte'}</button></section>;
}
function Words() {
  const s = useStore(), [t, setT] = useState((s.settings.words ?? []).join(', '));
  return <section className="card"><h2 className="h3">Moje slova</h2><p className="mut small" style={{ margin: '6px 0 10px' }}>Jména a výrazy, které diktování plete. Oddělujte je čárkou. Když opravíte název úkolu, nová slova se sem přidají sama.</p><textarea className="in" rows={2} aria-label="Moje slova" placeholder="Třeba Kolaudace, Havlíček" value={t} onChange={(e) => setT(e.target.value)} onBlur={() => saveSettings({ words: [...new Set(t.split(/[,\n]/).map((w) => w.trim().slice(0, 40)).filter(Boolean))].slice(-80) })} />
    {(s.settings.fixes?.length ?? 0) > 0 && <><p className="mut small" style={{ margin: '12px 0 0' }}>Aplikace si pamatuje i to, jak jste opravili nové úkoly před uložením ({s.settings.fixes!.length}), a příště se podle toho řídí.</p><button className="link" onClick={() => { saveSettings({ fixes: [] }); say('Naučené opravy jsou smazané.'); }}>Zapomenout naučené opravy</button></>}</section>;
}
/** Záloha do zařízení, na Google Disk a vrácení ze souboru. */
function Backup() {
  const s = useStore(), g = s.settings.gcal, [msg, setMsg] = useState(''), [busy, setBusy] = useState(false), [found, setFound] = useState<Found | null>(null), [wait, setWait] = useState(false), [can, setCan] = useState(false), was = last();
  const run = async (f: () => Promise<string>) => { setBusy(true); setMsg(''); try { setMsg(await f()); } catch (e) { setMsg((e as Error).message); } setBusy(false); };
  useEffect(() => { googleState().then((l) => setCan(l.moznost)).catch(() => {}); }, []);
  useEffect(() => { if (!wait) return; const look = () => { googleState().then((l) => { if (l.disk) { setWait(false); run(async () => { await saveDisk(); return 'Google Disk je připojený a první záloha je uložená.'; }); } }).catch(() => {}); }, i = setInterval(look, 3000), stop = setTimeout(() => setWait(false), 5 * 60_000); return () => { clearInterval(i); clearTimeout(stop); }; }, [wait]);
  const link = () => run(async () => { const w = DESKTOP || ANDROID ? null : window.open('', '_blank'); const { url } = await calendarServer({ typ: 'google', disk: true }); if (w) w.location.href = url; else window.open(url, '_blank'); setWait(true); return 'Přihlaste se v prohlížeči a nechte zaškrtnuté všechny položky. Pak se sem vraťte.'; });
  const day = (x: string) => whenLabel({ due_date: iso(new Date(x)), due_time: null }, iso(new Date()));
  return <section className="card stack" style={{ gap: 10 }}><h2 className="h3">Záloha</h2><p className="mut small">{DESKTOP || ANDROID ? 'Jednou týdně se všechny úkoly samy uloží do souboru v tomhle zařízení.' : 'Všechny úkoly si můžete uložit do souboru.'}{was ? ` Poslední záloha: ${day(was.at)}, ${was.where}.` : ''}</p>
    <button className="btn" disabled={busy} onClick={() => run(async () => { const w = await saveFile(); if (g?.disk) await saveDisk(); return `Uloženo: ${w}${g?.disk ? ' a Google Disk' : ''}.`; })}>Zálohovat teď</button>
    <label className="btn alt file">Obnovit ze zálohy<input type="file" accept={ANDROID ? undefined : 'application/json,.json'} aria-label="Obnovit ze zálohy" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) run(async () => { const x = compare(await f.text()); setFound(x.tasks.length ? x : null); return x.tasks.length ? '' : `V záloze z ${new Date(x.kdy).toLocaleDateString('cs-CZ')} není nic, co by vám teď chybělo.`; }); }} /></label>
    {found && <div className="stack" style={{ gap: 8 }}><p className="small">V záloze z {new Date(found.kdy).toLocaleDateString('cs-CZ')} jsou položky, které teď nemáte: {found.tasks.length}. Třeba {found.tasks.slice(0, 3).map((t) => t.title).join(', ')}. Ostatní úkoly se nezmění.</p><div className="two"><button className="btn go" onClick={() => { restore(found); setMsg(`Vráceno: ${found.tasks.length}.`); setFound(null); }}>Vrátit je</button><button className="btn alt" onClick={() => setFound(null)}>Nechat být</button></div></div>}
    {g?.disk ? <p className="small" style={{ fontWeight: 600 }}>Zálohuje se i na Google Disk, do složky Úkolix zálohy.{s.settings.diskAt ? ` Naposledy ${day(s.settings.diskAt)}.` : ''}</p> : can && <button className="link" disabled={busy} onClick={link}>{wait ? 'Čekám na přihlášení, otevřít znovu' : 'Ukládat i na Google Disk'}</button>}
    {msg && <p className="small" role="status">{msg}</p>}</section>;
}
function Password() {
  const [on, setOn] = useState(false), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  return <>{on && <form className="stack" style={{ gap: 8, margin: '6px 0' }} onSubmit={async (e) => { e.preventDefault(); const p = String(new FormData(e.currentTarget).get('heslo')); setBusy(true); const x = await newPassword(p); setBusy(false); setMsg(x || 'Nové heslo platí.'); if (!x) setOn(false); }}><input className="in" name="heslo" type="password" minLength={8} autoComplete="new-password" required placeholder="Nové heslo, aspoň 8 znaků" aria-label="Nové heslo" /><button className="btn" disabled={busy}>Uložit nové heslo</button></form>}{msg && <p className="small" role="status">{msg}</p>}<button className="link" onClick={() => { setOn(!on); setMsg(''); }}>{on ? 'Neměnit' : 'Změnit heslo'}</button> </>;
}
/** Dlaždice v rychlém panelu Androidu. */
function Tile() {
  const [msg, setMsg] = useState('');
  return <section className="card stack" style={{ gap: 10 }}><h2 className="h3">Dlaždice v rychlém panelu</h2><p className="mut small">Stáhnete horní lištu, ťuknete na Úkolix a hned diktujete, i z jiné aplikace. Ze zamčeného telefonu se nejdřív odemknete.</p><button className="btn" onClick={() => native.addTile().then(({ result }) => setMsg(result === 'pridana' ? 'Dlaždice je v panelu.' : result === 'je' ? 'Dlaždici už v panelu máte.' : result === 'ne' ? '' : 'Stáhněte lištu dvakrát dolů, ťukněte na tužku nebo Upravit a dlaždici Úkolix přetáhněte nahoru.')).catch(() => setMsg('Stáhněte lištu dvakrát dolů, ťukněte na tužku nebo Upravit a dlaždici Úkolix přetáhněte nahoru.'))}>Přidat dlaždici</button>{msg && <p className="small" role="status">{msg}</p>}</section>;
}
export function Settings({ close, go }: { close: () => void; go: Go }) {
  const s = useStore(), v = s.settings;
  const Hour = ({ k, label }: { k: 'morning' | 'evening'; label: string }) => <div className="line"><span className="mut">{label}</span><span className="row">{v[k] && <input className="in" style={{ width: 'auto', minHeight: 44 }} type="time" aria-label={`${label}, čas`} value={v[k]!} onChange={(e) => e.target.value && saveSettings({ [k]: e.target.value })} />}<Switch label={label} on={!!v[k]} set={(on) => saveSettings({ [k]: on ? (k === 'morning' ? '07:30' : '20:00') : null })} /></span></div>;
  return <Sheet title="Nastavení" close={close} label="Hotovo">
    <section className="card stack" style={{ gap: 12 }}><h2 className="h3">Vzhled</h2><Seg label="Vzhled" v={v.theme} set={(theme) => saveSettings({ theme })} opts={[['light', 'Světlý'], ['dark', 'Tmavý'], ['auto', DESKTOP ? 'Podle Windows' : 'Podle telefonu']]} /></section>
    <section className="card"><h2 className="h3">Nové úkoly</h2><label className="line"><span className="mut">Upozornění</span><select value={String(v.remind)} onChange={(e) => saveSettings({ remind: num(e.target.value) })}>{opt(REMIND, v.remind)}</select></label><label className="line"><span className="mut">Když nezareaguji, znovu</span><select value={String(v.again === undefined ? AGAIN : v.again)} onChange={(e) => saveSettings({ again: num(e.target.value) })}>{([[30, 'za 30 minut'], [60, 'za hodinu'], [120, 'za 2 hodiny'], [180, 'za 3 hodiny'], [null, 'nepřipomínat']] as const).map(([m, l]) => <option key={String(m)} value={String(m)}>{l}</option>)}</select></label><label className="line"><span className="mut">Priorita</span><select value={v.priority} onChange={(e) => saveSettings({ priority: +e.target.value as 1 })}>{[1, 2, 3].map((p) => <option key={p} value={p}>{PRIO[p].toLowerCase()}</option>)}</select></label><div className="line"><span className="mut">Hlídat odkládané úkoly</span><Switch label="Hlídat odkládané úkoly" on={v.stuck !== false} set={(stuck) => saveSettings({ stuck })} /></div></section>
    <section className="card"><h2 className="h3">Ráno a večer</h2><Hour k="morning" label="Ranní shrnutí" /><Hour k="evening" label="Večerní úklid" /><div className="line"><span className="mut">Po ťuknutí číst nahlas</span><Switch label="Po ťuknutí číst nahlas" on={v.readAloud} set={(readAloud) => saveSettings({ readAloud })} /></div></section>
    <Loose go={go} />
    <Words />
    <Calendar />
    <Assistants />
    {ANDROID && <Tile />}
    <Backup />
    {DESKTOP && <section className="card"><h2 className="h3">Klávesové zkratky</h2><p className="mut small" style={{ marginTop: 6 }}>Fungují kdekoli ve Windows.</p><div className="line"><span className="mut">Diktovat úkol</span><b>{window.ukolix!.shortcut}</b></div><OpenKey /><SpeechPack /></section>}
    <Version />
    <button className="btn alt" onClick={() => go('skupiny')}>Skupiny, pořadí a sdílení</button>
    <section className="card">{db ? <><h2 className="h3">Účet</h2><p className="mut small" style={{ margin: '6px 0' }}>{s.user?.email}. {Object.keys(s.dirty).length ? 'Některé změny čekají na odeslání.' : s.online ? 'Vše je uložené a synchronizované.' : 'Teď bez připojení.'}</p><Password /><button className="link" onClick={signOut}>Odhlásit se</button></> : <><h2 className="h3">Zkušební verze</h2><p className="mut small" style={{ marginTop: 6 }}>Úkoly zůstávají jen v tomhle zařízení. Propojení se zapne po založení úložiště.</p></>}</section>
  </Sheet>;
}

export function History({ go, find }: { go: Go; find?: boolean }) {
  const s = useStore(), [q, setQ] = useState(''), week = doneThisWeek(), max = Math.max(1, ...week), total = week.reduce((a, b) => a + b, 0), now = weekday(iso(new Date()));
  const list = useMemo(() => { const w = norm(q).split(/\s+/).filter(Boolean); return alive(s).filter((t) => (w.length || find ? true : !!t.done_at) && w.every((x) => norm([t.title, t.note, groupName(t.group_id, s), ...t.checklist.map((c) => c.t)].join(' ')).includes(x))).sort((a, b) => +!!a.done_at - +!!b.done_at || (b.done_at ?? '').localeCompare(a.done_at ?? '') || (a.due_date ?? '9').localeCompare(b.due_date ?? '9')).slice(0, 200); }, [s, q, find]);
  return <div className="stack" style={{ maxWidth: 820, width: '100%' }}>
    {!find && <section className="card"><h2 className="h3" style={{ fontSize: 19 }}>Tento týden {total} {total === 1 ? 'hotový' : total > 1 && total < 5 ? 'hotové' : 'hotových'}</h2><div className="bars" role="img" aria-label={week.map((n, i) => `${DAYS[i]} ${n}`).join(', ')}>{week.map((n, i) => <div key={i} className={i === now ? 'now' : ''}><b>{n}</b><i style={{ height: 4 + (n / max) * 60 }} />{SHORT[i]}</div>)}</div></section>}
    <input className="in" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Hledat, třeba instalatér" aria-label="Hledat ve všech úkolech" autoFocus={find} />
    {list.length ? <div className="day"><div className="box" >{list.map((t) => <div key={t.id} className={`tr ${t.done_at ? 'done' : ''}`}><Tick t={t} /><button className="open" onClick={() => go('ukol/' + t.id)}>{t.title}</button><span className="small mut">{groupName(t.group_id, s)}, {t.done_at ? `hotovo ${whenLabel({ due_date: iso(new Date(t.done_at)), due_time: null }, iso(new Date()))}${t.done_by && t.done_by !== s.user?.id ? `, ${s.names[t.done_by] || 'druhý člověk'}` : ''}` : whenLabel(t, iso(new Date()))}</span></div>)}</div></div> : <p className="empty">{q ? 'Nic takového tu není. Zkuste jiné slovo.' : 'Zatím tu nic není. Hotové úkoly se ukládají sem.'}</p>}
  </div>;
}
export { change, get };
