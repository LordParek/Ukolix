import { useState } from 'react';
import { bought, buy, change, isShared, items, partners, toggle, useStore } from '../core/store';
import { shopping, splitItems } from '../core/shop';
import { Icon, Tick } from './bits';

/** Nákupní seznam: velké řádky, ťuknutím kamkoli se položka odškrtne. */
export function ShopList({ id }: { id: string }) {
  const s = useStore(), [v, setV] = useState(''), all = items(id, s), todo = all.filter((t) => !t.done_at), done = all.filter((t) => t.done_at).sort((a, b) => b.done_at!.localeCompare(a.done_at!));
  const send = () => { const text = v.trim(); if (!text) return; setV(''); const a = shopping(text, todo, true)?.[0]; if (a?.type === 'bought') bought(a.checklist!, id); else buy(a?.checklist ?? splitItems(text), id); };
  return <div className="shop stack"><form onSubmit={(e) => { e.preventDefault(); send(); }}><input className="in" id="nakup" value={v} onChange={(e) => setV(e.target.value)} placeholder="Přidat, třeba mléko, chleba" aria-label="Přidat do nákupu" enterKeyHint="done" /></form>
    {!all.length && <p className="empty">Nadiktujte, co chybí: „mléko, chleba a máslo“.<br />V obchodě pak řeknete „odškrtni máslo“.</p>}
    {todo.length > 0 && <div>{todo.map((t) => <div className="buy" key={t.id}><Tick t={t} /><button className="open" tabIndex={-1} aria-hidden onClick={() => toggle(t.id)}>{t.title}</button><button className="icon bare" aria-label={`Odebrat ${t.title}`} onClick={() => change([{ ...t, deleted: true }], `Odebráno: ${t.title}`)}><Icon n="x" s={18} /></button></div>)}</div>}
    {done.length > 0 && <section className="sec"><div className="row sp"><h2>V košíku ({done.length})</h2><button className="link" onClick={() => change(done.map((t) => ({ ...t, deleted: true })), 'Koupené položky jsou uklizené.')}>Uklidit koupené</button></div>{done.map((t) => <div className="buy done" key={t.id}><Tick t={t} /><button className="open" tabIndex={-1} aria-hidden onClick={() => toggle(t.id)}>{t.title}</button></div>)}</section>}
    {isShared(id, s) && <p className="mut small">Vidí to i {partners(id, s).join(', ')}.</p>}</div>;
}
