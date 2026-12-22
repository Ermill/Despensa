// Tamanhos e preços por unidade: "6 x 1 lt", "emb. 500 gr", "12 Un", "0,85€/lt", "1 kg = 7,24".
const BASE = { kg: ['kg', 1], g: ['kg', .001], gr: ['kg', .001], grs: ['kg', .001], l: ['l', 1], lt: ['l', 1], lts: ['l', 1], dl: ['l', .1], cl: ['l', .01], ml: ['l', .001], un: ['un', 1], uni: ['un', 1], unid: ['un', 1], unidade: ['un', 1], unidades: ['un', 1], rolo: ['un', 1], rolos: ['un', 1], dose: ['un', 1], doses: ['un', 1], capsulas: ['un', 1], cápsulas: ['un', 1], saquetas: ['un', 1] };
const U = Object.keys(BASE).sort((a, b) => b.length - a.length).join('|');
const n = s => parseFloat(s.replace(',', '.'));
const arr = v => +v.toPrecision(4);
const medida = (v, u) => { const [b, f] = BASE[u.toLowerCase()]; return { v: arr(n(v) * f), u: b }; };
const FIM = '(?![a-zà-ú])';

export function tamanho(s) {
  if (!s) return null;
  let m = s.match(new RegExp(`(\\d+)\\s*[x×]\\s*(\\d+(?:[.,]\\d+)?)\\s*(${U})${FIM}`, 'i'));
  if (m && +m[1] > 0) { const t = medida(m[2], m[3]); return t.v > 0 ? { n: +m[1], ...t } : null; }
  const todas = [...s.matchAll(new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(${U})${FIM}`, 'gi'))].map(x => medida(x[1], x[2])).filter(t => t.v > 0);
  const t = todas.find(x => x.u !== 'un') || todas[0];
  return t ? { n: 1, ...t } : null;
}
// Devolve o preço de 1 kg, 1 litro ou 1 unidade.
export function lerUnidade(s) {
  if (!s) return null;
  let m = s.match(new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*€\\s*/\\s*(${U})${FIM}`, 'i'));
  if (m) { const t = medida('1', m[2]); return n(m[1]) > 0 ? { preco: n(m[1]) / t.v, u: t.u } : null; }
  m = s.match(new RegExp(`(\\d+(?:[.,]\\d+)?)?\\s*(${U})\\s*=\\s*(\\d+(?:[.,]\\d+)?)`, 'i'));
  if (m) { const t = medida(m[1] || '1', m[2]); return n(m[3]) > 0 ? { preco: n(m[3]) / t.v, u: t.u } : null; }
  return null;
}
export const porUnidade = p => p.tam ? p.preco / (p.tam.n * p.tam.v) : null;
const num = v => v.toLocaleString('pt-PT', { maximumFractionDigits: 2 });
export function dizer(t) {
  if (!t) return '';
  const um = t.u === 'un' ? num(t.v) + ' un.' : t.v < 1 ? num(t.v * 1000) + (t.u === 'kg' ? ' g' : ' ml') : num(t.v) + (t.u === 'kg' ? ' kg' : ' L');
  return t.n > 1 ? `${t.n} × ${um}` : um;
}
export const NOME_U = { kg: 'kg', l: 'litro', un: 'unidade' };
