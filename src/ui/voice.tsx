import { useCallback, useEffect, useRef, useState } from 'react';
import { hush, listen, speak, warmUp, type Ear } from '../core/device';
import { norm, parse, type Ctx } from '../core/parse';
import { isList, items, toBuy, answerDelete, change, commitAdds, currentNote, get, groupName, taskGroups, learnFix, loose, numbered, perform, preview, say, sorted, undo, unfinished, useStore, briefing } from '../core/store';
import { shopping, splitItems } from '../core/shop';
import { ask, context, readPhoto, toText, wake } from '../core/sync';
import { imageFrom, shrink } from '../core/photo';
import { addDays, dateLabel, iso, plural, remindLabel, repeatLabel, tasksWord, time, whenLabel } from '../core/dates';
import { PRIO, type Action, type Task } from '../core/types';
import { AddEdit } from './edit';
import { Hint } from './hint';
import { GroupTag, Icon, Seg, Sheet, type Go } from './bits';

const HEAD = /^(chci |potrebuju |potrebuji |pojd |tak )?(si )?vysyp\w* (si )?(mi )?hlavu\b/;
export async function understand(text: string, extra: { pending?: Action[]; current?: number } = {}, list = numbered(), given?: Action[] | null, shop?: string): Promise<Action[]> {
  if (!extra.pending?.length && extra.current === undefined) { const a = shopping(text, shop ? items(shop).filter((t) => !t.done_at) : toBuy(), !!shop); if (a) return a; }
  const ctx: Ctx = { now: new Date(), groups: taskGroups().map((g) => g.name), tasks: list.map((t, i) => ({ n: i + 1, title: t.title, group: groupName(t.group_id) })), ...extra };
  const own = parse(text, ctx); if (own.length === 1 && ['yes', 'no', 'undo', 'brief', 'evening', 'keep'].includes(own[0].type)) return own; // krátké odpovědi nestojí za dotaz
  const smart = given ?? (await ask({ text, context: context({ ...extra, v_nakupu: !!shop }, list) }))?.actions;
  const got = smart?.length ? smart : own;
  return shop ? got.flatMap((a) => (a.type === 'add' && !a.date && !a.time && a.title ? { type: 'buy' as const, checklist: a.checklist?.length ? a.checklist : splitItems(a.title) } : a)) : got; // v otevřeném nákupu je věc bez termínu položka
}
/** Text sdílený z jiné aplikace (SMS, e-mail). Smí z něj vzniknout jen nový úkol, nikdy změna nebo smazání. */
export async function fromShared(text: string): Promise<Action[]> {
  const full = text.trim().slice(0, 1900), smart = (await ask({ text: full, context: { ...context({}, []), sdileno: true } }))?.actions?.filter((a) => a.type === 'add' && a.title).slice(0, 3);
  if (smart?.length) return smart.map((a) => ({ ...a, note: a.note && !full.includes(a.note) ? `${a.note}\n\n${full}` : full }));
  const line = full.split('\n').map((l) => l.trim()).find((l) => l && !/^https?:/.test(l)) ?? full, title = line.length > 80 ? line.slice(0, 80).replace(/\s+\S*$/, '') + '…' : line;
  return [{ type: 'add', title, note: full === title ? undefined : full }];
}
/** Věta napsaná do políčka: nové úkoly se uloží rovnou. */
export async function typed(text: string, group: string | null, go: Go) {
  const list = numbered(); let acts = parse(text, { now: new Date(), groups: taskGroups().map((g) => g.name), tasks: list.map((t, i) => ({ n: i + 1, title: t.title, group: groupName(t.group_id) })) });
  if (currentNote()?.ask && ['yes', 'no'].includes(acts[0]?.type)) return answerDelete(acts[0].type === 'yes');
  if (acts[0]?.type === 'no' && currentNote()?.undo) return void undo();
  if (HEAD.test(norm(text))) return go('hlava');
  if (shopping(text, toBuy(), false) || !(acts.length === 1 && acts[0].type === 'add' && acts[0].title === text.trim()[0]?.toUpperCase() + text.trim().slice(1) && text.trim().split(/\s+/).length < 4)) acts = await understand(text, {}, list);
  const r = perform(acts, { list });
  if (r.kind === 'adds') commitAdds(r.adds, group); else if (r.kind === 'undo') { if (!undo()) say('Není co vracet.'); } else if (r.kind === 'brief') go('rano'); else if (r.kind === 'evening') go('vecer'); else if (r.kind === 'yes' || r.kind === 'no') say('Teď není co potvrzovat.');
}
/** Krátká odpověď (ulož, ano, zruš…), kterou aplikace vyřídí bez serveru? */
const short = (text: string, extra: { pending?: Action[]; current?: number } = {}) => { const a = parse(text, { now: new Date(), groups: [], tasks: [], ...extra }); return a.length === 1 && ['yes', 'no', 'undo', 'brief', 'evening', 'keep'].includes(a[0].type); };
const Wave = ({ level }: { level: number }) => <div className="wave" aria-hidden>{Array.from({ length: 28 }, (_, i) => <i key={i} style={{ height: 6 + Math.max(0, level * 42 * (0.35 + 0.65 * Math.abs(Math.sin(i * 1.7 + level * 9)))) }} />)}</div>;

