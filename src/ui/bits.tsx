import { ANDROID, DESKTOP, native } from '../core/device';
import { hideDone, installUpdate, updateText, useDone, useNews, useUpdate } from '../core/update';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { bucket, dateLabel, iso, addDays, whenLabel, remindLabel } from '../core/dates';
import { answerDelete, change, groupHue, groupName, HUES, say, toggle, undo, useNote } from '../core/store';
import { PRIO, type Task } from '../core/types';
import { phones } from '../core/phone';

const P = { x: 'M6 6l12 12M18 6L6 18', cart: 'M3 4h2.500l2 11h10l2-8H6.500M9 19.500a1 1 0 1 0 .01 0zM16 19.500a1 1 0 1 0 .01 0z', head: 'M12 3v10M7.500 8.500L12 13l4.500-4.500M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4', list: 'M4 7h16M4 12h16M4 17h10', clock: 'M12 3.500a8.500 8.500 0 1 0 .01 0zM12 7.500V12l3 2', phone: 'M6 3h3l2 5-2.500 1.500a12 12 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3', mic: 'M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v3', search: 'M16.5 16.5L21 21M4 10.500a6.500 6.500 0 1 0 13 0a6.500 6.500 0 1 0-13 0', cog: 'M3 7h9M18 7h3M3 17h3M12 17h9M12 7a3 3 0 1 0 6 0a3 3 0 1 0-6 0M6 17a3 3 0 1 0 6 0a3 3 0 1 0-6 0', plus: 'M12 5v14M5 12h14', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6', left: 'M19 12H5M11 6l-6 6 6 6', right: 'M5 12h14M13 6l6 6-6 6', sound: 'M4 10v4h3.500l4.500 4V6L7.500 10zM16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11', moon: 'M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z', check: 'M5 12.500l5 5 9-11', photo: 'M4 8.500a2 2 0 0 1 2-2h2l1.500-2h5l1.500 2h2a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM8.500 12.500a3.500 3.500 0 1 0 7 0a3.500 3.500 0 1 0-7 0' };
export const Icon = ({ n, s = 22 }: { n: keyof typeof P; s?: number }) => <svg className="ic" aria-hidden width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={n === 'check' ? 3.5 : 2} strokeLinecap="round" strokeLinejoin="round"><path d={P[n]} /></svg>;
export type Go = (to: string | null) => void;

/** Pole na delší text: roste s obsahem, ať je vidět celý. */
export function Grow({ min = 0, style, ...p }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { min?: number }) {
  const r = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => { const e = r.current, fit = () => { if (!e) return; e.style.height = 'auto'; e.style.height = Math.max(min, e.scrollHeight + e.offsetHeight - e.clientHeight) + 'px'; }; fit(); addEventListener('resize', fit); return () => removeEventListener('resize', fit); }, [p.value, min]);
  return <textarea ref={r} rows={1} {...p} style={{ ...style, resize: 'none', overflow: 'hidden', flexShrink: 0 }} />;
}
/** Telefon z názvu nebo popisu. V mobilu ťuknutí otevře vytáčení s vyplněným číslem, na počítači se číslo zkopíruje. */
export function Phones({ text }: { text: string }) {
  return <>{phones(text).map((p) => <div className="line" key={p.dial}><span className="mut">Telefon</span>{DESKTOP ? <button className="call" aria-label={`Zkopírovat ${p.show}`} onClick={() => { navigator.clipboard.writeText(p.dial).then(() => say('Číslo je zkopírované.')); }}><Icon n="phone" s={18} />{p.show}</button>
    : <a className="call" href={`tel:${p.dial}`} aria-label={`Zavolat ${p.show}`} onClick={(e) => { if (ANDROID) { e.preventDefault(); native.callNumber({ number: p.dial }).catch((x) => say(x.message)); } }}><Icon n="phone" s={18} />{p.show}</a>}</div>)}</>;
}
export const Tick = ({ t }: { t: Task }) => <button className={`tick p${t.priority}`} role="checkbox" aria-checked={!!t.done_at} aria-label={`Hotovo: ${t.title}`} onClick={() => toggle(t.id)}><i>{t.done_at && <span style={{ color: 'var(--bg)', display: 'grid' }}><Icon n="check" s={13} /></span>}</i></button>;
export const postpone = (t: Task) => { const d = addDays(iso(new Date()), 1); change([{ ...t, due_date: d }], `Odloženo na zítra: ${t.title}`); };
const isToday = (t: Task) => t.due_date === iso(new Date());

