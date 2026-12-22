// Liga o que está na lista ("leite meio gordo") às promoções lidas.
const VAZIAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'a', 'o', 'com', 'sem', 'em', 'para', 'ao', 'un', 'kg', 'g', 'gr', 'ml', 'l', 'cl']);
// Palavras que costumam vir antes do nome do produto ("Lombos de Bacalhau").
const FORMATOS = new Set(['capsula', 'pack', 'saco', 'lombo', 'posta', 'file', 'filete', 'perna', 'peito', 'bife', 'mini', 'preparado', 'embalagem', 'lata', 'coxa', 'medalhao', 'polpa']);

export function palavras(s) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/)
    .filter(p => p && !VAZIAS.has(p) && !/^\d/.test(p)).map(singular);
}
function singular(p) {
  if (p.length < 4 || !p.endsWith('s')) return p;
  if (/(oes|aes)$/.test(p)) return p.slice(0, -3) + 'ao';
  if (/[^aeiou]es$/.test(p) && /[rz]es$/.test(p)) return p.slice(0, -2);
  if (/ns$/.test(p)) return p.slice(0, -2) + 'm';
  if (/[aeo]is$/.test(p) && p.length > 4) return p.slice(0, -2) + 'l';
  return p.slice(0, -1);
}

const guardadas = new WeakMap();
function chaves(p) {
  let c = guardadas.get(p);
  if (!c) { const nome = palavras(p.nome), marca = palavras(p.marca || ''); guardadas.set(p, c = { nome, marca, tudo: new Set([...nome, ...marca]) }); }
  return c;
}
export function corresponde(pedido, promo) {
  const q = Array.isArray(pedido) ? pedido : palavras(pedido);
  if (!q.length) return false;
  const { nome, marca, tudo } = chaves(promo);
  if (!q.every(p => tudo.has(p))) return false;
  if (q.some(p => marca.includes(p))) return true;
  const i = nome.indexOf(q[0]);
  return i === 0 || (i > 0 && nome.slice(0, i).every(p => FORMATOS.has(p)));
}
export const contem = (q, p) => { const { tudo } = chaves(p); return q.every(x => { for (const y of tudo) if (y.startsWith(x)) return true; return false; }); };

// Variedades que não são "o normal": só servem se a pessoa as escrever.
const VARIEDADES = new Set('codorniz humido infantil bebe crianca cao gato racao condensado evaporado po soja aveia coco amendoa avela corporal descafeinado soluvel achocolatado cevada pate molho tempero caldo aroma essencia biologico bio gluten lactose proteina barrar congelado fumado polpa vinagre recarga amaciador toalhita trufa picante'.split(' '));
export const invulgar = (q, p) => { for (const x of chaves(p).tudo) if (VARIEDADES.has(x) && !q.includes(x)) return true; return false; };

// Que categorias de um site devem ter este produto? Pontua os dois últimos troços do endereço.
export function pontosCategoria(q, caminho) {
  const t = decodeURIComponent(caminho).replace(/\.html$/, '').split('/').filter(Boolean).slice(-2).map(palavras);
  const ult = t.at(-1) || [], pen = t.length > 1 ? t[0] : [];
  let s = 0;
  q.forEach((p, i) => { s += ult.includes(p) ? (i ? 2 : 3) : pen.includes(p) ? 1.5 : 0; });
  if (!s) return 0;
  if (!ult.includes(q[0]) && !pen.includes(q[0])) s -= .3; // "peito de frango" em "talho/frango"
  // Palavras a mais no troço que acertou afastam: "leite condensado e de coco" não é "leite".
  return s - 0.4 * (q.some(p => ult.includes(p)) ? ult : pen).filter(p => !q.includes(p)).length;
}
