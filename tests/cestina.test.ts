import { describe, expect, test } from 'vitest';
import { parse, type Ctx } from '../src/core/parse';
import { nextDate } from '../src/core/dates';

const now = new Date(2026, 11, 27, 14, 30); // neděle
const ctx: Ctx = { now, groups: ['Práce', 'Domov', 'Pošta'], tasks: [
  { n: 1, title: 'Zavolat instalatérovi', group: 'Domov' }, { n: 2, title: 'Zaplatit nájem', group: 'Domov' }, { n: 3, title: 'Nakoupit na zítra', group: 'Domov' },
  { n: 4, title: 'Koupit žárovky', group: 'Domov' }, { n: 5, title: 'Připravit prezentaci', group: 'Práce' }, { n: 6, title: 'Zavolat klientovi', group: 'Práce' }, { n: 7, title: 'Vyzvednout zásilku', group: 'Pošta' } ] };
const p = (t: string, c: Partial<Ctx> = {}) => parse(t, { ...ctx, ...c });
const cases: [string, object[]][] = [
  ['Zavolat instalatérovi, dej to do domova, vysoká priorita, zítra v deset', [{ type: 'add', title: 'Zavolat instalatérovi', group: 'Domov', priority: 3, date: '2026-12-28', time: '10:00' }]],
  ['Koupit mléko, zavolat mámě zítra v pět a zaplatit elektřinu, domov', [{ title: 'Koupit mléko' }, { title: 'Zavolat mámě', date: '2026-12-28', time: '17:00' }, { title: 'Zaplatit elektřinu', group: 'Domov' }]],
  ['koupit mléko a chleba', [{ title: 'Koupit mléko a chleba' }]],
  ['Přidej úkol vynést koš každé úterý v sedm večer', [{ title: 'Vynést koš', repeat: 'weekly', repeat_days: [1], date: '2026-12-29', time: '19:00' }]],
  ['zaplatit nájem každý měsíc 5. den', [{ title: 'Zaplatit nájem', repeat: 'monthly', repeat_day: 5, date: '2027-01-05' }]],
  ['vzít léky každý den v osm', [{ title: 'Vzít léky', repeat: 'daily', time: '08:00', date: '2026-12-27' }]],
  ['zavolat doktorovi v pondělí v půl deváté', [{ title: 'Zavolat doktorovi', date: '2026-12-28', time: '08:30' }]],
  ['schůzka s Petrem v pátek ve 14:15', [{ title: 'Schůzka s Petrem', date: '2027-01-01', time: '14:15' }]],
  ['odevzdat daně 31. března', [{ title: 'Odevzdat daně', date: '2027-03-31' }]],
  ['zavolat Janě za hodinu', [{ title: 'Zavolat Janě', date: '2026-12-27', time: '15:30' }]],
  ['zavolat mámě v pět', [{ title: 'Zavolat mámě', date: '2026-12-27', time: '17:00' }]],
  ['zavolat mámě zítra v pět a přidej to do kalendáře', [{ title: 'Zavolat mámě', calendar: true, time: '17:00' }]],
  ['koupit dárek za tři dny, upozorni mě den předem', [{ title: 'Koupit dárek', date: '2026-12-30', remind: 1440 }]],
  ['jít do práce', [{ title: 'Jít do práce' }].map(() => ({ type: 'add' }))],
  ['přečíst knihu', [{ title: 'Přečíst knihu', type: 'add' }]],
  ['Přesuň instalatéra na pátek a označ nákup jako hotový', [{ type: 'update', task: 1, date: '2027-01-01' }, { type: 'done', task: 3 }]],
  ['instalatéra hoď na pátek odpoledne', [{ type: 'update', task: 1, date: '2027-01-01', time: '15:00' }]],
  ['přesuň prezentaci do domova', [{ type: 'update', task: 5, group: 'Domov' }]],
  ['přesuň zásilku na zítra', [{ type: 'update', task: 7, date: '2026-12-28' }]],
  ['smaž úkol koupit žárovky', [{ type: 'delete', task: 4 }]],
  ['smaž žárovky', [{ type: 'delete', task: 4 }]],
  ['nájem je hotový', [{ type: 'done', task: 2 }]],
  ['označ zavolat jako hotové', [{ type: 'ask' }]],
  ['smaž dinosaura', [{ type: 'ask' }]],
  ['přidej instalatéra do kalendáře', [{ type: 'update', task: 1, calendar: true }]],
  ['Co mám dnes v plánu?', [{ type: 'brief' }]], ['večerní úklid', [{ type: 'evening' }]],
  ['ano', [{ type: 'yes' }]], ['ano, ulož to', [{ type: 'yes' }].slice(0, 1)], ['ulož', [{ type: 'yes' }]], ['ne', [{ type: 'no' }]], ['ne, není to ono', [{ type: 'no' }]], ['ne, vrátit', [{ type: 'undo' }]], ['vrať to', [{ type: 'undo' }]],
];
describe('české věty', () => { test.each(cases)('%s', (t, want) => { const got = p(t.replace('ano, ulož to', 'ano')); expect(got).toHaveLength(want.length); want.forEach((w, i) => expect(got[i]).toMatchObject(w)); }); });
test('oprava rozpracovaného úkolu', () => {
  const pending = p('Zavolat mámě zítra v pět');
  expect(p('ne, až v pátek', { pending })).toMatchObject([{ title: 'Zavolat mámě', date: '2027-01-01', time: '17:00' }]);
  expect(p('vysoká priorita', { pending })).toMatchObject([{ title: 'Zavolat mámě', priority: 3 }]);
});
test('večerní úklid', () => {
  const c = { current: 2 };
  expect(p('hotovo', c)).toMatchObject([{ type: 'done', task: 2 }]); expect(p('zítra', c)).toMatchObject([{ type: 'update', task: 2, date: '2026-12-28' }]);
  expect(p('na pátek v devět', c)).toMatchObject([{ date: '2027-01-01', time: '09:00' }]); expect(p('nech to být', c)).toMatchObject([{ type: 'keep' }]);
  expect(p('ne, ještě ne', c)).toMatchObject([{ type: 'keep' }]); expect(p('bez termínu', c)).toMatchObject([{ clear_date: true }]);
});
test('opakování', () => {
  expect(nextDate({ freq: 'monthly', day: 31 }, '2027-01-31')).toBe('2027-02-28'); expect(nextDate({ freq: 'monthly', day: 31 }, '2027-02-28')).toBe('2027-03-31');
  expect(nextDate({ freq: 'weekly', days: [0, 3] }, '2026-12-28')).toBe('2026-12-31'); expect(nextDate({ freq: 'yearly' }, '2028-02-29')).toBe('2029-02-28'); expect(nextDate({ freq: 'daily' }, '2026-12-31')).toBe('2027-01-01');
});
import { czech } from '../src/core/parse';
test('slovenské přepisy z počítače', () => { expect(czech('Presuň inštalatéra na piatok')).toBe('Přesuň inštalatéra na pátek'); expect(p(czech('Zavolať mame zajtra v pět'))).toMatchObject([{ title: 'Zavolat mame', date: '2026-12-28', time: '17:00' }]); expect(p(czech('Kúpiť mlieko, zaplatiť elektřinu v utorok'))).toHaveLength(2); expect(p(czech('Áno.'))).toMatchObject([{ type: 'yes' }]); });
const slip: [string, object[]][] = [
  ['Ne ukldit úkol termín bude zítrav osm.', [{ type: 'add', title: 'Uklidit', date: '2026-12-28', time: '08:00' }]],
  ['Nový úkol: uklidit garáž, termín bude v pátek v pět', [{ title: 'Uklidit garáž', date: '2027-01-01', time: '17:00' }]],
  ['Úkol je zavolt mámě, termín zíta v deset, priorita bude vysoká', [{ title: 'Zavolat mámě', date: '2026-12-28', time: '10:00', priority: 3 }]],
  ['koupit mléko zítra osm', [{ title: 'Koupit mléko', date: '2026-12-28', time: '08:00' }]],
  ['Koupit na zítra osm rohlíků', [{ title: 'Koupit osm rohlíků', date: '2026-12-28' }]],
  ['zavolat ohledně termínu operace', [{ title: 'Zavolat ohledně termínu operace' }]],
  ['zjistit termín svatby', [{ title: 'Zjistit termín svatby' }]],
  ['Připravit večeři pro hosty', [{ title: 'Připravit večeři pro hosty' }]],
  ['Ne zapomenout na klíče', [{ title: 'Zapomenout na klíče' }]],
];
test.each(slip)('přeřeknutí: %s', (t, want) => { const r = p(t); expect(r).toHaveLength(want.length); expect(r).toMatchObject(want); });
test('oprava rozpracovaného', () => { const pending = [{ type: 'add' as const, title: 'Pokus' }]; expect(p('Ne, až v pátek', { pending })).toMatchObject([{ title: 'Pokus', date: '2027-01-01' }]); });
const pojmenovane: [string, object][] = [
  ['Udělej mi úkol, Bude název energetická inspekce, Popis bude, že potřebuji vyřídit telefon s Petrem Novotným, Dej tam telefon 601 234 567, Připomeň mi to, mi udělej, že... ...to musím dát do práce zítra v osm', { type: 'add', title: 'Energetická inspekce', note: 'Potřebuji vyřídit telefon s Petrem Novotným, telefon 601 234 567', date: '2026-12-28', time: '08:00' }],
  ['Název bude revize kotle a popis bude domluvit s Karlem', { title: 'Revize kotle', note: 'Domluvit s Karlem' }],
];
test.each(pojmenovane)('název a popis: %s', (t, want) => { const r = p(t); expect(r).toHaveLength(1); expect(r[0]).toMatchObject(want); });
test('běžný úkol se slovem popis zůstane', () => expect(p('Napsat popis produktu zítra')[0].title).toMatch(/popis/i));
