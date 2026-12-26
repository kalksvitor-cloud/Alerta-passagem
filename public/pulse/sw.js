// PULSE offline. A lista e a versão são geradas por sw-lista.mjs: rode-o depois de mudar qualquer arquivo.
const VERSAO = 'a9cb0e2469';
const ARQUIVOS = [
  './analise.js',
  './app.js',
  './biblioteca.js',
  './config.js',
  './dados.js',
  './estado.js',
  './figuras.js',
  './figuras/abducao.js',
  './figuras/aducao.js',
  './figuras/agachamento.js',
  './figuras/bicicleta.js',
  './figuras/cadeira-flexora.js',
  './figuras/caminhada.js',
  './figuras/comemorar.js',
  './figuras/correr.js',
  './figuras/crossover.js',
  './figuras/crucifixo.js',
  './figuras/desenvolvimento.js',
  './figuras/elevacao-lateral.js',
  './figuras/eliptico.js',
  './figuras/escada.js',
  './figuras/esteira.js',
  './figuras/extensao-joelho.js',
  './figuras/generica.js',
  './figuras/hack.js',
  './figuras/leg-press.js',
  './figuras/mesa-flexora.js',
  './figuras/natacao.js',
  './figuras/panturrilha.js',
  './figuras/prancha.js',
  './figuras/puxada-aberta.js',
  './figuras/puxada.js',
  './figuras/remada.js',
  './figuras/rosca.js',
  './figuras/serrote.js',
  './figuras/supino.js',
  './figuras/triceps-frances.js',
  './figuras/triceps-polia.js',
  './figuras/trilha.js',
  './fit.js',
  './fotos.js',
  './garmin-auto.js',
  './garmin.js',
  './graficos.js',
  './icones.js',
  './icones/pulse-180.png',
  './icones/pulse-192.png',
  './icones/pulse-512.png',
  './icones/pulse-maskavel-512.png',
  './img/atleta.webp',
  './img/supino.webp',
  './index.html',
  './manifest.webmanifest',
  './mapa.js',
  './motor.js',
  './nuvem.js',
  './pulse.css',
  './telas/biblioteca.js',
  './telas/cardio.js',
  './telas/comum.js',
  './telas/corpo.js',
  './telas/evolucao.js',
  './telas/garmin.js',
  './telas/historico.js',
  './telas/inicio.js',
  './telas/perfil.js',
  './telas/sessao.js',
  './telas/treinos.js',
  './tema.js',
  './treinador.js',
  './zip.js',
];
const CACHE = `pulse-${VERSAO}`, FONTES = 'pulse-fontes';

self.addEventListener('install', (ev) => {
  ev.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Ícone que ainda não exista não pode impedir o app de abrir offline; o resto é obrigatório.
    await Promise.all(ARQUIVOS.map((u) => cache.add(new Request(u, { cache: 'reload' })).catch((e) => { if (!/\/icones\//.test(u)) throw e; })));
  })());
});
self.addEventListener('activate', (ev) => {
  ev.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('pulse-') && k !== CACHE && k !== FONTES) await caches.delete(k);
    await self.clients.claim();
  })());
});
// A versão nova só assume quando a pessoa toca em Atualizar.
self.addEventListener('message', (ev) => { if (ev.data === 'assumir') self.skipWaiting(); });

self.addEventListener('fetch', (ev) => {
  const r = ev.request, u = new URL(r.url);
  if (r.method !== 'GET') return;
  if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') { ev.respondWith(fonte(r)); return; }
  if (u.origin !== self.location.origin || !u.href.startsWith(self.registration.scope)) return; // Supabase e qualquer outro: direto na rede, sem cache
  ev.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const guardado = await cache.match(r.mode === 'navigate' ? './index.html' : r, { ignoreSearch: true });
    return guardado ?? fetch(r);
  })());
});
async function fonte(r) {
  const cache = await caches.open(FONTES), guardada = await cache.match(r);
  const nova = fetch(r).then((x) => { if (x.ok || x.type === 'opaque') void cache.put(r, x.clone()); return x; });
  if (guardada) { nova.catch(() => {}); return guardada; }
  return nova;
}
