// Přepis řeči přímo v počítači. Běží ve vlastním procesu, aby neblokoval okna.
// Model: NVIDIA Parakeet TDT 0.6B v3 (CC BY 4.0), převod sherpa-onnx.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const FROM = 'https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8/resolve/main/';
const FILES = [['tokens.txt', 93939, 'd58544679ea4bc6ac563d1f545eb7d474bd6cfa467f0a6e2c1dc1c7d37e3c35d'], ['joiner.int8.onnx', 6355277, 'cbd02f3696e9944970111fb439d9c3fd365a80374565f13f2b9c7007d253fc98'], ['decoder.int8.onnx', 11845274, '0222a86147299d4dee90edf95b6d13827edb42ad8b7c9cf0b2582f030937c0b5'], ['encoder.int8.onnx', 653312901, '75746d7d8c3c386eb12e4a853f97bc821c577f2635aba078777ed3466c5dfd2f']];
const TOTAL = FILES.reduce((a, f) => a + f[1], 0), dir = process.argv[2], tell = (m) => process.parentPort.postMessage(m);
const has = (f, size) => { try { return fs.statSync(path.join(dir, f)).size === size; } catch { return false; } };
let model, ready;

async function fetchFile([name, size, sum], before) {
  const to = path.join(dir, name), part = to + '.part'; let have = 0; try { have = fs.statSync(part).size; } catch { /* od začátku */ }
  if (have > size) { fs.rmSync(part); have = 0; }
  if (have < size) {
    const r = await fetch(FROM + name, { headers: have ? { range: `bytes=${have}-` } : {} }); if (!r.ok) throw new Error('Stažení češtiny se nepovedlo (' + r.status + ').');
    if (r.status !== 206) have = 0; const out = fs.createWriteStream(part, { flags: have ? 'a' : 'w' }); let last = 0;
    for await (const chunk of r.body) { if (!out.write(chunk)) await new Promise((ok) => out.once('drain', ok)); have += chunk.length; if (Date.now() - last > 400) { last = Date.now(); tell({ progress: (before + have) / TOTAL }); } }
    await new Promise((ok, no) => out.end((e) => (e ? no(e) : ok())));
  }
  const h = crypto.createHash('sha256'); for await (const c of fs.createReadStream(part)) h.update(c);
  if (h.digest('hex') !== sum) { fs.rmSync(part); throw new Error('Stažená čeština byla poškozená. Zkuste to znovu.'); }
  fs.renameSync(part, to);
}
async function prepare() {
  fs.mkdirSync(dir, { recursive: true }); let before = 0;
  for (const f of FILES) { if (!has(f[0], f[1])) await fetchFile(f, before); before += f[1]; }
  tell({ progress: 1 }); const sherpa = require('sherpa-onnx-node'), at = (f) => path.join(dir, f);
  model = new sherpa.OfflineRecognizer({ featConfig: { sampleRate: 16000, featureDim: 80 }, modelConfig: { transducer: { encoder: at('encoder.int8.onnx'), decoder: at('decoder.int8.onnx'), joiner: at('joiner.int8.onnx') }, tokens: at('tokens.txt'), numThreads: Math.max(2, Math.min(6, Math.floor(require('node:os').cpus().length / 2))), provider: 'cpu', modelType: 'nemo_transducer', debug: 0 } });
}
process.parentPort.on('message', async ({ data }) => {
  try {
    ready ??= prepare(); await ready; let text = '';
    if (data.pcm) { const raw = new Float32Array(data.pcm), pcm = new Float32Array(raw.length + 16000); pcm.set(raw, 8000); // půl vteřiny ticha okolo: bez něj model občas zkomolí celou větu
      const s = model.createStream(); s.acceptWaveform({ samples: pcm, sampleRate: 16000 }); model.decode(s); text = model.getResult(s).text.trim(); }
    tell({ id: data.id, text });
  } catch (e) { ready = undefined; tell({ id: data.id, error: /fetch|ENOTFOUND|network|terminated/i.test(String(e.message)) ? 'Čeština se musí jednou stáhnout z internetu a připojení teď nefunguje.' : String(e.message) }); }
});
