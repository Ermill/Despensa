// Catálogo de preços lido pelo próprio telemóvel, pouco a pouco. Fica só aqui; nunca é publicado.
import { ler, gravar } from './estado.js';
import { LOJAS, lerPagina, emagrecer, diaLocal, ePromo } from './promos.js';
import { palavras, pontosCategoria } from './procura.js';

const DIA = 864e5, VALIDADE = 14;
export const catalogo = {}; // loja -> Map(id -> produto)
let indice = {}, lidas = {}; // loja -> { quando, cats }, caminho -> quando
export let versao = 0;

// De onde vem a lista de categorias de cada site (páginas permitidas pelo robots.txt).
const INDICES = {
  continente: { url: 'https://www.continente.pt/', re: /href="(?:https:\/\/www\.continente\.pt)?(\/supermercado\/[a-z0-9\/-]+\/)"/g, base: 'https://www.continente.pt', fora: /chocolates-de-natal|consumiveis/ },
  pingodoce: { url: 'https://www.pingodoce.pt/', re: /href="(?:https:\/\/www\.pingodoce\.pt)?(\/home\/produtos\/[^"?#]+)"/g, base: 'https://www.pingodoce.pt', fora: /\.html|as-nossas-marcas|natal|livraria|casa-e-eletro|parafarmacia|promocoes|alternativas-alimentares/ },
  auchan: { url: 'https://www.auchan.pt/sitemap_9-category.xml', re: /<loc>https:\/\/www\.auchan\.pt(\/pt\/(?:alimentacao|produtos-frescos|limpeza-e-cuidados-do-lar|bebidas-e-garrafeira|congelados|beleza-e-higiene|animais|o-mundo-do-bebe\/fraldas[^<]*?)\/[^<]*)<\/loc>/g, base: 'https://www.auchan.pt', fora: /marcas-mais|natal|especial-feira|maquilhagem/ }
};
export const temCatalogo = k => k in INDICES;

export async function abrirCatalogo() {
  indice = (await ler('indice')) || {}; lidas = (await ler('lidas')) || {};
  for (const k of Object.keys(LOJAS)) catalogo[k] = new Map(((await ler('cat:' + k)) || []).map(p => [p.id, p]));
  versao++;
}
export async function guardarCatalogo(loja) {
  const limite = Date.now() - 30 * DIA;
  for (const [id, p] of catalogo[loja]) if (p.visto < limite) catalogo[loja].delete(id);
  await gravar('cat:' + loja, [...catalogo[loja].values()]); await gravar('lidas', lidas);
}
function juntar(loja, produtos, cat) {
  const m = catalogo[loja];
  for (const p of produtos) {
    const a = m.get(p.id);
    // Guarda a categoria mais específica em que o produto apareceu.
    const c = cat && (!a?.cat || cat.length >= a.cat.length) ? cat : a?.cat;
    m.set(p.id, { ...p, visto: Date.now(), ...(c ? { cat: c } : {}) });
  }
  versao++;
}
export function produtos(loja) {
  const limite = Date.now() - VALIDADE * DIA, hoje = diaLocal(new Date());
  return [...(catalogo[loja]?.values() || [])].filter(p => p.visto > limite && (!p.ate || p.ate >= hoje));
}
export const promocoes = loja => produtos(loja).filter(p => ePromo(p) && Date.now() - p.visto < 7 * DIA);

export async function lerPromos(loja, url, obter) {
  const l = lerPagina(loja, new DOMParser().parseFromString(emagrecer(loja, await obter(url)), 'text/html'), url);
  juntar(loja, l); return l.length;
}
export async function atualizarIndice(loja, obter) {
  const I = INDICES[loja];
  if (!I || Date.now() - (indice[loja]?.quando || 0) < 30 * DIA) return;
  const h = await obter(I.url), cats = [...new Set([...h.matchAll(I.re)].map(m => m[1]))].filter(c => !I.fora.test(c));
  if (cats.length < 20) throw new Error('índice vazio');
  indice[loja] = { quando: Date.now(), cats }; await gravar('indice', indice);
}
export function categoriasPara(nome, loja, max = 2) {
  const q = palavras(nome);
  return (indice[loja]?.cats || []).map(c => ({ c, s: pontosCategoria(q, c) })).filter(x => x.s >= 1.5).sort((a, b) => b.s - a.s || a.c.length - b.c.length).slice(0, max).map(x => x.c);
}
export async function lerCategoria(loja, cat, obter) {
  const url = INDICES[loja].base + cat;
  lidas[loja + cat] = Date.now(); // mesmo que falhe, não insiste logo
  const l = lerPagina(loja, new DOMParser().parseFromString(emagrecer(loja, await obter(url)), 'text/html'), url);
  juntar(loja, l, cat); return l.length;
}
const idade = (loja, c) => Date.now() - (lidas[loja + c] || 0);
// Primeiro o que está na lista (de 20 em 20 horas); depois o resto do catálogo, por turnos.
export function porLer(loja, nomes, quantas) {
  if (!indice[loja]) return [];
  const urgentes = [...new Set(nomes.flatMap(n => categoriasPara(n, loja)))].filter(c => idade(loja, c) > 72e6);
  const cats = indice[loja].cats, folhas = cats.filter(c => !cats.some(x => x !== c && x.startsWith(c.replace(/\/?$/, '/'))));
  const resto = folhas.filter(c => !urgentes.includes(c) && idade(loja, c) > 7 * DIA).sort((a, b) => idade(loja, b) - idade(loja, a) || ordem(a) - ordem(b)).slice(0, quantas);
  return [...urgentes, ...resto];
}
// Na primeira volta, começa pelo que quase todas as casas compram.
const ESSENCIAIS = /leite|ovos|arroz|massa|pao|fruta|legume|talho|frango|carne|peixe|iogurte|queijo|manteiga|azeite|oleo|cafe|agua|papel|detergente|atum|conserva|cereais|acucar|farinha/;
const ordem = c => (ESSENCIAIS.test(c) ? 0 : 1);
export function progresso(loja) {
  const cats = indice[loja]?.cats || [], folhas = cats.filter(c => !cats.some(x => x !== c && x.startsWith(c.replace(/\/?$/, '/'))));
  return { n: catalogo[loja]?.size || 0, lidas: folhas.filter(c => idade(loja, c) < 10 * DIA).length, total: folhas.length };
}
export const quandoLida = loja => Math.max(0, ...[...(catalogo[loja]?.values() || [])].map(p => p.visto));
