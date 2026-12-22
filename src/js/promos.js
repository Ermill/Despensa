// Leitura das promoções nas páginas públicas dos supermercados.
// Corre no telemóvel de cada pessoa: nada do que é lido é publicado.
// Só usa páginas permitidas pelo robots.txt de cada site (verificado em dez. 2026).

const C = 'https://www.continente.pt/supermercado/';
const P = 'https://www.pingodoce.pt/home/produtos/';
const A = 'https://www.auchan.pt/pt/';
const L = 'https://www.lidl.pt/';

export const LOJAS = {
  continente: { nome: 'Continente', cor: '#e2001a', folheto: 'https://folhetos.continente.pt/', paginas: [
    C + 'frutas-e-legumes/', C + 'mercearia/', C + 'laticinios-e-ovos/', C + 'congelados/', C + 'bebidas-e-garrafeira/', C + 'limpeza/' ] },
  pingodoce: { nome: 'Pingo Doce', cor: '#4c8c2b', folheto: 'https://www.pingodoce.pt/folhetos/', paginas: [
    P + 'promocoes', P + 'promocoes/poupe-esta-semana', P + 'frutas-e-vegetais', P + 'talho', P + 'peixaria', P + 'mercearia', P + 'limpeza' ] },
  auchan: { nome: 'Auchan', cor: '#d6180b', folheto: 'https://www.auchan.pt/pt/folhetos/', paginas: [
    A + 'campanhas/super-poupanca/', A + 'promocoes-exclusivas-auchan/', A + 'produtos-frescos/', A + 'alimentacao/mercearia/', A + 'alimentacao/produtos-lacteos/', A + 'limpeza-e-cuidados-do-lar/' ] },
  lidl: { nome: 'Lidl', cor: '#0050aa', folheto: 'https://www.lidl.pt/c/folhetos/s10020672', paginas: [
    L + 'c/mercearia-e-frescos/s10068374', L + 'h/frutas-e-legumes/h10071012', L + 'h/carne-e-aves/h10095752',
    L + 'h/queijos-laticinios-e-ovos/h10095761', L + 'h/padaria/h10096086', L + 'h/despensa/h10096095', L + 'h/limpeza-e-lar/h10096287' ] },
  // O Intermarché proíbe a leitura automática de todo o site: só abrimos o folheto.
  intermarche: { nome: 'Intermarché', cor: '#c8102e', folheto: 'https://www.intermarche.pt/', paginas: [] },
  aldi: { nome: 'Aldi', cor: '#00549f', folheto: 'https://www.aldi.pt/folheto.html', paginas: [
    'https://www.aldi.pt/oportunidades-da-semana.html' ] }
};

const txt = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
export const num = s => {
  if (typeof s === 'number') return s;
  const m = String(s ?? '').replace(/\s/g, '').match(/\d+(?:[.,]\d{1,2})?/);
  return m ? parseFloat(m[0].replace(',', '.')) : null;
};
const json = s => { try { return JSON.parse(s); } catch { return null; } };
const cent = n => Math.round(n * 100) / 100;
const abs = (href, base) => { try { return new URL(href, base).href; } catch { return base; } };

function promo(loja, o) {
  if (!o.nome || !(o.preco > 0)) return null;
  const antes = o.antes > o.preco ? cent(o.antes) : null;
  const desc = antes ? Math.round((1 - o.preco / antes) * 100) : (o.desc || null);
  return { id: loja + ':' + o.id, loja, nome: o.nome, marca: o.marca || '', emb: o.emb || '', preco: cent(o.preco), antes, desc, ate: o.ate || null, de: o.de || null, nota: o.nota || '', url: o.url };
}

