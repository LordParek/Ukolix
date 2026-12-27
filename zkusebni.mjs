// Zkušební verze v jednom souboru: node zkusebni.mjs cesta.html
import { build } from 'vite'; import react from '@vitejs/plugin-react'; import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
process.env.VITE_DEMO = '1';
await build({ configFile: false, base: './', logLevel: 'warn', plugins: [react()], publicDir: false, build: { target: 'es2022', outDir: '/tmp/zkusebni', emptyOutDir: true, assetsInlineLimit: 1e7, cssCodeSplit: false, rollupOptions: { output: { codeSplitting: false } } } });
const d = '/tmp/zkusebni/assets/', f = readdirSync(d), get = (e) => f.filter((x) => x.endsWith(e)).map((x) => readFileSync(d + x, 'utf8')).join('\n');
if (f.filter((x) => x.endsWith('.js')).length !== 1) throw new Error('víc souborů: ' + f);
writeFileSync(process.argv[2], `<title>Úkolix zkušební verze</title>
<meta name="claude:search" content="Aplikace na úkoly v češtině, zkušební verze. Úkoly se zapisují a upravují větami, třídí do skupin a zobrazují jako seznam nebo nástěnka. Má ranní shrnutí, večerní úklid a tmavý režim. Podobá se to-do listu.">
<meta name="claude:viewport-fit-sides" content="cover">
<style>${get('.css')}
:root{padding:0!important;padding-top:env(safe-area-inset-top,0px)!important}</style><div id="root"></div><script type="module">${get('.js').replace(/<\/script/gi, '<\\/script')}</script>`);
