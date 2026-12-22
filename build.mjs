import { build } from 'esbuild';
import { cp, mkdir, rm, readFile, writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';

const versao = process.env.VERSAO || '1.0.0';
await rm('www', { recursive: true, force: true });
await mkdir('www/lib/core', { recursive: true });
await mkdir('www/lib/lang', { recursive: true });
await build({
  entryPoints: { app: 'src/js/app.js' }, outdir: 'www', bundle: true, minify: true, format: 'esm', target: 'chrome100', charset: 'utf8',
  define: { __VERSAO__: JSON.stringify(versao), __REPO__: JSON.stringify(process.env.GITHUB_REPOSITORY || '') }
});
await build({ entryPoints: ['src/app.css'], outdir: 'www', bundle: true, minify: true, loader: { '.woff2': 'file', '.woff': 'empty' }, assetNames: 'lib/[name]' });
await cp('src/index.html', 'www/index.html');
await cp('node_modules/zxing-wasm/dist/reader/zxing_reader.wasm', 'www/lib/zxing_reader.wasm');
await cp('node_modules/tesseract.js/dist/worker.min.js', 'www/lib/worker.min.js');
for (const v of ['lstm', 'simd-lstm', 'relaxedsimd-lstm']) await cp(`node_modules/tesseract.js-core/tesseract-core-${v}.wasm.js`, `www/lib/core/tesseract-core-${v}.wasm.js`);
// Descomprimido: as ferramentas do Android alteram ficheiros .gz dentro da app.
await writeFile('www/lib/lang/por.traineddata', gunzipSync(await readFile('node_modules/@tesseract.js-data/por/4.0.0_best_int/por.traineddata.gz')));
console.log('www pronto, versão', versao);
