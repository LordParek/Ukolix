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
