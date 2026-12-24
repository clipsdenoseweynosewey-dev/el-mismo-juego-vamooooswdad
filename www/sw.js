/* Service worker: deja el juego funcionando sin conexión.
   Código (html/js/css): primero la red y, si no hay conexión, la caché → las actualizaciones llegan solas.
   Sonidos e iconos: primero la caché. Sube VERSION si añades o quitas archivos de la lista. */
var VERSION = 'pares-v48';
var ASSETS = [
  './',
  'index.html',
  'styles.css',
  'game.js',
  'multijugador.js',
  'reto.js',
  'sala.js',
  'extras.js',
  'online.js',
  'supabase.js',
  'build.js',
  'nube-config.js',
  'sounds.js',
  'modes.js',
  'manifest.webmanifest',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  // SONIDOS:inicio (generado por scripts/sync-sounds.js, no editar a mano)
  'sonidos/toque/madera.mp3',
  'sonidos/toque/cuadro-de-texto.mp3',
  'sonidos/toque/parry.mp3',
  'sonidos/toque/sol.mp3',
  'sonidos/toque/corte-x.mp3',
  'sonidos/toque/sacar-arma.mp3',
  'sonidos/toque/adrenalina.mp3',
  'sonidos/toque/killpop.mp3',
  'sonidos/toque/amarillo.mp3',
  'sonidos/toque/golpe-critico.mp3',
  'sonidos/toque/power-up-mario.mp3',
  'sonidos/toque/golpe-bate.mp3',
  'sonidos/toque/teletransporte.mp3',
  'sonidos/toque/salto-donkey-kong.mp3',
  'sonidos/toque/golpe-final.mp3',
  'sonidos/toque/copiar-habilidad.mp3',
  'sonidos/toque/moneda-mario.mp3',
  'sonidos/toque/notificacion-mando.mp3',
  'sonidos/toque/experiencia.mp3',
  'sonidos/toque/menu-melee.mp3',
  'sonidos/toque/recoger-minecraft.mp3',
  'sonidos/toque/pokebola.mp3',
  'sonidos/toque/boton-roblox.mp3',
  'sonidos/toque/choque.mp3',
  'sonidos/toque/salto-giratorio.mp3',
  'sonidos/nivel-completo/critico.mp3',
  'sonidos/nivel-completo/notificacion.mp3',
  'sonidos/nivel-completo/spray.mp3',
  'sonidos/nivel-completo/exito.mp3',
  'sonidos/nivel-completo/sobre.mp3',
  'sonidos/nivel-completo/amarillo.mp3',
  'sonidos/nivel-completo/invocacion-de-luz.mp3',
  'sonidos/nuevo-record/reto-completado.mp3',
  'sonidos/nuevo-record/notificacion.mp3',
  'sonidos/nuevo-record/exito.mp3',
  'sonidos/nuevo-record/sobre.mp3',
  'sonidos/nuevo-record/invocacion-de-luz.mp3',
  'sonidos/nuevo-record/fanfarria-ff7.mp3',
  'sonidos/nuevo-record/objeto-wind-waker.mp3',
  'sonidos/nuevo-record/logro-steam.mp3',
  'sonidos/nuevo-record/victoria.mp3',
  'sonidos/nuevo-record/logro-xbox.mp3',
  'sonidos/derrota/muerte-geometry-dash.mp3',
  'sonidos/derrota/kill-fortnite.mp3',
  'sonidos/derrota/partida-perdida.mp3',
  'sonidos/derrota/risa.mp3',
  'sonidos/derrota/pierdes-una-vida.mp3',
  'sonidos/derrota/violin-triste.mp3',
  'sonidos/derrota/ominoso.mp3',
  'sonidos/derrota/mario-bros-2.mp3',
  'sonidos/derrota/inicio-batalla.mp3',
  'sonidos/derrota/muerte-undertale.mp3',
  'sonidos/derrota/yunque.mp3'
  // SONIDOS:fin
];


var CORE = ASSETS.filter(function (a) { return a.indexOf('sonidos/') !== 0; });
var SOUNDS = ASSETS.filter(function (a) { return a.indexOf('sonidos/') === 0; });

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    /* El núcleo es obligatorio; los sonidos se guardan uno a uno y un fallo suelto no cancela la instalación. */
    return c.addAll(CORE).then(function () {
      return Promise.all(SOUNDS.map(function (u) { return c.add(u).catch(function () {}); }));
    });
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

/* Safari pide el audio por rangos (Range) y exige una respuesta 206: se recorta el mp3 guardado. */
function rangeResponse(req, res) {
  var m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
  if (!m) return res;
  return res.arrayBuffer().then(function (buf) {
    var size = buf.byteLength;
    var start = m[1] === '' ? Math.max(0, size - parseInt(m[2], 10)) : parseInt(m[1], 10);
    var end = m[1] === '' || m[2] === '' ? size - 1 : Math.min(parseInt(m[2], 10), size - 1);
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
    return new Response(buf.slice(start, end + 1), {
      status: 206,
      statusText: 'Partial Content',
      headers: {
        'Content-Type': res.headers.get('Content-Type') || 'audio/mpeg',
        'Content-Range': 'bytes ' + start + '-' + end + '/' + size,
        'Content-Length': String(end - start + 1)
      }
    });
  });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  var isMedia = /\.(mp3|png)$/.test(url.pathname);

  if (isMedia) {
    e.respondWith(caches.match(req, { ignoreSearch: true, ignoreVary: true }).then(function (hit) {
      var p = hit ? Promise.resolve(hit) : fetch(req.headers.has('range') ? url.href : req);
      return p.then(function (res) { return req.headers.has('range') && res.status === 200 ? rangeResponse(req, res) : res; });
    }));
    return;
  }
  /* Código: red primero, caché como respaldo sin conexión. */
  e.respondWith(fetch(req).then(function (res) {
    if (res && res.ok) { var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }); }
    return res;
  }).catch(function () {
    return caches.match(req, { ignoreSearch: true }).then(function (hit) { return hit || caches.match('index.html'); });
  }));
});
