import { useEffect, useState } from 'react';
import { addDays, iso, whenLabel } from '../core/dates';
import { change, get, groupName, patch, stuck, useStore } from '../core/store';
import { steps } from '../core/sync';
import { Sheet } from './bits';

const times = (n: number) => ({ 3: 'už potřetí', 4: 'už počtvrté', 5: 'už popáté' })[n] ?? `už ${n}×`;
/** Úkol, který se pořád odkládá: rozdělit, dát pevný den, nechat, nebo smazat. Každá odpověď začne počítat znovu. */
export function Stuck({ close }: { close: () => void }) {
  const s = useStore(), [ids] = useState(() => stuck().map((t) => t.id)), [i, setI] = useState(0), [mode, setMode] = useState<'' | 'kroky' | 'den'>(''), [list, setList] = useState<string[] | null>(null), today = iso(new Date()), [d, setD] = useState(addDays(today, 1)), [hm, setHm] = useState('09:00');
  const t = s.tasks[ids[i]], ok = t && !t.deleted && !t.done_at;
  const next = () => { setMode(''); setList(null); if (i + 1 < ids.length) setI(i + 1); else close(); };
  useEffect(() => { if (!ok) next(); }, [ok, i]);
  /** Zavření znamená nechat být, jinak by se okno hned vrátilo. */
  const leave = () => { for (const id of ids.slice(i)) { const x = get().tasks[id]; if (x && !x.deleted && !x.done_at && x.moves) patch(id, { moves: 0 }); } close(); };
  if (!ok) return null; const past = new Date(`${d}T${hm}`) <= new Date();
  const split = async () => { setMode('kroky'); setList(null); const got = await steps(t.title, t.note); setList((l) => l ?? [...got, ''].slice(0, 7)); };
  const kept = (list ?? []).map((x) => x.trim()).filter(Boolean);
  return <Sheet title="Co s tímhle úkolem?" close={leave}>{ids.length > 1 && <p className="mut small">{i + 1} z {ids.length}</p>}
    <section className="card" style={{ background: 'var(--td)', padding: 20 }}><h2 className="h2">{t.title}</h2><p>{groupName(t.group_id)}, {whenLabel(t, today)}</p></section><p style={{ fontSize: 17 }}>Odložil jste ho {times(t.moves)}.</p>
    {mode === '' && <div className="stack" style={{ gap: 8 }}><button className="btn" onClick={split}>Rozdělit na menší kroky</button><button className="btn" onClick={() => setMode('den')}>Dát mu pevný den a čas</button><div className="two"><button className="btn alt" onClick={() => { patch(t.id, { moves: 0 }); next(); }}>Nechat, jak je</button><button className="btn alt red" onClick={() => { change([{ ...t, deleted: true }], `Smazáno: ${t.title}`); next(); }}>Smazat</button></div></div>}
    {mode === 'den' && <div className="stack" style={{ gap: 10 }}><div className="two"><label style={{ minWidth: 0 }}><span className="mut small">Den</span><input className="in" type="date" min={today} value={d} onChange={(e) => e.target.value && setD(e.target.value)} /></label><label style={{ minWidth: 0 }}><span className="mut small">Čas</span><input className="in" type="time" value={hm} onChange={(e) => e.target.value && setHm(e.target.value)} /></label></div>
      <button className="btn go" disabled={past} onClick={() => { change([{ ...t, due_date: d, due_time: hm, remind: t.remind ?? 0, moves: 0 }], `Pevně ${whenLabel({ due_date: d, due_time: hm }, today)}: ${t.title}`); next(); }}>{past ? 'Tenhle čas už byl' : `Uložit na ${whenLabel({ due_date: d, due_time: hm }, today)}`}</button><button className="link" onClick={() => setMode('')}>Zpět</button></div>}
    {mode === 'kroky' && <div className="stack" style={{ gap: 8 }}>{!list ? <p role="status">Navrhuji kroky.</p> : <><p className="mut small">{kept.length ? 'Kroky si můžete přepsat. Začněte tím prvním, je schválně malý.' : 'Napište první malý krok, třeba na deset minut.'}</p>{list.map((x, j) => <input key={j} className="in" aria-label={`Krok ${j + 1}`} placeholder="Další krok" value={x} onChange={(e) => { const v = e.target.value; setList((l) => { const n = l!.map((y, k) => (k === j ? v : y)); return n[n.length - 1].trim() && n.length < 10 ? [...n, ''] : n; }); }} />)}
      <button className="btn go" disabled={!kept.length} onClick={() => { change([{ ...t, moves: 0, checklist: [...t.checklist, ...kept.map((x) => ({ t: x, d: false }))] }], `Rozděleno na kroky: ${t.title}`); next(); }}>Uložit kroky k úkolu</button></>}<button className="link" onClick={() => { setMode(''); setList(null); }}>Zpět</button></div>}
  </Sheet>;
}