type Phase = 'listen' | 'think' | 'wait' | 'end';
export function Dictate({ close, go, group = null, quick, shared, photo, again: other }: { shared?: string; photo?: Blob; again?: () => void; close: () => void; go: Go; group?: string | null; quick?: boolean }) {
  const [phase, setPhase] = useState<Phase>(photo ? 'think' : 'listen'), [pic, setPic] = useState(''), [failed, setFailed] = useState(false), [text, setText] = useState(''), [level, setLevel] = useState(0), [adds, setAdds] = useState<Action[]>([]), [info, setInfo] = useState(''), [deleting, setDeleting] = useState(false), [edit, setEdit] = useState(''), [at, setAt] = useState(-1);
  const ear = useRef<Ear | null>(null), alive = useRef(true), pend = useRef<Action[]>([]), last = useRef(''), turn = useRef(0), s = useStore(), shop = group && isList(group) ? group : undefined;
  const origin = useRef<{ said: string; made: Action } | null>(null), touched = useRef(false);
  const setPending = (a: Action[]) => { pend.current = a; setAdds(a); };
  const finishUp = useCallback((ms = 900) => { setPhase('end'); setTimeout(() => alive.current && close(), ms); }, [close]);
  const save = useCallback(() => { ear.current?.cancel(); if (touched.current && origin.current && pend.current.length === 1) learnFix(origin.current.said, origin.current.made, pend.current[0]); const made = commitAdds(pend.current, group); setPending([]); setInfo(made.length === 1 ? 'Uloženo.' : `Uloženo: ${tasksWord(made.length)}.`); finishUp(); }, [group, finishUp]);

  const take = useCallback(async (said: string, given?: Action[] | null): Promise<void> => {
    if (!pend.current.length && HEAD.test(norm(said))) return go('hlava');
    setPhase('think'); setText(said); setInfo(''); const list = numbered(), full = last.current ? `${last.current}, ${said}` : said;
    const acts = await understand(full, pend.current.length ? { pending: pend.current } : {}, list, last.current ? undefined : given, shop); if (!alive.current) return;
    const kind = acts[0]?.type, open = currentNote();
    if (open?.ask && (kind === 'yes' || kind === 'no')) { answerDelete(kind === 'yes'); setDeleting(false); setInfo(kind === 'yes' ? 'Smazáno.' : 'Úkol zůstává.'); return finishUp(); }
    if (pend.current.length && kind === 'yes') return save();
    if (pend.current.length && kind === 'no') { setPending([]); setInfo('Neuloženo.'); return finishUp(); }
    if (!pend.current.length && kind === 'yes') return finishUp(0);
    if (!pend.current.length && (kind === 'no' || kind === 'undo')) { setInfo(undo() ? 'Vráceno zpátky.' : 'Není co vracet.'); return finishUp(); }
    if (pend.current.length && kind === 'unknown') { setInfo('Nerozuměl jsem. Řekněte „ulož“, nebo co opravit.'); return hear(true); }
    const r = perform(acts, { list, shop }); last.current = '';
    if (r.kind === 'brief') return go('rano-cti'); if (r.kind === 'evening') return go('vecer');
    if (r.kind === 'adds') { origin.current = !pend.current.length && r.adds.length === 1 ? { said: full, made: r.adds[0] } : origin.current && pend.current.length ? { ...origin.current, made: r.adds[0] } : null; touched.current = false; setPending(r.adds); setAt(-1); setInfo(r.text); return hear(true); }
    setInfo(r.text);
    if (r.kind === 'ask') { setDeleting(true); await speak(r.text); return hear(true); }
    if (r.kind === 'message') { if (acts.some((a) => a.type === 'ask')) last.current = full; await speak(r.text); return hear(true); }
    return hear(true, true);
  }, [go, save, finishUp]);

  const hear = useCallback(async (again = false, thenClose = false): Promise<void> => {
    if (!alive.current) return; const me = ++turn.current; setPhase('listen'); setLevel(0); if (!again) { setText(''); setInfo(''); }
    const e = listen({ text: (t) => me === turn.current && setText(t), level: (n) => me === turn.current && setLevel(n) }); ear.current = e;
    const h = await e.result; if (!alive.current || me !== turn.current) return;
    if (h.audio) {
      setPhase('think'); const list = numbered(), r = await toText(h, context({ ...(pend.current.length ? { pending: pend.current } : {}), v_nakupu: !!shop }, list), (t) => { if (alive.current && me === turn.current) setText(t); return short(t); }); if (!alive.current || me !== turn.current) return;
      if (r.text) return take(r.text, r.actions); if (again && thenClose) return finishUp(400);
      setInfo(r.error ?? 'Nic jsem neslyšel.'); return setPhase('wait');
    }
    if (h.text) return take(h.text);
    if (again) { if (thenClose) return finishUp(300); return setPhase('wait'); }
    setInfo(/match|speech|neslyšel/i.test(h.error ?? '') || !h.error ? 'Nic jsem neslyšel.' : h.error!); setPhase('wait');
  }, [take, finishUp]);

  useEffect(() => window.ukolix?.onProgress((n) => setInfo(n < 1 ? `Poprvé stahuji češtinu do počítače: ${Math.round(n * 100)} %. Pak už to půjde hned.` : '')), []);
  const read = async () => { setFailed(false); setInfo(''); setPhase('think'); try { const u = await shrink(photo!); if (!alive.current) return; setPic(u); const a = await readPhoto(u); if (!alive.current) return; if (a.length) setPending(a); else { setFailed(true); setInfo('Na fotce jsem nenašel nic, z čeho by šel udělat úkol.'); } } catch (e) { if (!alive.current) return; setFailed(true); setInfo((e as Error).message); } setPhase('wait'); };
  useEffect(() => { alive.current = true; hush(); say(''); if (photo) read(); else if (shared) { setText(shared.length > 160 ? shared.slice(0, 160) + '…' : shared); setPhase('think'); fromShared(shared).then((a) => { if (!alive.current) return; setPending(a); setPhase('wait'); }); } else { warmUp(); wake(); hear(); } return () => { alive.current = false; ear.current?.cancel(); hush(); }; }, []);
  const today = iso(new Date()), rows = adds.map((a) => preview(a, group)), one = rows.length === 1 ? rows[0] : null;
  /** Ruční úprava: mikrofon se vypne, aby do ní nemluvil. */
  const handEdit = () => { if (phase !== 'listen') return; turn.current++; ear.current?.cancel(); setLevel(0); setPhase('wait'); };
  const fix = (i: number, p: Partial<Action>) => { touched.current = true; setPending(pend.current.map((x, j) => (j === i ? { ...x, ...p } : x))); };
  const body = <>
    <div className="hear stack" aria-live="polite">
      <div className="row sp"><h2 className="h3" style={{ fontSize: 18 }}>{phase === 'listen' ? 'Poslouchám' : phase === 'think' ? (photo && !text ? 'Čtu fotku' : 'Přemýšlím') : photo && !text && phase === 'wait' ? (failed ? 'Nepovedlo se' : 'Přečteno') : phase === 'end' ? 'Hotovo' : 'Mikrofon je vypnutý'}</h2><button className="link" onClick={close}>{adds.length ? 'Zrušit' : 'Zavřít'}</button></div>
      {pic && <img className="pic" src={pic} alt="Vaše fotka" />}
      <p className={`say ${adds.length && phase !== 'think' ? 'low' : ''}`}>{text ? `„${text}“` : phase === 'listen' ? (shop ? 'Řekněte, co koupit, nebo co odškrtnout.' : 'Řekněte, co mám zapsat.') : ''}</p>{(!photo || phase === 'listen') && <Wave level={phase === 'listen' ? level : 0} />}
      {phase === 'listen' ? <button className="btn s inv" onClick={() => ear.current?.stop()}>Domluvil jsem</button> : phase === 'wait' && failed ? <div className="two"><button className="btn s inv" onClick={read}>Zkusit znovu</button><button className="btn s inv" onClick={other}>Jiná fotka</button></div> : phase === 'wait' ? <button className="btn s inv" onClick={() => hear(adds.length > 0 || deleting)}><Icon n="mic" s={20} />{photo ? 'Opravit hlasem' : 'Mluvit znovu'}</button> : null}
    </div>
    {info && <p className="h3" role="status">{info}</p>}
    {rows.length > 0 && phase !== 'end' && <div><p className="mut small">{photo ? 'Zkontrolujte hlavně datum, částku a číslo účtu. Co nesedí, ťuknutím změňte.' : rows.length === 1 ? 'Rozuměl jsem. Co nesedí, ťuknutím změňte.' : `Rozuměl jsem: ${plural(rows.length, 'nový úkol', 'nové úkoly', 'nových úkolů')}. Ťuknutím úkol upravíte.`}</p>
      <fieldset disabled={phase === 'think'} onFocusCapture={handEdit} onChangeCapture={handEdit} onPointerDownCapture={handEdit}>{one ? <AddEdit t={one} a={adds[0]} set={(p) => fix(0, p)} /> : rows.map((t, i) => at === i ? <div className="card" key={i} style={{ margin: '8px 0' }}><AddEdit t={t} a={adds[i]} set={(p) => fix(i, p)} /><div className="row sp"><button className="link red" onClick={() => { setPending(adds.filter((_, j) => j !== i)); setAt(-1); }}>Tenhle neukládat</button><button className="link" onClick={() => setAt(-1)}>Hotovo</button></div></div>
        : <button className="line" key={i} onClick={() => setAt(i)}><span style={{ textAlign: 'left', minWidth: 0 }}><b style={{ textAlign: 'left' }}>{t.title}</b>{t.note && <span className="mut small" style={{ display: 'block', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{t.note}</span>}</span><span style={{ textAlign: 'right', flex: 'none', maxWidth: '45%' }}><GroupTag id={t.group_id} /><span className="mut small" style={{ display: 'block' }}>{whenLabel(t, today)}</span></span></button>)}</fieldset></div>}
    {adds.length > 0 && phase !== 'end' && <><button className="btn go" onClick={save}>{adds.length === 1 ? 'Uložit úkol' : `Uložit ${tasksWord(adds.length)}`}</button><p className="mut small" style={{ textAlign: 'center' }}>Stačí říct „ulož“. Opravíte to taky hlasem, třeba „ne, až v pátek“.</p></>}
    {!shared && !photo && !shop && !deleting && (phase === 'listen' || phase === 'wait') && adds.length < 2 && <Hint text={text} a={adds[0]} />}
    {deleting && phase !== 'end' && <div className="two"><button className="btn" onClick={() => { ear.current?.cancel(); answerDelete(true); finishUp(0); }}>Ano, smazat</button><button className="btn alt" onClick={() => { ear.current?.cancel(); answerDelete(false); finishUp(0); }}>Ne</button></div>}
    {!adds.length && !deleting && !photo && phase === 'wait' && <form onSubmit={(e) => { e.preventDefault(); if (edit.trim()) { const v = edit; setEdit(''); take(v); } }}><input className="in" value={edit} onChange={(e) => setEdit(e.target.value)} placeholder="Nebo to napište a dejte Enter" aria-label="Napsat úkol nebo příkaz" /></form>}
  </>;
  const openAll = quick && !adds.length && !deleting && phase !== 'end' ? () => { ear.current?.cancel(); window.ukolix!.openMain(); close(); } : null;
  useEffect(() => { if (!openAll) return; const k = (e: KeyboardEvent) => { if (e.key === 'Enter' && !(e.target as Element).closest?.('input, textarea, button, select')) { e.preventDefault(); openAll(); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  void s; return quick ? <main className="sheet voice">{body}{openAll && <button className="btn out" onClick={openAll}>Otevřít Úkolix (Enter)</button>}</main> : <div className="veil mid"><section className="sheet voice" role="dialog" aria-modal="true" aria-label="Diktování">{body}</section></div>;
}

/** Úkol z fotky: vyfotit, vybrat z galerie, na počítači i vložit nebo přetáhnout. */
export function Photo({ close, go, group, first }: { close: () => void; go: Go; group?: string | null; first?: File | null }) {
  const [file, setFile] = useState<File | null>(first ?? null), touch = matchMedia('(pointer: coarse)').matches;
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setFile(f); };
  if (file) return <Dictate key={file.name + file.lastModified} photo={file} again={() => setFile(null)} close={close} go={go} group={group} />;
  return <Sheet title="Úkol z fotky" close={close}><p className="mut">Vyfoťte dopis, fakturu, pozvánku nebo lístek. Úkolix z toho vytáhne, co udělat a dokdy.</p>
    {touch && <label className="btn hot file"><Icon n="photo" />Vyfotit<input type="file" accept="image/*" capture="environment" aria-label="Vyfotit" onChange={pick} /></label>}
    <label className={`btn file ${touch ? 'alt' : 'hot'}`}>{!touch && <Icon n="photo" />}{touch ? 'Vybrat z galerie' : 'Vybrat obrázek'}<input type="file" accept="image/*" aria-label="Vybrat obrázek" onChange={pick} /></label>
    {!touch && <p className="mut small">Obrázek sem můžete i přetáhnout, nebo ho kdekoli v Úkolixu vložit přes Ctrl + V.</p>}
    <p className="mut small">Foťte zblízka a při dobrém světle. Fotka se pošle k přečtení umělé inteligenci, Úkolix ji neukládá.</p></Sheet>;
}
export { imageFrom };

export function Brief({ close, read }: { close: () => void; read?: boolean }) {
  useStore(); const b = briefing(), [on, setOn] = useState(false), today = iso(new Date());
  const say1 = async () => { if (on) { hush(); return setOn(false); } setOn(true); await speak(briefing().spoken); setOn(false); };
  useEffect(() => { if (read) say1(); return hush; }, []);
  const Part = ({ n, list, cls = '' }: { n: string; list: Task[]; cls?: string }) => list.length ? <section className="card" style={{ background: cls === 'td' ? 'var(--td)' : undefined }}><h2 className={`h3 ${cls === 'red' ? 'red' : ''}`} style={{ fontSize: 15 }}>{n}</h2>{list.map((t) => <div className="row sp" key={t.id} style={{ padding: '5px 0', fontSize: 17 }}><b style={{ fontWeight: 600 }}>{t.title}</b><span style={{ flex: 'none' }}>{cls === 'red' ? whenLabel(t, today) : t.due_time ? time(t.due_time) : 'kdykoli'}</span></div>)}</section> : null;
  return <Sheet title={new Date().getHours() < 10 ? 'Dobré ráno' : 'Co mám dnes'} close={close}><p style={{ fontSize: 20, lineHeight: '28px', fontWeight: 600 }}>{b.head}</p><Part n="Nejdřív" list={b.first} cls="td" /><Part n="Potom" list={b.rest} /><Part n="Po termínu" list={b.late} cls="red" /><button className="btn" onClick={say1}><Icon n="sound" />{on ? 'Zastavit čtení' : 'Přečíst nahlas'}</button><p className="mut small">Kdykoli se můžete zeptat hlasem: „Co mám dnes?“</p></Sheet>;
}

export function Evening({ close, read, loose: free }: { close: () => void; read?: boolean; loose?: boolean }) {
  useStore(); const [kept, setKept] = useState<string[]>([]), [voice, setVoice] = useState(false), [heard, setHeard] = useState(''), [hint, setHint] = useState(''), [level, setLevel] = useState(0), [txt, setTxt] = useState('');
  const run = useRef(false), ear = useRef<Ear | null>(null), keptRef = useRef(kept); keptRef.current = kept;
  const todo = () => (free ? loose() : unfinished()).filter((t) => !keptRef.current.includes(t.id)), list = todo(), t = list[0], today = iso(new Date());
  const keep = (id: string) => { keptRef.current = [...keptRef.current, id]; setKept(keptRef.current); };
  const tomorrow = (ts: Task[]) => change(ts.map((x) => ({ ...x, due_date: addDays(today, 1) })), ts.length === 1 ? `Zítra: ${ts[0].title}` : `Na zítra přesunuto ${tasksWord(ts.length)}`);
  async function answer(said: string, given?: Action[] | null): Promise<boolean> {
    const cur = todo()[0]; if (!cur || !said) return false; setHeard(said); setHint('');
    if (currentNote()?.ask) { answerDelete(/^\s*(ano|jo|jasně|smaž|potvrzuj)/i.test(said)); return true; }
    if (/^(všechno|vše|všechny).*zítr/i.test(said)) { tomorrow(todo()); return true; }
    const all = sorted([cur, ...numbered().filter((x) => x.id !== cur.id)]), acts = await understand(said, { current: all.indexOf(cur) + 1 }, all, given), r = perform(acts, { list: all, keep });
    if (r.kind === 'undo' || r.kind === 'no') { undo(); return true; } if (r.kind === 'ask') { setHint(r.text); if (run.current) await speak(r.text); return false; } if (r.kind === 'yes') { perform([{ type: 'done', task: all.indexOf(cur) + 1 }], { list: all }); return true; }
    if (r.kind === 'message') { setHint(r.text); return false; } return true;
  }
  async function talk() {
    if (run.current) { run.current = false; ear.current?.cancel(); hush(); return setVoice(false); }
    run.current = true; setVoice(true); let miss = 0;
    while (run.current) {
      const cur = todo()[0]; if (!cur) { await speak(free ? 'Hotovo, všechno je projité.' : 'Hotovo, dnešek máte uklizený.'); break; }
      if (!miss) await speak(free ? `Úkol ${cur.title} nemá termín. Kdy ho uděláte?` : `Úkol ${cur.title} ještě není hotový. Co s ním?`); if (!run.current) break;
      const e = listen({ text: setHeard, level: setLevel }); ear.current = e; const h = await e.result; setLevel(0); if (!run.current) break;
      let said = h.text, acts: Action[] | null | undefined; if (h.audio) { const all = sorted([cur, ...numbered().filter((x) => x.id !== cur.id)]), r = await toText(h, context({ current: all.indexOf(cur) + 1 }, all), (t) => { setHeard(t); return short(t, { current: 1 }); }); said = r.text; acts = r.actions; if (r.error) setHint(r.error); }
      if (await answer(said, acts)) miss = 0; else if (++miss > 2) { setHint('Neslyším vás, můžete odpovědět tlačítky.'); break; }
    }
    run.current = false; setVoice(false);
  }
  useEffect(() => { say(''); if (read) talk(); return () => { run.current = false; ear.current?.cancel(); hush(); }; }, []);
  return <Sheet title={free ? 'Úkoly bez termínu' : 'Večerní úklid'} close={close}>{t ? <>
    <p className="mut" style={{ fontSize: 17 }}>{list.length === 1 ? 'Zbývá poslední úkol. Co s ním?' : `Zbývá ${tasksWord(list.length)}. Co s tímhle?`}</p>
    <section className="card" style={{ background: 'var(--td)', padding: 20 }}><h2 className="h2">{t.title}</h2><p>{groupName(t.group_id)}, {whenLabel(t, today)}, priorita {PRIO[t.priority].toLowerCase()}</p></section>
    <div className="two"><button className="btn" onClick={() => perform([{ type: 'done', task: 1 }], { list: [t] })}>Je hotový</button><button className="btn" onClick={() => tomorrow([t])}>Na zítra</button>{free ? <button className="btn alt" onClick={() => change([{ ...t, deleted: true }], `Smazáno: ${t.title}`)}>Smazat</button> : <button className="btn alt" onClick={() => change([{ ...t, due_date: null, due_time: null, calendar: false, repeat: null }], `Bez termínu: ${t.title}`)}>Bez termínu</button>}<button className="btn alt" onClick={() => keep(t.id)}>Nechat být</button></div>
    <div className="two"><button className="btn out" onClick={talk}><Icon n="mic" s={20} />{voice ? 'Zastavit' : 'Hlasem'}</button>{free ? <label className="btn out" style={{ position: 'relative' }}>Vybrat den<input type="date" aria-label="Vybrat den" min={today} value="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0 }} onClick={(e) => { try { e.currentTarget.showPicker(); } catch { /* otevře se samo */ } }} onChange={(e) => e.target.value && change([{ ...t, due_date: e.target.value }], `${t.title}: ${dateLabel(e.target.value, today)}`)} /></label> : <button className="btn out" onClick={() => tomorrow(list)}>Vše na zítra</button>}</div>
    {voice && <div className="hear"><p className="h3">{heard ? `„${heard}“` : 'Poslouchám'}</p><Wave level={level} /></div>}{hint && <p className="h3" role="status">{hint}</p>}
    {!voice && <form onSubmit={(e) => { e.preventDefault(); const v = txt; setTxt(''); answer(v); }}><input className="in" value={txt} onChange={(e) => setTxt(e.target.value)} aria-label="Odpověď" placeholder="Nebo napište, třeba „na pátek“" /></form>}
    <p className="mut small">Odpovídat můžete: „hotovo“, „zítra“, „na pátek“, „nech to být“ nebo {free ? '„smaž to“' : '„všechno na zítra“'}.</p></> : <p style={{ fontSize: 22, lineHeight: '30px', fontWeight: 600 }}>{free ? 'Hotovo, všechno je projité.' : 'Hotovo, dnešek máte uklizený.'}</p>}</Sheet>;
}
export { Seg, dateLabel, get };
