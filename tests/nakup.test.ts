import { beforeEach, expect, test, vi } from 'vitest'; import { matchItems, shopping, splitItems } from '../src/core/shop'; import { addDays, iso } from '../src/core/dates';
const L = (...t: string[]) => t.map((title) => ({ title })), S = L('Máslo', 'Chleba', 'Sůl', 'Maso', 'Toaletní papír', 'Mléko 2×', 'Rohlíky');
const run = (t: string, here = false, items = S) => { const a = shopping(t, items, here); return a && a.map((x) => x.type + ':' + x.checklist!.join('|')).join(); };
test('odškrtnutí hlasem, i bez čárek a v jiném pádě', () => {
  expect(run('odškrtni máslo, chleba, sůl')).toBe('bought:Máslo|Chleba|Sůl'); expect(run('Odškrtni máslo chleba a sůl.')).toBe('bought:Máslo|Chleba|Sůl'); expect(run('mám rohlíky a mléko', true)).toBe('bought:Mléko 2×|Rohlíky');
  expect(run('odškrtni chléb')).toBe('bought:Chleba'); expect(run('odškrtni papír')).toBe('bought:Toaletní papír'); expect(run('odškrtni zavolat mámě')).toBe(null); expect(run('mám schůzku')).toBe(null); expect(run('odškrtni všechno', true, L('Pivo', 'Víno'))).toBe('bought:Pivo|Víno');
  expect(matchItems('máslo', L('Maso')).hit).toHaveLength(0); expect(run('odškrtni máslo a kečup')).toBe(null);
});
test('přidání do nákupu', () => {
  expect(run('do nákupu mléko, chleba a vajíčka')).toBe('buy:Mléko|Chleba|Vajíčka'); expect(run('Přidej na nákupní seznam sýr.')).toBe('buy:Sýr'); expect(run('mléko, 1,5 l kofoly a pivo', true)).toBe('buy:Mléko|1,5 l kofoly|Pivo');
  expect(run('do nákupu toaletní papír máslo chleba')).toBe(null); expect(run('koupit mléko a chleba')).toBe(null); expect(run('zítra jít na nákup')).toBe(null); expect(run('nakoupit dárky')).toBe(null); expect(splitItems('a, b\nc')).toEqual(['A', 'B', 'C']);
});
let store: typeof import('../src/core/store'), backup: typeof import('../src/core/backup'); const today = iso(new Date());
beforeEach(async () => { vi.resetModules(); const mem: Record<string, string> = {}; (globalThis as any).localStorage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; }, removeItem: (k: string) => { delete mem[k]; } }; store = await import('../src/core/store'); backup = await import('../src/core/backup'); store.open({ id: 'U', email: '' }); });
test('seznam vznikne sám, nezdvojuje, vrací koupené a mezi úkoly se neplete', () => {
  store.perform([{ type: 'buy', checklist: ['Mléko', 'Sůl'] }]); const g = store.shopList()!; expect(g.name).toBe('Nákup'); store.perform([{ type: 'buy', checklist: ['mléko', 'Pivo'] }]); expect(store.items(g.id)).toHaveLength(3);
  store.perform([{ type: 'bought', checklist: ['Mléko', 'Kečup'] }]); expect(store.toBuy().map((t) => t.title)).toEqual(['Sůl', 'Pivo']); expect(store.currentNote()!.text).toContain('Na seznamu není: Kečup'); store.undo(); expect(store.toBuy()).toHaveLength(3);
  store.bought(['Mléko']); store.buy(['Mléko']); expect(store.items(g.id)).toHaveLength(3); expect(store.toBuy()).toHaveLength(3);
  expect(store.active()).toHaveLength(0); expect(store.loose()).toHaveLength(0); expect(store.numbered()).toHaveLength(0); store.commitAdds([{ type: 'add', title: 'Lístek', checklist: ['Kečup'] }], g.id); expect(store.toBuy()).toHaveLength(4);
  store.editGroup(g.id, { deleted: true }); expect(store.active()).toHaveLength(0); expect(store.shopList()).toBeUndefined();
});
test('odkládání se počítá jednou za den a po odpovědi začne znovu', () => {
  store.commitAdds([{ type: 'add', title: 'Daně', date: today }]); const id = store.active()[0].id, t = () => store.get().tasks[id], back = () => store.set({ tasks: { ...store.get().tasks, [id]: { ...t(), due_date: today } } });
  store.patch(id, { due_date: addDays(today, 1) }); expect(t().moves).toBe(1); store.patch(id, { due_date: addDays(today, 5) }); expect(t().moves).toBe(1); store.patch(id, { due_date: today }); expect(t().moves).toBe(1); store.patch(id, { due_time: '10:00' }); expect(t().moves).toBe(1);
  store.change([{ ...t(), due_date: addDays(today, 1) }], ''); store.undo(); expect(t().moves).toBe(1);
  for (let i = 0; i < 2; i++) { back(); store.patch(id, { due_date: addDays(today, 1) }); } expect(store.stuck()).toHaveLength(1); store.saveSettings({ stuck: false }); expect(store.stuck()).toHaveLength(0); store.saveSettings({ stuck: true });
  back(); store.patch(id, { due_date: addDays(today, 2), moves: 0 }); expect(t().moves).toBe(0); expect(store.stuck()).toHaveLength(0);
});
test('záloha vrátí jen to, co chybí', () => {
  const g = store.addGroup('Práce')!; store.commitAdds([{ type: 'add', title: 'A', group: 'Práce' }, { type: 'add', title: 'B' }]); store.buy(['Pivo']); const json = backup.make(); expect(backup.compare(json).tasks).toHaveLength(0);
  const a = store.active().find((t) => t.title === 'A')!, b = store.active().find((t) => t.title === 'B')!; store.patch(b.id, { title: 'B2' }); store.editGroup(g, { deleted: true }); store.patch(a.id, { deleted: true });
  const f = backup.compare(json); expect(f.tasks.map((t) => t.title)).toEqual(['A']); backup.restore(f); expect(store.active().map((t) => store.groupName(t.group_id) + ':' + t.title).sort()).toEqual(['Nezařazené:B2', 'Práce:A']);
  store.open({ id: 'V', email: '' }); const n = backup.compare(json); expect(n.tasks).toHaveLength(3); backup.restore(n); expect(store.toBuy()).toHaveLength(1); expect(store.active().every((t) => t.owner === 'V' && t.id !== a.id)).toBe(true); expect(backup.compare(json).tasks).toHaveLength(0);
  expect(() => backup.compare('{"x":1}')).toThrow(); expect(() => backup.compare('x')).toThrow();
});
