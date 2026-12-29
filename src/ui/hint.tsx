import { useState } from 'react';
import { heard } from '../core/parse';
import { taskGroups } from '../core/store';
import type { Action } from '../core/types';
import { Icon } from './bits';

const KEY = 'ukolix:napoveda', shown = () => { try { return localStorage.getItem(KEY) !== 'ne'; } catch { return true; } };
/** Nápověda při diktování: co všechno jde říct, s příklady. Co už zaznělo, se odškrtne. Po rozpoznání úkolu ukáže jen to, co chybí. */
export function Hint({ text, a }: { text: string; a?: Action }) {
  const [open, setOpen] = useState(shown), groups = taskGroups().map((g) => g.name), group = groups.find((g) => g !== 'Nezařazené'), flip = () => { try { localStorage.setItem(KEY, open ? 'ne' : 'ano'); } catch { /* nezapamatuje se */ } setOpen(!open); };
  if (!open) return <button className="link" onClick={flip}>Co můžu říct?</button>;
  const said = a ? { title: true, when: !!(a.date || a.time), group: !!a.group, priority: !!a.priority, remind: typeof a.remind === 'number', note: !!a.note, repeat: !!a.repeat && a.repeat !== 'none', calendar: !!a.calendar } : heard(text, groups);
  const rows: [string, string, boolean][] = [['Co', '„zavolat na úřad“', said.title], ['Kdy', '„zítra v devět“, „do pátku“', said.when], ['Skupina', `„do skupiny ${group ?? 'Práce'}“`, said.group], ['Priorita', '„je to důležité“', said.priority],
    ['Upozornění', '„připomeň to hodinu předem“', said.remind], ['Popis', '„do popisu, že vzít klíče“', said.note], ['Opakování', '„každé pondělí“', said.repeat], ['Kalendář', '„dej to i do kalendáře“', said.calendar]];
  const list = a ? rows.filter((r) => !r[2]) : rows; if (!list.length) return null;
  return <section className="hint" aria-label="Nápověda k diktování"><div className="row sp"><h3 className="h3">{a ? 'Ještě můžete doplnit' : 'Co můžete říct'}</h3><button className="link" onClick={flip}>Skrýt</button></div>
    <ul>{list.map(([name, ex, ok]) => <li key={name} className={ok ? 'ok' : ''}><i aria-hidden>{ok && <Icon n="check" s={14} />}</i><span><b>{name}</b> <span className="mut">{ex}</span>{ok && <span className="vh"> už zaznělo</span>}</span></li>)}</ul>
    {!a && <p className="mut small">Stačí jen to, co chcete, v libovolném pořadí. Fungují i příkazy: „co mám dnes“, „kolaudaci přesuň na pátek“ „do nákupu mléko a chleba“ nebo „odškrtni máslo“.</p>}</section>;
}
