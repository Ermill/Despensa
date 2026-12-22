// Tudo fica guardado neste telemóvel (IndexedDB).
// "registos" pode ser partilhado com a outra pessoa da casa; "local" nunca sai daqui.
const DB = 'despensa';
let db;
const abrir = () => new Promise((ok, erro) => {
  const p = indexedDB.open(DB, 1);
  p.onupgradeneeded = () => p.result.createObjectStore('kv');
  p.onsuccess = () => ok(p.result);
  p.onerror = () => erro(p.error);
});
const op = (modo, f) => new Promise((ok, erro) => {
  const t = db.transaction('kv', modo);
  const r = f(t.objectStore('kv'));
  t.oncomplete = () => ok(r.result);
  t.onerror = () => erro(t.error);
});
export const ler = k => op('readonly', s => s.get(k));
export const gravar = (k, v) => op('readwrite', s => s.put(v, k));

export const registos = new Map();
export const local = { aparelho: '', nome: '', lojas: null, raio: 10, posicao: null, perto: null, casa: null, ultimo: 0, avisoDias: 3, soWifi: true, sinc: null };

export async function iniciar() {
  db = await abrir();
  Object.assign(local, await ler('local'));
  for (const r of (await ler('registos')) || []) registos.set(r.id, r);
  if (!local.aparelho) { local.aparelho = aleatorio(6); await guardarLocal(); }
  navigator.storage?.persist?.();
}
export const guardarLocal = () => gravar('local', JSON.parse(JSON.stringify(local)));
const guardarRegistos = () => gravar('registos', [...registos.values()]);
export const aleatorio = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');

const ouvintes = new Set();
export const aoMudar = f => ouvintes.add(f);
const avisar = (mudados, meus) => ouvintes.forEach(f => f(mudados, meus));

// Cada alteração leva uma marca de tempo sempre crescente; ganha a mais recente.
export async function guardar(dados) {
  const id = dados.id || dados.t + ':' + aleatorio(8);
  local.ultimo = Math.max(Date.now(), local.ultimo + 1);
  const r = { ...registos.get(id), ...dados, id, u: local.ultimo, por: local.aparelho };
  registos.set(id, r);
  await Promise.all([guardarRegistos(), guardarLocal()]);
  avisar([r], true);
  return r;
}
// Vários de uma vez (importação), com uma só gravação.
export async function guardarVarios(lista) {
  local.ultimo = Math.max(Date.now(), local.ultimo);
  const l = lista.map(d => ({ ...registos.get(d.id), ...d, u: ++local.ultimo, por: local.aparelho }));
  for (const r of l) registos.set(r.id, r);
  await Promise.all([guardarRegistos(), guardarLocal()]);
  avisar(l, true);
}
// Registos criados pela app: qualquer alteração feita por uma pessoa ganha-lhes.
export async function acrescentar(lista) {
  const l = lista.filter(d => !registos.has(d.id)).map(d => ({ ...d, u: 1, por: local.aparelho }));
  if (!l.length) return;
  for (const r of l) registos.set(r.id, r);
  await guardarRegistos();
  avisar(l, true);
}
export const apagar = id => { const r = registos.get(id); return guardar({ id, t: r.t, x: 1 }); };
export const maisRecente = (a, b) => !b || a.u > b.u || (a.u === b.u && a.por > b.por);

const valido = r => r && typeof r.id === 'string' && typeof r.t === 'string' && Number.isFinite(r.u) && typeof r.por === 'string';
export async function juntar(lista) {
  const novos = lista.filter(r => valido(r) && maisRecente(r, registos.get(r.id)));
  if (!novos.length) return 0;
  // Uma marca vinda de um relógio muito adiantado não pode bloquear alterações futuras.
  for (const r of novos) { registos.set(r.id, r); local.ultimo = Math.max(local.ultimo, Math.min(r.u, Date.now() + 864e5)); }
  await Promise.all([guardarRegistos(), guardarLocal()]);
  avisar(novos, false);
  return novos.length;
}

export const todos = t => [...registos.values()].filter(r => r.t === t && !r.x);

// O orçamento de um mês vale para os seguintes até ser mudado.
export function orcamento(mes) {
  return todos('orc').filter(r => r.mes <= mes).sort((a, b) => b.mes.localeCompare(a.mes))[0]?.valor ?? null;
}
export function resumo(mes, hoje = new Date()) {
  const gastos = todos('gasto').filter(g => g.data.startsWith(mes));
  const total = gastos.reduce((s, g) => s + Math.round(g.total * 100), 0) / 100;
  const valor = orcamento(mes);
  const [a, m] = mes.split('-').map(Number);
  const dias = new Date(a, m, 0).getDate();
  const atual = hoje.getFullYear() === a && hoje.getMonth() + 1 === m;
  const faltam = atual ? dias - hoje.getDate() + 1 : 0;
  const restam = valor == null ? null : Math.round((valor - total) * 100) / 100;
  return { gastos, total, valor, restam, faltam, porDia: restam > 0 && faltam ? Math.floor(restam / faltam * 100) / 100 : null, pct: valor ? total / valor : 0 };
}
