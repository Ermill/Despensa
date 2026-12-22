// Lojas perto de casa. A lista de todo o país (OpenStreetMap) vai dentro da app:
// a localização não sai do telemóvel e a pesquisa funciona sem internet.
import base from '../lojas.json';

export function distancia(a, b) {
  const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
export const lojasPerto = (pos, km, lista = base.lojas) => lista
  .map(([loja, lat, lon, nome, rua]) => ({ loja, lat, lon, nome, rua, km: distancia(pos, { lat, lon }) }))
  .filter(l => l.km <= km).sort((a, b) => a.km - b.km);
export const noMapa = l => `https://www.google.com/maps/search/?api=1&query=${l.lat},${l.lon}`;
export const posicaoAtual = () => new Promise((ok, erro) =>
  navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lon: p.coords.longitude }), erro, { enableHighAccuracy: false, timeout: 20000, maximumAge: 6e5 }));
