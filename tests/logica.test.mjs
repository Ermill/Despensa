import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { build } from 'esbuild';
import { lerPagina, dataAte, emVigor, futura, LOJAS } from '../src/js/promos.js';
import { corresponde, melhores } from '../src/js/procura.js';
import { cifrar, decifrar, derivar, novoCodigo, codigoValido, impressao } from '../src/js/sinc.js';
import { registos, orcamento, resumo, maisRecente } from '../src/js/estado.js';
import { lojasPerto, pedido } from '../src/js/perto.js';

const r = await build({ entryPoints: ['src/js/talao.js'], bundle: true, write: false, format: 'esm', platform: 'node', external: ['tesseract.js', 'zxing-wasm/reader'] });
const cod = r.outputFiles[0].text.replace(/import .*zxing-wasm\/reader";/, 'const readBarcodes=0, prepareZXingModule=()=>{};');
const { lerQR, lerTexto } = await import('data:text/javascript,' + encodeURIComponent(cod));

const doc = h => parseHTML('<html><body>' + h + '</body></html>').document;
const at = o => JSON.stringify(o).replace(/"/g, '&quot;');

test('Continente: PVP recomendado e desconto imediato', () => {
  const t = (id, nome, preco, alt, pct) => `<div class="product-tile" data-product-tile-impression="${at({ id, name: nome, price: preco, brand: 'X' })}">${alt ? `<div class="ct-product-tile-badge--promotional"><img alt="${alt}"><span>${pct}</span> %</div>` : ''}<a href="https://www.continente.pt/produto/a-${id}.html"></a><p class="pwc-tile--quantity">emb. 1 L</p></div>`;
  const p = lerPagina('continente', doc(t('1', 'Iogurte', 3.89, 'PVP Recomendado: 5,51€/un', 25) + t('2', 'Alface', 0.89, 'Desconto Imediato: 18%', 15) + t('3', 'Sal', 1)), 'https://www.continente.pt/');
  assert.equal(p.length, 2);
  assert.deepEqual([p[0].antes, p[0].desc, p[0].nota], [5.51, 29, 'face ao PVP recomendado']);
  assert.deepEqual([p[1].antes, p[1].desc, p[1].nota], [null, 18, '']);
});
test('Pingo Doce: preço, preço anterior e validade', () => {
  const p = lerPagina('pingodoce', doc(`<div class="product-tile-pd" data-gtm-info="${at({ items: [{ item_id: '9', item_name: 'Papel Higiénico', item_brand: 'PD', price: 5.99 }] })}"><a href="/x.html"></a><span class="sales"><span class="value" content="5.99"></span></span><span class="strike-through"><span class="value" content="6.29"></span></span><span class="promo-message">Promoção até 27/12</span></div>`), 'https://www.pingodoce.pt/home');
  assert.equal(p[0].preco, 5.99); assert.equal(p[0].antes, 6.29); assert.match(p[0].ate, /-12-27$/); assert.equal(p[0].url, 'https://www.pingodoce.pt/x.html');
});
test('Auchan: artigo ao quilo não mostra preço anterior errado', () => {
  const t = (n, b, c) => `<div class="product-tile" data-gtm="${at({ price: c })}" data-gtm-new="${at(n)}">${b ? `<div class="auc-promo--discount--red">-${b}%</div>` : ''}<a href="/a/1.html"></a></div>`;
  const p = lerPagina('auchan', doc(t({ item_id: '1', item_name: 'CLEMENTINA KG', price: '0.40', discount: '0.04' }, 10, '1.79') + t({ item_id: '2', item_name: 'CHOCOLATE', price: '3.59', discount: '0.90' }, 0, '2.69') + t({ item_id: '3', item_name: 'SAL', price: '1', discount: '0' }, 0, '1')), 'https://www.auchan.pt/');
  assert.deepEqual(p.map(x => [x.nome, x.preco, x.antes, x.desc]), [['Clementina kg', 1.79, null, 10], ['Chocolate', 2.69, 3.59, 25]]);
});
test('Lidl: datas e preço Lidl Plus', () => {
  const t = o => `<div data-grid-data="${at(o)}"></div>`;
  const base = { canonicalUrl: '/p/a', storeStartDate: 1798243200, storeEndDate: 1798415999 };
  const p = lerPagina('lidl', doc(t({ ...base, productId: 1, fullTitle: 'Laranja', price: { price: 3.29, oldPrice: 4.49, discount: { showDiscount: true, percentageDiscount: 26 } } }) + t({ ...base, productId: 2, fullTitle: 'Pão', lidlPlus: [{ price: { price: .55 }, highlightText: '-26%' }] })), 'https://www.lidl.pt/');
  assert.equal(p[0].antes, 4.49); assert.equal(p[0].ate, '2026-12-27'); assert.equal(p[0].de, '2026-12-26');
  assert.equal(p[1].nota, 'só com Lidl Plus'); assert.equal(p[1].desc, 26);
  assert.ok(futura(p[0], '2026-12-22')); assert.ok(!emVigor(p[0], '2026-12-28'));
});
test('Aldi: preço cortado e data de início', () => {
  const t = (id, n, p, a) => `<div class="product-tile"><h2 data-testid="product-name">${n}</h2><span data-testid="tag-current-price-amount">${p}</span>${a ? `<span data-testid="tag-cross-price">${a}</span>` : ''}<a href="https://www.aldi.pt/produto-detalhe/x-${id}.html"></a></div>`;
  const p = lerPagina('aldi', doc('<h2>A partir de 2ªF 21/12</h2>' + t(1, 'Manga', '1.99') + '<h2>A partir de Sáb. 26/12</h2><h2>Frescos</h2>' + t(2, 'Picanha', '8.99', '11.69')), 'https://www.aldi.pt/');
  assert.match(p[0].de, /12-21$/); assert.match(p[1].de, /12-26$/); assert.equal(p[1].antes, 11.69);
});
test('datas de promoção que passam o ano', () => {
  assert.equal(dataAte('até 03/01', new Date(2026, 11, 28)), '2027-01-03');
  assert.equal(dataAte('até 27/12', new Date(2026, 11, 22)), '2026-12-27');
});
test('Intermarché nunca é lido automaticamente', () => assert.deepEqual(LOJAS.intermarche.paginas, []));

test('ligação entre a lista e as promoções', () => {
  const c = (a, nome, marca = '') => corresponde(a, { nome, marca });
  assert.ok(c('leite', 'Leite UHT Meio Gordo')); assert.ok(!c('leite', 'Tablete de Chocolate de Leite'));
  assert.ok(c('bacalhau', 'Lombos de Bacalhau')); assert.ok(c('café', 'Cápsulas de Café Sical')); assert.ok(c('ovo', 'Ovos do Solo Classe M/L'));
  assert.ok(c('laranjas', 'Laranja Nacional')); assert.ok(c('skip', 'Detergente Roupa', 'SKIP')); assert.ok(c('pães', 'Pão de Forma')); assert.ok(!c('pão', 'Pão-de-Ló'.replace('Pão', 'Bolo')));
  assert.ok(c('iogurtes gregos', 'Iogurte Grego Natural')); assert.ok(!c('arroz', 'Bolachas de Arroz')); assert.ok(!c('', 'x'));
  assert.equal(melhores('leite', [{ nome: 'Leite A', preco: 2 }, { nome: 'Leite B', preco: 1 }], 1)[0].nome, 'Leite B');
});

const QR = 'A:500829993*B:999999990*C:PT*D:FS*E:N*F:20261222*G:FS 01/123*H:ABCD1234-123*I1:PT*I7:20.00*I8:4.60*N:4.60*O:24.60*Q:abcd*R:0000';
test('código QR fiscal', () => {
  const q = lerQR(QR);
  assert.deepEqual([q.nif, q.data, q.total], ['500829993', '2026-12-22', 24.6]);
  assert.ok(!JSON.stringify(q).includes('999999990'), 'o NIF do comprador não é guardado');
  assert.equal(lerQR(QR.replace('D:FS', 'D:NC')).total, -24.6);
  assert.deepEqual(lerQR(QR.replace('E:N', 'E:A')), { anulado: true });
  assert.equal(lerQR('https://exemplo.pt'), null);
});
test('texto do talão', () => {
  const t = lerTexto('PINGO DOCE\nLeite 0,89\nSUBTOTAL 30,00\nTOTAL DESCONTOS 2,50\nTOTAL A PAGAR 27,50\nMultibanco 27,50\n2026-12-20 18:22');
  assert.deepEqual(t, { total: 27.5, data: '2026-12-20', loja: 'pingodoce' });
  assert.equal(lerTexto('LIDL\nTotal 12,34\n21.12.2026').data, '2026-12-21');
  assert.equal(lerTexto('nada').total, null);
});

test('partilha cifrada', async () => {
  const c = novoCodigo(); assert.ok(codigoValido(c)); assert.ok(!codigoValido('olá'));
  const a = await derivar(c), b = await derivar(c), z = await derivar(novoCodigo());
  assert.equal(a.topico, b.topico); assert.notEqual(a.topico, z.topico); assert.ok(a.topico.length <= 64 && !c.includes(a.topico));
  const u = await cifrar(a.chave, { r: [{ nome: 'segredo' }] });
  assert.deepEqual(await decifrar(b.chave, u), { r: [{ nome: 'segredo' }] });
  await assert.rejects(decifrar(z.chave, u));
});
test('a alteração mais recente ganha, em qualquer ordem', () => {
  const x = { id: 'a', u: 5, por: 'p' }, y = { id: 'a', u: 5, por: 'q' };
  assert.ok(maisRecente(y, x) && !maisRecente(x, y));
  assert.deepEqual(impressao(new Map([['a', x], ['b', { id: 'b', u: 1, por: 'p' }]])), impressao(new Map([['b', { id: 'b', u: 1, por: 'p' }], ['a', x]])));
});

test('orçamento', () => {
  const por = (id, o) => registos.set(id, { id, u: 1, por: 'x', ...o });
  por('o1', { t: 'orc', mes: '2026-10', valor: 400 }); por('o2', { t: 'orc', mes: '2026-12', valor: 500 });
  por('g1', { t: 'gasto', data: '2026-12-01', total: 100.1 }); por('g2', { t: 'gasto', data: '2026-12-22', total: 200.2 }); por('g3', { t: 'gasto', data: '2026-12-22', total: 9, x: 1 }); por('g4', { t: 'gasto', data: '2026-12-22', total: -10.3 });
  assert.equal(orcamento('2026-09'), null); assert.equal(orcamento('2026-11'), 400); assert.equal(orcamento('2027-02'), 500);
  const r = resumo('2026-12', new Date(2026, 11, 22));
  assert.deepEqual([r.total, r.restam, r.faltam, r.porDia], [290, 210, 10, 21]);
});
test('lojas perto, com posição aproximada no pedido', () => {
  const pos = { lat: 38.71234, lon: -9.13987 };
  assert.ok(pedido(pos, 5).includes('38.71,-9.14')); assert.ok(!pedido(pos, 5).includes('38.712'));
  const l = lojasPerto({ elements: [{ lat: 38.72, lon: -9.14, tags: { name: 'Lidl' } }, { center: { lat: 38.713, lon: -9.14 }, tags: { brand: 'Continente Bom Dia' } }, { lat: 38.71, lon: -9.14, tags: { name: 'Mercearia Zé' } }, { lat: 39.5, lon: -9.1, tags: { name: 'ALDI' } }] }, pos, 5);
  assert.deepEqual(l.map(x => x.loja), ['continente', 'lidl']);
});

import { vencimento, emAtraso, resumoContas, fecharAutomaticas, avisos, idPag, sugestao } from '../src/js/contas.js';
import { exportar, importar, abrirTexto, dinheiro } from '../src/js/csv.js';
const limpar = l => { registos.clear(); for (const r of l) registos.set(r.id, { u: 5, por: 'x', ...r }); };
const luz = { id: 'conta:luz', t: 'conta', nome: 'Luz', valor: 50, inicio: '2026-10-31', cada: 1, variavel: 1 };
const seguro = { id: 'conta:seg', t: 'conta', nome: 'Seguro', valor: 120, inicio: '2026-11-15', cada: 3 };
const oficina = { id: 'conta:of', t: 'conta', nome: 'Oficina', valor: 80, inicio: '2026-12-22', cada: 0 };

test('vencimentos: meses curtos, trimestres e despesa única', () => {
  assert.equal(vencimento(luz, '2027-02'), '2027-02-28'); assert.equal(vencimento(luz, '2026-09'), null);
  assert.deepEqual(['2026-11', '2026-12', '2027-02'].map(m => vencimento(seguro, m)), ['2026-11-15', null, '2027-02-15']);
  assert.equal(vencimento(oficina, '2026-12'), '2026-12-22'); assert.equal(vencimento(oficina, '2027-01'), null);
});
test('atrasos, resumo e valor sugerido', () => {
  limpar([luz, seguro, oficina, { id: idPag(luz, '2026-10'), t: 'pag', conta: luz.id, nome: 'Luz', venc: '2026-10-31', valor: 61.2, pago: '2026-10-30' }]);
  assert.equal(sugestao(luz), 61.2);
  assert.deepEqual(emAtraso('2026-12-22').map(l => l.nome + l.venc), ['Seguro2026-11-15', 'Luz2026-11-30']);
  const r = resumoContas('2026-12'); assert.equal(r.porPagar, 141.2); assert.equal(r.pago, 0);
  registos.set(luz.id, { ...luz, u: 9, por: 'x', x: 1 });
  assert.equal(resumoContas('2026-10').pagas.length, 1, 'o histórico fica depois de apagar a conta');
});
test('conta apagada e só um pagamento por mês', () => {
  limpar([luz]); assert.equal(idPag(luz, '2026-12'), 'pag:conta:luz:2026-12'); assert.equal(idPag(oficina, '2026-12'), 'pag:conta:of:unica');
});
test('avisos: 3 dias antes e no dia; nada para débito direto ou já pagas', () => {
  limpar([oficina, { ...seguro, inicio: '2026-12-28' }, { ...luz, inicio: '2026-12-28', auto: 1 }]);
  const l = avisos(3, new Date(2026, 11, 22, 8));
  assert.deepEqual(l.map(a => [a.quando.getDate(), a.titulo]).slice(0, 3), [[22, 'Oficina: paga até hoje'], [25, 'Seguro: faltam 3 dias para pagar'], [28, 'Seguro: paga até hoje']]);
  assert.ok(!l.some(a => a.titulo.includes('Luz')));
  assert.equal(avisos(3, new Date(2026, 11, 22, 10)).filter(a => a.titulo.includes('Oficina')).length, 0);
  assert.equal(avisos(0, new Date(2026, 11, 22, 8)).filter(a => a.titulo.includes('Oficina')).length, 1);
});
test('CSV: ida e volta sem perdas nem duplicados', () => {
  const dados = [luz, seguro, { id: 'gasto:1', t: 'gasto', data: '2026-12-01', total: 24.6, loja: 'pingodoce', nota: 'pão; "leite"\nlinha', quem: 'ap' }, { id: 'gasto:2', t: 'gasto', data: '2026-12-02', total: -3, loja: '', nota: '=1+1' }, { id: 'pessoa:ap', t: 'pessoa', nome: 'Ana' }, { id: 'orc:2026-12', t: 'orc', mes: '2026-12', valor: 400 }, { id: idPag(luz, '2026-10'), t: 'pag', conta: luz.id, nome: 'Luz', venc: '2026-10-31', valor: 61.2, pago: '2026-10-30' }];
  limpar(dados); const s = exportar();
  assert.ok(s.includes('24,60') && s.includes("'=1+1") && s.includes('Ana'));
  assert.deepEqual([importar(s).novos.length, importar(s).iguais], [0, 6]);
  registos.clear(); const { novos, erradas } = importar(s); assert.deepEqual([novos.length, erradas], [6, 0]);
  const g = novos.find(r => r.id === 'gasto:1'); assert.deepEqual([g.total, g.loja, g.nota, g.quemNome], [24.6, 'pingodoce', 'pão; "leite"\nlinha', 'Ana']);
  assert.equal(novos.find(r => r.id === 'gasto:2').nota, '=1+1');
  const c = novos.find(r => r.id === luz.id); assert.deepEqual([c.cada, c.variavel, c.valor, c.inicio], [1, 1, 50, '2026-10-31']);
  assert.equal(novos.find(r => r.t === 'pag').conta, luz.id);
});
test('CSV gravado pelo Excel ou escrito à mão', () => {
  registos.clear();
  const s = abrirTexto(Uint8Array.from('Tipo;Data;Nome;Valor;Loja\r\nCompra;05/12/2026;;1.234,5;Intermarch\xe9\r\nCompra;05/12/2026;;1.234,5;Intermarch\xe9\r\nConta;31/02/2026;X;1;\r\n', c => c.charCodeAt(0)));
  const r = importar(s); assert.equal(r.novos.length, 2); assert.equal(r.erradas, 1);
  assert.deepEqual([r.novos[0].data, r.novos[0].total, r.novos[0].loja], ['2026-12-05', 1234.5, 'intermarche']); assert.notEqual(r.novos[0].id, r.novos[1].id);
  assert.throws(() => importar('a,b\n1,2')); assert.equal(dinheiro('12.50'), 12.5); assert.equal(dinheiro('abc'), null);
});
