// Aktualizace: aplikace sama zjistí novou verzi a nabídne jedno tlačítko.
import { useSyncExternalStore } from 'react';
import { App } from '@capacitor/app';
import { ANDROID, DESKTOP, native } from './device';

export interface Update { state: 'none' | 'loading' | 'ready' | 'installing' | 'error'; version?: string; percent?: number; error?: string; /** Telefon čeká na potvrzení, nebo se dlouho nic neděje. */ hint?: 'confirm' | 'stuck' }
let now: Update = { state: 'none' }, mine = '', last = 0; const subs = new Set<() => void>();
const set = (u: Update) => { now = u; subs.forEach((f) => f()); };
export const useUpdate = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => now, () => now);
export const version = () => mine;
let slow: ReturnType<typeof setTimeout> | undefined;
/** Když to v aplikaci nejde: soubor stáhne prohlížeč a člověk ho otevře. */
export const APK = 'https://github.com/LordParek/Ukolix/releases/latest/download/Ukolix-Android.apk';
export const updateText = (u: Update) => u.state === 'installing' ? (u.hint === 'confirm' ? 'Potvrďte instalaci v okně telefonu.' : u.hint === 'stuck' ? 'Telefon instalaci zdržuje. Zkuste ji stáhnout v prohlížeči.' : (u.percent ?? 0) >= 100 ? 'Instaluji. Aplikace se zavře, pak ji znovu otevřete.' : `Stahuji${u.percent ? ` ${u.percent} %` : ''}.`) : u.error || `Je tu nová verze ${u.version}.`;
const build = (v: string) => +(v.match(/(\d+)$/)?.[1] ?? 0);

export async function checkUpdate(force = false): Promise<void> {
  if (now.state === 'loading' || now.state === 'installing' || (!force && Date.now() - last < 30 * 60_000)) return; last = Date.now();
  if (DESKTOP) return window.ukolix!.checkUpdate();
  if (!ANDROID) return;
  try {
    const r = await fetch('https://api.github.com/repos/LordParek/Ukolix/releases/latest', { cache: 'no-store' }); if (!r.ok) throw new Error(String(r.status));
    const j = await r.json() as { tag_name: string; assets: { name: string }[] };
    if (build(j.tag_name) > build(mine) && j.assets.some((a) => a.name === 'Ukolix-Android.apk')) set({ state: 'ready', version: j.tag_name.slice(1), hint: now.hint, error: now.error }); else set({ state: 'none' });
  } catch { if (force) set({ state: 'error', error: 'Nejde zjistit, jestli je nová verze. Zkontrolujte internet.' }); }
}
export async function installUpdate(): Promise<void> {
  const version = now.version; set({ state: 'installing', version });
  if (DESKTOP) return window.ukolix!.installUpdate();
  clearTimeout(slow); try { await native.update({ tag: 'v' + version, ask: !!import.meta.env.VITE_LOCAL }); slow = setTimeout(() => { if (now.state === 'installing') set({ ...now, hint: 'stuck' }); }, 40_000); } catch (e) { set({ state: 'ready', version, error: (e as Error).message }); }
}
export async function startUpdates() {
  if (DESKTOP) { window.ukolix!.onUpdate(set); mine = window.ukolix!.version; return; } // počítač kontroluje hlavní proces
  if (!ANDROID) return;
  mine = (await App.getInfo()).version; native.addListener('update', (d) => { if (now.state !== 'installing') return; if (d.error) set({ state: 'ready', version: now.version, error: d.error, hint: 'stuck' }); else set({ ...now, ...(d.confirm ? { hint: 'confirm' as const } : { percent: d.percent }) }); });
  checkUpdate(); setInterval(checkUpdate, 30 * 60_000); App.addListener('resume', () => { if (now.state === 'installing' && now.hint) set({ state: 'ready', version: now.version, hint: 'stuck' }); checkUpdate(); });
}
