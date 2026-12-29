// Aktualizace: aplikace sama zjistí novou verzi, připraví ji a nabídne jedno tlačítko.
import { useSyncExternalStore } from 'react';
import { App } from '@capacitor/app';
import { ANDROID, DESKTOP, native } from './device';
import mineNews from '../novinky.json';

export interface Update { state: 'none' | 'loading' | 'ready' | 'installing' | 'error'; version?: string; percent?: number; error?: string; /** Otevřelo se instalační okno telefonu. */ confirm?: boolean; /** Stačí znovu načíst, nic se neinstaluje. */ soft?: boolean }
export interface News { id: string; items: string[] }
let now: Update = { state: 'none' }, mine = '', last = 0, fresh: { version: string; items: string[] } = { version: '', items: [] }; const subs = new Set<() => void>(), tell = () => subs.forEach((f) => f());
const set = (u: Update) => { now = u; tell(); if (u.state === 'ready' && u.version) loadNews(u.version); }, sub = (f: () => void) => (subs.add(f), () => { subs.delete(f); });
export const useUpdate = () => useSyncExternalStore(sub, () => now, () => now);
/** Co přináší nová verze proti té nainstalované, i když se jich pár přeskočilo. */
export const useNews = () => useSyncExternalStore(sub, () => fresh.items, () => fresh.items);
export const version = () => mine, current: string[] = mineNews[0].items;
export const newer = (all: News[], had: News[] = mineNews) => { const ids = new Set(had.map((n) => n.id)); return all.filter((n) => !ids.has(n.id)).flatMap((n) => n.items); };
export const updateText = (u: Update) => u.state === 'installing' ? (u.soft ? 'Načítám novou verzi.' : u.confirm ? 'Potvrďte instalaci v okně telefonu.' : `Připravuji${u.percent ? ` ${u.percent} %` : ''}.`) : u.error || (u.soft ? `Nová verze ${u.version} je připravená.` : `Je tu nová verze ${u.version}.`);
const build = (v: string) => +(v.match(/(\d+)$/)?.[1] ?? 0);
async function loadNews(v: string) {
  if (fresh.version === v) return; fresh = { version: v, items: [] };
  try { const r = await fetch(`https://raw.githubusercontent.com/LordParek/Ukolix/v${v}/src/novinky.json`); if (!r.ok) return; fresh = { version: v, items: newer(await r.json()) }; tell(); } catch { fresh = { version: '', items: [] }; }
}

export async function checkUpdate(force = false): Promise<void> {
  if (now.state === 'loading' || now.state === 'installing' || (!force && Date.now() - last < 30 * 60_000)) return; last = Date.now();
  if (DESKTOP) return window.ukolix!.checkUpdate();
  if (!ANDROID) return;
  try {
    const { tag } = await native.latest();
    if (build(tag) <= build(mine)) return set({ state: 'none' });
    if (now.state === 'ready' && now.soft && now.version === tag.slice(1)) return;
    const { result } = await native.prepareContent({ tag }); if (result === 'vadna') return set({ state: 'none' });
    if (result === 'ok') return set({ state: 'ready', version: tag.slice(1), soft: true });
    set({ state: 'ready', version: tag.slice(1), error: now.error }); native.prepareUpdate({ tag }).catch(() => {}); // stáhne se předem, ťuknutí už jen otevře instalaci
  } catch { last = 0; if (force) set({ state: 'error', error: 'Nejde zjistit, jestli je nová verze. Zkontrolujte internet.' }); }
}
const WAIT = 'ukolix:povolit-instalaci';
export async function installUpdate(): Promise<void> {
  const { version, soft } = now; set({ state: 'installing', version });
  if (DESKTOP) return window.ukolix!.installUpdate();
  if (soft) { set({ state: 'installing', version, soft }); return native.applyContent().catch((e) => set({ state: 'ready', version, soft, error: e.message })); }
  try { const { allow } = await native.update({ tag: 'v' + version }); if (allow) { localStorage.setItem(WAIT, String(Date.now())); set({ state: 'ready', version, error: 'Povolte Úkolixu instalaci a vraťte se sem.' }); } else set({ ...now, confirm: true }); } catch (e) { set({ state: 'ready', version, error: (e as Error).message }); }
}
/** Po povolení v nastavení telefonu se pokračuje samo. Android přitom někdy aplikaci restartuje, proto se to pamatuje. */
async function goOn() {
  const at = +(localStorage.getItem(WAIT) ?? 0); if (!at || now.state !== 'ready') return; if (Date.now() - at > 10 * 60_000) return localStorage.removeItem(WAIT);
  if (!(await native.canInstall()).ok) return; localStorage.removeItem(WAIT); installUpdate();
}
/** Po aktualizaci jednou ukáže, co přinesla. */
let news: string[] = []; export const useDone = () => useSyncExternalStore(sub, () => news, () => news); export const hideDone = () => { news = []; tell(); };
function whatChanged() { try { const k = 'ukolix:novinky', had = localStorage.getItem(k), at = mineNews.findIndex((n) => n.id === had); localStorage.setItem(k, mineNews[0].id); if (had && at > 0) { news = mineNews.slice(0, at).flatMap((n) => n.items); tell(); } } catch { /* bez přehledu */ } }
export async function startUpdates() {
  if (DESKTOP || ANDROID) whatChanged();
  if (DESKTOP) { window.ukolix!.onUpdate(set); mine = window.ukolix!.version; return; } // počítač kontroluje hlavní proces
  if (!ANDROID) return;
  const here = await fetch('verze.json', { cache: 'no-store' }).then((r) => r.json()).catch(() => null); mine = here?.build ? `1.0.${here.build}` : (await App.getInfo()).version;
  setTimeout(() => { if (document.getElementById('root')?.childElementCount) native.contentOk(); }, 3000); // nový obsah se ukázal, už se nevrací
  native.addListener('update', (d) => { if (now.state === 'installing' && !now.confirm) set({ ...now, percent: d.percent }); });
  checkUpdate().then(goOn); setInterval(checkUpdate, 30 * 60_000);
  App.addListener('resume', () => { if (now.state === 'installing' && now.confirm) set({ state: 'ready', version: now.version, error: 'Instalace se nedokončila. Ťukněte znovu na Aktualizovat.' }); goOn(); checkUpdate(); });
}
