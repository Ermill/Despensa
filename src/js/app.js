import { CapacitorHttp, Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import qrcode from 'qrcode-generator';
import { iniciar, local, guardarLocal, registos, todos, guardar, guardarVarios, apagar, aoMudar, resumo, orcamento, ePessoal, comDono, mudarDono, aleatorio, ler, gravar } from './estado.js';
import { LOJAS, futura, diaLocal, ePromo } from './promos.js';
import { palavras, contem } from './procura.js';
import { ofertas, melhorDe, plano, ultima, variacao, chave, precosDoTalao } from './comparar.js';
import { abrirCatalogo, guardarCatalogo, produtos, promocoes, lerPromos, atualizarIndice, porLer, lerCategoria, categoriasPara, temCatalogo, progresso } from './catalogo.js';
import { dizer, porUnidade, NOME_U } from './medidas.js';
import { ligar, desligar, novoCodigo, codigoValido, ouvirEstado, enviarCom } from './sinc.js';
import { lerTalao, lerCodigos, lerSoTexto, NIFS } from './talao.js';
import { REPETE, resumoContas, emAtraso, idPag, fecharAutomaticas, avisos } from './contas.js';
import { exportar, importar, abrirTexto, dinheiro } from './csv.js';
import { CATEGORIAS, categoria, palpite, evolucao, painel, escala } from './resumo.js';
import { lojasPerto, noMapa, posicaoAtual } from './perto.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const euro = n => n.toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' });
const hoje = () => diaLocal(new Date());
const mesDe = d => d.slice(0, 7);
const nomeMes = m => new Date(+m.slice(0, 4), +m.slice(5) - 1, 1).toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' });
const dia = d => new Date(d + 'T12:00').toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' });
const urlOk = u => /^https:\/\//.test(u || '') ? u : '';
const etiquetaLoja = k => LOJAS[k] ? `<span class="loja" style="--c:${LOJAS[k].cor}">${LOJAS[k].nome}</span>` : '<span class="suave peq">Outra loja</span>';

let aba = 'lista', parte = 'compras', dono = 'familia', periodo = 6, mes = mesDe(hoje()), leitura = {}, partePrecos = 'promos', parteLista = 'lista', filtro = '', busca = '', aLer = null, sinc = 'fora', nova = null;

