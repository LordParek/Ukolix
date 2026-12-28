import { beforeEach, expect, test, vi } from 'vitest';
const calls: string[] = []; let linked = true, serverUp = true;
const native = { calendars: async () => ({ granted: true, list: [{ id: '1', name: 'h', account: 'h', google: true, primary: true, synced: true }] }), saveEvent: async () => { calls.push('telefon zapsal'); return { id: '9' }; }, removeEvent: async ({ id }: { id: string }) => { calls.push('telefon smazal ' + id); }, setWidget: async () => {}, takeQueue: async () => ({ queue: '[]' }) };
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'android' }, registerPlugin: () => native }));
vi.mock('@capacitor/local-notifications', () => ({ LocalNotifications: new Proxy({}, { get: () => async () => ({ notifications: [], display: 'granted' }) }) }));
async function phone() {
  vi.resetModules(); calls.length = 0; const mem: Record<string, string> = {}; Object.assign(globalThis, { localStorage: { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; }, removeItem: (k: string) => { delete mem[k]; } }, location: { hash: '' } });
  const store = await import('../src/core/store'), device = await import('../src/core/device'); store.open({ id: 'u', email: '' });
  device.useServer(async (b: any) => { if (!serverUp) throw new Error('nejde'); calls.push('server ' + b.typ); return b.typ === 'stav' ? { moznost: true, google: linked, email: 'h', ics: '' } : { ok: true }; });
  store.commitAdds([{ type: 'add', title: 'Kolaudace', date: '2099-01-05', time: '09:00', calendar: true }]); const t = store.active()[0]; return { store, device, t, mem };
}
beforeEach(() => { linked = true; serverUp = true; });
test('telefon bez ověřeného propojení nepíše a po něm uklidí svou kopii', async () => {
  const { store, device, t, mem } = await phone(); mem['ukolix:kalendar:u'] = JSON.stringify({ [t.id]: { event: '7', sum: 'x' } });
  await device.soon(); expect(calls).toEqual([]); // ještě neproběhla synchronizace
  store.set({ online: true, dirty: {} }); await device.soon(); await device.soon();
  expect(calls).toContain('telefon smazal 7'); expect(calls).toContain('server zapsat'); expect(calls).not.toContain('telefon zapsal'); expect(mem['ukolix:kalendar:u']).toBe('{}');
});
test('bez propojení zapisuje telefon sám, při výpadku serveru počká', async () => {
  linked = false; const { store, device } = await phone(); store.set({ online: true, dirty: {} }); serverUp = false; await device.soon(); expect(calls).toEqual([]);
  serverUp = true; await device.soon(); expect(calls).toContain('telefon zapsal');
});
