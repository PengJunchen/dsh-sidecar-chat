import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';

const output = new URL('../lib/', import.meta.url);
await mkdir(output, { recursive: true });
const shared = {
  bundle: true,
  write: false,
  legalComments: 'inline',
  target: 'es2022',
};
const host = await build({ ...shared, entryPoints: ['src/index.ts'], format: 'esm', platform: 'node' });
await writeFile(new URL('index.js', output), host.outputFiles[0].text);
const client = await build({
  ...shared,
  entryPoints: ['src/client/index.tsx'],
  format: 'cjs',
  jsx: 'automatic',
  platform: 'browser',
  packages: 'external',
  alias: { '@deepseek-ai/dsh-typert-protocol': '@deepseek-ai/cordis' },
});
await writeFile(new URL('client.js', output),
  'window.__ModuleLoader__.load({id:"dsh-sidecar-chat",factory(require){\n'
  + 'const module = { exports: {} };\n'
  + client.outputFiles[0].text
  + '\nreturn module.exports;\n}});\n');