const icones = {
  lista: '<path d="M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>',
  promos: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1"/>',
  gastos: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  casa: '<path d="M4 11l8-7 8 7v9H4zM10 20v-6h4v6"/>',
  talao: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'
};
const icone = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icones[n]}</svg>`;

let tAviso;
function avisar(t) { $('#aviso').innerHTML = `<div>${esc(t)}</div>`; clearTimeout(tAviso); tAviso = setTimeout(() => { $('#aviso').innerHTML = ''; }, 4000); }

// ---------- Promoções ----------
const minhas = () => local.lojas || Object.keys(LOJAS);
// Fotografia do catálogo usada pelos ecrãs, com índice por palavra para a pesquisa ser imediata.
let vista = { lojas: {}, idx: {}, id: new Map() }, memo = new Map();
async function fotografar() {
  const v = { lojas: {}, idx: {}, id: new Map() }; let n = 0;
  for (const k of minhas()) {
    const l = v.lojas[k] = produtos(k), idx = v.idx[k] = new Map();
    for (const p of l) {
      v.id.set(p.id, p);
      for (const w of new Set(palavras(p.nome + ' ' + p.marca))) { const a = idx.get(w); if (a) a.push(p); else idx.set(w, [p]); }
      if (++n % 1500 === 0) await new Promise(r => setTimeout(r));
    }
  }
  vista = v; memo = new Map();
}
function verOfertas(i) {
  if (!memo.has(i.id + i.u)) {
    const q = palavras(i.nome), m = palavras(i.marca || ''), p1 = q[0], p2 = q.find(x => !m.includes(x)), por = {};
    for (const k of Object.keys(vista.lojas)) {
      const l = new Set([...(vista.idx[k].get(p1) || []), ...(p2 !== p1 && vista.idx[k].get(p2) || [])]);
      const f = i.fix?.[k] && vista.id.get(i.fix[k]); if (f) l.add(f);
      por[k] = [...l];
    }
    memo.set(i.id + i.u, ofertas(i, por));
  }
  return memo.get(i.id + i.u);
}
const ativas = () => minhas().flatMap(promocoes);
const pausa = ms => new Promise(r => setTimeout(r, ms));

async function http(url, opcoes = {}) {
  if (Capacitor.isNativePlatform()) {
    const r = await CapacitorHttp.request({ url, method: opcoes.method || 'GET', data: opcoes.body, headers: { 'User-Agent': navigator.userAgent, 'Accept-Language': 'pt-PT', ...opcoes.headers }, responseType: 'text', connectTimeout: 20000, readTimeout: 30000 });
    if (r.status < 200 || r.status > 299) throw new Error('HTTP ' + r.status);
    return typeof r.data === 'string' ? r.data : JSON.stringify(r.data);
  }
  const r = await fetch(url, opcoes);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.text();
}

const TURNO = 40; // categorias de catálogo por loja e por dia
let outraVez = false, aProcurar = false;
async function atualizarPrecos(manual) {
  if (aLer) { outraVez = true; return; }
  const semRede = () => document.hidden || (!manual && local.soWifi && navigator.connection?.type === 'cellular');
  if (semRede()) return;
  const lojas = minhas().filter(k => LOJAS[k].paginas.length), nomes = () => todos('item').map(i => i.nome);
  const dizerPasso = t => { aLer = t; const e = $('#progresso'); if (e) e.textContent = aLer; };
  const ativasAgora = new Map(), passo = (k, t) => { t ? ativasAgora.set(k, t) : ativasAgora.delete(k); dizerPasso('A ler ' + [...ativasAgora].map(([k, t]) => `${LOJAS[k].nome} (${t})`).join(', ') + '…'); };
  aLer = 'A preparar…'; aProcurar = true;
  const falhou = new Set(); let leu = 0;
  try {
    if (aba === 'promos') desenhar();
    // As lojas são lidas ao mesmo tempo, mas em cada site só se abre uma página de cada vez.
    await Promise.all(lojas.map(async k => {
      // 1. As categorias do que está na lista
      if (temCatalogo(k)) {
        try { passo(k, 'categorias'); await atualizarIndice(k, http); } catch { falhou.add(LOJAS[k].nome); }
        const cats = porLer(k, nomes(), 0);
        for (const [i, c] of cats.entries()) {
          if (semRede()) return passo(k);
          passo(k, `lista ${i + 1}/${cats.length}`);
          try { await lerCategoria(k, c, http); leu++; } catch { falhou.add(LOJAS[k].nome); }
          await pausa(900);
        }
        if (cats.length) { await guardarCatalogo(k); await fotografar(); desenhar(); }
      }
      // 2. Promoções e folhetos da semana
      const m = leitura[k] || {};
      if (manual ? Date.now() - (m.quando || 0) >= 6e5 : Date.now() - (m.tentei || 0) >= 432e5) {
        let n = 0;
        for (const [i, url] of LOJAS[k].paginas.entries()) {
          if (semRede()) return passo(k);
          passo(k, `promoções ${i + 1}/${LOJAS[k].paginas.length}`);
          try { n += await lerPromos(k, url, http); leu++; } catch { /* conta-se abaixo */ }
          await pausa(1200);
        }
        leitura[k] = { ...m, tentei: Date.now(), ...(n ? { quando: Date.now(), erro: false } : { erro: true }) };
        if (!n) falhou.add(LOJAS[k].nome);
        await guardarCatalogo(k); await gravar('leitura', leitura); await fotografar(); desenhar();
      }
      passo(k);
    }));
    if (semRede()) return;
    aProcurar = false; await fotografar(); desenhar();
    // 3. O resto do catálogo, devagar e alternando as lojas
    if (local.cota?.dia !== hoje()) local.cota = { dia: hoje() };
    const filas = lojas.filter(temCatalogo).map(k => ({ k, l: porLer(k, [], Math.max(0, TURNO - (local.cota[k] || 0))) }));
    for (let i = 0; filas.some(f => f.l[i]); i++) for (const { k, l } of filas) {
      if (!l[i]) continue;
      if (semRede() || outraVez) return;
      const g = progresso(k); dizerPasso(`A ler o catálogo: ${LOJAS[k].nome}, ${g.lidas} de ${g.total} categorias`);
      try { await lerCategoria(k, l[i], http); leu++; } catch { /* fica para outro dia */ }
      local.cota[k] = (local.cota[k] || 0) + 1;
      if (i % 5 === 4) { await guardarCatalogo(k); await guardarLocal(); }
      await pausa(2500);
    }
    if (manual && !leu) avisar('Os preços já estão atualizados.');
  } finally {
    for (const k of lojas) await guardarCatalogo(k);
    await guardarLocal(); await fotografar();
    aLer = null; aProcurar = false;
    if (falhou.size) avisar('Não consegui ler: ' + [...falhou].join(', ') + '.');
    desenhar();
    if (outraVez) { outraVez = false; setTimeout(() => atualizarPrecos(manual).catch(console.error), 300); }
  }
}
let tNovo;
const procurarPrecos = () => { clearTimeout(tNovo); tNovo = setTimeout(() => atualizarPrecos().catch(console.error), 2500); };

// ---------- Ecrãs ----------
const ecras = {
  lista() {
    const itens = todos('item').sort((a, b) => (!!a.feito - !!b.feito) || a.criado - b.criado);
    const r = resumo(mesDe(hoje())), porFazer = itens.filter(i => !i.feito);
    const topo = `<div class="topo"><h1>Lista de compras</h1>${estadoSinc()}</div>
      ${itens.length ? `<div class="partes"><button aria-pressed="${parteLista === 'lista'}" data-a="parte-lista" data-id="lista">Lista</button><button aria-pressed="${parteLista === 'onde'}" data-a="parte-lista" data-id="onde">Onde comprar</button></div>` : ''}`;
    if (parteLista === 'onde' && itens.length) return topo + ecraOnde(porFazer);
    const p = porFazer.length ? plano(porFazer, vista.lojas, verOfertas) : null, um = p?.lojas[0];
    const linhas = itens.map(i => {
      const m = melhorDe(verOfertas(i)), preco = m ? comparado(m, i.q) : i.preco;
      const sub = [i.q > 1 ? i.q + ' un.' : '', m ? `${LOJAS[m.p.loja].nome}: ${m.p.nome}${m.p.tam ? ', ' + emPack(m, i.q) : ''}` : !i.feito && aProcurar ? 'A procurar preços…' : ''].filter(Boolean).join(' · ');
      return `<li class="item ${i.feito ? 'feito' : ''}"><button class="visto" role="checkbox" aria-checked="${!!i.feito}" aria-label="${esc(i.nome)}" data-a="visto" data-id="${esc(i.id)}"><i></i></button>
        <button class="nome" data-a="item" data-id="${esc(i.id)}"><b>${esc(i.nome)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}${historico(i, m)}</button>
        ${m ? `<button class="etq" data-a="ofertas" data-id="${esc(i.id)}" aria-label="Comparar preços de ${esc(i.nome)}, desde ${euro(preco)}"><span class="preco ${ePromo(m.p) ? 'promo' : ''}">${euro(preco)}</span></button>` : preco ? `<span class="etq"><span class="preco">${euro(preco)}</span></span>` : '<span></span>'}</li>`;
    }).join('');
    return topo + `${r.valor == null ? `<button class="mini" data-a="orcamento"><span>Define quanto queres gastar por mês</span><strong>Definir</strong></button>`
        : `<button class="mini ${r.restam < 0 ? 'passou' : ''}" data-aba="gastos"><span>${r.restam < 0 ? 'Acima do orçamento' : 'Ainda podes gastar este mês'}</span><strong>${euro(Math.abs(r.restam))}</strong></button>`}
      <form class="juntar" data-f="juntar"><input name="nome" aria-label="Produto a juntar" placeholder="Leite, ovos, detergente…" autocomplete="off" enterkeyhint="done" maxlength="80"><button class="bt forte">Juntar</button></form>
      ${itens.length ? `<ul class="lista">${linhas}</ul>` : `<div class="papel vazio"><h3>A lista está vazia</h3><p class="suave">Escreve o que falta em casa. A app procura o preço mais barato nas tuas lojas.</p></div>`}
      ${um ? `<button class="mini" style="margin-top:12px" data-a="parte-lista" data-id="onde"><span>Mais barato numa só loja: ${LOJAS[um.k].nome}${um.fora.length ? ` (falta${um.fora.length > 1 ? 'm' : ''} ${um.fora.length})` : ''}</span><strong>${euro(um.total)}</strong></button>` : ''}
      ${itens.some(i => i.feito) ? '<button class="liga" data-a="limpar">Tirar da lista os já comprados</button>' : ''}`;
  },
  promos() {
    const chaves = minhas();
    if (filtro && !chaves.includes(filtro)) filtro = '';
    const q = palavras(busca), tudo = partePrecos === 'todos';
    const quais = chaves.filter(k => !filtro || k === filtro);
    let l = tudo ? (q.length ? quais.flatMap(k => vista.lojas[k] || []) : []) : ativas().filter(p => quais.includes(p.loja));
    l = l.filter(p => contem(q, p));
    if (tudo) l.sort((a, b) => (porUnidade(a) ?? 1e9) - (porUnidade(b) ?? 1e9) || a.preco - b.preco); else l.sort((a, b) => futura(a) - futura(b) || (b.desc || 0) - (a.desc || 0));
    const quando = Math.max(0, ...chaves.map(k => leitura[k]?.quando || 0));
    const semLeitura = chaves.filter(k => !LOJAS[k].paginas.length && (!filtro || filtro === k));
    const falhou = chaves.filter(k => leitura[k]?.erro);
    const contas = quais.filter(k => LOJAS[k].paginas.length).map(k => ({ k, ...progresso(k) }));
    return `<div class="topo"><h1>Preços</h1><button class="bt" data-a="atualizar" ${aLer ? 'disabled' : ''}>Atualizar</button></div>
      <div class="partes"><button aria-pressed="${!tudo}" data-a="parte-precos" data-id="promos">Promoções</button><button aria-pressed="${tudo}" data-a="parte-precos" data-id="todos">Todos os produtos</button></div>
      <p class="suave peq" id="progresso">${aLer ? esc(aLer) : quando ? 'Lidos ' + horas(quando) + '. Confirma sempre o preço na loja.' : 'Ainda não foram lidos preços.'}</p>
      ${falhou.length ? `<p class="peq passou-txt">Não consegui ler ${falhou.map(k => LOJAS[k].nome).join(', ')} da última vez.</p>` : ''}
      <div class="juntar"><input id="busca" type="search" aria-label="${tudo ? 'Procurar um produto' : 'Procurar promoções'}" placeholder="${tudo ? 'Procurar um produto' : 'Procurar'}" value="${esc(busca)}"></div>
      <div class="fichas"><button class="ficha" aria-pressed="${!filtro}" data-a="filtro" data-id="">Todas</button>${chaves.map(k => `<button class="ficha" aria-pressed="${filtro === k}" data-a="filtro" data-id="${k}">${LOJAS[k].nome}</button>`).join('')}</div>
      <div id="resultados">${!tudo || q.length ? '' : `<div class="papel"><p>A app vai lendo os preços sozinha enquanto está aberta. O que tens na lista vem primeiro.</p>
        <table style="margin-top:12px"><thead><tr><th>Loja</th><th>Produtos</th><th>Categorias lidas</th></tr></thead><tbody>${contas.map(c => `<tr><td>${LOJAS[c.k].nome}</td><td>${c.n.toLocaleString('pt-PT')}</td><td>${temCatalogo(c.k) ? (c.total ? `${c.lidas} de ${c.total}` : 'Por começar') : 'Só os da semana'}</td></tr>`).join('')}</tbody></table></div>`}
      ${semLeitura.map(k => `<div class="papel" style="margin:12px 0"><strong>${LOJAS[k].nome}</strong><p class="suave peq">Este site não permite leitura automática, por isso não entra na comparação de preços.</p><button class="liga" data-a="abrir" data-id="${LOJAS[k].folheto}">Abrir o site do ${LOJAS[k].nome}</button></div>`).join('')}
      ${l.length ? `<ul class="lista">${l.slice(0, 80).map(oferta).join('')}</ul>${l.length > 80 ? `<p class="suave peq" style="margin-top:10px">A mostrar 80 de ${l.length}. Escreve mais uma palavra para afinar.</p>` : ''}`
        : (filtro && semLeitura.length) || (tudo && !q.length) ? '' : `<div class="papel vazio"><h3>${busca ? 'Nada encontrado' : 'Sem promoções para mostrar'}</h3><p class="suave">${busca ? (tudo ? 'Pode ainda não ter sido lido. Junta-o à lista e a app procura-o primeiro.' : 'Experimenta uma palavra mais simples, como “café”.') : 'Carrega em Atualizar para ler os sites das tuas lojas.'}</p></div>`}</div>`;
  },
  gastos() {
    const q = parte !== 'resumo' && dono === 'tudo' ? 'familia' : dono, meu = q === 'pessoal';
    const r = resumo(mes, new Date(), q);
    const cls = r.valor && r.pct > 1 ? 'passou' : r.pct >= .85 ? 'quase' : '';
    const porLoja = {};
    for (const g of r.gastos) porLoja[g.loja || ''] = (porLoja[g.loja || ''] || 0) + g.total;
    const topo = `<div class="topo"><button class="bt" data-a="mes" data-id="-1" aria-label="Mês anterior">‹</button><h1>${nomeMes(mes)}</h1><button class="bt" data-a="mes" data-id="1" aria-label="Mês seguinte">›</button></div>
      <div class="partes"><button aria-pressed="${parte === 'compras'}" data-a="parte" data-id="compras">Compras</button><button aria-pressed="${parte === 'contas'}" data-a="parte" data-id="contas">Contas</button><button aria-pressed="${parte === 'resumo'}" data-a="parte" data-id="resumo">Evolução</button></div>
      <div class="fichas quebra" style="margin-bottom:12px">${[['familia', 'Família'], ['pessoal', 'Pessoal'], ...(parte === 'resumo' ? [['tudo', 'Tudo']] : [])].map(([k, n]) => `<button class="ficha" aria-pressed="${q === k}" data-a="dono" data-id="${k}">${n}${parte === 'contas' && q !== k && emAtraso(hoje(), k).length ? ' (em atraso)' : ''}</button>`).join('')}</div>
      ${meu ? '<p class="suave peq" style="margin:-2px 0 12px">Os gastos pessoais ficam só neste telemóvel. A outra pessoa não os vê.</p>' : ''}`;
    if (parte === 'contas') return topo + ecraContas(r.total, q);
    if (parte === 'resumo') return topo + ecraResumo(q);
    return topo + `<div class="papel"><p class="suave">${r.valor == null ? (meu ? 'As tuas compras neste mês' : 'Gasto neste mês') : r.restam < 0 ? 'Acima do orçamento' : 'Ainda disponível'}</p>
        <p class="grande ${r.restam < 0 ? 'passou-txt' : ''}">${euro(r.valor == null ? r.total : Math.abs(r.restam))}</p>
        ${r.valor != null ? `<div class="barra ${cls}" role="img" aria-label="${Math.round(r.pct * 100)}% do orçamento gasto"><i style="width:${Math.max(0, Math.min(100, r.pct * 100))}%"></i></div>
        <p>Gastaste ${euro(r.total)} de ${euro(r.valor)}.${r.porDia ? ` Dá cerca de ${euro(r.porDia)} por dia até ao fim do mês.` : ''}</p>` : ''}
        <button class="liga" data-a="orcamento">${r.valor == null ? (meu ? 'Definir um limite para ti' : 'Definir o orçamento mensal') : meu ? 'Mudar o teu limite' : 'Mudar o orçamento'}</button></div>
      <h2>Compras</h2>
      ${r.gastos.length ? `<ul class="lista">${r.gastos.sort((a, b) => b.data.localeCompare(a.data) || b.u - a.u).map(g => `<li><button class="linha" data-a="gasto" data-id="${esc(g.id)}"><span>${etiquetaLoja(g.loja)}<br><span class="suave peq">${dia(g.data)}${nomeDe(g) ? ' · ' + esc(nomeDe(g)) : ''}${g.nota ? ' · ' + esc(g.nota) : ''}</span></span><span class="v">${euro(g.total)}</span></button></li>`).join('')}</ul>`
        : '<div class="papel vazio"><h3>Sem compras neste mês</h3><p class="suave">Fotografa um talão com o botão amarelo ou escreve o valor à mão.</p></div>'}
      <button class="liga" data-a="gasto">Escrever uma compra à mão</button>
      ${Object.keys(porLoja).length > 1 ? `<h2>Por loja</h2><ul class="lista">${Object.entries(porLoja).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<li class="linha">${etiquetaLoja(k)}<span class="v">${euro(v)}</span></li>`).join('')}</ul>` : ''}`;
  },
  casa() {
    const pessoas = todos('pessoa');
    return `<div class="topo"><h1>Casa</h1>${estadoSinc()}</div>
      <div class="papel"><label class="rot" for="meu-nome" style="margin-top:0">O teu nome</label><input class="campo" id="meu-nome" maxlength="30" value="${esc(local.nome)}" placeholder="Aparece nas compras que registas"></div>
      <h2>Partilhar com outra pessoa</h2>
      <div class="papel">${local.casa ? `<p>${pessoas.length > 1 ? 'Nesta casa: ' + pessoas.map(p => esc(p.nome)).join(', ') + '.' : 'À espera do outro telemóvel.'}</p>
        ${estadoPartilha()}
        <div class="pilha"><button class="bt forte" data-a="acertar">Acertar agora</button><button class="bt" data-a="mostrar-codigo">Mostrar o código da casa</button><button class="bt perigo" data-a="sair">Deixar de partilhar</button></div>`
        : `<p>A lista, as compras e o orçamento passam a ser os mesmos nos dois telemóveis.</p>
        <p class="suave peq" style="margin-top:8px">As alterações viajam cifradas por um serviço público de recados (ntfy.sh), que as apaga ao fim de 12 horas. Só os vossos telemóveis têm a chave.</p>
        <div class="pilha"><button class="bt forte" data-a="criar-casa">Criar o código da casa</button><button class="bt" data-a="entrar">Já tenho um código</button></div>`}</div>
      <h2>As tuas lojas</h2>
      <div class="papel"><div class="fichas quebra">${Object.entries(LOJAS).map(([k, l]) => `<button class="ficha" aria-pressed="${minhas().includes(k)}" data-a="loja" data-id="${k}">${l.nome}</button>`).join('')}</div>
        <label class="rot" for="raio">Procurar lojas até</label><select class="campo" id="raio">${[3, 5, 10, 20, 30].map(k => `<option value="${k}" ${local.raio === k ? 'selected' : ''}>${k} km</option>`).join('')}</select>
        <div class="pilha"><button class="bt" data-a="perto">Encontrar lojas perto de mim</button></div>
        <p class="suave peq" style="margin-top:10px">A tua localização não sai deste telemóvel: a lista das lojas já vem com a app.</p></div>
      ${local.perto?.length ? `<h2>Mais perto de ti</h2><ul class="lista">${local.perto.slice(0, 12).map(l => `<li><button class="linha" data-a="abrir" data-id="${noMapa(l)}" aria-label="${esc(l.nome)}, ver no Google Maps"><span>${etiquetaLoja(l.loja)}<br><span class="suave peq">${esc(l.rua || l.nome)}</span></span><span class="v">${l.km.toLocaleString('pt-PT', { maximumFractionDigits: 1 })} km</span></button></li>`).join('')}</ul><p class="suave peq" style="margin-top:8px">Toca numa loja para a ver no Google Maps. Distâncias em linha reta. Lojas: © colaboradores do OpenStreetMap.</p>` : ''}
      <h2>Cópia dos gastos</h2>
      <div class="papel"><p>Um ficheiro CSV com as compras, as contas e o orçamento, incluindo os teus gastos pessoais. Abre no Excel e serve para repor os dados noutro telemóvel.</p>
        <div class="pilha"><button class="bt" data-a="exportar">Exportar CSV</button><button class="bt" data-a="importar">Importar CSV</button></div></div>
      <h2>Definições</h2>
      <div class="papel"><label class="rot" for="aviso-dias" style="margin-top:0">Avisar das contas</label><select class="campo" id="aviso-dias">${[[0, 'Só no próprio dia'], [1, '1 dia antes e no próprio dia'], [3, '3 dias antes e no próprio dia'], [5, '5 dias antes e no próprio dia'], [7, '7 dias antes e no próprio dia'], [-1, 'Não avisar']].map(([v, n]) => `<option value="${v}" ${local.avisoDias === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
        ${semAvisos ? '<p class="peq passou-txt" style="margin-top:8px">O Android está a bloquear os avisos desta app. Autoriza-os nas definições do telemóvel.</p>' : ''}
        <div style="height:10px"></div><label style="display:flex;gap:12px;align-items:center;min-height:44px"><input type="checkbox" id="wifi" ${local.soWifi ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--verde)"><span>Ler preços sozinho só com Wi‑Fi</span></label></div>
      <p class="suave peq" style="margin-top:14px">Versão ${__VERSAO__}. Não é uma app oficial de nenhum supermercado.</p>
      ${nova ? `<button class="bt forte cheio" style="margin-top:10px" data-a="atualizar-app">Atualizar para a versão ${esc(nova.v)}</button>` : __REPO__ ? '<button class="liga" data-a="procurar-versao">Procurar atualizações</button>' : ''}`;
  }
};
const horas = t => new Date(t).toLocaleString('pt-PT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
function estadoPartilha() {
  const s = local.sinc || {};
  if (s.erro) return `<p class="passou-txt" style="margin-top:8px">Não consegui enviar as alterações (${esc(s.erro)}). A app volta a tentar sozinha.</p>`;
  return `<p class="suave peq" style="margin-top:8px">${s.quando ? 'Último envio: ' + horas(s.quando) + '. ' : ''}${s.recebi ? 'Última receção: ' + horas(s.recebi) + '.' : 'Ainda não chegou nada do outro telemóvel. Abre a app nos dois ao mesmo tempo.'}</p>`;
}
// Preço do tamanho comparado. Num pack de 8 litros, 1 litro custa 0,82 € mas na caixa pagam-se 6,56 €.
const comparado = (m, q) => m.custo / (q || 1);
const emPack = (m, q) => Math.abs(comparado(m, q) - m.p.preco) > .015 ? `embalagem de ${dizer(m.p.tam)} por ${euro(m.p.preco)}` : dizer(m.p.tam);
const nomeDe = r => (r.quem && registos.get('pessoa:' + r.quem)?.nome) || r.quemNome || '';
const quanto = l => l.valor == null ? '<span class="suave peq">Sem valor</span>' : `<span class="v">${!l.pag && l.conta?.variavel ? '≈ ' : ''}${euro(l.valor)}</span>`;
function linhaConta(l) {
  const sub = l.pag ? [l.auto ? 'Débito direto' : 'Paga', dia(l.pag.pago), nomeDe(l.pag)] : [l.auto ? 'Débito direto a' : l.venc < hoje() ? 'Prazo passou a' : l.venc === hoje() ? 'Paga até hoje' : 'Até', l.venc === hoje() && !l.auto ? '' : dia(l.venc)];
  return `<li><button class="linha" data-a="pagar" data-id="${esc(l.conta?.id || l.pag?.id)}|${l.mes}"><span style="min-width:0;overflow-wrap:anywhere">${esc(l.nome)}<br><span class="peq ${!l.pag && !l.auto && l.venc < hoje() ? 'passou-txt' : 'suave'}">${l.pag ? sub.filter(Boolean).map(esc).join(' · ') : sub.filter(Boolean).join(' ')}</span></span>${quanto(l)}</button></li>`;
}
// "Última compra 0,86 € no Lidl a 3 dez · agora mais 0,03 €"
function historico(i, m) {
  const u = ultima(i); if (!u) return '';
  // Compara com a mesma loja, se houver preço; senão, com o mais barato.
  const mesma = verOfertas(i).lojas[u.loja]?.melhor, v = variacao(u, (mesma || m)?.p);
  const onde = LOJAS[u.loja] ? ' no ' + LOJAS[u.loja].nome : '';
  const por = v?.u ? '/' + NOME_U[v.u] : '';
  return `<small>Última compra: ${euro(v ? v.antes : u.preco)}${por}${onde}, ${dia(u.data)}${v ? `. ${mesma ? 'Agora lá' : 'Agora'}: ${euro(v.agora)}${por} <span class="${v.dif > 0 ? 'subiu' : v.dif < 0 ? 'desceu' : ''}">${v.dif > 0 ? `▲ ${euro(v.dif)}` : v.dif < 0 ? `▼ ${euro(-v.dif)}` : 'igual'}</span>` : ''}</small>`;
}
function ecraOnde(itens) {
  if (!itens.length) return '<div class="papel vazio"><h3>Está tudo comprado</h3><p class="suave">Junta produtos à lista para comparar.</p></div>';
  const p = plano(itens, vista.lojas, verOfertas), um = p.lojas[0];
  if (!um) return `<div class="papel vazio"><h3>${aProcurar || aLer ? 'A procurar preços…' : 'Ainda sem preços para esta lista'}</h3><p class="suave" id="progresso">${aLer ? esc(aLer) : 'Carrega em Atualizar no separador Preços, com ligação à internet.'}</p></div>`;
  const lojas = Object.keys(p.grupos).length, poupa = um.tudo - p.dividido, completa = p.lojas.find(l => !l.fora.length), maior = p.lojas.at(-1).tudo;
  const nomes = l => l.map(i => esc(i.nome)).join(', ');
  return `<div class="papel"><p class="suave">Mais barato numa só loja</p><p class="grande">${euro(um.total)}</p><p style="margin-top:8px">${etiquetaLoja(um.k)} ${um.fora.length ? `tem ${um.tem} de ${p.com} produtos. Falta${um.fora.length > 1 ? 'm' : ''}: ${nomes(um.fora)}, cerca de ${euro(um.resto)} noutra loja.` : `tem ${p.com === 1 ? 'o produto' : `os ${p.com} produtos`}.`}</p>
      ${um.fora.length && completa ? `<p style="margin-top:8px">Para trazer tudo de uma vez: ${LOJAS[completa.k].nome}, ${euro(completa.total)}.</p>` : ''}
      ${lojas > 1 && poupa >= .01 ? `<p style="margin-top:8px"><strong>Comprando cada produto onde é mais barato: ${euro(p.dividido)}.</strong> Poupas ${euro(poupa)}, em ${lojas} lojas.</p>` : ''}</div>
    <h2>A lista toda, por loja</h2>
    <div class="papel cats">${p.lojas.map(l => `<div><div class="cat"><span>${etiquetaLoja(l.k)}</span><strong>${euro(l.tudo)}</strong></div><div class="fio"><i style="width:${l.tudo / maior * 100}%"></i></div><p class="suave peq">${l.fora.length ? `${euro(l.total)} aqui, mais ${euro(l.resto)} de ${l.fora.length} ${l.fora.length === 1 ? 'produto' : 'produtos'} noutra loja` : 'Tem tudo'}</p></div>`).join('')}</div>
    <p class="suave peq" style="margin-top:8px">Os totais comparam o mesmo tamanho em todas as lojas. Se só houver embalagens maiores, pagas mais na caixa.</p>
    <h2>O mais barato de cada produto</h2>
    ${Object.entries(p.grupos).sort((a, b) => b[1].length - a[1].length).map(([k, l]) => `<div class="papel grupo"><div class="cat"><span>${etiquetaLoja(k)}</span><strong>${euro(l.reduce((s, x) => s + x.m.custo, 0))}</strong></div>
      ${l.map(({ i, m }) => `<button class="linha" data-a="ofertas" data-id="${esc(i.id)}"><span style="min-width:0">${esc(i.nome)}${i.q > 1 ? ' × ' + i.q : ''}<br><span class="suave peq">${esc(m.p.nome)}${m.p.tam ? ', ' + emPack(m, i.q) : ''}${m.parecido ? ' (parecido)' : ''}</span></span><span class="preco ${ePromo(m.p) ? 'promo' : ''}">${euro(m.custo)}</span></button>`).join('')}</div>`).join('')}
    ${p.sem.length ? `<h2>Sem preço</h2><div class="papel"><p>${nomes(p.sem)}</p><p class="suave peq" style="margin-top:6px">${aLer ? 'A app ainda está a ler preços.' : 'Experimenta um nome mais simples, por exemplo “arroz” em vez da marca.'}</p></div>` : ''}
    ${minhas().includes('intermarche') ? '<p class="suave peq" style="margin-top:12px">O Intermarché não permite leitura automática e não entra nesta comparação. Lidl e Aldi só publicam os produtos da semana.</p>' : '<p class="suave peq" style="margin-top:12px">Lidl e Aldi só publicam os produtos da semana, por isso aparecem com menos produtos.</p>'}`;
}
function folhaOfertas(id) {
  const i = registos.get(id), o = verOfertas(i), linha = (k, x, sel) => `<li class="escolher"><div style="min-width:0"><strong>${esc(x.p.nome)}</strong><br><span class="suave peq">${[x.p.marca, dizer(x.p.tam) || x.p.emb, x.p.tam ? euro(porUnidade(x.p)) + '/' + NOME_U[x.p.tam.u] : '', x.p.desc ? '−' + x.p.desc + '%' : '', x.p.nota].filter(Boolean).map(esc).join(' · ')}</span></div>
    <div class="p"><span class="preco ${ePromo(x.p) ? 'promo' : ''}">${euro(x.p.preco)}</span></div>
    <div class="acoes">${sel ? `<span class="suave peq">${x.fixo ? 'Escolhido por ti' : 'Usado na comparação'}</span>` : `<button class="liga" data-a="fixar" data-id="${esc(id + '|' + k + '|' + x.p.id)}">Comparar com este</button>`}${urlOk(x.p.url) ? `<button class="liga" data-a="abrir" data-id="${esc(x.p.url)}">Ver no site</button>` : ''}</div></li>`;
  const l = Object.entries(o.lojas).sort((a, b) => (a[1].melhor?.custo ?? 1e9) - (b[1].melhor?.custo ?? 1e9));
  abrirFolha(i.nome, `${o.alvo ? `<p class="suave">A comparar embalagens de ${dizer({ n: 1, ...o.alvo })} ou parecidas, com ou sem promoção.</p>` : ''}${historico(i, melhorDe(o)).replace(/small/g, 'p')}
    ${l.map(([k, x]) => { const outros = x.l.filter(y => y.p.id !== x.melhor?.p.id).slice(0, 8); return `<h2 style="margin-top:20px;font-size:18px">${LOJAS[k].nome}</h2><ul class="lista escolhas">${x.melhor ? linha(k, x.melhor, true) : ''}</ul>${x.melhor ? '' : '<p class="suave peq">Só tem tamanhos muito diferentes.</p>'}${outros.length ? `<details><summary>${x.melhor ? `Outros ${outros.length} produtos` : 'Ver produtos'}</summary><ul class="lista escolhas">${outros.map(y => linha(k, y)).join('')}</ul></details>` : ''}`; }).join('') || '<p>Ainda não há preços para este produto.</p>'}`);
}
// Depois de registar a compra: quanto custou cada produto riscado da lista.
function folhaItens({ loja, data, meu, ficheiro }) {
  const l = todos('item').filter(i => i.feito); if (!l.length) return;
  abrirFolha('Quanto custou cada produto?', `<p class="suave">Assim a app diz-te depois se o preço subiu ou desceu. ${ficheiro ? '<span id="lendo">A ler os preços do talão…</span>' : 'Os valores sugeridos são os do site: corrige pelos do talão.'}</p>
    <form data-f="precos" data-loja="${esc(loja)}" data-data="${esc(data)}" data-meu="${meu ? 1 : ''}">${l.map(i => { const x = verOfertas(i).lojas[loja]?.melhor; return `<div class="precoitem"><label for="v-${esc(i.id)}">${esc(i.nome)}<br><span class="suave peq" data-origem="${esc(i.id)}">${x ? 'Preço do site' : 'Sem sugestão'}</span></label><input class="campo" id="v-${esc(i.id)}" name="${esc(i.id)}" inputmode="decimal" placeholder="0,00" value="${x ? x.p.preco.toFixed(2).replace('.', ',') : ''}"></div>`; }).join('')}
    <p class="suave peq" style="margin-top:12px">Preço de uma embalagem. O que deixares em branco não é guardado. Os produtos saem da lista.</p>
    <div class="pilha"><button class="bt forte">Guardar preços</button><button type="button" class="bt" data-a="fechar">Agora não</button></div></form>`);
  if (!ficheiro) return;
  const tocados = new Set(), f = folha.querySelector('form'); f.addEventListener('input', e => tocados.add(e.target.name));
  lerSoTexto(ficheiro).then(t => {
    if (!f.isConnected) return;
    const v = precosDoTalao(t, l); let n = 0;
    for (const id in v) { if (tocados.has(id)) continue; f.elements[id].value = v[id].toFixed(2).replace('.', ','); f.querySelector(`[data-origem="${CSS.escape(id)}"]`).textContent = 'Lido do talão, confirma'; n++; }
    $('#lendo').textContent = n ? `Li ${n} de ${l.length} no talão. Confirma-os.` : 'Não consegui ler os preços no talão. Os valores são os do site.';
  }).catch(() => { const e = $('#lendo'); if (e) e.textContent = 'Não consegui ler os preços no talão.'; });
}
function ecraContas(compras, q) {
  const r = resumoContas(mes, q), esteMes = mes === mesDe(hoje());
  const atraso = esteMes ? emAtraso(hoje(), q) : [];
  const chaves = new Set(atraso.map(l => l.conta.id + l.mes));
  const falta = r.falta.filter(l => !chaves.has(l.conta.id + l.mes));
  const deAntes = atraso.filter(l => l.mes !== mes).reduce((s, l) => s + (l.valor || 0), 0);
  const total = r.porPagar + deAntes, fixas = todos('conta', q).sort((a, b) => a.nome.localeCompare(b.nome));
  const lista = l => `<ul class="lista">${l.map(linhaConta).join('')}</ul>`;
  return `<div class="papel"><p class="suave">Falta pagar</p><p class="grande">${euro(total)}</p>
      <p style="margin-top:10px">${!r.pagas.length ? 'Ainda não há contas pagas.' : `Já ${r.pagas.length === 1 ? 'foi paga 1 conta' : `foram pagas ${r.pagas.length} contas`}: ${euro(r.pago)}.`}${r.semValor ? ` ${r.semValor === 1 ? 'Uma conta ainda não tem' : r.semValor + ' contas ainda não têm'} valor.` : ''}</p>
      <p class="suave peq" style="margin-top:6px">${q === 'pessoal' ? 'O teu total' : 'Total da casa'} neste mês, com as compras: ${euro(r.pago + total + compras)}</p></div>
    <div class="pilha"><button class="bt forte" data-a="conta">Adicionar conta ou despesa</button></div>
    ${atraso.length ? `<h2>Em atraso</h2>${lista(atraso)}` : ''}
    ${falta.length ? `<h2>Por pagar</h2>${lista(falta)}` : ''}
    ${r.pagas.length ? `<h2>Pagas</h2>${lista(r.pagas)}` : ''}
    ${!r.linhas.length && !atraso.length ? `<div class="papel vazio" style="margin-top:16px"><h3>Sem contas neste mês</h3><p class="suave">Junta a renda, a luz ou a internet e a app avisa-te antes do prazo.</p></div>` : ''}
    ${fixas.some(c => c.cada) ? `<h2>Contas que se repetem</h2><ul class="lista">${fixas.filter(c => c.cada).map(c => `<li><button class="linha" data-a="conta" data-id="${esc(c.id)}"><span style="min-width:0;overflow-wrap:anywhere">${esc(c.nome)}<br><span class="suave peq">${REPETE[c.cada]}, dia ${+c.inicio.slice(8)}${c.auto ? ' · Débito direto' : ''}</span></span><span class="suave peq">Editar</span></button></li>`).join('')}</ul>` : ''}`;
}
function ecraResumo(q) {
  const p = painel(mes, q), atual = mesDe(hoje());
  // A janela termina no mês atual, para que tocar num mês não desloque o gráfico.
  const n = m => +m.slice(0, 4) * 12 + +m.slice(5);
  const fim = mes <= atual && n(atual) - n(mes) < periodo ? atual : mes;
  const l = evolucao(fim, periodo, q), topo = escala(Math.max(...l.map(x => Math.max(0, x.compras) + Math.max(0, x.contas))));
  const inteiro = v => v.toLocaleString('pt-PT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  const curto = m => new Date(+m.slice(0, 4), +m.slice(5) - 1, 1).toLocaleDateString('pt-PT', { month: 'short' }).replace('.', '');
  const falta = resumoContas(mes, q).porPagar, dif = p.media == null ? null : p.atual.total - p.media;
  const maior = Math.max(...p.cats.map(c => Math.max(c.v, c.media || 0)), 1);
  if (!l.some(x => x.compras || x.contas) && !p.cats.length) return `<div class="papel vazio"><h3>Ainda não há gastos para comparar</h3><p class="suave">Regista compras e marca contas como pagas. A evolução aparece aqui.</p></div>`;
  return `<div class="papel"><p class="suave">Gasto em ${nomeMes(mes)}</p><p class="grande">${euro(p.atual.total)}</p>
      <p style="margin-top:10px">${dif == null ? 'Ainda não há meses anteriores para comparar.' : `${Math.abs(dif) < .5 ? 'Igual à' : `${euro(Math.abs(dif))} ${dif > 0 ? 'acima da' : 'abaixo da'}`} média ${p.meses === 1 ? 'do mês anterior' : `dos ${p.meses} meses anteriores`} (${euro(p.media)}).`}${mes === atual ? ' O mês ainda não acabou.' : ''}</p>
      ${falta && mes >= atual ? `<p class="suave peq" style="margin-top:6px">Ainda faltam pagar ${euro(falta)} em contas deste mês.</p>` : ''}</div>
    <div class="topo" style="margin:26px 0 10px"><h2 style="margin:0">Evolução</h2><div class="fichas quebra">${[6, 12].map(k => `<button class="ficha" aria-pressed="${periodo === k}" data-a="periodo" data-id="${k}">${k} meses</button>`).join('')}</div></div>
    <div class="papel"><div class="legenda"><span><i class="s1"></i>Compras</span><span><i class="s2"></i>Contas pagas</span></div>
      <div class="grafico"><div class="eixo" aria-hidden="true">${[1, .5, 0].map(k => `<span style="bottom:${k * 100}%">${inteiro(topo * k)}</span>`).join('')}</div>
        <div class="colunas">${l.map((x, i) => { const a = Math.max(0, x.compras) / topo * 100, b = Math.max(0, x.contas) / topo * 100; return `<button data-a="ver-mes" data-id="${x.mes}" aria-pressed="${x.mes === mes}" aria-label="${nomeMes(x.mes)}: ${euro(x.total)}, compras ${euro(x.compras)}, contas ${euro(x.contas)}"><span class="coluna">${x.mes === mes && x.total > 0 ? `<b>${inteiro(x.total)}</b>` : ''}${b ? `<i class="s2" style="height:${b}%"></i>` : ''}${a ? `<i class="s1" style="height:${a}%"></i>` : ''}</span><span class="mes">${periodo === 6 || x.mes === mes || ((l.length - 1 - i) % 2 === 0 && l[i - 1]?.mes !== mes && l[i + 1]?.mes !== mes) ? curto(x.mes) : '&nbsp;'}</span></button>`; }).join('')}</div></div>
      <p class="suave peq frase" style="margin-top:10px">${nomeMes(mes)}: ${euro(p.atual.compras)} em compras e ${euro(p.atual.contas)} em contas. Toca num mês para o ver.</p>
      <details><summary>Ver em tabela</summary><table><thead><tr><th>Mês</th><th>Compras</th><th>Contas</th><th>Total</th></tr></thead><tbody>${[...l].reverse().map(x => `<tr><td>${curto(x.mes)} ${x.mes.slice(0, 4)}</td><td>${euro(x.compras)}</td><td>${euro(x.contas)}</td><td>${euro(x.total)}</td></tr>`).join('')}</tbody></table></details></div>
    <h2>Por categoria em ${nomeMes(mes)}</h2>
    <div class="papel cats">${p.cats.map(c => `<div><div class="cat"><span>${CATEGORIAS[c.k]}</span><strong>${euro(c.v)}</strong></div><div class="fio">${c.v > 0 ? `<i style="width:${c.v / maior * 100}%"></i>` : ''}</div>${c.media != null ? `<p class="suave peq">Média: ${euro(c.media)}</p>` : ''}</div>`).join('')}</div>`;
}
const estadoSinc = () => local.casa ? `<span class="suave peq">${{ ok: 'Partilhada', erro: 'Sem ligação', 'a ligar': 'A atualizar…' }[sinc] || ''}</span>` : '';

function oferta(p) {
  const un = porUnidade(p);
  return `<li class="oferta"><div class="q">${etiquetaLoja(p.loja)}<h3>${esc(p.nome)}</h3><p class="suave peq">${[p.marca, dizer(p.tam) || p.emb, un ? euro(un) + '/' + NOME_U[p.tam.u] : ''].filter(Boolean).map(esc).join(' · ')}</p>
    <p class="suave peq">${[p.desc ? '−' + p.desc + '%' : '', p.nota, futura(p) ? 'a partir de ' + dia(p.de) : '', p.ate ? 'até ' + dia(p.ate) : '', Date.now() - p.visto > 2 * 864e5 ? 'lido a ' + dia(diaLocal(new Date(p.visto))) : ''].filter(Boolean).map(esc).join(' · ')}</p></div>
    <div class="p"><span class="preco ${ePromo(p) ? 'promo' : ''}">${euro(p.preco)}</span>${p.antes ? `<s>${euro(p.antes)}</s>` : ''}</div>
    <div class="acoes"><button class="liga" data-a="juntar-oferta" data-id="${esc(p.id)}">Juntar à lista</button>${urlOk(p.url) ? `<button class="liga" data-a="abrir" data-id="${esc(p.url)}">Ver no site</button>` : ''}</div></li>`;
}

function desenhar(topo) {
  const f = document.activeElement, id = f?.id, dentro = $('#ecra').contains(f);
  // Não apaga o que a pessoa está a escrever quando chega uma alteração do outro telemóvel.
  const texto = dentro && f.name === 'nome' ? f.value : null;
  if (dentro && ['meu-nome', 'raio', 'busca', 'aviso-dias'].includes(id)) return;
  $('#ecra').innerHTML = ecras[aba]();
  const alerta = emAtraso().length || resumoContas(mesDe(hoje())).falta.some(l => !l.auto && l.venc === hoje());
  $('#menu').innerHTML = [['lista', 'Lista'], ['promos', 'Preços'], ['talao', 'Talão'], ['gastos', 'Orçamento'], ['casa', 'Casa']]
    .map(([k, n]) => k === 'talao' ? `<button class="talao" data-a="talao">${icone(k)}${n}</button>` : `<button data-aba="${k}" ${aba === k ? 'aria-current="page"' : ''}>${icone(k)}${n}${k === 'gastos' && alerta ? '<i class="ponto"><span class="oculto">Há contas por pagar</span></i>' : ''}</button>`).join('');
  if (texto !== null) { const i = $('.juntar input'); if (i) { i.value = texto; i.focus(); } }
  if (topo) scrollTo(0, 0);
}

// ---------- Folhas ----------
const folha = $('#folha');
function abrirFolha(titulo, html) {
  folha.innerHTML = `<div class="dentro"><div class="cab"><h2 id="folha-titulo">${esc(titulo)}</h2><button class="fechar" data-a="fechar" aria-label="Fechar">×</button></div>${html}</div>`;
  if (!folha.open) { folha.showModal(); history.pushState({ folha: 1 }, ''); }
  folha.scrollTop = 0;
}
function fechar() { if (folha.open) { folha.close(); if (history.state?.folha) history.back(); } }
folha.addEventListener('cancel', e => { e.preventDefault(); fechar(); });
folha.addEventListener('click', e => { if (e.target === folha) fechar(); });
addEventListener('popstate', () => folha.open && folha.close());

const donoAtual = () => dono === 'pessoal' ? 'pessoal' : 'familia';
const escolhaDono = pessoal => `<fieldset class="partes escolha"><legend class="oculto">De quem é</legend><label><input type="radio" name="dono" value="familia" ${pessoal ? '' : 'checked'}><span>Família</span></label><label><input type="radio" name="dono" value="pessoal" ${pessoal ? 'checked' : ''}><span>Pessoal</span></label></fieldset>
  <p class="suave peq" style="margin:-6px 0 0">Os pessoais só tu vês, neste telemóvel.</p>`;
const escolhaCat = (v, livre) => `<label class="rot" for="cat">Categoria</label><select class="campo" id="cat" name="cat" ${livre ? 'data-livre="1"' : ''}>${Object.entries(CATEGORIAS).map(([k, n]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
const opLojas = v => Object.entries(LOJAS).map(([k, l]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${l.nome}</option>`).join('') + `<option value="" ${v ? '' : 'selected'}>Outra loja</option>`;

function folhaGasto(g = {}, texto = '') {
  if (!texto) fotoTalao = null;
  abrirFolha(g.id && registos.has(g.id) ? 'Compra' : 'Registar compra', `${texto ? `<p class="suave">${esc(texto)}</p>` : ''}
    <form data-f="gasto" data-id="${esc(g.id || '')}" data-nif="${esc(g.nif || '')}">
      ${escolhaDono(g.id && registos.has(g.id) ? ePessoal(g.id) : donoAtual() === 'pessoal')}
      <label class="rot" for="g-total">Total</label><input class="campo" id="g-total" name="total" inputmode="decimal" required autocomplete="off" placeholder="0,00" value="${g.total != null ? g.total.toFixed(2).replace('.', ',') : ''}">
      <div class="dois"><div><label class="rot" for="g-data">Data</label><input class="campo" id="g-data" name="data" type="date" required max="${hoje()}" value="${g.data || hoje()}"></div>
      <div><label class="rot" for="g-loja">Loja</label><select class="campo" id="g-loja" name="loja">${opLojas(g.loja)}</select></div></div>
      <label class="rot" for="g-nota">Nota (opcional)</label><input class="campo" id="g-nota" name="nota" maxlength="60" value="${esc(g.nota || '')}">
      ${escolhaCat(categoria({ t: 'gasto', ...g }), !g.cat)}
      <div class="pilha"><button class="bt forte">Guardar</button>${g.id && registos.has(g.id) ? `<button type="button" class="bt perigo" data-a="apagar" data-id="${esc(g.id)}">Apagar</button>` : ''}</div></form>`);
}
function folhaCodigo() {
  const q = qrcode(0, 'M'); q.addData(local.casa); q.make();
  abrirFolha('Código da casa', `<p>No outro telemóvel, abre <strong>Casa</strong>, carrega em <strong>Já tenho um código</strong> e fotografa este quadrado.</p>
    <div class="qr" role="img" aria-label="Código QR da casa">${q.createSvgTag({ cellSize: 4, margin: 0, scalable: true })}</div><p class="codigo">${esc(local.casa)}</p>
    <p class="suave peq" style="margin-top:12px">Quem tiver este código vê a vossa lista e os vossos gastos. Mostra-o só em pessoa.</p>`);
}
async function entrarCasa(codigo) {
  codigo = codigo.trim();
  if (!codigoValido(codigo)) return avisar('Esse código não é da Despensa. Confirma se o copiaste todo.');
  local.casa = codigo; local.sinc = null; await guardarLocal();
  if (local.nome) await guardar({ id: 'pessoa:' + local.aparelho, t: 'pessoa', nome: local.nome });
  fechar(); desenhar(); await ligar(); avisar('Telemóvel ligado à casa.');
}

function folhaConta(c = {}) {
  const nova = !c.id;
  abrirFolha(nova ? 'Adicionar conta ou despesa' : 'Editar conta', `<form data-f="conta" data-id="${esc(c.id || '')}">
    ${escolhaDono(c.id ? ePessoal(c.id) : donoAtual() === 'pessoal')}
    <label class="rot" for="c-nome">Nome</label><input class="campo" id="c-nome" name="nome" required maxlength="60" autocomplete="off" placeholder="Luz, renda, oficina…" value="${esc(c.nome || '')}">
    <div class="dois"><div><label class="rot" for="c-valor">Valor</label><input class="campo" id="c-valor" name="valor" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${c.valor != null ? c.valor.toFixed(2).replace('.', ',') : ''}"></div>
    <div><label class="rot" for="c-data">Data limite</label><input class="campo" id="c-data" name="inicio" type="date" required value="${c.inicio || hoje()}"></div></div>
    <p class="suave peq" style="margin-top:6px">Se ainda não sabes o valor, deixa em branco.</p>
    <button type="button" class="liga" data-a="foto-fatura">Ler o valor de uma fotografia da fatura</button>
    <label class="rot" for="c-cada" style="margin-top:4px">Repete-se</label><select class="campo" id="c-cada" name="cada">${Object.entries(REPETE).map(([k, n]) => `<option value="${k}" ${+k === (c.cada ?? 0) ? 'selected' : ''}>${n}</option>`).join('')}</select>
    ${escolhaCat(categoria({ t: 'conta', ...c }), !c.cat)}
    <label class="opcao"><input type="checkbox" name="variavel" ${c.variavel ? 'checked' : ''}><span>O valor muda de cada vez, como a luz ou a água</span></label>
    <label class="opcao"><input type="checkbox" name="auto" ${c.auto ? 'checked' : ''}><span>É débito direto: conta como paga no dia, sem aviso</span></label>
    ${nova ? '<label class="opcao"><input type="checkbox" name="paga"><span>Já está paga</span></label>' : ''}
    <div class="pilha"><button class="bt forte">Guardar</button>${nova ? '' : `<button type="button" class="bt perigo" data-a="apagar-conta" data-id="${esc(c.id)}">Apagar conta</button>`}</div></form>`);
}
function folhaPagar(chave) {
  const corte = chave.lastIndexOf('|'), id = chave.slice(0, corte), m = chave.slice(corte + 1);
  const l = [...resumoContas(m).linhas, ...emAtraso()].find(l => l.mes === m && (l.conta?.id === id || l.pag?.id === id));
  if (!l) return;
  const ativa = l.conta && !l.conta.x;
  abrirFolha(l.nome, `<p class="suave">${l.auto ? 'Débito direto a' : 'Data limite:'} ${dia(l.venc)}${l.pag && nomeDe(l.pag) ? ' · Paga por ' + esc(nomeDe(l.pag)) : ''}</p>
    <form data-f="pagar" data-id="${esc(l.pag?.id || idPag(l.conta, m))}" data-conta="${esc(l.conta?.id || l.pag.conta)}" data-nome="${esc(l.nome)}" data-venc="${l.venc}">
    <div class="dois"><div><label class="rot" for="p-valor">Valor pago</label><input class="campo" id="p-valor" name="valor" inputmode="decimal" required autocomplete="off" placeholder="0,00" value="${l.valor != null ? l.valor.toFixed(2).replace('.', ',') : ''}"></div>
    <div><label class="rot" for="p-data">Paga em</label><input class="campo" id="p-data" name="pago" type="date" required max="${hoje()}" value="${l.pag?.pago || hoje()}"></div></div>
    ${!l.pag && l.conta?.variavel && l.valor != null ? '<p class="suave peq" style="margin-top:6px">É o último valor conhecido. Corrige com o da fatura.</p>' : ''}
    <button type="button" class="liga" data-a="foto-fatura">Ler o valor de uma fotografia da fatura</button>
    <div class="pilha"><button class="bt forte">${l.pag ? 'Guardar' : 'Marcar como paga'}</button>
    ${l.pag ? `<button type="button" class="bt perigo" data-a="anular" data-id="${esc(l.pag.id)}">Anular pagamento</button>` : ''}
    ${ativa ? `<button type="button" class="bt" data-a="conta" data-id="${esc(l.conta.id)}">Editar conta</button>` : ''}</div></form>`);
}

// ---------- Avisos e cópia ----------
let semAvisos = false, tMarcar;
async function marcarAvisos(pedir) {
  if (!Capacitor.isNativePlatform()) return;
  let p = await LocalNotifications.checkPermissions();
  if (pedir && p.display !== 'granted' && p.display !== 'denied') p = await LocalNotifications.requestPermissions();
  semAvisos = p.display === 'denied' && local.avisoDias >= 0;
  const antigos = (await LocalNotifications.getPending()).notifications;
  if (antigos.length) await LocalNotifications.cancel({ notifications: antigos.map(n => ({ id: n.id })) });
  if (p.display !== 'granted' || local.avisoDias < 0) return;
  await LocalNotifications.createChannel({ id: 'contas', name: 'Contas para pagar', importance: 4 });
  const l = avisos(local.avisoDias);
  // Hora aproximada: não pede ao Android a permissão especial de alarmes exatos.
  if (l.length) await LocalNotifications.schedule({ notifications: l.map((a, i) => ({ id: i + 1, title: a.titulo, body: a.texto, channelId: 'contas', isExactNotification: false, schedule: { at: a.quando, allowWhileIdle: true } })) });
}
const remarcar = () => { clearTimeout(tMarcar); tMarcar = setTimeout(() => marcarAvisos().catch(console.error), 1500); };

async function exportarCSV() {
  const nome = `despensa-${hoje()}.csv`, dados = exportar();
  if (Capacitor.isNativePlatform()) {
    const { uri } = await Filesystem.writeFile({ path: nome, data: dados, directory: Directory.Cache, encoding: Encoding.UTF8 });
    try { await Share.share({ title: nome, files: [uri], dialogTitle: 'Guardar os gastos' }); } catch (e) { if (!/cancel/i.test(e?.message || '')) throw e; }
    return;
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([dados], { type: 'text/csv' })), download: nome });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
let porImportar = [];
$('#ficheiro').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  let r;
  try { r = importar(abrirTexto(await f.arrayBuffer())); } catch { return avisar('Este ficheiro não é um CSV da Despensa.'); }
  porImportar = r.novos;
  const conta = (n, um, varios) => n === 1 ? '1 ' + um : n + ' ' + varios;
  abrirFolha('Importar CSV', `<p>${r.novos.length ? `Há <strong>${conta(r.novos.length, 'registo novo', 'registos novos')}</strong> para juntar.` : 'Não há nada novo para juntar.'}${r.iguais ? ` ${conta(r.iguais, 'já existe e fica', 'já existem e ficam')} como está${r.iguais > 1 ? 'o' : ''}.` : ''}</p>
    ${r.erradas ? `<p class="passou-txt" style="margin-top:8px">${conta(r.erradas, 'linha não foi percebida e fica', 'linhas não foram percebidas e ficam')} de fora.</p>` : ''}
    ${local.casa && r.novos.length ? '<p class="suave peq" style="margin-top:8px">Vão aparecer também no outro telemóvel.</p>' : ''}
    <div class="pilha">${r.novos.length ? '<button class="bt forte" data-a="importar-ja">Juntar</button>' : ''}<button class="bt" data-a="fechar">${r.novos.length ? 'Cancelar' : 'Fechar'}</button></div>`);
};

let modoFoto = 'talao', fotoTalao = null;
const escolherFoto = (modo, origem) => { modoFoto = modo; $(origem).value = ''; $(origem).click(); };
async function tratarFoto(ficheiro) {
  if (!ficheiro) return;
  if (modoFoto === 'casa') {
    const c = (await lerCodigos(ficheiro).catch(() => [])).find(codigoValido);
    return c ? entrarCasa(c) : avisar('Não encontrei o código na fotografia. Tenta mais perto e sem reflexos.');
  }
  if (modoFoto === 'fatura') {
    // Preenche só o valor no formulário que já está aberto.
    const campo = folha.querySelector('[name=valor]'); if (!campo) return;
    avisar('A ler a fatura…');
    const r = await lerTalao(ficheiro).catch(() => ({}));
    if (!campo.isConnected) return;
    if (!r.total || r.total < 0) return avisar('Não encontrei o valor. Escreve-o à mão.');
    campo.value = r.total.toFixed(2).replace('.', ',');
    return avisar(r.modo === 'qr' ? 'Valor lido do código QR. Confirma a data limite.' : 'Valor lido do texto. Confirma antes de guardar.');
  }
  fotoTalao = ficheiro;
  abrirFolha('A ler o talão', '<p id="passo" role="status">A abrir a fotografia…</p>');
  let r;
  try { r = await lerTalao(ficheiro, t => { const e = $('#passo'); if (e) e.textContent = t; }); }
  catch (e) { console.error(e); return folhaGasto({}, 'Não consegui ler esta fotografia. Escreve o total do talão.'); }
  if (!folha.open) return;
  if (r.anulado) return folhaGasto({}, 'Este documento está marcado como anulado. Confirma antes de registar.');
  if (r.modo === 'qr') {
    // O mesmo talão dá sempre o mesmo registo, mesmo fotografado pelas duas pessoas.
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(r.documento)));
    const id = 'gasto:' + [...h.slice(0, 12)].map(b => b.toString(16).padStart(2, '0')).join('');
    const ja = [id, comDono(id, true)].map(k => registos.get(k)).find(r => r && !r.x);
    if (ja) return folhaGasto(ja, 'Este talão já estava registado.');
    const loja = NIFS[r.nif] || (registos.get('nif:' + r.nif) || registos.get('eu:nif:' + r.nif))?.loja || '';
    return folhaGasto({ id, nif: r.nif, total: r.total, data: r.data, loja }, r.devolucao ? 'É uma devolução: o valor é descontado do gasto.' : loja ? 'Lido do código QR do talão. Confirma e guarda.' : 'Lido do código QR. Escolhe a loja: a app lembra-se da próxima vez.');
  }
  folhaGasto({ total: r.total, data: r.data, loja: r.loja }, r.total ? 'Lido do texto da fotografia, que pode ter erros. Confirma o total.' : 'Não encontrei o total. Escreve-o à mão.');
}
$('#camara').onchange = $('#galeria').onchange = e => tratarFoto(e.target.files[0]);

// ---------- Ações ----------
const acoes = {
  fechar, atualizar: () => atualizarPrecos(true).catch(console.error), abrir: id => urlOk(id) && window.open(id, '_blank', 'noopener'),
  visto: id => { const i = registos.get(id); guardar({ id, feito: i.feito ? 0 : 1 }); },
  limpar: async () => { for (const i of todos('item').filter(i => i.feito)) await apagar(i.id); },
  item(id) {
    const i = registos.get(id);
    abrirFolha('Produto', `<form data-f="item" data-id="${esc(id)}"><label class="rot" for="i-nome">Nome</label><input class="campo" id="i-nome" name="nome" required maxlength="80" value="${esc(i.nome)}">
      <div class="dois"><div><label class="rot" for="i-q">Quantidade</label><input class="campo" id="i-q" name="q" type="number" inputmode="numeric" min="1" max="99" value="${i.q || 1}"></div><div><label class="rot" for="i-p">Preço (opcional)</label><input class="campo" id="i-p" name="preco" inputmode="decimal" value="${i.preco ? i.preco.toFixed(2).replace('.', ',') : ''}"></div></div>
      <div class="pilha"><button class="bt forte">Guardar</button><button type="button" class="bt perigo" data-a="apagar" data-id="${esc(id)}">Tirar da lista</button></div></form>`);
  },
  ofertas: folhaOfertas,
  'parte-lista': id => { parteLista = id; desenhar(true); if (id === 'onde') procurarPrecos(); },
  'parte-precos': id => { partePrecos = id; desenhar(); },
  async fixar(x) { const [id, k, ...p] = x.split('|'), i = registos.get(id); await guardar({ id, fix: { ...i.fix, [k]: p.join('|') } }); folhaOfertas(id); },
  async 'juntar-oferta'(id) {
    const p = vista.id.get(id) || ativas().find(p => p.id === id); if (!p) return;
    await guardar({ t: 'item', nome: p.nome.slice(0, 80), marca: p.marca, fix: { [p.loja]: p.id }, q: 1, criado: Date.now() }); procurarPrecos();
    avisar('Junto à lista.');
  },
  filtro: id => { filtro = id; desenhar(); },
  mes(id) { const d = new Date(+mes.slice(0, 4), +mes.slice(5) - 1 + +id, 1); mes = mesDe(diaLocal(d)); desenhar(); },
  orcamento() {
    const m = aba === 'gastos' ? mes : mesDe(hoje()), q = aba === 'gastos' ? donoAtual() : 'familia', v = orcamento(m, q);
    abrirFolha(q === 'pessoal' ? 'O teu limite mensal' : 'Orçamento mensal', `<form data-f="orcamento" data-id="${m}" data-dono="${q}"><label class="rot" for="o-v">${q === 'pessoal' ? 'Quanto queres gastar por mês em compras pessoais' : 'Quanto querem gastar por mês em compras'}</label><input class="campo" id="o-v" name="valor" inputmode="decimal" required placeholder="400" value="${v ?? ''}">
      <p class="suave peq" style="margin-top:8px">Conta a partir de ${nomeMes(m)}. Os meses anteriores não mudam.</p><div class="pilha"><button class="bt forte">Guardar</button></div></form>`);
  },
  gasto: id => folhaGasto(id ? registos.get(id) : {}),
  apagar: async id => { await apagar(id); fechar(); avisar('Apagado.'); },
  talao() {
    abrirFolha('Registar talão', `<p>Estica o talão e apanha bem o <strong>código QR</strong>. É dele que vêm o total e a data exatos.</p><p class="suave peq" style="margin-top:8px">A fotografia é lida no telemóvel e não fica guardada na app.</p>
      <div class="pilha"><button class="bt forte" data-a="camara">Tirar fotografia</button><button class="bt" data-a="galeria">Escolher da galeria</button><button class="bt" data-a="gasto">Escrever à mão</button></div>`);
  },
  camara: () => escolherFoto('talao', '#camara'), galeria: () => escolherFoto('talao', '#galeria'),
  parte: id => { parte = id; desenhar(); },
  dono: id => { dono = id; desenhar(); },
  periodo: id => { periodo = +id; desenhar(); },
  'ver-mes': id => { mes = id; desenhar(); },
  conta: id => folhaConta(id ? registos.get(id) : {}),
  pagar: folhaPagar,
  'foto-fatura': () => escolherFoto('fatura', '#galeria'),
  anular: async id => { await apagar(id); fechar(); avisar('Pagamento anulado.'); },
  'apagar-conta': id => abrirFolha('Apagar esta conta?', `<p>Deixa de aparecer nos próximos meses. Os pagamentos já registados ficam no histórico.</p><div class="pilha"><button class="bt perigo" data-a="apagar" data-id="${esc(id)}">Apagar conta</button><button class="bt" data-a="fechar">Cancelar</button></div>`),
  'atualizar-app': () => { if (!nova) return; window.open(nova.url, '_blank', 'noopener'); fechar(); avisar('A descarregar no browser…'); },
  adiar: async () => { local.adiei = { v: nova?.v, quando: Date.now() }; await guardarLocal(); fechar(); },
  'procurar-versao': () => { avisar('A procurar…'); verVersao(true).catch(() => avisar('Não consegui verificar. Confirma a ligação à internet.')); },
  exportar: () => exportarCSV().catch(e => { console.error(e); avisar('Não consegui criar o ficheiro.'); }),
  importar: () => { $('#ficheiro').value = ''; $('#ficheiro').click(); },
  'importar-ja': async () => { const l = porImportar; porImportar = []; await guardarVarios(l); fechar(); avisar(l.length === 1 ? '1 registo junto.' : l.length + ' registos juntos.'); },
  async 'criar-casa'() { local.casa = novoCodigo(); local.sinc = null; await guardarLocal(); if (local.nome) await guardar({ id: 'pessoa:' + local.aparelho, t: 'pessoa', nome: local.nome }); desenhar(); folhaCodigo(); ligar(); },
  'mostrar-codigo': folhaCodigo,
  async acertar() { avisar('A acertar com o outro telemóvel…'); await ligar(); desenhar(); avisar(local.sinc?.erro ? 'Não consegui. Vê a razão aqui em Casa.' : 'Enviado. O outro telemóvel recebe quando tiver a app aberta.'); },
  entrar: () => abrirFolha('Entrar numa casa', `<div class="pilha"><button class="bt forte" data-a="foto-casa">Fotografar o código</button></div><form data-f="codigo"><label class="rot" for="c">Ou cola o código</label><input class="campo" id="c" name="c" autocomplete="off" autocapitalize="off" spellcheck="false"><div class="pilha"><button class="bt">Entrar</button></div></form>
    <p class="suave peq" style="margin-top:12px">O que já tens neste telemóvel junta-se ao que está na casa.</p>`),
  'foto-casa': () => escolherFoto('casa', '#camara'),
  sair: () => abrirFolha('Deixar de partilhar?', `<p>Os dados que já tens ficam neste telemóvel, mas deixam de ser atualizados com o outro. O outro telemóvel também fica com a cópia dele.</p><div class="pilha"><button class="bt perigo" data-a="sair-ja">Deixar de partilhar</button><button class="bt" data-a="fechar">Cancelar</button></div>`),
  async 'sair-ja'() { desligar(); local.casa = null; local.sinc = null; sinc = 'fora'; await guardarLocal(); fechar(); desenhar(); },
  async loja(id) { const s = new Set(minhas()); s.has(id) ? s.delete(id) : s.add(id); if (!s.size) return avisar('Escolhe pelo menos uma loja.'); local.lojas = Object.keys(LOJAS).filter(k => s.has(k)); await guardarLocal(); await fotografar(); desenhar(); },
  async perto() {
    avisar('A procurar lojas…');
    let pos;
    try { pos = await posicaoAtual(); } catch { return avisar('Sem acesso à localização. Podes escolher as lojas à mão.'); }
    const l = lojasPerto(pos, local.raio);
    if (!l.length) return avisar(`Não encontrei as tuas lojas a menos de ${local.raio} km. Aumenta a distância.`);
    local.posicao = pos; local.perto = l.slice(0, 60); local.lojas = Object.keys(LOJAS).filter(k => l.some(x => x.loja === k));
    await guardarLocal(); await fotografar(); desenhar(); avisar(`${l.length} ${l.length === 1 ? 'loja' : 'lojas'} até ${local.raio} km. Os preços mostram só estas marcas.`);
  }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a],[data-aba]'); if (!b) return;
  if (b.dataset.aba) { aba = b.dataset.aba; if (aba === 'gastos') mes = mesDe(hoje()); desenhar(true); $('#ecra').focus({ preventScroll: true }); if (aba === 'promos') procurarPrecos(); return; }
  acoes[b.dataset.a]?.(b.dataset.id);
});
const formularios = {
  async juntar(f) { const nome = f.nome.value.trim(); if (!nome) return; f.nome.value = ''; await guardar({ t: 'item', nome, q: 1, criado: Date.now() }); procurarPrecos(); $('.juntar input')?.focus(); },
  async item(f, id) { const nome = f.nome.value.trim(); if (!nome) return; const novoNome = nome !== registos.get(id).nome; if (novoNome) procurarPrecos();
    await guardar({ id, nome, ...(novoNome ? { fix: null, marca: '' } : {}), q: Math.min(99, Math.max(1, parseInt(f.q.value) || 1)), preco: valor(f.preco.value) || null }); fechar(); },
  async orcamento(f, m) { const v = valor(f.valor.value); if (!(v > 0)) return avisar('Escreve um valor maior do que zero.'); await guardar({ id: comDono('orc:' + m, f.dataset.dono === 'pessoal'), t: 'orc', mes: m, valor: v }); fechar(); },
  async gasto(f, id) {
    const total = valor(f.total.value); if (!total) return avisar('Escreve o total da compra.');
    const novo = !id || !registos.has(id) || registos.get(id).x, meu = f.dono.value === 'pessoal';
    id = novo ? comDono(id || 'gasto:' + aleatorio(8), meu) : await mudarDono(id, meu);
    await guardar({ id, t: 'gasto', x: 0, cat: f.cat.value, total, data: f.data.value, loja: f.loja.value, nota: f.nota.value.trim(), ...(novo ? { quem: local.aparelho } : {}) });
    const nif = f.dataset.nif;
    if (nif && !NIFS[nif] && f.loja.value) await guardar({ id: comDono('nif:' + nif, meu), t: 'nif', loja: f.loja.value });
    const dados = { loja: f.loja.value, data: f.data.value, meu, ficheiro: fotoTalao }; fotoTalao = null;
    if (novo && todos('item').some(i => i.feito)) folhaItens(dados); else fechar();
    const r = resumo(mesDe(dados.data), new Date(), meu ? 'pessoal' : 'familia');
    if (meu) return avisar(r.valor == null || r.restam < 0 ? 'Compra pessoal guardada.' : `Compra pessoal guardada. Restam ${euro(r.restam)}.`);
    avisar(r.valor == null ? 'Compra guardada.' : r.restam < 0 ? `Compra guardada. Passaram o orçamento em ${euro(-r.restam)}.` : `Compra guardada. Restam ${euro(r.restam)}${r.pct >= .85 ? ': já gastaram ' + Math.round(r.pct * 100) + '%' : ''}.`);
  },
  async conta(f, id) {
    const nome = f.nome.value.trim(), bruto = f.valor.value.trim(), v = bruto ? dinheiro(bruto) : null;
    if (!nome) return;
    if (bruto && !(v > 0)) return avisar('Esse valor não é válido. Escreve, por exemplo, 45,90.');
    if (f.paga?.checked && v == null) return avisar('Para marcar como paga, escreve o valor.');
    if (f.auto.checked && v == null) return avisar('Num débito direto, escreve pelo menos o valor habitual.');
    const meu = f.dono.value === 'pessoal';
    const c = await guardar({ id: id ? await mudarDono(id, meu) : comDono('conta:' + aleatorio(8), meu), t: 'conta', cat: f.cat.value, nome, valor: v, inicio: f.inicio.value, cada: +f.cada.value, variavel: f.variavel.checked ? 1 : 0, auto: f.auto.checked ? 1 : 0 });
    if (f.paga?.checked) { const m = mesDe(c.inicio); await guardar({ id: idPag(c, m), t: 'pag', x: 0, conta: c.id, nome, venc: c.inicio, valor: v, pago: c.inicio < hoje() ? c.inicio : hoje(), quem: local.aparelho }); }
    if (!id) mes = mesDe(c.inicio);
    dono = meu ? 'pessoal' : 'familia';
    fechar(); desenhar(); avisar(id ? 'Conta alterada.' : 'Conta guardada.');
    marcarAvisos(!c.auto && !f.paga?.checked).catch(console.error);
  },
  async pagar(f, id) {
    const v = dinheiro(f.valor.value); if (!(v > 0)) return avisar('Escreve o valor pago.');
    const antes = registos.get(id), novo = !antes || antes.x;
    await guardar({ id, t: 'pag', x: 0, conta: f.dataset.conta, nome: f.dataset.nome, venc: f.dataset.venc, valor: v, pago: f.pago.value, ...(novo ? { quem: local.aparelho, auto: 0 } : {}) });
    fechar(); avisar(novo ? 'Marcada como paga.' : 'Pagamento alterado.');
  },
  async precos(f) {
    const l = [], fora = [], { loja, data, meu } = f.dataset;
    for (const i of todos('item').filter(i => i.feito && f.elements[i.id])) {
      const v = valor(f.elements[i.id].value), p = verOfertas(i).lojas[loja]?.melhor?.p;
      if (v > 0) l.push({ id: comDono('preco:' + aleatorio(8), !!meu), t: 'preco', x: 0, nome: i.nome, chave: chave(i.nome), loja, data, preco: v, ...(p?.tam ? { tam: p.tam } : {}) });
      fora.push({ id: i.id, t: 'item', x: 1 });
    }
    await guardarVarios([...l, ...fora]); fechar(); avisar(l.length ? `${l.length === 1 ? '1 preço guardado' : l.length + ' preços guardados'}.` : 'Lista atualizada.');
  },
  codigo: f => entrarCasa(f.c.value)
};
const valor = s => dinheiro(s) || 0;
document.addEventListener('submit', e => { e.preventDefault(); formularios[e.target.dataset.f]?.(e.target, e.target.dataset.id); });
document.addEventListener('input', e => {
  // Enquanto não se escolher a categoria à mão, a app sugere uma pelo nome.
  if (e.target.name === 'cat') delete e.target.dataset.livre;
  if (['c-nome', 'g-nota'].includes(e.target.id)) { const c = $('#cat'); if (c?.dataset.livre) c.value = palpite(e.target.value) || (e.target.id === 'g-nota' ? 'mercado' : 'outros'); }
  if (e.target.id !== 'busca') return;
  busca = e.target.value; const p = document.createElement('div'); p.innerHTML = ecras.promos(); $('#resultados').replaceWith(p.querySelector('#resultados'));
});
document.addEventListener('change', async e => {
  const { id, value, checked } = e.target;
  if (id === 'meu-nome') { local.nome = value.trim(); await guardarLocal(); await guardar({ id: 'pessoa:' + local.aparelho, t: 'pessoa', nome: local.nome || 'Sem nome' }); }
  if (id === 'raio') { local.raio = +value; await guardarLocal(); }
  if (id === 'aviso-dias') { local.avisoDias = +value; await guardarLocal(); marcarAvisos(local.avisoDias >= 0).catch(console.error); }
  if (id === 'wifi') { local.soWifi = checked; await guardarLocal(); }
});

// Procura uma versão nova ao abrir ou voltar à app (no máximo de 6 em 6 horas) ou quando se pede.
async function verVersao(pedido) {
  if (!__REPO__) return;
  if (!pedido && Date.now() - (local.viVersao || 0) < 216e5) return;
  const resp = await fetch(`https://api.github.com/repos/${__REPO__}/releases/latest`, { cache: 'no-store' });
  if (!resp.ok) throw new Error('HTTP ' + resp.status);
  const l = await resp.json(), n = v => +String(v).split('.').pop();
  local.viVersao = Date.now(); await guardarLocal();
  // Só aceita um APK deste mesmo projeto.
  const apk = (l.assets || []).map(a => a.browser_download_url).find(u => u?.startsWith(`https://github.com/${__REPO__}/releases/download/`) && u.endsWith('.apk'));
  if (!apk || !(n(l.tag_name) > n(__VERSAO__))) { nova = null; if (pedido) avisar('Já tens a versão mais recente.'); return; }
  nova = { v: l.tag_name.replace(/^v/, ''), url: apk, notas: String(l.body || '').split('\n---')[0].trim() };
  if (aba === 'casa') desenhar();
  proporVersao(pedido);
}
function proporVersao(pedido) {
  // Não interrompe quem está a meio de alguma coisa, nem insiste no mesmo dia.
  if (!nova || (!pedido && (folha.open || $('.juntar input[name=nome]')?.value || (local.adiei?.v === nova.v && Date.now() - local.adiei.quando < 864e5)))) return;
  const notas = nova.notas.split('\n').map(x => x.replace(/^[-*]\s*/, '').trim()).filter(Boolean).slice(0, 8);
  abrirFolha('Há uma versão nova', `<p>Tens a ${__VERSAO__} e já saiu a <strong>${esc(nova.v)}</strong>. Os teus dados mantêm-se.</p>
    ${notas.length ? `<ul class="notas">${notas.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    <p class="suave peq" style="margin-top:10px">Quando a descarga acabar, abre o ficheiro e carrega em Atualizar ou Instalar.</p>
    <div class="pilha"><button class="bt forte" data-a="atualizar-app">Atualizar agora</button><button class="bt" data-a="adiar">Mais tarde</button></div>`);
}

if (Capacitor.isNativePlatform()) enviarCom((url, corpo) => http(url, { method: 'POST', body: corpo, headers: { 'Content-Type': 'text/plain', 'User-Agent': `Despensa/${__VERSAO__}${__REPO__ ? ` (+https://github.com/${__REPO__})` : ''}` } }));
await iniciar();
leitura = (await ler('leitura')) || {};
await abrirCatalogo();
aoMudar(() => { fecharAutomaticas().catch(console.error); desenhar(); remarcar(); });
ouvirEstado(s => { if (sinc !== s || aba === 'casa') { sinc = s; desenhar(); } });
await fecharAutomaticas();
desenhar();
fotografar().then(() => desenhar()).catch(console.error);
remarcar();
ligar().catch(console.error);
atualizarPrecos().catch(console.error);
verVersao().catch(() => {}); // ao arrancar
document.addEventListener('visibilitychange', () => { if (document.hidden) { desligar(); } else { fecharAutomaticas().catch(console.error); desenhar(); remarcar(); ligar().catch(console.error); atualizarPrecos().catch(console.error); verVersao().catch(() => {}); } });
addEventListener('online', () => ligar().catch(console.error));
