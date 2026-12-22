// Partilha entre os telemóveis da mesma casa.
// As alterações vão cifradas (AES-GCM 256) por um serviço público de recados (ntfy.sh), que as apaga
// ao fim de 12 horas. A chave só existe nos telemóveis emparelhados: o serviço não consegue ler nada.
import { registos, local, juntar, guardarLocal, aoMudar, ePessoal } from './estado.js';

const SERVICO = 'https://ntfy.sh/';
const LIMITE = 2900; // bytes cifrados por recado (o serviço aceita 4096 já em base64)
const GRUPOS = 32;
const b64 = u8 => { let s = ''; for (const b of u8) s += String.fromCharCode(b); return btoa(s); };
const deB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const enc = new TextEncoder(), dec = new TextDecoder();

let chave, topico, fonte, fila = new Map(), relogio, aoEstado = () => {};
export const ouvirEstado = f => { aoEstado = f; };
// O ntfy.sh não aceita envios de páginas web, só de apps e programas. A app envia pela parte nativa do Android.
let publicar = async (url, corpo) => {
  const r = await fetch(url, { method: 'POST', body: corpo });
  if (!r.ok) throw new Error('HTTP ' + r.status);
};
export const enviarCom = f => { publicar = f; };

export const novoCodigo = () => 'DESPENSA1.' + b64(crypto.getRandomValues(new Uint8Array(24))).replace(/\+/g, '-').replace(/\//g, '_');
export const codigoValido = c => /^DESPENSA1\.[A-Za-z0-9_-]{32}$/.test(c);

export async function derivar(codigo) {
  const base = await crypto.subtle.importKey('raw', enc.encode(codigo), 'HKDF', false, ['deriveBits', 'deriveKey']);
  const hk = info => ({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('despensa'), info: enc.encode(info) });
  const t = new Uint8Array(await crypto.subtle.deriveBits(hk('topico'), base, 160));
  const k = await crypto.subtle.deriveKey(hk('chave'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return { topico: 'dsp' + [...t].map(b => b.toString(16).padStart(2, '0')).join(''), chave: k };
}
const passar = async (dados, fluxo) => new Uint8Array(await new Response(new Blob([dados]).stream().pipeThrough(fluxo)).arrayBuffer());
export async function cifrar(k, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, await passar(enc.encode(JSON.stringify(obj)), new CompressionStream('gzip'))));
  const r = new Uint8Array(12 + c.length); r.set(iv); r.set(c, 12);
  return r;
}
export async function decifrar(k, u8) {
  const c = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u8.slice(0, 12) }, k, u8.slice(12));
  return JSON.parse(dec.decode(await passar(c, new DecompressionStream('gzip'))));
}
const fnv = (s, h = 0x811c9dc5) => { for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0; return h; };
const grupo = id => fnv(id) % GRUPOS;
export function impressao(mapa) {
  const g = new Array(GRUPOS).fill(0);
  for (const r of mapa.values()) if (!ePessoal(r.id)) g[grupo(r.id)] = (g[grupo(r.id)] + fnv(r.id + '|' + r.u + '|' + r.por)) >>> 0;
  return g;
}

async function enviar(obj) {
  if (obj.r?.some(r => ePessoal(r.id))) throw new Error('registo pessoal na partilha');
  const u8 = await cifrar(chave, { de: local.aparelho, ...obj });
  if (u8.length > LIMITE && obj.r?.length > 1) {
    const m = obj.r.length >> 1;
    await enviar({ ...obj, r: obj.r.slice(0, m) });
    return enviar({ ...obj, r: obj.r.slice(m) });
  }
  await publicar(SERVICO + topico + '?firebase=no', b64(u8));
}
async function despachar() {
  clearTimeout(relogio);
  if (!chave || !fila.size) return;
  const lote = [...fila.values()]; fila = new Map();
  try { await enviar({ r: lote }); feito(); }
  catch (e) { for (const r of lote) if (!fila.has(r.id)) fila.set(r.id, r); falhou(e); relogio = setTimeout(() => emFila(despachar), 30000); }
}
const feito = () => { local.sinc = { ...local.sinc, quando: Date.now(), erro: null }; guardarLocal(); aoEstado('ok'); };
const falhou = e => { console.error('partilha', e); local.sinc = { ...local.sinc, erro: String(e?.message || e).slice(0, 80) }; guardarLocal(); aoEstado('erro'); };