/** Štítek skupiny, stejná barva všude. */
export function GroupTag({ id }: { id: string | null }) { const h = groupHue(id); return <span className={`gt ${h === null ? 'no' : ''}`} style={h === null ? undefined : { '--h': h } as React.CSSProperties}>{groupName(id)}</span>; }
/** Kolik z dnešních úkolů už je hotových. */
export function Ring({ done, all }: { done: number; all: number }) { const c = 2 * Math.PI * 19, p = all ? done / all : 0; return <svg className="ring" role="img" aria-label={`Hotovo ${done} z ${all}`} width="46" height="46" viewBox="0 0 46 46"><circle className="bg" cx="23" cy="23" r="19" fill="none" strokeWidth="6" />{p > 0 && <circle className="fg" cx="23" cy="23" r="19" fill="none" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${c * p} ${c}`} transform="rotate(-90 23 23)" />}<text x="23" y="27.500" aria-hidden>{done}/{all}</text></svg>; }
export function TaskRow({ t, go, showGroup, short }: { t: Task; go: Go; showGroup?: boolean; /** V oddílech podle dne stačí čas. */ short?: boolean }) {
  const [x, setX] = useState(0), from = useRef<{ x: number; y: number; on: boolean } | null>(null), now = new Date(), today = iso(now), late = !t.done_at && bucket(t, now) === 'late';
  const near = short && !late && (isToday(t) || t.due_date === addDays(today, 1)), when = near ? t.due_time?.slice(0, 5).replace(/^0/, '') ?? '' : t.due_date ? whenLabel(t, today) : '', more = [t.note.replace(/\s+/g, ' ').trim(), t.repeat ? 'opakuje se' : '', t.checklist.length ? `${t.checklist.filter((c) => c.d).length} z ${t.checklist.length}` : ''].filter(Boolean).join(', ');
  const end = () => { const f = from.current; from.current = null; if (f?.on) { if (x > 90) toggle(t.id); else if (x < -90) postpone(t); } setX(0); };
  return <div className={`task ${isToday(t) ? 'today' : ''} ${t.done_at ? 'done' : ''}`}>
    {x !== 0 && <div className={`pull ${x > 0 ? 'r' : 'l'}`}><span>{x > 0 ? (t.done_at ? 'Vrátit' : 'Hotovo') : ''}</span><span>{x < 0 ? 'Na zítra' : ''}</span></div>}
    <div className="in2" style={{ transform: x ? `translateX(${x}px)` : undefined, transition: x ? 'none' : 'transform .18s' }}
      onPointerDown={(e) => { if (e.pointerType !== 'mouse') from.current = { x: e.clientX, y: e.clientY, on: false }; }}
      onPointerMove={(e) => { const f = from.current; if (!f) return; const dx = e.clientX - f.x; if (!f.on && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(e.clientY - f.y) * 1.5) { f.on = true; e.currentTarget.setPointerCapture(e.pointerId); } if (f.on) setX(Math.max(-150, Math.min(150, dx))); }}
      onPointerUp={end} onPointerCancel={() => { from.current = null; setX(0); }} onClickCapture={(e) => { if (Math.abs(x) > 12) { e.stopPropagation(); e.preventDefault(); } }}>
      <Tick t={t} />
      <button className="open" onClick={() => go('ukol/' + t.id)}><span className="t">{t.title}</span>{(showGroup || more || t.priority !== 2) && <span className="m">{showGroup && <GroupTag id={t.group_id} />}{t.priority !== 2 && <span className={`pr p${t.priority}`}>{showGroup && ', '}{PRIO[t.priority]}</span>}{more && `${showGroup || t.priority !== 2 ? ', ' : ''}${more}`}</span>}</button>
      {when && <span className={`w ${late ? 'red' : ''}`}>{when}</span>}
    </div>
  </div>;
}
export const NoteCard = ({ t, go }: { t: Task; go: Go }) => <div className={`note n${t.priority} ${isToday(t) ? 'today' : ''} ${t.done_at ? 'done' : ''}`}>
  <button className="open" onClick={() => go('ukol/' + t.id)}><span className="t">{t.title}</span><span className={`m ${bucket(t, new Date()) === 'late' ? 'red' : ''}`}>{whenLabel(t, iso(new Date()))}</span></button>
  <div className="row sp"><span className={`pr p${t.priority}`} style={{ padding: 0 }}>{PRIO[t.priority]}</span><Tick t={t} /></div></div>;

export const NewsList = ({ items }: { items: string[] }) => <ul className="news">{items.map((x) => <li key={x}>{x}</li>)}</ul>;
/** Pruh s novou verzí a tím, co přináší. Ukáže se, až je co instalovat. */
export function UpdateBar() {
  const u = useUpdate(), news = useNews(), done = useDone(), [open, setOpen] = useState(false);
  if (u.state !== 'ready' && u.state !== 'installing') return done.length ? <><div className="toast upd" role="region" aria-label="Aktualizace"><span>Úkolix se aktualizoval.</span><span className="row" style={{ gap: 0, flex: 'none' }}><button onClick={() => setOpen(true)}>Co je nového</button><button onClick={hideDone}>Zavřít</button></span></div>{open && <Sheet mid title="Co je nového" close={() => { setOpen(false); hideDone(); }}><NewsList items={done} /></Sheet>}</> : null;
  return <><div className="toast upd" role="region" aria-label="Aktualizace"><span>{updateText(u)}</span><span className="row" style={{ gap: 0, flex: 'none' }}>{news.length > 0 && <button onClick={() => setOpen(true)}>Co je nového</button>}{u.state === 'ready' && <button onClick={installUpdate}>Aktualizovat</button>}</span></div>
    {open && <Sheet mid title="Co je nového" close={() => setOpen(false)}><p className="mut">Verze {u.version}</p><NewsList items={news} />{u.state === 'ready' && <button className="btn" onClick={() => { setOpen(false); installUpdate(); }}>Aktualizovat</button>}</Sheet>}</>;
}
export function Toast() {
  const n = useNote(); if (!n) return null;
  return <div className="toast" role="status"><span>{n.text}</span><span className="row" style={{ gap: 0, flex: 'none' }}>
    {n.ask ? <><button onClick={() => answerDelete(true)}>Ano</button><button onClick={() => answerDelete(false)}>Ne</button></> : n.undo ? <button onClick={undo}>Vrátit</button> : <button onClick={() => say('')}>Zavřít</button>}</span></div>;
}
export const Sheet = ({ title, close, children, label = 'Zavřít', mid }: { title: string; close: () => void; children: ReactNode; label?: string; mid?: boolean }) =>
  <div className={`veil ${mid ? 'mid' : ''}`} onClick={(e) => { if (e.target === e.currentTarget) close(); }}><section className="sheet stack" role="dialog" aria-modal="true" aria-label={title}>
    <div className="row sp"><h1 className="h1" style={{ fontSize: 30 }}>{title}</h1><button className="link" onClick={close}>{label}</button></div>{children}</section></div>;
export const Switch = ({ on, set, label, off }: { on: boolean; set: (v: boolean) => void; label: string; off?: boolean }) => <button className="sw" role="switch" aria-checked={on} aria-label={label} disabled={off} style={{ opacity: off ? 0.4 : 1 }} onClick={() => set(!on)}><i /></button>;
export const Seg = <T extends string>({ v, set, opts, main, small, label }: { v: T; set: (v: T) => void; opts: [T, string][]; main?: boolean; small?: boolean; label: string }) => <div className={`seg ${main ? 'main' : ''} ${small ? 's' : ''}`} role="group" aria-label={label}>{opts.map(([k, n]) => <button key={k} aria-pressed={v === k} onClick={() => set(k)}>{n}</button>)}</div>;
export { dateLabel };
export const REMIND = [null, 0, 10, 30, 60, 180, 1440, 2880];
export const opt = (list: (number | null)[], v: number | null) => (list.includes(v) ? list : [...list, v]).map((m) => <option key={String(m)} value={String(m)}>{remindLabel(m)}</option>);
export const num = (v: string) => (v === 'null' ? null : +v);
export { HUES };
export const Dot = ({ id }: { id: string | null }) => { const h = groupHue(id); return h === null ? null : <i className="dot" style={{ '--h': h } as React.CSSProperties} aria-hidden />; };
