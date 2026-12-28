import { expect, test } from 'vitest';
Object.assign(globalThis, { localStorage: { d: {} as Record<string, string>, getItem(k: string) { return this.d[k] ?? null; }, setItem(k: string, v: string) { this.d[k] = v; }, removeItem(k: string) { delete this.d[k]; } } });
test('úkoly bez termínu se připomenou podle nastavení', async () => {
  const store = await import('../src/core/store'), { alarms } = await import('../src/core/device'); store.open({ id: 'u', email: '' }); const now = new Date('2026-12-28T14:00:00'), at = () => alarms(now).filter((a) => a.go === 'bezterminu').map((a) => a.at.toLocaleString('sv')).slice(0, 2);
  expect(at()).toEqual([]); store.commitAdds([{ type: 'add', title: 'Uklidit sklep' }]); expect(at()).toEqual(['2027-01-03 18:00:00', '2027-01-10 18:00:00']);
  store.saveSettings({ loose: { freq: 'monthly', day: 31, time: '19:30' } }); expect(at()).toEqual(['2026-12-31 19:30:00', '2027-01-31 19:30:00']);
  store.saveSettings({ loose: { freq: 'daily', day: 0, time: '09:00' } }); expect(at()[0]).toBe('2026-12-29 09:00:00'); store.saveSettings({ loose: null }); expect(at()).toEqual([]);
});
test('z ručních oprav se učí jen to, co souvisí', async () => {
  const store = await import('../src/core/store'); store.open({ id: 'u2', email: '' });
  store.learnFix('Zítra vezmu balíky na depo', { type: 'add', title: 'Vzít balíky na depo', date: '2026-12-29' }, { type: 'add', title: 'Odvézt balíky', group: 'Poštovní', date: '2026-12-29' });
  expect(store.fixesFor('Ve středu ráno vezmu balík na depo')).toEqual([{ veta: 'Zítra vezmu balíky na depo', ukol: { title: 'Odvézt balíky', group: 'Poštovní' } }]); expect(store.fixesFor('Zítra koupit žárovky')).toEqual([]);
  store.learnFix('Zítra umýt auto', { type: 'add', title: 'Umýt auto' }, { type: 'add', title: 'Umýt auto', date: '2026-12-30' }); expect(store.fixesFor('umýt auto')).toEqual([]); // změna termínu není ponaučení
});
test('bez reakce přijde připomínka ještě jednou a dost', async () => {
  const store = await import('../src/core/store'), dev = await import('../src/core/device'); store.open({ id: 'u3', email: '' }); store.saveSettings({ morning: null, evening: null, loose: null });
  const now = new Date(), due = new Date(now.getTime() + 3 * 36e5); due.setSeconds(0, 0); const p2 = (n: number) => String(n).padStart(2, '0'), day = `${due.getFullYear()}-${p2(due.getMonth() + 1)}-${p2(due.getDate())}`;
  store.commitAdds([{ type: 'add', title: 'Kolaudace', date: day, time: `${p2(due.getHours())}:${p2(due.getMinutes())}`, remind: 20 }]); const id = Object.keys(store.get().tasks)[0], min = (d: Date) => Math.round((d.getTime() - due.getTime()) / 6e4), at = (when = now) => dev.alarms(when).map((a) => min(a.at));
  expect(at()).toEqual([-20, 40]); expect(at(new Date(due.getTime() - 10 * 6e4))).toEqual([40]); expect(at(new Date(due.getTime() + 41 * 6e4))).toEqual([]);
  store.saveSettings({ again: 120 }); expect(at()).toEqual([-20, 100]); store.saveSettings({ again: null }); expect(at()).toEqual([-20]); store.saveSettings({ again: 60 });
  dev.leaveIt(id); expect(at()).toEqual([-20]); expect(store.get().tasks[id].due_date).toBe(day); // nechat být: termín zůstal, už neopakuje
  dev.moveBy(id, 60); const l = dev.alarms(now); expect(l).toHaveLength(2); expect(Math.round((l[0].at.getTime() - Date.now()) / 6e4)).toBeGreaterThanOrEqual(60); expect(l[1].at.getTime() - l[0].at.getTime()).toBe(36e5); expect(store.get().tasks[id].due_time).not.toBe(null);
  expect(dev.react('posunout', id)).toBe('pripominka/' + id); expect(dev.react('hotovo', id)).toBe(null); expect(at()).toEqual([]);
});
