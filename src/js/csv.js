// Exporta e importa compras, contas, pagamentos e orçamento num CSV que abre no Excel português.
import { registos, todos, ePessoal, comDono } from './estado.js';
import { CATEGORIAS } from './resumo.js';
import { dizer, tamanho } from './medidas.js';
import { palavras } from './procura.js';
import { diaLocal } from './promos.js';

const COLUNAS = ['Tipo', 'Data', 'Nome', 'Valor', 'Loja', 'Nota', 'Quem', 'Repete (meses)', 'Valor variável', 'Débito direto', 'Pago em', 'De quem é', 'Categoria', 'Id'];
const LOJA = { continente: 'Continente', pingodoce: 'Pingo Doce', auchan: 'Auchan', lidl: 'Lidl', intermarche: 'Intermarché', aldi: 'Aldi' };
const simples = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const deLoja = s => Object.keys(LOJA).find(k => simples(LOJA[k]) === simples(s)) || '';
const quem = r => (r.quem && registos.get('pessoa:' + r.quem)?.nome) || r.quemNome || '';
const n = v => v == null ? '' : v.toFixed(2).replace('.', ',');
// Um texto começado por = + - @ seria lido como fórmula pelo Excel.
const texto = s => /^[=+\-@\t]/.test(s || '') ? "'" + s : s || '';
const celula = s => /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;

export function exportar() {
  const l = [
    ...todos('gasto').map(g => ['Compra', g.data, '', n(g.total), LOJA[g.loja] || '', texto(g.nota), texto(quem(g)), '', '', '', '', g.id]),
    ...todos('pag').map(p => ['Pagamento', p.venc, texto(p.nome), n(p.valor), '', '', texto(quem(p)), '', '', p.auto ? 'Sim' : '', p.pago, p.id]),
    ...todos('conta').map(c => ['Conta', c.inicio, texto(c.nome), n(c.valor), '', '', '', String(c.cada || 0), c.variavel ? 'Sim' : '', c.auto ? 'Sim' : '', '', c.id]),
    ...todos('preco').map(p => ['Preço', p.data, texto(p.nome), n(p.preco), LOJA[p.loja] || '', dizer(p.tam), '', '', '', '', '', p.id]),
    ...todos('orc').map(o => ['Orçamento', o.mes + '-01', '', n(o.valor), '', '', '', '', '', '', '', o.id])
  ].map(l => { const id = l.pop(); return [...l, ePessoal(id) ? 'Pessoal' : 'Família', CATEGORIAS[registos.get(id).cat] || '', id]; }).sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
  return '\ufeff' + [COLUNAS, ...l].map(x => x.map(celula).join(';')).join('\r\n') + '\r\n';
}

export function abrirTexto(bytes) {
  // O Excel em Windows pode gravar em Windows-1252 em vez de UTF-8.
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
}
function partir(s) {
  s = s.replace(/^\ufeff/, '').replace(/^sep=.\r?\n/i, '');
  const primeira = s.split('\n')[0], sep = primeira.split(';').length >= primeira.split(',').length ? ';' : ',';
  const linhas = []; let l = [], c = '', dentro = false;
  for (let i = 0; i < s.length; i++) {
    const x = s[i];
    if (dentro) { if (x === '"') { if (s[i + 1] === '"') { c += x; i++; } else dentro = false; } else c += x; }
    else if (x === '"' && !c) dentro = true;
    else if (x === sep) { l.push(c); c = ''; }
    else if (x === '\n') { l.push(c.replace(/\r$/, '')); linhas.push(l); l = []; c = ''; }
    else c += x;
  }
  if (c || l.length) { l.push(c); linhas.push(l); }
  return linhas.filter(x => x.some(y => y.trim()));
}
export function dinheiro(s) {
  s = String(s ?? '').replace(/[€\s]/g, '');
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  return /^-?\d+(\.\d{1,2})?$/.test(s) ? parseFloat(s) : null;
}
function data(s) {
  const a = String(s ?? '').trim(); let m = a.match(/^(\d{4})-(\d\d?)-(\d\d?)/);
  if (!m) { const p = a.match(/^(\d\d?)[/.-](\d\d?)[/.-](\d{4})/); if (p) m = [0, p[3], p[2], p[1]]; }
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return d.getMonth() === +m[2] - 1 && d.getDate() === +m[3] ? diaLocal(d) : null;
}
const impr = s => { let a = 5381, b = 52711; for (const c of s) { const k = c.codePointAt(0); a = Math.imul(a, 33) ^ k; b = Math.imul(b, 31) ^ k; } return ((a >>> 0).toString(16) + (b >>> 0).toString(16)); };

