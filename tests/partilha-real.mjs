// Dois "telemóveis" a partilhar pelo ntfy.sh verdadeiro. Corre só quando se pede (workflow «Testar a partilha»).
import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
http.createServer((q, r) => { const u = q.url.split('?')[0]; fs.readFile(path.join('www', u === '/' ? 'index.html' : u), (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[u === '/' ? 'html' : u.split('.').pop()] || 'application/octet-stream' }); r.end(b); }); }).listen(8097);
process.on('unhandledRejection', e => { console.log('0.0s ERRO', e.message.slice(0, 300)); process.exit(1); });
const b = await chromium.launch(), t0 = Date.now(), log = (...x) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...x);
async function tel(n) {
  const c = await b.newContext({ locale: 'pt-PT' }), p = await c.newPage();
  await c.route(/continente|pingodoce|auchan|lidl|aldi/, r => r.abort());
  p.on('response', async r => { if (/ntfy/.test(r.url())) log(n, r.request().method(), r.url().replace(/dsp[0-9a-f]+/, 'T'), r.status(), r.status() >= 400 ? (await r.text().catch(() => '')).slice(0, 200) : ''); });
  p.on('requestfailed', r => /ntfy/.test(r.url()) && log(n, 'FALHOU', r.method(), r.url().replace(/dsp[0-9a-f]+/, 'T'), r.failure()?.errorText));
  p.on('console', m => m.type() === 'error' && /ntfy|CORS/i.test(m.text()) && log(n, m.text().replace(/dsp[0-9a-f]+/g, 'T').slice(0, 300)));
  p.on('pageerror', e => log(n, 'ERRO', e.message));
  await p.goto('http://localhost:8097/'); await p.waitForSelector('.juntar'); return p;
}
const aba = (p, t) => p.click(`#menu [data-aba=${t}]`);
const junta = async (p, x) => { await aba(p, 'lista'); await p.fill('.juntar input', x); await p.press('.juntar input', 'Enter'); };
const ve = (p, x) => p.waitForFunction(x => document.querySelector('#ecra').textContent.includes(x), x, { timeout: 25000 }).then(() => true, () => false);
let mau = 0; const ok = (c, t) => { log(c ? 'ok' : 'NÃO', t); if (!c) mau = 1; };
const A = await tel('A'), B = await tel('B');
for (let i = 0; i < 40; i++) await junta(A, 'Antigo ' + i);
await aba(A, 'casa'); await A.fill('#meu-nome', 'Ana'); await A.press('#meu-nome', 'Tab'); await A.click('[data-a=criar-casa]'); const cod = await A.textContent('.codigo'); await A.click('.fechar');
await A.waitForTimeout(3000);
await aba(B, 'casa'); await B.click('[data-a=entrar]'); await B.fill('#c', cod); await B.click('form[data-f=codigo] .bt'); await aba(B, 'lista');
ok(await ve(B, 'Antigo 39') && await ve(B, 'Antigo 0'), 'o que A já tinha chega a B');
await junta(B, 'De B'); await aba(A, 'lista'); ok(await ve(A, 'De B'), 'B para A'); await junta(A, 'De A'); ok(await ve(B, 'De A'), 'A para B');
log('estado', await A.textContent('.topo'), '|', await B.textContent('.topo'));
await b.close(); process.exit(mau);
