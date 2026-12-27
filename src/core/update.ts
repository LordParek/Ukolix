// Aktualizace: aplikace sama zjistí novou verzi a nabídne jedno tlačítko.
import { useSyncExternalStore } from 'react';
import { App } from '@capacitor/app';
import { ANDROID, DESKTOP, native } from './device';

export interface Update { state: 'none' | 'loading' | 'ready' | 'installing' | 'error'; version?: string; percent?: number; error?: string }
let now: Update = { state: 'none' }, mine = '', last = 0; const subs = new Set<() => void>();
const set = (u: Update) => { now = u; subs.forEach((f) => f()); };
export const useUpdate = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => now, () => now);
export const version = () => mine;
const build = (v: string) => +(v.match(/(\d+)$/)?.[1] ?? 0);

export async function checkUpdate(force = false): Promise<void> {
  if (now.state === 'loading' || now.state === 'installing' || (!force && Date.now() - last < 30 * 60_000)) return; last = Date.now();
  if (DESKTOP) return window.ukolix!.checkUpdate();
  if (!ANDROID) return;
  try {
    const r = await fetch('https://api.github.com/repos/LordParek/Ukolix/releases/latest', { cache: 'no-store' }); if (!r.ok) throw new Error(String(r.status));
    const j = await r.json() as { tag_name: string; assets: { name: string }[] };
    if (build(j.tag_name) > build(mine) && j.assets.some((a) => a.name === 'Ukolix-Android.apk')) set({ state: 'ready', version: j.tag_name.slice(1) }); else set({ state: 'none' });
  } catch { if (force) set({ state: 'error', error: 'Nejde zjistit, jestli je nová verze. Zkontrolujte internet.' }); }
}
export async function installUpdate(): Promise<void> {
  const version = now.version; set({ state: 'installing', version });
  if (DESKTOP) return window.ukolix!.installUpdate();
  try { await native.update({ tag: 'v' + version }); } catch (e) { set({ state: 'ready', version, error: (e as Error).message }); }
}
export async function startUpdates() {
  if (DESKTOP) { window.ukolix!.onUpdate(set); mine = window.ukolix!.version; return; } // počítač kontroluje hlavní proces
  if (!ANDROID) return;
  mine = (await App.getInfo()).version; native.addListener('update', (d) => { if (now.state === 'installing') set({ ...now, percent: d.percent }); });
  checkUpdate(); setInterval(checkUpdate, 30 * 60_000); App.addListener('resume', () => { if (now.state === 'installing') set({ state: 'ready', version: now.version }); checkUpdate(); });
}
