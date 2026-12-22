// Contas para pagar. Ficam separadas do orçamento das compras.
// conta: { id, t:'conta', nome, valor, inicio, cada (meses; 0 = uma vez), variavel, auto }
// pag:   { id:'pag:<conta>:<AAAA-MM>', t:'pag', conta, nome, venc, valor, pago, quem, auto }
import { registos, todos, acrescentar, comDono, ePessoal } from './estado.js';
import { diaLocal } from './promos.js';

export const REPETE = { 0: 'Uma vez', 1: 'Todos os meses', 2: 'De 2 em 2 meses', 3: 'De 3 em 3 meses', 6: 'De 6 em 6 meses', 12: 'Todos os anos' };
const nMes = m => +m.slice(0, 4) * 12 + +m.slice(5, 7) - 1;
const deN = n => `${Math.floor(n / 12)}-${String(n % 12 + 1).padStart(2, '0')}`;

// Dia em que a conta vence nesse mês, ou null. Dia 31 num mês curto passa a ser o último dia.
export function vencimento(c, mes) {
  const d = nMes(mes) - nMes(c.inicio);
  if (d < 0 || (c.cada ? d % c.cada : d)) return null;
  const ultimo = new Date(+mes.slice(0, 4), +mes.slice(5, 7), 0).getDate();
  return `${mes}-${String(Math.min(+c.inicio.slice(8, 10), ultimo)).padStart(2, '0')}`;
}
export const idPag = (c, mes) => comDono(`pag:${c.id}:${c.cada ? mes : 'unica'}`, ePessoal(c.id));
const pagamento = (c, mes) => { const p = registos.get(idPag(c, mes)); return p && !p.x ? p : null; };

export function sugestao(c) {
  if (!c.variavel) return c.valor ?? null;
  return todos('pag').filter(p => p.conta === c.id).sort((a, b) => b.venc.localeCompare(a.venc))[0]?.valor ?? c.valor ?? null;
}
const linha = (c, mes, venc) => ({ conta: c, mes, venc, nome: c.nome, valor: sugestao(c), auto: !!c.auto, pag: null });

export function doMes(mes, quem) {
  const l = [], usados = new Set();
  for (const c of todos('conta', quem)) {
    const venc = vencimento(c, mes);
    if (!venc) continue;
    const p = pagamento(c, mes);
    if (p) usados.add(p.id);
    l.push(p ? { ...linha(c, mes, venc), venc: p.venc, nome: p.nome, valor: p.valor, pag: p } : linha(c, mes, venc));
  }
  // Pagamentos de contas entretanto apagadas ou mudadas continuam no histórico.
  for (const p of todos('pag', quem)) if (!usados.has(p.id) && p.venc.startsWith(mes)) l.push({ conta: registos.get(p.conta), mes, venc: p.venc, nome: p.nome, valor: p.valor, auto: !!p.auto, pag: p });
  return l.sort((a, b) => a.venc.localeCompare(b.venc) || a.nome.localeCompare(b.nome));
}

export function emAtraso(hoje = diaLocal(new Date()), quem) {
  const l = [], fim = nMes(hoje);
  for (const c of todos('conta', quem)) {
    if (c.auto) continue;
    for (let n = Math.max(nMes(c.inicio), fim - 24); n <= fim; n++) {
      const mes = deN(n), venc = vencimento(c, mes);
      if (venc && venc < hoje && !pagamento(c, mes)) l.push(linha(c, mes, venc));
    }
  }
  return l.sort((a, b) => a.venc.localeCompare(b.venc));
}
export function proximas(hoje = diaLocal(new Date()), meses = 3) {
  const l = [];
  for (let n = nMes(hoje); n < nMes(hoje) + meses; n++) for (const c of todos('conta')) {
    const mes = deN(n), venc = vencimento(c, mes);
    if (venc && venc >= hoje && !pagamento(c, mes)) l.push(linha(c, mes, venc));
  }
  return l.sort((a, b) => a.venc.localeCompare(b.venc));
}
const somar = l => l.reduce((s, x) => s + Math.round((x.valor || 0) * 100), 0) / 100;
export function resumoContas(mes, quem) {
  const l = doMes(mes, quem), pagas = l.filter(x => x.pag), falta = l.filter(x => !x.pag);
  return { linhas: l, pagas, falta, pago: somar(pagas), porPagar: somar(falta), semValor: falta.filter(x => x.valor == null).length };
}

// Um débito direto conta como pago no dia. O registo entra com a marca mais antiga possível,
// para nunca passar por cima de um valor que alguém já tenha corrigido no outro telemóvel.
export async function fecharAutomaticas(hoje = diaLocal(new Date())) {
  const novos = [];
  for (const c of todos('conta').filter(c => c.auto)) {
    for (let n = Math.max(nMes(c.inicio), nMes(hoje) - 24); n <= nMes(hoje); n++) {
      const mes = deN(n), venc = vencimento(c, mes), valor = sugestao(c);
      if (venc && venc <= hoje && valor != null && !registos.has(idPag(c, mes))) novos.push({ id: idPag(c, mes), t: 'pag', conta: c.id, nome: c.nome, venc, valor, pago: venc, auto: 1 });
    }
  }
  if (novos.length) await acrescentar(novos);
  return novos.length;
}

// Avisos às 9h: N dias antes e no próprio dia. Débitos diretos não pedem ação, por isso não avisam.
export function avisos(antecedencia, agora = new Date()) {
  const l = [];
  const euro = v => v.toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' });
  for (const p of proximas(diaLocal(agora), 4)) {
    if (p.auto) continue;
    const [a, m, d] = p.venc.split('-').map(Number);
    const quanto = p.valor == null ? '' : (p.conta.variavel ? ' Da última vez foram ' : ' São ') + euro(p.valor) + '.';
    for (const antes of new Set([antecedencia, 0])) {
      const quando = new Date(a, m - 1, d - antes, 9);
      if (quando > agora) l.push({ chave: idPag(p.conta, p.mes) + ':' + antes, quando, titulo: antes ? `${p.nome}: ${antes === 1 ? 'falta 1 dia' : `faltam ${antes} dias`} para pagar` : `${p.nome}: paga até hoje`, texto: (antes ? `O prazo é ${new Date(a, m - 1, d).toLocaleDateString('pt-PT', { day: 'numeric', month: 'long' })}.` : 'O prazo termina hoje.') + quanto });
    }
  }
  return l.sort((x, y) => x.quando - y.quando).slice(0, 60);
}
