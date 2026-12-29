// Úprava nového úkolu ještě před uložením: co diktování přečetlo špatně, se tady přepne ručně.
import { useEffect, useState } from 'react';
import { addDays, iso, repeatLabel, weekday, whenLabel } from '../core/dates';
import { groupHue, groupName, taskGroups, learn, useStore } from '../core/store';
import { PRIO, type Action, type Task } from '../core/types';
import { Grow, num, opt, Phones, REMIND, Switch } from './bits';

export function AddEdit({ t, a, set }: { t: Task; a: Action; set: (p: Partial<Action>) => void }) {
  const s = useStore(), today = iso(new Date()), tomorrow = addDays(today, 1), [open, setOpen] = useState(false), [title, setTitle] = useState(t.title), [note, setNote] = useState(t.note), hue = groupHue(t.group_id);
  useEffect(() => setTitle(t.title), [t.title]); useEffect(() => setNote(t.note), [t.note]);
  const due = (d: string | null) => set(d ? { date: d, clear_date: false } : { date: null, time: null, calendar: false, repeat: null, clear_date: true });
  const repeat = (f: string) => { const at = t.due_date ?? today; set(f ? { repeat: f, date: at, clear_date: false, repeat_days: f === 'weekly' ? [weekday(at)] : null, repeat_day: f === 'monthly' ? +at.slice(8) : null } : { repeat: null, repeat_days: null, repeat_day: null }); };
  return <div>
    <textarea className="in h2 ghost" rows={1} style={{ fieldSizing: 'content' } as object} aria-label="Název nového úkolu" value={title} maxLength={500} onChange={(e) => { const v = e.target.value.replace(/\n/g, ' '); setTitle(v); if (v.trim()) set({ title: v }); }} onFocus={(e) => { e.currentTarget.dataset.was = t.title; }} onBlur={(e) => { if (!title.trim()) setTitle(t.title); else learn(e.currentTarget.dataset.was || t.title, title); }} />
    <label className="line top"><span className="mut">Popis</span><Grow className="in ghost nt" aria-label="Popis nového úkolu" placeholder="žádný, ťuknutím přidáte" value={note} onChange={(e) => { setNote(e.target.value); set({ note: e.target.value }); }} /></label>
    <Phones text={`${title}\n${note}`} />
    <label className="line"><span className="mut">Skupina</span><span className={`gt pick ${hue === null ? 'no' : ''}`} style={hue === null ? undefined : { '--h': hue } as React.CSSProperties}><select aria-label="Skupina" value={t.group_id ?? ''} onChange={(e) => set({ group: e.target.value ? groupName(e.target.value) : '' })}><option value="">Nezařazené</option>{taskGroups(s).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></span></label>
    <label className="line"><span className="mut">Priorita</span><select aria-label="Priorita" className={`p${t.priority}`} value={t.priority} onChange={(e) => set({ priority: +e.target.value })}>{[3, 2, 1].map((p) => <option key={p} value={p}>{PRIO[p]}</option>)}</select></label>
    <button className="line" aria-expanded={open} onClick={() => setOpen(!open)}><span className="mut">Termín</span><b>{whenLabel(t, today)}<i className={`caret ${open ? 'up' : ''}`} /></b></button>
    {open && <div className="stack" style={{ gap: 8, paddingBottom: 12 }}><div className="chips"><button className="chip" aria-pressed={t.due_date === today} onClick={() => due(today)}>Dnes</button><button className="chip" aria-pressed={t.due_date === tomorrow} onClick={() => due(tomorrow)}>Zítra</button><button className="chip" aria-pressed={!t.due_date} onClick={() => due(null)}>Bez termínu</button></div>
      <div className="row wrap"><label className="small mut grow">Den<br /><input className="in" style={{ minHeight: 44 }} type="date" value={t.due_date ?? ''} onChange={(e) => due(e.target.value || null)} /></label><label className="small mut grow">Čas<br /><input className="in" style={{ minHeight: 44 }} type="time" value={t.due_time ?? ''} onChange={(e) => set({ time: e.target.value || null, date: t.due_date ?? today, clear_date: false })} /></label></div></div>}
    <label className="line"><span className="mut">Upozornění</span>{t.due_time ? <select aria-label="Upozornění" value={String(t.remind)} onChange={(e) => set({ remind: num(e.target.value) ?? -1 })}>{opt(REMIND, t.remind)}</select> : <b>{t.due_date ? 'žádné, chybí čas' : 'žádné'}</b>}</label>
    <div className="line"><span className="mut">{t.due_date ? 'Přidat do kalendáře' : 'Do kalendáře jen s termínem'}</span><Switch label="Přidat do kalendáře" on={t.calendar} off={!t.due_date} set={(v) => set({ calendar: v })} /></div>
    <label className="line"><span className="mut">Opakování</span><select aria-label="Opakování" value={t.repeat?.freq ?? ''} onChange={(e) => repeat(e.target.value)}><option value="">ne</option>{([['daily', 'denně'], ['weekly', 'týdně'], ['monthly', 'měsíčně'], ['yearly', 'ročně']] as const).map(([k, n]) => <option key={k} value={k}>{t.repeat?.freq === k ? repeatLabel(t.repeat) : n}</option>)}</select></label>
    {(a.checklist?.length ?? 0) > 0 && <div className="line top"><span className="mut">Checklist</span><span className="nt">{t.checklist.map((c) => c.t).join(', ')}</span></div>}
  </div>;
}