const leitores = {
  continente(d, base) {
    return [...d.querySelectorAll('.product-tile[data-product-tile-impression]')].map(t => {
      const i = json(t.getAttribute('data-product-tile-impression'));
      const badge = t.querySelector('.ct-product-tile-badge--promotional');
      if (!i || !badge) return null;
      const alt = badge.querySelector('img')?.getAttribute('alt') || '';
      const antes = num((alt.match(/(\d+[.,]\d\d)\s*€/) || [])[1]);
      const pct = num((alt.match(/(\d+)\s*%/) || txt(badge).match(/(\d+)\s*%/) || [])[1]);
      // "PVP Recomendado" não é o preço anterior da loja: a app diz isso ao lado do preço.
      return promo('continente', { id: i.id, nome: i.name, marca: i.brand, preco: i.price, antes, desc: pct, nota: /recomendado/i.test(alt) ? 'face ao PVP recomendado' : '',
        emb: txt(t.querySelector('.pwc-tile--quantity')), url: abs(t.querySelector('a[href*="/produto/"]')?.getAttribute('href'), base) });
    });
  },
  pingodoce(d, base) {
    return [...d.querySelectorAll('.product-tile-pd')].map(t => {
      const i = json(t.getAttribute('data-gtm-info'))?.items?.[0];
      const antes = num(t.querySelector('.strike-through .value')?.getAttribute('content'));
      if (!i || !antes) return null;
      return promo('pingodoce', { id: i.item_id, nome: i.item_name, marca: i.item_brand, preco: num(t.querySelector('.sales .value')?.getAttribute('content')) ?? i.price, antes,
        emb: txt(t.querySelector('.product-unit')), ate: dataAte(txt(t.querySelector('.promo-message'))),
        url: abs(t.querySelector('a[href]')?.getAttribute('href'), base) });
    });
  },
  auchan(d, base) {
    return [...d.querySelectorAll('.product-tile[data-gtm-new]')].map(t => {
      const i = json(t.getAttribute('data-gtm-new'));
      const pct = num((txt(t.querySelector('[class*="auc-promo--discount"]')).match(/(\d+)\s*%/) || [])[1]);
      const desconto = num(i?.discount) || 0;
      if (!i || (!desconto && !pct)) return null;
      const cheio = num(i.price);
      const atual = num(json(t.getAttribute('data-gtm'))?.price) ?? cent(cheio - desconto);
      // Em artigos ao quilo os dois campos usam unidades diferentes; aí só mostramos a percentagem.
      const mesma = Math.abs(cheio - desconto - atual) < 0.02;
      return promo('auchan', { id: i.item_id, nome: frase(i.item_name), marca: frase(i.item_brand || ''), preco: atual, antes: mesma ? cheio : null, desc: pct || Math.round(desconto / cheio * 100),
        url: abs(t.querySelector('a[href*=".html"]')?.getAttribute('href'), base) });
    });
  },
  lidl(d, base) {
    return [...d.querySelectorAll('[data-grid-data]')].map(t => {
      const i = json(t.getAttribute('data-grid-data'));
      if (!i) return null;
      const base0 = { id: i.productId, nome: i.keyfacts?.title || i.fullTitle, marca: i.brand?.name || '', url: abs(i.canonicalUrl, base),
        de: diaUnix(i.storeStartDate), ate: diaUnix(i.storeEndDate) };
      const plus = i.lidlPlus?.[0];
      if (plus?.price?.price) return promo('lidl', { ...base0, preco: plus.price.price, desc: num((String(plus.highlightText || '').match(/(\d+)\s*%/) || [])[1]), emb: plus.price.packaging?.text, nota: 'só com Lidl Plus' });
      const p = i.price;
      if (!p?.discount?.showDiscount) return null;
      return promo('lidl', { ...base0, preco: p.price, antes: p.oldPrice || p.discount.deletedPrice, desc: p.discount.percentageDiscount, emb: p.packaging?.text });
    });
  },
  aldi(d, base) {
    let de = null;
    return [...d.querySelectorAll('h2, .product-tile')].map(t => {
      if (t.tagName === 'H2') { const m = /a partir de/i.test(txt(t)) && dataAte(txt(t)); if (m) de = m; return null; }
      const a = t.querySelector('a[href*="/produto-detalhe/"]');
      if (!a) return null;
      const antes = num(txt(t.querySelector('[data-testid="tag-cross-price"]')));
      return promo('aldi', { id: (a.getAttribute('href').match(/-(\d+)\.html/) || [])[1], nome: txt(t.querySelector('[data-testid="product-name"]')), marca: txt(t.querySelector('[data-testid="brand-name"]')),
        preco: num(txt(t.querySelector('[data-testid="tag-current-price-amount"]'))), antes, de, emb: txt(t.querySelector('[data-testid="tag-sales-unit"]')), url: abs(a.getAttribute('href'), base) });
    });
  }
};

const diaUnix = s => s ? diaLocal(new Date(s * 1000)) : null;
export const diaLocal = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const frase = s => s === s.toUpperCase() ? s.charAt(0) + s.slice(1).toLowerCase() : s;

// "Promoção até 27/12" -> "2026-12-27"
export function dataAte(s, hoje = new Date()) {
  const m = s.match(/(\d{1,2})\/(\d{1,2})/);
  if (!m) return null;
  let ano = hoje.getFullYear();
  if (+m[2] < hoje.getMonth() + 1 - 6) ano++;
  return `${ano}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

export function lerPagina(loja, documento, base) {
  const vistos = new Map();
  for (const p of leitores[loja](documento, base)) if (p && !vistos.has(p.id)) vistos.set(p.id, p);
  return [...vistos.values()];
}

const espera = ms => new Promise(r => setTimeout(r, ms));

// obter(url) devolve o HTML. Uma página de cada vez, com pausa, para não sobrecarregar os sites.
export async function recolher(loja, obter, avisar = () => {}, pausa = 1200) {
  const todas = new Map();
  let falhas = 0;
  for (const url of LOJAS[loja].paginas) {
    try {
      const doc = new DOMParser().parseFromString(await obter(url), 'text/html');
      for (const p of lerPagina(loja, doc, url)) if (!todas.has(p.id)) todas.set(p.id, p);
    } catch { falhas++; }
    avisar();
    await espera(pausa);
  }
  return { promos: [...todas.values()], falhas, total: LOJAS[loja].paginas.length };
}

export const emVigor = (p, hoje = diaLocal(new Date())) => !p.ate || p.ate >= hoje;
export const futura = (p, hoje = diaLocal(new Date())) => !!p.de && p.de > hoje;