// Devolve o que falta juntar. O que já existe fica como está; importar duas vezes não duplica nada.
export function importar(s) {
  const [cab, ...linhas] = partir(s);
  const col = nome => (cab || []).findIndex(c => simples(c) === simples(nome));
  const i = Object.fromEntries(COLUNAS.map(c => [c, col(c)]));
  if (i.Tipo < 0 || i.Data < 0 || i.Valor < 0) throw new Error('formato');
  const novos = [], repetidas = {}; let iguais = 0, erradas = 0;
  for (const l of linhas) {
    const v = c => (i[c] < 0 ? '' : (l[i[c]] ?? '').trim());
    const t = c => v(c).replace(/^'(?=[=+\-@])/, '').slice(0, 80);
    const sim = c => simples(v(c)) === 'sim' ? 1 : 0;
    const tipo = simples(v('Tipo')), dia = data(v('Data')), valor = dinheiro(v('Valor')), id = v('Id');
    const chave = [tipo, dia, valor, t('Nome'), t('Loja'), t('Nota')].join('|');
    const ordem = repetidas[chave] = (repetidas[chave] || 0) + 1;
    const meu = simples(v('De quem é')) === 'pessoal', cat = Object.keys(CATEGORIAS).find(k => simples(CATEGORIAS[k]) === simples(v('Categoria')));
    const novoId = p => comDono(id.replace(/^eu:/, '').startsWith(p + ':') && id.length < 120 ? id : `${p}:csv${impr(chave + '|' + ordem + (meu ? '|eu' : ''))}`, id ? ePessoal(id) : meu);
    let r = null;
    if (dia) {
      if (tipo === 'compra' && valor) r = { id: novoId('gasto'), t: 'gasto', data: dia, total: valor, loja: deLoja(v('Loja')), nota: t('Nota'), quemNome: t('Quem') };
      else if (tipo === 'conta' && t('Nome')) { const m = parseInt(v('Repete (meses)')) || 0; r = { id: novoId('conta'), t: 'conta', nome: t('Nome'), inicio: dia, valor, cada: [0, 1, 2, 3, 6, 12].includes(m) ? m : 0, variavel: sim('Valor variável'), auto: sim('Débito direto') }; }
      else if (tipo === 'pagamento' && t('Nome') && valor != null) { const p = novoId('pag'); r = { id: p, t: 'pag', conta: p.replace(/^eu:/, '').split(':').slice(1, -1).join(':'), nome: t('Nome'), venc: dia, valor, pago: data(v('Pago em')) || dia, auto: sim('Débito direto'), quemNome: t('Quem') }; }
      else if (tipo === 'preco' && t('Nome') && valor > 0) { const tam = tamanho(v('Nota')); r = { id: novoId('preco'), t: 'preco', nome: t('Nome'), chave: palavras(t('Nome')).join(' '), loja: deLoja(v('Loja')), data: dia, preco: valor, ...(tam ? { tam } : {}) }; }
      else if (tipo === 'orcamento' && valor > 0) r = { id: comDono('orc:' + dia.slice(0, 7), meu), t: 'orc', mes: dia.slice(0, 7), valor };
    }
    if (!r) erradas++;
    else if (registos.get(r.id) && !registos.get(r.id).x) iguais++;
    else novos.push({ ...r, ...(cat ? { cat } : {}), x: 0 });
  }
  return { novos, iguais, erradas };
}
