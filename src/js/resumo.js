// Números do painel: evolução por mês e por categoria.
import { todos } from './estado.js';
import { palavras } from './procura.js';

export const CATEGORIAS = { mercado: 'Supermercado', casa: 'Casa', servicos: 'Luz, água, gás e net', transportes: 'Transportes', saude: 'Saúde', educacao: 'Educação', lazer: 'Restaurantes e lazer', animais: 'Animais', tabaco: 'Tabaco', outros: 'Outros' };
const PISTAS = {
  casa: 'renda condominio prestacao hipoteca imi mobilia obra', servicos: 'luz agua gas internet net eletricidade edp meo nos vodafone nowo galp endesa goldenergy telemovel televisao',
  transportes: 'gasolina gasoleo combustivel oficina iuc passe portagem verde estacionamento carro inspecao pneu uber comboio', saude: 'farmacia medico consulta dentista hospital seguro saude oculo',
  educacao: 'escola propina creche faculdade livro explicacao', lazer: 'restaurante cafe jantar almoco cinema ginasio netflix spotify viagem ferias', animais: 'veterinario racao cao gato', tabaco: 'tabaco cigarro iqos'
};
const PALAVRAS = new Map(Object.entries(PISTAS).flatMap(([k, s]) => s.split(' ').map(p => [p, k])));
export function palpite(nome) {
  const p = palavras(nome || '');
  if (p.includes('seguro') && p.some(x => PALAVRAS.get(x) === 'transportes' || x === 'automovel')) return 'transportes';
  if (p.includes('seguro') && p.some(x => ['casa', 'multirrisco', 'habitacao'].includes(x))) return 'casa';
  return p.map(x => PALAVRAS.get(x)).find(Boolean) || null;
}
export const categoria = (r, conta) => CATEGORIAS[r.cat] ? r.cat : r.t === 'gasto' ? palpite(r.nota) || 'mercado' : CATEGORIAS[conta?.cat] ? conta.cat : palpite(r.nome) || 'outros';

const c = v => Math.round(v * 100);
const nMes = m => +m.slice(0, 4) * 12 + +m.slice(5, 7) - 1;
const deN = n => `${Math.floor(n / 12)}-${String(n % 12 + 1).padStart(2, '0')}`;

// Compras pela data; contas pagas pelo mês do prazo, como no ecrã das contas.
function movimentos(quem) {
  const contas = new Map(todos('conta').map(x => [x.id, x]));
  return [...todos('gasto', quem).map(g => ({ mes: g.data.slice(0, 7), tipo: 'compras', v: c(g.total), cat: categoria(g) })),
    ...todos('pag', quem).map(p => ({ mes: p.venc.slice(0, 7), tipo: 'contas', v: c(p.valor), cat: categoria(p, contas.get(p.conta)) }))];
}
export function evolucao(fim, n, quem) {
  const l = Array.from({ length: n }, (_, i) => ({ mes: deN(nMes(fim) - n + 1 + i), compras: 0, contas: 0, total: 0, cats: {} }));
  const por = new Map(l.map(x => [x.mes, x]));
  for (const m of movimentos(quem)) { const x = por.get(m.mes); if (x) { x[m.tipo] += m.v; x.total += m.v; x.cats[m.cat] = (x.cats[m.cat] || 0) + m.v; } }
  for (const x of l) { for (const k of ['compras', 'contas', 'total']) x[k] /= 100; for (const k in x.cats) x.cats[k] /= 100; }
  return l;
}
// Compara o mês com a média dos (até) 6 anteriores, contando só a partir do primeiro mês com registos.
export function painel(mes, quem) {
  const l = evolucao(mes, 7, quem), atual = l.pop();
  const i = l.findIndex(x => x.compras || x.contas), antes = i < 0 ? [] : l.slice(i);
  const media = f => antes.length ? Math.round(antes.reduce((s, x) => s + f(x), 0) / antes.length * 100) / 100 : null;
  const nomes = new Set([...Object.keys(atual.cats), ...antes.flatMap(x => Object.keys(x.cats))]);
  return { atual, meses: antes.length, media: media(x => x.total), cats: [...nomes].map(k => ({ k, v: atual.cats[k] || 0, media: media(x => x.cats[k] || 0) })).sort((a, b) => b.v - a.v || b.media - a.media) };
}
// Máximo "redondo" para a escala do gráfico.
export function escala(max) {
  if (!(max > 0)) return 100;
  const p = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 6, 8, 10].map(k => k * p).find(v => v >= max);
}
