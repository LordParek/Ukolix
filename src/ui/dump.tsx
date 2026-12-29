import { useCallback, useEffect, useRef, useState } from 'react';
import { listen, record, type Ear, type Heard } from '../core/device';
import { ask, context, dump, toText } from '../core/sync';
import { active, buy, commitAdds, preview, useStore } from '../core/store';
import { norm } from '../core/parse';
import { iso, plural, whenLabel } from '../core/dates';
import type { Action } from '../core/types';
import { AddEdit } from './edit';
import { GroupTag, Icon, Sheet } from './bits';

const clock = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
/** Vysypat hlavu: člověk mluví, jak mu to jde, a Úkolix z toho udělá úkoly. Zeptá se jen na to, co nepochopil. Nic se neuloží samo. */
export function Dump({ close }: { close: () => void }) {
  useStore(); const [phase, setPhase] = useState<'rec' | 'think' | 'wait' | 'list'>('rec'), [level, setLevel] = useState(0), [sec, setSec] = useState(0), [msg, setMsg] = useState(''), [text, setText] = useState(''), [write, setWrite] = useState(''), [adds, setAdds] = useState<Action[]>([]), [shop, setShop] = useState<string[]>([]), [open, setOpen] = useState(-1), [reply, setReply] = useState(''), [busy, setBusy] = useState<'' | 'mic' | 'think'>('');
  const ear = useRef<Ear | null>(null), kept = useRef<Heard | null>(null), alive = useRef(true), today = iso(new Date());
  const sort = useCallback(async (from: { text: string } | Heard) => {
    setPhase('think'); setMsg(''); const r = await dump(from); if (!alive.current) return; if (r.text) setText(r.text);
    const a = (r.actions ?? []).filter((x) => x.type === 'add' && x.title), b = (r.actions ?? []).filter((x) => x.type === 'buy').flatMap((x) => x.checklist ?? []);
    if (!a.length && !b.length) { setMsg(r.error ?? 'Nic jsem z toho nepoznal. Zkuste to říct jinak.'); if (r.text) setWrite(r.text); return setPhase('wait'); }
    setAdds(a); setShop(b); setPhase('list');
  }, []);
  const start = useCallback(async () => {
    setPhase('rec'); setMsg(''); setSec(0); kept.current = null; const t0 = Date.now(), tick = setInterval(() => setSec(Math.round((Date.now() - t0) / 1000)), 500); let lock: { release(): Promise<void> } | undefined;
    (navigator as any).wakeLock?.request('screen').then((l: typeof lock) => { if (ear.current) lock = l; else l?.release(); }).catch(() => {}); // ať displej během mluvení nezhasne
    const e = record({ level: setLevel }); ear.current = e; const h = await e.result; ear.current = null; clearInterval(tick); lock?.release().catch(() => {}); setLevel(0); if (!alive.current) return;
    if (!h.audio) { if (h.error) setMsg(h.error); return setPhase('wait'); } kept.current = h; sort(h);
  }, [sort]);
  useEffect(() => { alive.current = true; start(); return () => { alive.current = false; ear.current?.cancel(); }; }, []);
  const q = adds.findIndex((a) => a.question), set = (i: number, p: Partial<Action>) => setAdds((l) => l.map((a, j) => (j === i ? { ...a, ...p } : a)));
  const answer = async (i: number, said: string, given?: Action[] | null) => {
    const a = adds[i], { question, ...bare } = a; if (!said.trim()) return setBusy(''); setBusy('think'); const got = given ?? (await ask({ text: `Otázka: ${question} Odpověď: ${said}`, context: context({ pending: [bare] }, []) }))?.actions; if (!alive.current) return;
    const n = got?.find((x) => x.type === 'add' && x.title); set(i, n ? { ...n, question: null } : { question: null, note: [a.note, said].filter(Boolean).join('\n') }); setReply(''); setBusy('');
  };
  const talk = async (i: number) => { if (busy === 'mic') return ear.current?.stop(); setBusy('mic'); const e = listen({ text: setReply, level: () => {} }); ear.current = e; const h = await e.result; ear.current = null; if (!alive.current) return; if (h.text) return answer(i, h.text); if (!h.audio) return setBusy(''); setBusy('think'); const r = await toText(h, {}); if (!alive.current) return; if (r.text) answer(i, r.text); else setBusy(''); };
  const save = () => { if (shop.length) buy(shop); if (adds.length) commitAdds(adds.map(({ question: _q, ...a }) => a)); close(); };
  const same = (a: Action) => active().some((t) => norm(t.title) === norm(a.title!));
  return <Sheet title="Vysypat hlavu" close={close} label={phase === 'list' ? 'Zahodit' : 'Zavřít'}>
    {phase === 'rec' && <><div className="hear stack"><div className="row sp"><h2 className="h3" style={{ fontSize: 18 }}>Nahrávám</h2><b style={{ fontVariantNumeric: 'tabular-nums' }}>{clock(sec)}</b></div><p className="say" style={{ fontSize: 21, lineHeight: '29px' }}>Mluvte, jak vám to jde. Klidně páté přes deváté a s přestávkami.</p>
        <div className="wave" aria-hidden>{Array.from({ length: 28 }, (_, i) => <i key={i} style={{ height: 6 + Math.max(0, level * 42 * (0.35 + 0.65 * Math.abs(Math.sin(i * 1.7 + level * 9)))) }} />)}</div><button className="btn s inv" onClick={() => ear.current?.stop()}>Hotovo, roztřídit</button></div>
      <p className="mut">Co musíte zařídit? Komu zavolat? Co čeká v práci a doma? Co koupit? Kde víte termín, řekněte ho.</p><p className="mut small">Nahrávka může mít nejvýš 5 minut.</p></>}
    {phase === 'think' && <p className="h3" role="status">Třídím, co jste řekl. U delší nahrávky to trvá i minutu.</p>}
    {phase === 'wait' && <>{msg && <p className="h3" role="status">{msg}</p>}<div className="two">{kept.current && <button className="btn" onClick={() => sort(kept.current!)}>Zkusit znovu</button>}<button className="btn alt" onClick={start}><Icon n="mic" s={20} />Mluvit znovu</button></div>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); if (write.trim()) sort({ text: write.trim() }); }}><textarea className="in" rows={6} aria-label="Napsat všechno najednou" placeholder="Nebo to sem napište či vložte" value={write} onChange={(e) => setWrite(e.target.value)} /><button className="btn go" disabled={!write.trim()}>Roztřídit</button></form></>}
    {phase === 'list' && <>
      {q >= 0 && <section className="card stack" style={{ background: 'var(--td)', gap: 10 }}><p className="mut small">{adds[q].title}</p><h2 className="h3" style={{ fontSize: 19 }}>{adds[q].question}</h2><form onSubmit={(e) => { e.preventDefault(); answer(q, reply); }}><input className="in" aria-label="Odpověď" placeholder={busy === 'think' ? 'Přemýšlím' : 'Odpověď'} disabled={busy === 'think'} value={reply} onChange={(e) => setReply(e.target.value)} /></form><div className="two"><button className="btn s" style={{ padding: '0 8px', whiteSpace: 'nowrap' }} disabled={busy === 'think'} onClick={() => talk(q)}><Icon n="mic" s={20} />{busy === 'mic' ? 'Domluvil jsem' : 'Odpovědět'}</button><button className="btn s alt" onClick={() => { ear.current?.cancel(); setReply(''); setBusy(''); set(q, { question: null }); }}>Přeskočit</button></div></section>}
      <p className="mut small">{adds.length ? `Našel jsem ${plural(adds.length, 'úkol', 'úkoly', 'úkolů')}. ` : ''}Ťuknutím položku upravíte nebo vyřadíte.</p>
      <div>{adds.map((a, i) => { const t = preview(a); return open === i ? <div className="card" key={i} style={{ margin: '8px 0' }}><AddEdit t={t} a={a} set={(p) => set(i, p)} /><div className="row sp"><button className="link red" onClick={() => { setAdds(adds.filter((_, j) => j !== i)); setOpen(-1); }}>Tenhle neukládat</button><button className="link" onClick={() => setOpen(-1)}>Hotovo</button></div></div>
        : <button className="line" key={i} onClick={() => setOpen(i)}><span style={{ textAlign: 'left', minWidth: 0 }}><b style={{ textAlign: 'left' }}>{t.title}</b>{t.note && <span className="mut small" style={{ display: 'block', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{t.note}</span>}{same(a) && <span className="red small" style={{ display: 'block' }}>Stejný úkol už máte.</span>}</span><span style={{ textAlign: 'right', flex: 'none', maxWidth: '45%' }}><GroupTag id={t.group_id} /><span className="mut small" style={{ display: 'block' }}>{whenLabel(t, today)}</span></span></button>; })}
        {shop.length > 0 && <div className="line"><span><b>Do nákupu</b><span className="mut small" style={{ display: 'block' }}>{shop.join(', ')}</span></span><button className="link" onClick={() => setShop([])}>Vyřadit</button></div>}</div>
      <button className="btn go" disabled={!adds.length && !shop.length} onClick={save}>Uložit všechno</button>{text && <details className="mut small"><summary>Co jsem slyšel</summary><p style={{ whiteSpace: 'pre-wrap' }}>{text}</p></details>}</>}
  </Sheet>;
}
