import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** Otisk všeho, co je v telefonu mimo obsah. Když se nezmění, stačí v mobilu vyměnit obsah a nic se neinstaluje. */
function phonePart(): string {
  const h = createHash('sha256'), lock = JSON.parse(readFileSync('package-lock.json', 'utf8')).packages;
  const files = execSync('git ls-files android/app/src/main android/app/build.gradle android/build.gradle android/variables.gradle android/gradle/wrapper/gradle-wrapper.properties', { encoding: 'utf8' }).trim().split('\n').sort();
  for (const f of [...files, 'capacitor.config.json']) h.update(f).update('\0').update(readFileSync(f)).update('\0');
  for (const p of ['android', 'app', 'local-notifications']) h.update(`${p} ${lock[`node_modules/@capacitor/${p}`].version}`);
  return h.digest('hex').slice(0, 16);
}
const versionFile: Plugin = { name: 'verze', apply: 'build', generateBundle() { this.emitFile({ type: 'asset', fileName: 'verze.json', source: JSON.stringify({ build: +(process.env.VERSION_CODE ?? 0), native: phonePart() }) }); } };
export default defineConfig({ base: './', plugins: [react(), versionFile], build: { target: 'es2022', chunkSizeWarningLimit: 900 } });
