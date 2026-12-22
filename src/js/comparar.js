// Compara a lista entre supermercados, com ou sem promoção.
import { palavras, corresponde, pontosCategoria, invulgar } from './procura.js';
import { tamanho, porUnidade } from './medidas.js';
import { futura, emVigor } from './promos.js';
import { todos } from './estado.js';

const cent = v => Math.round(v * 100) / 100;
export const chave = nome => palavras(nome).join(' ');

function moda(l) {
  const c = new Map(); for (const x of l) c.set(x, (c.get(x) || 0) + 1);
  return [...c].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0];
}
// Que produtos de uma loja servem para este pedido.
export function candidatos(item, produtos) {
  const q = palavras(item.nome);
  let l = produtos.filter(p => corresponde(q, p)), parecido = false;
  // Um nome comprido ("Leite UHT Meio Gordo Mimosa") raramente existe igual noutra loja: tira a marca e encurta.
  if (!l.length && q.length > 2) {
    const m = palavras(item.marca || ''), curto = q.filter(x => !m.includes(x));
    for (const n of [curto.length, 3, 2]) {
      if (n >= 2 && n <= curto.length) l = produtos.filter(p => corresponde(curto.slice(0, n), p));
      if (l.length) { parecido = true; break; }
    }
  }
  const pts = new Map(), nota = p => { if (!p.cat) return 1; if (!pts.has(p.cat)) pts.set(p.cat, pontosCategoria(q, p.cat)); return pts.get(p.cat); };
  // Se há produtos na categoria certa, os outros (leite corporal, por exemplo) ficam de fora.
  if (l.some(p => p.cat && nota(p) >= 1.5)) l = l.filter(p => !p.cat || nota(p) >= 1);
  const normais = l.filter(p => !invulgar(q, p));
  if (normais.length) l = normais;
  return { l, parecido };
}

// porLoja: { continente: [produtos], ... }
export function ofertas(item, porLoja) {
  const lojas = Object.keys(porLoja), cand = {};
  for (const k of lojas) cand[k] = candidatos(item, porLoja[k].filter(p => emVigor(p) && !futura(p)));
  const todas = lojas.flatMap(k => cand[k].l.filter(p => p.tam));
  const fixos = lojas.map(k => porLoja[k].find(p => p.id === item.fix?.[k])).filter(Boolean);
  // Tamanho a comparar: o que a pessoa escreveu, o do produto escolhido, ou o mais comum nas lojas.
  let alvo = tamanho(item.nome) || fixos.find(p => p.tam)?.tam;
  if (!alvo && todas.length) {
    const u = moda(todas.map(p => p.tam.u));
    alvo = { v: moda(todas.filter(p => p.tam.u === u).map(p => +p.tam.v.toPrecision(2))), u };
  }
  const q = item.q || 1, r = {};
  for (const k of lojas) {
    const avaliar = p => {
      const un = porUnidade(p), igual = p.tam && alvo && p.tam.u === alvo.u;
      const perto = igual && p.tam.v / alvo.v > .45 && p.tam.v / alvo.v < 2.2;
      // Custo do mesmo tamanho em todas as lojas, para a comparação ser justa.
      return { p, perto: perto || !alvo, custo: cent((igual ? un * alvo.v : p.preco) * q), certo: !!igual };
    };
    const fixo = fixos.find(p => p.loja === k);
    const l = cand[k].l.map(avaliar).sort((a, b) => (b.perto - a.perto) || (b.certo - a.certo) || a.custo - b.custo);
    // Entre quase iguais (5%), prefere a embalagem que custa menos dinheiro na caixa.
    const bom = l[0]?.perto ? l.filter(x => x.perto && x.certo === l[0].certo && x.custo <= l[0].custo * 1.05).sort((a, b) => a.p.preco - b.p.preco)[0] : null;
    const melhor = fixo ? { ...avaliar(fixo), fixo: true } : bom || (l[0] && !l[0].p.tam ? l[0] : null);
    if (melhor || l.length) r[k] = { melhor: melhor && { ...melhor, parecido: cand[k].parecido && !fixo }, l };
  }
  return { alvo, lojas: r };
}
export const melhorDe = o => Object.values(o.lojas).map(x => x.melhor).filter(Boolean).sort((a, b) => a.custo - b.custo)[0] || null;

