// A app instalada num Android (emulador) partilha com um segundo "telemóvel" pelo ntfy.sh verdadeiro.
// Corre só quando se pede (workflow «Testar no Android»).
import { chromium, _android } from 'playwright';
import { execSync } from 'node:child_process';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
http.createServer((q, r) => { const u = q.url.split('?')[0]; fs.readFile(path.join('www', u === '/' ? 'index.html' : u), (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[u === '/' ? 'html' : u.split('.').pop()] || 'application/octet-stream' }); r.end(b); }); }).listen(8097);
const t0 = Date.now(), log = (...x) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...x);
process.on('unhandledRejection', e => { log('ERRO', e.message.slice(0, 600)); process.exit(1); });
const ver = (n, p) => { p.on('console', m => m.type() === 'error' && log(n, 'consola:', m.text().replace(/dsp[0-9a-f]+/g, 'T').slice(0, 250))); p.on('pageerror', e => log(n, 'ERRO', e.message)); };
const aba = (p, t) => p.click(`#menu [data-aba=${t}]`);
const junta = async (p, x) => { await aba(p, 'lista'); await p.fill('.juntar input', x); await p.press('.juntar input', 'Enter'); await p.waitForFunction(x => document.querySelector('#ecra').textContent.includes(x), x); };
const ve = (p, x) => p.waitForFunction(x => document.querySelector('#ecra').textContent.includes(x), x, { timeout: 40000 }).then(() => true, () => false);
let mau = 0; const ok = (c, t) => { log(c ? 'ok' : 'NÃO', t); if (!c) mau = 1; };

const [d] = await _android.devices(); log('aparelho', d.model());
execSync('adb shell am start -n app.despensa.casa/.MainActivity');
const A = await (await d.webView({ pkg: 'app.despensa.casa' }, { timeout: 90000 })).page(); ver('A', A);
await A.waitForSelector('.juntar'); log('webview', await A.evaluate(() => navigator.userAgent.match(/Chrome\/\S+/)?.[0] + ' ' + location.origin));

const b = await chromium.launch(), c = await b.newContext({ locale: 'pt-PT' }), B = await c.newPage(); ver('B', B);
await c.route(/continente|pingodoce|auchan|lidl|aldi/, r => r.abort());
// O segundo participante corre no computador: o próprio programa de teste envia por ele.
await c.route(/ntfy\.sh/, async r => { const q = r.request(); if (q.method() !== 'POST') return r.continue(); const x = await fetch(q.url(), { method: 'POST', body: q.postData() }); await r.fulfill({ status: x.status, headers: { 'access-control-allow-origin': '*' }, body: await x.text() }); });
await B.goto('http://localhost:8097/'); await B.waitForSelector('.juntar');

for (let i = 0; i < 12; i++) await junta(A, 'Antigo ' + i);
await aba(A, 'casa'); await A.fill('#meu-nome', 'Ana'); await A.press('#meu-nome', 'Tab'); await A.click('[data-a=criar-casa]'); const cod = await A.textContent('.codigo'); await A.click('.fechar');
await A.waitForTimeout(6000); const casa = await A.textContent('#ecra'); ok(/Último envio/.test(casa) && !/Não consegui/.test(casa), 'o Android enviou'); log(casa.match(/(Último envio|Não consegui)[^.]*\./)?.[0]);
await aba(B, 'casa'); await B.click('[data-a=entrar]'); await B.fill('#c', cod); await B.click('form[data-f=codigo] .bt'); await aba(B, 'lista');
ok(await ve(B, 'Antigo 11') && await ve(B, 'Antigo 0'), 'o que o Android já tinha chega ao outro');
await junta(B, 'Vindo de B'); await aba(A, 'lista'); ok(await ve(A, 'Vindo de B'), 'do outro para o Android');
await junta(A, 'Vindo de A'); ok(await ve(B, 'Vindo de A'), 'do Android para o outro');
// Fechar e voltar a abrir a app: apanha o que mudou entretanto.
execSync('adb shell input keyevent KEYCODE_HOME'); await new Promise(r => setTimeout(r, 3000)); await junta(B, 'Com a app fechada'); await new Promise(r => setTimeout(r, 4000));
execSync('adb shell am start -n app.despensa.casa/.MainActivity'); ok(await ve(A, 'Com a app fechada'), 'recebe ao voltar à app');
execSync('adb exec-out screencap -p > ecra.png'); await b.close(); process.exit(mau);
