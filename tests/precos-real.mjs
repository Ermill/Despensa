// A app instalada num Android lê os preços verdadeiros e compara uma lista de exemplo.
import { _android } from 'playwright';
import { execSync } from 'node:child_process';
const t0 = Date.now(), log = (...x) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...x);
process.on('unhandledRejection', e => { log('ERRO', e.message.slice(0, 500)); process.exit(1); });
const [d] = await _android.devices();
execSync('adb shell pm clear app.despensa.casa && adb shell am start -n app.despensa.casa/.MainActivity');
const A = await (await d.webView({ pkg: 'app.despensa.casa' }, { timeout: 90000 })).page();
A.on('pageerror', e => log('ERRO', e.message)); A.on('console', m => m.type() === 'error' && log('consola', m.text().slice(0, 200)));
await A.waitForSelector('.juntar');
const LISTA = ['Leite meio gordo', 'Arroz', 'Ovos', 'Bananas', 'Azeite', 'Papel higiénico', 'Detergente loiça', 'Peito de frango', 'Café', 'Atum', 'Manteiga', 'Iogurtes gregos'];
for (const x of LISTA) { await A.fill('.juntar input', x); await A.press('.juntar input', 'Enter'); await A.waitForFunction(x => document.querySelector('#ecra').textContent.includes(x), x); }
const kv = k => A.evaluate(k => new Promise(r => { const q = indexedDB.open('despensa'); q.onsuccess = () => { const g = q.result.transaction('kv').objectStore('kv').get(k); g.onsuccess = () => r(g.result); }; }), k);
let passo = '';
for (let i = 0; i < 260; i++) { await A.waitForTimeout(2000); await A.click('#menu [data-aba=promos]'); const p = await A.textContent('#progresso'); if (p !== passo) { if (p.replace(/\d+/g, '') !== passo.replace(/\d+/g, '')) log(p); passo = p; } if (/^A ler o catálogo/.test(p) || (i > 20 && /^Lidos/.test(p))) break; }
for (const k of ['continente', 'pingodoce', 'auchan', 'lidl', 'aldi']) { const l = (await kv('cat:' + k)) || []; log(k, l.length, 'produtos,', l.filter(p => p.tam).length, 'com tamanho,', l.filter(p => p.antes || p.desc || p.semana).length, 'em promoção,', ((await kv('indice')) || {})[k]?.cats.length || 0, 'categorias'); }
await A.click('#menu [data-aba=lista]'); await A.waitForTimeout(1500);
for (const x of await A.$$eval('.item', l => l.map(e => e.innerText.replace(/\s+/g, ' ')))) log('  ', x);
await A.click('.partes [data-id=onde]'); await A.waitForTimeout(500); log((await A.innerText('#ecra')).replace(/\n+/g, ' | ').slice(0, 2600));
for (const x of ['Leite meio gordo', 'Papel higiénico', 'Ovos', 'Peito de frango', 'Café']) { await A.click('.partes [data-id=lista]'); const b = A.locator(`.item:has(b:text-is("${x}")) [data-a=ofertas]`); if (!await b.count()) { log('sem ofertas', x); continue; } await b.click(); log('##', x, '|', (await A.innerText('dialog')).replace(/Ver no site|Usado na comparação|Comparar com este/g, '').replace(/\n+/g, ' | ').slice(0, 900)); await A.click('dialog .fechar'); await A.waitForTimeout(300); }
execSync('adb exec-out screencap -p > ecra2.png'); process.exit(0);
