// Porovná modely na nahrávkách z datasetu FLEURS (čeština).
import { pipeline } from '@huggingface/transformers'; import { readFileSync } from 'node:fs'; import os from 'node:os';
const wav = (f) => { const b = readFileSync(f); let o = 12, fmt; for (;;) { const id = b.toString('latin1', o, o + 4), n = b.readUInt32LE(o + 4); if (id === 'fmt ') fmt = { t: b.readUInt16LE(o + 8), r: b.readUInt32LE(o + 12), bits: b.readUInt16LE(o + 22) }; if (id === 'data') { const s = b.subarray(o + 8, o + 8 + n), w = fmt.bits / 8, a = new Float32Array(s.length / w); for (let i = 0; i < a.length; i++) a[i] = fmt.t === 3 ? s.readFloatLE(i * 4) : s.readInt16LE(i * 2) / 32768; if (fmt.r !== 16000) throw Error('rate ' + fmt.r); return a; } o += 8 + n + (n & 1); } };
const n = (s) => s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean);
const dist = (a, b) => { let p = b.map((_, i) => i + 1); p.unshift(0); a.forEach((x, i) => { const c = [i + 1]; b.forEach((y, j) => c.push(Math.min(c[j] + 1, p[j + 1] + 1, p[j] + (x !== y)))); p = c; }); return p.at(-1); };
const rows = readFileSync('fl/test.tsv', 'utf8').trim().split('\n').map((l) => l.split('\t')).slice(0, 200).map((c) => ({ f: 'fl/test/' + c[1], t: c[3] })).map((r) => ({ ...r, a: wav(r.f) })).filter((r) => r.a.length < 16000 * 9).slice(0, 14);
console.log('CPU', os.cpus().length, os.cpus()[0].model, 'nahrávek', rows.length);
for (const [m, dtype] of [['onnx-community/whisper-small', 'q8'], ['onnx-community/whisper-large-v3-turbo', 'q8'], ['onnx-community/whisper-large-v3-turbo', { encoder_model: 'q4', decoder_model_merged: 'q4' }]]) {
  try { let t = Date.now(); const p = await pipeline('automatic-speech-recognition', m, { dtype }); const load = Date.now() - t; let e = 0, w = 0, ms = 0;
    for (const r of rows) { t = Date.now(); const o = await p(r.a, { language: 'czech', task: 'transcribe' }); ms += Date.now() - t; const a = n(r.t), b = n(o.text); e += dist(a, b); w += a.length; if (rows.indexOf(r) < 3) console.log('   ', r.t, '=>', o.text.trim()); }
    console.log(`VYSLEDEK ${m} ${JSON.stringify(dtype)}: chybných slov ${(100 * e / w).toFixed(1)} %, ${(ms / rows.length / 1000).toFixed(1)} s na větu, načtení ${(load / 1000).toFixed(0)} s, paměť ${(process.memoryUsage().rss / 1e9).toFixed(1)} GB`); await p.dispose(); } catch (x) { console.log('VYSLEDEK CHYBA', m, String(x).slice(0, 300)); }
}
