/* Menú Multijugador y modo local (el online está en online.js): dos partidas independientes en la misma pantalla; quien pierde da la victoria al otro.
   Las reglas NO se repiten aquí: cada jugador es una partida de crearPartida() (game.js).
   Solo el Jugador 1 gana monedas y diamantes; no hay récords ni insignias. */
window.PC_MULTI = function (api) {
  'use strict';
  var $ = api.$, body = document.body;
  var box = $('versus'), pauseBtn = $('vs-pause'), menuBtn = $('vs-menu'), againBtn = $('vs-again');
  var ganado = { coins: 0, gems: 0 }, marcador = [0, 0], serie = false, serieFin = true, players = null, modoPrevio = '', fin = false, pausado = false, pausadoAntes = false, cuenta = 0, cuentaT = 0, lockT = 0;

  var online = window.PC_ONLINE(api);
  function q(root, sel) { return root.querySelector(sel); }
  function crearJugador(i) {
    var root = box.querySelector('[data-player="' + i + '"]'), board = q(root, '.board');
    var p = { overlay: q(root, '.overlay'), title: q(root, '.overlay h2'), text: q(root, '.overlay p') };
    p.partida = api.crearPartida(
      { canal: i + 1, propio: i === 0, board: board, wrap: q(root, '.board-wrap'), overlay: p.overlay, fill: q(root, '.fill'), time: q(root, '.time'),
        status: q(root, '.status'), cont: q(root, '.overlay button'), ovTitle: p.title, ovText: p.text, ovCount: q(root, '.ov-count'),
        score: q(root, '.sc'), level: q(root, '.lv') },
      { estado: function () {}, marcador: function () {}, puntos: function () {}, nivel: function () { titulos(); },
        completo: function (nivel) {   /* recompensas: solo el Jugador 1 */
          if (i !== 0) return { coins: 0, gems: 0 };
          var r = api.premiar(nivel);
          ganado.coins += r.coins; ganado.gems += r.gems;
          return r;
        },
        perder: function (why) { terminar(i, why); } });
    function tocar(e) { var t = e.target.closest('.tile'); if (t) p.partida.tocar(t); }
    board.addEventListener('pointerdown', function (e) { if (e.pointerType === 'mouse' && e.button !== 0) return; tocar(e); });
    board.addEventListener('click', function (e) { if (e.detail === 0) tocar(e); });   /* teclado */
    return p;
  }

  /* Títulos en pareja (local): los da el nivel que hayan alcanzado LOS DOS en la misma partida. */
  function titulos() {
    if (!players || !players[0] || !players[1]) return;
    var min = Math.min.apply(null, players.map(function (p) { return p.partida.estado() === 'idle' ? 0 : p.partida.nivel(); }));
    if (min >= 1) api.lograr('amiguis');
    if (min >= api.nivelPareja) { api.lograr('mejores'); api.lograr('doble'); }
  }
  function mensaje(p, title, text) { p.title.textContent = title; p.text.textContent = text; p.overlay.hidden = false; }
  function pintarBarra() {
    pauseBtn.hidden = fin;
    pauseBtn.textContent = pausado ? 'Reanudar' : 'Pausa';
    againBtn.hidden = !fin;
  }

  /* Cuenta regresiva común, para que los dos empiecen a la vez. Se muestra en cada tablero (el de arriba está girado). */
  function avisar(title) { players.forEach(function (p) { mensaje(p, title, 'Prepárate…'); }); }
  function contar() {
    avisar(String(cuenta));
    clearInterval(cuentaT);
    cuentaT = setInterval(function () {
      cuenta -= 1;
      if (cuenta > 0) { avisar(String(cuenta)); return; }
      clearInterval(cuentaT);
      api.musicSync('playing');
      players.forEach(function (p) { p.partida.empezar(); });
      titulos();
    }, 700);
  }
  function jugar() {
    api.resumeCtx();
    api.cargarSonidos();
    api.stopCurrent();
    box.hidden = false;
    body.classList.add('versus-on');
    if (!players) players = [crearJugador(0), crearJugador(1)];
    fin = false; pausado = false;
    if (serieFin) { marcador = [0, 0]; serie = $('multi-bo3').checked; ganado = { coins: 0, gems: 0 }; }
    serieFin = false;
    clearTimeout(lockT);
    players.forEach(function (p) { p.partida.reiniciar(); p.overlay.hidden = true; });
    pintarBarra();
    cuenta = 3;
    contar();
  }

  function terminar(i, why) {
    if (fin) return;
    fin = true;
    var perdedor = players[i], otro = players[1 - i];
    /* Si a los dos se les acaba el tiempo en el mismo instante es empate (si no, perdería siempre el primero en revisarse). */
    var empate = why !== 'error' && otro.partida.estado() === 'playing' && otro.partida.segundos() <= 0.02;
    otro.partida.detener();
    perdedor.partida.detener();
    function resumen(p) { return 'Nivel ' + p.partida.nivel() + ' · ' + p.partida.puntos() + ' puntos.'; }
    mensaje(perdedor, empate ? 'Empate' : 'Perdiste', (why === 'error' ? 'Te equivocaste. ' : 'Se acabó tu tiempo. ') + resumen(perdedor));
    mensaje(otro, empate ? 'Empate' : '¡Ganaste!', resumen(otro));
    if (!empate) marcador[1 - i] += 1;
    serieFin = !serie || marcador[0] === 2 || marcador[1] === 2;
    if (serie) players.forEach(function (p, k) {
      p.text.textContent += ' Rondas: ' + marcador[k] + ' – ' + marcador[1 - k] + '.';
      if (serieFin) p.title.textContent = marcador[k] === 2 ? '¡Ganaste la serie!' : 'Perdiste la serie';
    });
    againBtn.textContent = serieFin ? 'Revancha' : 'Siguiente ronda';
    if (serieFin) api.finEnfrentamiento(serie ? (marcador[0] === 2 ? 'g' : 'p') : empate ? 'e' : i === 1 ? 'g' : 'p');
    if (ganado.coins || ganado.gems) players[0].text.textContent += ' Recompensa: +' + ganado.coins + ' monedas' + (ganado.gems ? ' y +' + ganado.gems + ' diamantes' : '') + '.';
    api.musicSync('over');
    api.reproducir(empate ? 'fail' : 'record');
    pintarBarra();
    againBtn.disabled = true;   /* evita saltarse el resultado con un toque que venía en camino */
    lockT = setTimeout(function () { againBtn.disabled = false; }, 1500);
  }

  function pausar() {
    if (fin || pausado || box.hidden) return;
    pausado = true;
    if (cuenta > 0) { clearInterval(cuentaT); avisar('Pausa'); }
    else players.forEach(function (p) { p.partida.congelar(); });
    api.musicSync('paused');
    pintarBarra();
  }
  function reanudar() {
    if (!pausado) return;
    pausado = false;
    if (cuenta > 0) contar();
    else { api.musicSync('playing'); players.forEach(function (p) { p.partida.seguir(); }); }
    pintarBarra();
  }
  function alternar() { if ($('confirm-dialog').hasAttribute('open')) return; if (pausado) reanudar(); else pausar(); }
  function pedirSalir() {
    if (fin) { salir(); return; }
    if ($('confirm-dialog').hasAttribute('open')) return;
    pausadoAntes = pausado;
    pausar();
    api.preguntar();
  }
  function continuar() { if (!pausadoAntes) reanudar(); }   /* tras «Seguir jugando» */

  /* Sale de la partida y vuelve a la pantalla de Multijugador. */
  function salir() {
    clearInterval(cuentaT); clearTimeout(lockT);
    cuenta = 0; fin = false; pausado = false; serieFin = true;
    players.forEach(function (p) { p.partida.reiniciar(); });
    box.hidden = true;
    body.classList.remove('versus-on');
    api.musicSync('idle');
    api.menu();
  }

  function abrirMenu() {
    modoPrevio = api.modo();
    body.classList.add('multi');
    $('title').textContent = 'Multijugador';
    if (modoPrevio === 'zen') api.setModo('clasico');   /* Zen no tiene tiempo ni forma de perder */
  }
  function cerrarMenu() {
    online.salir();
    body.classList.remove('multi');
    $('title').textContent = 'Pares de color';
    if (modoPrevio === 'zen') api.setModo(modoPrevio); else api.menu();
  }

  function tipo(esOnline) {
    if (!esOnline) online.salir();
    var sec = document.querySelector('.multi-only'), v = document.querySelector('input[name="mtype"]:checked').value;
    sec.classList.toggle('es-online', v === 'online');
    sec.classList.toggle('es-grupo', v === 'grupo');
  }
  Array.prototype.forEach.call(document.querySelectorAll('input[name="mtype"]'), function (r) {
    r.addEventListener('change', function () { if (r.checked) tipo(r.value === 'online'); });
  });
  $('multi-open').addEventListener('click', abrirMenu);
  $('multi-exit').addEventListener('click', cerrarMenu);
  $('multi-play').addEventListener('click', jugar);
  againBtn.addEventListener('click', jugar);
  pauseBtn.addEventListener('click', alternar);
  menuBtn.addEventListener('click', pedirSalir);

  return {
    activo: function () { return !box.hidden || online.activo(); },
    enMenu: function () { return box.hidden && !online.activo() && body.classList.contains('multi'); },
    pausar: pausar, alternar: alternar,   /* online no tiene pausa: estas solo afectan al modo local */
    continuar: function () { if (!online.activo()) continuar(); },
    salir: function () { if (online.activo()) online.salir(); else salir(); },
    atras: function () { if (online.activo()) online.atras(); else if (box.hidden) cerrarMenu(); else pedirSalir(); }
  };
};