async function abrirRecado(m) {
  try {
    const o = await decifrar(chave, deB64(m.message));
    return o.de === local.aparelho ? null : o;
  } catch { return null; } // recado que não é nosso
}
// Ao religar, o serviço volta a entregar recados já vistos: tratá-los de novo geraria respostas sem fim.
const vistos = new Set();
async function tratar(mensagens) {
  mensagens = mensagens.filter(m => !vistos.has(m.id));
  if (!mensagens.length) return;
  for (const m of mensagens) vistos.add(m.id);
  const abertas = (await Promise.all(mensagens.map(abrirRecado))).filter(Boolean);
  await juntar(abertas.flatMap(o => o.r || []));
  // Só interessa a última impressão de cada telemóvel.
  const ultimas = new Map(abertas.filter(o => o.g).map(o => [o.de, o.g]));
  const minha = impressao(registos);
  const faltam = new Set();
  for (const g of ultimas.values()) g.forEach((h, i) => { if (h !== minha[i]) faltam.add(i); });
  if (faltam.size) {
    const r = [...registos.values()].filter(x => !ePessoal(x.id) && faltam.has(grupo(x.id)));
    if (r.length) await enviar({ r });
    // Pede de volta o que a outra pessoa tiver de mais recente, sem entrar em ciclo.
    if (Date.now() - (tratar.pedi || 0) > 5000) { tratar.pedi = Date.now(); await enviar({ g: minha }); }
  }
  const ultima = mensagens.at(-1)?.id;
  if (ultima) { local.sinc = { ...local.sinc, id: ultima, quando: Date.now() }; await guardarLocal(); }
  if (abertas.length) { tratar.recebi = local.sinc.recebi = Date.now(); await guardarLocal(); aoEstado('ok'); }
}
let vez = Promise.resolve();
const emFila = f => (vez = vez.then(f).catch(falhou));

export async function ligar() {
  desligar();
  if (!local.casa) return aoEstado('fora');
  ({ chave, topico } = await derivar(local.casa));
  aoEstado('a ligar');
  let certo = false;
  await emFila(async () => {
    const r = await fetch(`${SERVICO}${topico}/json?poll=1&since=${local.sinc?.id || 'all'}`);
    if (!r.ok) throw new Error('leitura ' + r.status);
    const linhas = (await r.text()).split('\n').filter(Boolean).map(l => JSON.parse(l)).filter(m => m.event === 'message');
    if (linhas.length) await tratar(linhas);
    await enviar({ g: impressao(registos) });
    feito(); certo = true;
  });
  if (!chave) return;
  // Se o primeiro acerto falhar, volta a tentar enquanto a app estiver aberta.
  clearTimeout(repetir);
  if (!certo) repetir = setTimeout(() => ligar().catch(console.error), 45000);
  fonte = new EventSource(`${SERVICO}${topico}/sse?since=${local.sinc?.id || '10s'}`);
  fonte.onmessage = e => { const m = JSON.parse(e.data); if (m.event === 'message') emFila(() => tratar([m])); };
  // As quebras curtas resolvem-se sozinhas; só avisa se durar.
  fonte.onerror = () => { queda ??= setTimeout(() => aoEstado('erro'), 8000); };
  fonte.onopen = () => { clearTimeout(queda); queda = null; aoEstado('ok'); };
  emFila(despachar);
}
let queda = null, repetir;
export function desligar() { clearTimeout(repetir); clearTimeout(queda); queda = null; fonte?.close(); fonte = null; chave = null; }

aoMudar((mudados, meus) => {
  if (!meus || !local.casa) return;
  // Os gastos pessoais nunca entram na fila de envio.
  const enviaveis = mudados.filter(r => !ePessoal(r.id));
  if (!enviaveis.length) return;
  for (const r of enviaveis) fila.set(r.id, r);
  clearTimeout(relogio);
  relogio = setTimeout(() => emFila(despachar), 1500);
});