export function plano(itens, porLoja, ver = i => ofertas(i, porLoja)) {
  const o = itens.map(i => ({ i, o: ver(i) })).map(x => ({ ...x, m: melhorDe(x.o) }));
  const com = o.filter(x => x.m), sem = o.filter(x => !x.m).map(x => x.i);
  const lojas = Object.keys(porLoja).map(k => {
    const aqui = com.filter(x => x.o.lojas[k]?.melhor), fora = com.filter(x => !x.o.lojas[k]?.melhor);
    const total = cent(aqui.reduce((s, x) => s + x.o.lojas[k].melhor.custo, 0)), resto = cent(fora.reduce((s, x) => s + x.m.custo, 0));
    return { k, total, resto, tudo: cent(total + resto), tem: aqui.length, fora: fora.map(x => x.i) };
  }).filter(l => l.tem).sort((a, b) => a.tudo - b.tudo || b.tem - a.tem);
  const grupos = {};
  for (const x of com) (grupos[x.m.p.loja] ??= []).push({ i: x.i, m: x.m });
  return { lojas, sem, com: com.length, grupos, dividido: cent(com.reduce((s, x) => s + x.m.custo, 0)) };
}

// Última compra deste produto (qualquer loja) e a diferença para o preço de agora.
export function ultima(item) {
  const c = chave(item.nome);
  return todos('preco').filter(r => r.chave === c).sort((a, b) => b.data.localeCompare(a.data) || b.u - a.u)[0] || null;
}
export function variacao(antes, agora) {
  if (!antes || !agora) return null;
  const a = antes.tam && agora.tam && antes.tam.u === agora.tam.u, ta = a && antes.tam.n * antes.tam.v, tb = a && agora.tam.n * agora.tam.v;
  if (a && Math.abs(ta / tb - 1) > .1) return { antes: cent(antes.preco / ta), agora: cent(agora.preco / tb), u: antes.tam.u, dif: cent(agora.preco / tb - antes.preco / ta) };
  return { antes: antes.preco, agora: agora.preco, u: null, dif: cent(agora.preco - antes.preco) };
}

// Procura o preço de cada produto nas linhas do talão, que vêm muito abreviadas ("LTE MG UHT 1L  0,89").
export function precosDoTalao(texto, itens) {
  const linhas = texto.split('\n').map(l => { const m = l.match(/(\d{1,3}\s?[.,]\s?\d{2})\s*[A-Z€]?\s*$/); return m && !/total|troco|multibanco|iva|desconto|poupan|cart[aã]o/i.test(l) ? { p: palavras(l.slice(0, m.index)), v: parseFloat(m[1].replace(/\s/g, '').replace(',', '.')), livre: true } : null; }).filter(l => l?.v > 0);
  const r = {};
  for (const i of itens) {
    const q = palavras(i.nome).slice(0, 4);
    const bate = (a, b) => a === b || (Math.min(a.length, b.length) >= 3 && (a.startsWith(b) || b.startsWith(a)));
    const melhor = linhas.filter(l => l.livre).map(l => ({ l, n: q.filter(x => l.p.some(y => bate(x, y))).length })).filter(x => x.n && l0(q, x)).sort((a, b) => b.n - a.n)[0];
    if (melhor) { melhor.l.livre = false; r[i.id] = melhor.l.v; }
  }
  return r;
}
const l0 = (q, x) => x.n >= Math.ceil(q.length / 2) && x.l.p.some(y => q[0].startsWith(y.slice(0, 3)) && y.length >= 3);
