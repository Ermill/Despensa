// Lê o talão no próprio telemóvel. A fotografia não é guardada nem enviada.
// 1.º tenta o código QR fiscal (total e data exatos); 2.º lê o texto da fotografia.
import { readBarcodes, prepareZXingModule } from 'zxing-wasm/reader';
import { num } from './promos.js';

prepareZXingModule({ overrides: { locateFile: (f, p) => f.endsWith('.wasm') ? new URL('lib/zxing_reader.wasm', document.baseURI).href : p + f } });

// NIF de quem emite. O Intermarché tem uma empresa por loja: a app aprende quando a pessoa escolhe a loja.
export const NIFS = { 502011475: 'continente', 500829993: 'pingodoce', 502607920: 'auchan', 503340855: 'lidl', 516245708: 'aldi' };

// Especificação da AT (Portaria 195/2020): campos "X:valor" separados por "*".
// B (NIF do comprador) é ignorado de propósito.
export function lerQR(texto) {
  const c = {};
  for (const p of texto.split('*')) { const i = p.indexOf(':'); if (i > 0) c[p.slice(0, i)] = p.slice(i + 1); }
  if (!/^\d{9}$/.test(c.A || '') || !/^\d{8}$/.test(c.F || '') || !/^-?\d+\.\d{2}$/.test(c.O || '')) return null;
  if (c.E === 'A') return { anulado: true };
  const total = Math.abs(parseFloat(c.O)) * (c.D === 'NC' ? -1 : 1);
  return { nif: c.A, data: `${c.F.slice(0, 4)}-${c.F.slice(4, 6)}-${c.F.slice(6)}`, total, documento: c.A + '|' + c.G, devolucao: c.D === 'NC' };
}

async function tela(ficheiro, max, filtro = '') {
  const b = await createImageBitmap(ficheiro, { imageOrientation: 'from-image' });
  const e = Math.min(1, max / Math.max(b.width, b.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(b.width * e), height: Math.round(b.height * e) });
  const x = c.getContext('2d', { willReadFrequently: true });
  x.filter = filtro || 'none';
  x.drawImage(b, 0, 0, c.width, c.height);
  b.close();
  return { c, x };
}

export async function lerCodigos(ficheiro) {
  for (const [max, filtro] of [[1600, ''], [3200, ''], [2400, 'grayscale(1) contrast(1.6)']]) {
    const { c, x } = await tela(ficheiro, max, filtro);
    const r = await readBarcodes(x.getImageData(0, 0, c.width, c.height), { formats: ['QRCode'], tryHarder: true, maxNumberOfSymbols: 4 });
    const t = r.filter(q => q.isValid !== false && q.text).map(q => q.text);
    if (t.length) return t;
  }
  return [];
}

const LOJA_TXT = [[/continente|modelo|sonae/i, 'continente'], [/pingo\s*doce/i, 'pingodoce'], [/auchan/i, 'auchan'], [/lidl/i, 'lidl'], [/intermarch/i, 'intermarche'], [/\baldi\b/i, 'aldi']];
export function lerTexto(texto) {
  const linhas = texto.split('\n').map(l => l.trim()).filter(Boolean);
  const valor = l => { const m = l.match(/(\d{1,4}\s?[.,]\s?\d{2})(?!\d)/g); return m ? num(m.at(-1)) : null; };
  let total = null;
  for (const re of [/total\s*a\s*pagar/i, /^\W*total(?!\s*(de\s*)?(desc|poup|iva|art))/i, /multibanco|mb\s*way|cart[aã]o|visa/i]) {
    const l = linhas.filter(x => re.test(x) && !/sub\s*-?\s*total|poupan|desconto/i.test(x)).map(valor).filter(Boolean);
    if (l.length) { total = l.at(-1); break; }
  }
  let data = null;
  const iso = texto.match(/\b(20\d\d)[-/.](\d\d)[-/.](\d\d)\b/), pt = texto.match(/\b(\d\d)[-/.](\d\d)[-/.](20\d\d)\b/);
  if (iso) data = `${iso[1]}-${iso[2]}-${iso[3]}`; else if (pt) data = `${pt[3]}-${pt[2]}-${pt[1]}`;
  if (data && isNaN(new Date(data))) data = null;
  return { total, data, loja: LOJA_TXT.find(([re]) => re.test(texto))?.[1] || null };
}

let ocr;
async function reconhecer(ficheiro) {
  const { createWorker } = await import('tesseract.js');
  const lib = new URL('lib/', document.baseURI).href;
  ocr ??= createWorker('por', 1, { workerPath: lib + 'worker.min.js', corePath: lib + 'core', langPath: lib + 'lang', gzip: false, workerBlobURL: false, cacheMethod: 'none' })
    .catch(e => { ocr = null; throw e; });
  const { c } = await tela(ficheiro, 2200, 'grayscale(1) contrast(1.3)');
  return (await (await ocr).recognize(c)).data.text;
}

export const lerSoTexto = reconhecer;

export async function lerTalao(ficheiro, passo = () => {}) {
  passo('A procurar o código QR…');
  for (const t of await lerCodigos(ficheiro)) {
    const q = lerQR(t);
    if (q) return { ...q, modo: 'qr' };
  }
  passo('Sem código QR legível. A ler o texto…');
  return { ...lerTexto(await reconhecer(ficheiro)), modo: 'texto' };
}
