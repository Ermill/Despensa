// Cria src/lojas.json com as lojas das seis marcas em Portugal, a partir do OpenStreetMap (licença ODbL).
import { writeFile, readFile } from 'node:fs/promises';
const MARCAS = [[/continente/i, 'continente'], [/pingo\s*doce/i, 'pingodoce'], [/auchan/i, 'auchan'], [/\blidl\b/i, 'lidl'], [/intermarch/i, 'intermarche'], [/\baldi\b/i, 'aldi']];
const Q = `[out:json][timeout:180];area["ISO3166-1"="PT"][admin_level=2]->.pt;
(nwr["shop"~"^(supermarket|convenience)$"]["brand"~"continente|pingo ?doce|auchan|lidl|intermarch|aldi",i](area.pt);
 nwr["shop"~"^(supermarket|convenience)$"]["name"~"continente|pingo ?doce|auchan|lidl|intermarch|aldi",i](area.pt););out center tags;`;
const SERVIDORES = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass-api.de/api/interpreter'];
let dados;
for (const [i, url] of SERVIDORES.entries()) {
  if (i) await new Promise(r => setTimeout(r, 30000 * i));
  try {
    const r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(Q), headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Despensa/1.0 (+https://github.com/Ermill/Despensa)', Accept: '*/*' }, signal: AbortSignal.timeout(200000) });
    console.log(url, r.status);
    if (r.ok) { dados = await r.json(); if (dados.elements.length) break; }
  } catch (e) { console.log(url, String(e)); }
}
if (!dados?.elements?.length) throw new Error('Nenhum servidor respondeu');
const lojas = dados.elements.map(e => {
  const t = e.tags || {}, marca = MARCAS.find(([re]) => re.test(t.brand || '') )?.[1] || MARCAS.find(([re]) => re.test(t.name || ''))?.[1];
  const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
  if (!marca || lat == null) return null;
  const rua = [[t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' '), t['addr:city']].filter(Boolean).join(', ');
  return [marca, +lat.toFixed(5), +lon.toFixed(5), (t.name || t.brand).slice(0, 50), rua.slice(0, 70)];
}).filter(Boolean).sort((a, b) => a[0].localeCompare(b[0]) || a[1] - b[1] || a[2] - b[2]);
const conta = lojas.reduce((o, l) => (o[l[0]] = (o[l[0]] || 0) + 1, o), {});
console.log(lojas.length, conta);
const antes = await readFile('src/lojas.json', 'utf8').then(JSON.parse).catch(() => ({ lojas: [] }));
// Uma resposta incompleta não pode substituir uma lista boa.
if (Object.keys(conta).length < 6 || lojas.length < Math.max(500, antes.lojas.length * 0.8)) throw new Error('Lista incompleta');
await writeFile('src/lojas.json', JSON.stringify({ fonte: '© colaboradores do OpenStreetMap (ODbL)', data: new Date().toISOString().slice(0, 10), lojas }).replace(/\],\[/g, '],\n[') + '\n');
