/* Reto diario: el mismo tablero para todos cada día, un solo intento y gana el menor tiempo.
   Completarlo en días seguidos da un premio creciente (racha). La tabla usa reto_guardar / reto_tabla (supabase/esquema.sql). */
window.PC_RETO = function (api) {
  'use strict';
  var $ = api.$;
  var COLS = 6, ROWS = 8, COLORES = 8, FALLO_S = 2, LIMITE_S = 180;
  var box = $('reto'), board = $('reto-board'), jugarBtn = $('reto-jugar');
  var jugando = false, inicio = 0, castigo = 0, faltan = 0, sel = null, reloj = 0;

  function dos(n) { return (n < 10 ? '0' : '') + n; }
  function dia(d) { return d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate()); }
  function hoy() { return dia(new Date()); }
  function ayer() { var d = new Date(); d.setDate(d.getDate() - 1); return dia(d); }
  /* {intento: día del último intento, hecho: día del último completado, racha, ms} */
  function estado() { try { var o = JSON.parse(api.leer()); if (o && typeof o === 'object') return o; } catch (e) {} return {}; }
  function guardar(o) { api.guardar(JSON.stringify(o)); }
  function rachaViva(o) { return o.hecho === hoy() || o.hecho === ayer() ? o.racha || 0 : 0; }

  /* Azar repetible: la fecha es la semilla, así el tablero es igual en todos los teléfonos. */
  function azarDe(texto) {
    var h = 2166136261;
    for (var i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 16777619);
    return function () {
      h = (h + 0x6D2B79F5) | 0;
      var t = Math.imul(h ^ (h >>> 15), 1 | h);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function mazo(fecha) {
    var azar = azarDe('pares-reto-' + fecha), m = [];
    for (var i = 0; i < COLS * ROWS; i++) m.push(api.colores[Math.floor(i / 2) % COLORES]);
    for (var k = m.length - 1; k > 0; k--) { var x = Math.floor(azar() * (k + 1)), t = m[k]; m[k] = m[x]; m[x] = t; }
    return m;
  }
  function segundos() { return (Date.now() - inicio) / 1000 + castigo; }
  function texto(ms) { return (ms / 1000).toFixed(2) + ' s'; }

  function pintar(mensaje) {
    var o = estado(), usado = o.intento >= hoy(), r = rachaViva(o);
    board.hidden = !jugando;
    jugarBtn.hidden = jugando || usado;
    $('reto-time').textContent = !jugando && o.hecho === hoy() ? texto(o.ms) : '';
    $('reto-info').textContent = mensaje || (usado
      ? 'Ya usaste tu intento de hoy. Vuelve mañana.' + (r ? ' Racha: ' + r + (r === 1 ? ' día.' : ' días.') : '')
      : 'Un tablero igual para todos y un solo intento. Cada error suma ' + FALLO_S + ' s. Si sales, se pierde el intento. Racha: ' + r + (r === 1 ? ' día.' : ' días.'));
  }
  function tabla() {
    var ol = $('reto-tabla'), fecha = hoy();
    ol.textContent = '';
    if (!api.hayNube()) return;
    api.tabla(fecha).then(function (filas) {
      if (!Array.isArray(filas)) return;
      ol.textContent = '';
      filas.forEach(function (f) { var li = document.createElement('li'); li.textContent = f.nombre + ' · ' + texto(+f.ms); ol.appendChild(li); });
    }).catch(function () { ol.textContent = 'La tabla de hoy no está disponible.'; });
  }
  function empezar() {
    var o = estado();
    if (jugando || o.intento >= hoy()) return pintar();
    api.resumeCtx();
    o.intento = hoy(); guardar(o);   /* el intento se gasta al empezar */
    jugando = true; castigo = 0; sel = null; faltan = COLS * ROWS / 2;
    board.textContent = ''; board.dataset.diff = 'normal';
    mazo(o.intento).forEach(function (c) { board.appendChild(api.crearCuadro(c)); });
    pintar('Encuentra los ' + faltan + ' pares.');
    inicio = Date.now();
    var fecha = o.intento;
    clearInterval(reloj);
    reloj = setInterval(function () {
      var s = segundos();
      $('reto-time').textContent = s.toFixed(1) + ' s';
      if (s >= LIMITE_S) terminar(fecha, false);
    }, 100);
    board.dataset.fecha = fecha;
  }
  function tocar(t) {
    if (!jugando || t.classList.contains('gone')) return;
    api.tocar();
    if (t === sel) { sel.classList.remove('sel'); sel = null; return; }
    if (!sel) { sel = t; t.classList.add('sel'); return; }
    var a = sel; sel = null; a.classList.remove('sel');
    if (a.dataset.color !== t.dataset.color) {
      castigo += FALLO_S;
      t.classList.remove('wrong'); void t.offsetWidth; t.classList.add('wrong');
      return;
    }
    [a, t].forEach(function (x) { x.classList.add('gone'); x.disabled = true; });
    faltan -= 1;
    if (!faltan) terminar(board.dataset.fecha, true);
  }
  function terminar(fecha, completo) {
    if (!jugando) return;
    jugando = false;
    clearInterval(reloj);
    if (!completo) { api.sonido('fail'); return pintar('Se acabó el tiempo. Vuelve mañana.'); }
    var o = estado(), antes = new Date(fecha + 'T12:00:00');
    antes.setDate(antes.getDate() - 1);
    o.racha = o.hecho === dia(antes) ? (o.racha || 0) + 1 : 1;
    o.hecho = fecha; o.ms = Math.round(segundos() * 1000);
    guardar(o);
    var coins = 50 * Math.min(o.racha, 10), gems = o.racha % 7 === 0 ? 10 : 0;
    api.premio(coins, gems);
    if (o.racha >= api.diasMarco) api.lograr('constancia');
    api.sonido('record');
    var msg = '¡Completado! Racha: ' + o.racha + (o.racha === 1 ? ' día' : ' días') + '. Ganaste ' + coins + ' monedas' + (gems ? ' y ' + gems + ' diamantes' : '') + '.';
    if (!api.conCuenta()) { pintar(msg + (api.hayNube() ? ' Entra con tu cuenta para aparecer en la tabla.' : '')); return tabla(); }
    pintar(msg);
    api.subir(fecha, o.ms).then(tabla, tabla);
  }
  function abrir() { box.hidden = false; pintar(); tabla(); }
  function salir() {
    if (jugando) { jugando = false; clearInterval(reloj); }
    box.hidden = true;
  }
  board.addEventListener('pointerdown', function (e) { if (e.pointerType === 'mouse' && e.button !== 0) return; var t = e.target.closest('.tile'); if (t) tocar(t); });
  board.addEventListener('click', function (e) { if (e.detail !== 0) return; var t = e.target.closest('.tile'); if (t) tocar(t); });
  $('reto-open').addEventListener('click', abrir);
  $('reto-salir').addEventListener('click', salir);
  jugarBtn.addEventListener('click', empezar);
};
