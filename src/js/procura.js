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

export function corresponde(pedido, promo) {
  const q = palavras(pedido);
  if (!q.length) return false;
  const nome = palavras(promo.nome), marca = palavras(promo.marca || '');
  const tudo = new Set([...nome, ...marca]);
  if (!q.every(p => tudo.has(p))) return false;
  if (q.some(p => marca.includes(p))) return true;
  const i = nome.indexOf(q[0]);
  return i === 0 || (i > 0 && nome.slice(0, i).every(p => FORMATOS.has(p)));
}

export function melhores(pedido, promos, n = 3) {
  return promos.filter(p => corresponde(pedido, p)).sort((a, b) => a.preco - b.preco).slice(0, n);
}
