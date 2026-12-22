// Lojas perto de casa, com dados do OpenStreetMap.
// A posição exata fica no telemóvel: o pedido leva-a arredondada a cerca de 1 km.
export const MARCAS = [[/continente/i, 'continente'], [/pingo\s*doce/i, 'pingodoce'], [/auchan/i, 'auchan'], [/lidl/i, 'lidl'], [/intermarch/i, 'intermarche'], [/\baldi\b/i, 'aldi']];

export function distancia(a, b) {
  const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
export const pedido = (pos, km) => `[out:json][timeout:25];nwr["shop"~"^(supermarket|convenience)$"](around:${Math.round((km + 1.2) * 1000)},${pos.lat.toFixed(2)},${pos.lon.toFixed(2)});out center tags;`;

export function lojasPerto(resposta, pos, km) {
  return resposta.elements.map(e => {
    const n = [e.tags?.brand, e.tags?.name].filter(Boolean).join(' ');
    const loja = MARCAS.find(([re]) => re.test(n))?.[1];
    const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
    if (!loja || lat == null) return null;
    const rua = [e.tags['addr:street'], e.tags['addr:city']].filter(Boolean).join(', ');
    return { loja, nome: e.tags.name || e.tags.brand, rua, lat, lon, km: distancia(pos, { lat, lon }) };
  }).filter(l => l && l.km <= km).sort((a, b) => a.km - b.km);
}
export const posicaoAtual = () => new Promise((ok, erro) =>
  navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lon: p.coords.longitude }), erro, { enableHighAccuracy: false, timeout: 20000, maximumAge: 6e5 }));
