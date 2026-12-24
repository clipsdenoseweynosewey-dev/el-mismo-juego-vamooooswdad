/* Sala de 2 a 4 teléfonos, por Supabase Realtime. Dos juegos:
   - 'vida' (Supervivencia): cada quien juega su tablero; gana el último en pie.
   - 'robo': un solo tablero para todos; gana quien se lleve más pares. El que crea la sala decide quién llegó primero.
   Cada teléfono informa su propio resultado: sirve entre conocidos, no está blindado contra trampas. */
window.PC_SALA = function (api) {
  'use strict';
  var $ = api.$;
  var VERSION = 1, MAX = 4, SIN_SENAL_MS = 10000, ROBO_S = 120, CASTIGO_MS = 1500;
  var LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  var box = $('grupo'), duelo = $('g-duelo'), robo = $('g-robo');
  var sala = null, client = null, canal = null, j = null, latidoT = 0, entrarT = 0, cuentaT = 0, roboT = 0;

  function ahora() { return Date.now(); }
  function azar(n) { var s = ''; for (var i = 0; i < n; i++) s += LETRAS.charAt(Math.floor(Math.random() * LETRAS.length)); return s; }
  function limpio(t) { return String(t || '').replace(/[\u0000-\u001f<>]/g, '').slice(0, 20) || 'Jugador'; }
  function aviso(t) { $('g-msg').textContent = t || ''; }
  function estado(t) { $('g-estado').textContent = t; }
  function ocupado(x) { $('g-crear').disabled = $('g-unir').disabled = x; }

  function emitir(m) {
    if (!canal || !sala) return;
    m.de = sala.yo;
    canal.send({ type: 'broadcast', event: 'm', payload: m });
  }
  function cargarLib(listo) {
    if (window.supabase) return listo();
    var s = document.createElement('script');
    s.src = 'supabase.js';
    s.onload = listo;
    s.onerror = function () { s.remove(); sala = null; ocupado(false); aviso('No se pudo cargar el modo en línea. Revisa tu internet.'); };
    document.head.appendChild(s);
  }
  function abrirCanal(listo) {
    var cfg = window.PARES_NUBE, ya = false;
    client = window.supabase.createClient(cfg.url, cfg.key, { auth: { persistSession: false, autoRefreshToken: false }, realtime: { vsn: '1.0.0' } });
    canal = client.channel('pares-grupo-' + sala.codigo, { config: { broadcast: { self: false } } });
    canal.on('broadcast', { event: 'm' }, function (e) { recibir(e.payload || {}); });
    canal.subscribe(function (s) {
      if (s === 'SUBSCRIBED' && !ya) { ya = true; listo(); }
      else if ((s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') && !ya) { salir(); aviso('No se pudo conectar con el servidor. Inténtalo otra vez.'); }
    });
  }
  function disponible() {
    if (window.PARES_NUBE && window.PARES_NUBE.url && window.PARES_NUBE.key) return true;
    aviso('El modo en línea no está configurado.');
    return false;
  }

  function quien(id) { return sala.lista.filter(function (p) { return p.id === id; })[0]; }
  function yoSoy() { return quien(sala.yo); }
  function pintarLista() {
    var ol = $('g-lista');
    ol.textContent = '';
    sala.lista.forEach(function (p) {
      var li = document.createElement('li');
      li.textContent = p.nombre + (p.id === sala.yo ? ' (tú)' : '') + (!sala.n ? '' :   /* el marcador final se queda a la vista */
        sala.juego === 'robo' ? ' · ' + p.pares + ' pares' : ' · nivel ' + p.nivel + (p.fuera !== null ? ' · fuera' : ''));
      ol.appendChild(li);
    });
    $('g-empezar').hidden = !sala.anfitrion || sala.jugando;
    $('g-empezar').disabled = sala.lista.length < 2;
  }
  function mandarLista() { emitir({ k: 'lista', juego: sala.juego, ajustes: sala.ajustes, lista: sala.lista.map(function (p) { return { id: p.id, nombre: p.nombre }; }) }); }
  function nuevoJugador(id, nombre) { return { id: id, nombre: nombre, nivel: 1, pares: 0, fuera: null, visto: ahora() }; }

  function mostrar() {
    box.hidden = false;
    $('g-titulo').textContent = (sala.juego === 'robo' ? 'Robo' : 'Supervivencia') + ' · ' + sala.codigo;
    estado(sala.anfitrion ? 'Comparte el código ' + sala.codigo + '. Cuando estén todos (2 a 4), pulsa Empezar.' : 'Esperando a que empiece quien creó la sala…');
    pintarLista();
    clearInterval(latidoT);
    latidoT = setInterval(latido, 1000);
  }
  function crear() {
    if (sala || !disponible()) return;
    ocupado(true); aviso('Creando sala…'); api.resumeCtx();
    sala = { codigo: azar(5), anfitrion: true, yo: azar(10), juego: $('g-juego').value === 'robo' ? 'robo' : 'vida', ajustes: api.ajustes(), previos: api.ajustes(), lista: [], jugando: false, n: 0 };
    cargarLib(function () {
      if (!sala) return;
      abrirCanal(function () { sala.lista = [nuevoJugador(sala.yo, api.nombre())]; aviso(''); mostrar(); });
    });
  }
  function unirse() {
    if (sala || !disponible()) return;
    var codigo = $('g-code').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (codigo.length !== 5) return aviso('El código tiene 5 letras o números.');
    ocupado(true); aviso('Buscando la sala…'); api.resumeCtx();
    sala = { codigo: codigo, anfitrion: false, yo: azar(10), host: null, previos: api.ajustes(), lista: [], jugando: false, n: 0 };
    cargarLib(function () {
      if (!sala) return;
      abrirCanal(function () {
        var intentos = 0;
        function hola() {
          if (++intentos > 6) { salir(); return aviso('No encontré esa sala. Revisa el código.'); }
          emitir({ k: 'hola', v: VERSION, nombre: api.nombre() });
        }
        hola();
        entrarT = setInterval(hola, 1500);
      });
    });
  }

  function recibir(m) {
    if (!sala || (m.para && m.para !== sala.yo)) return;
    var p;
    if (sala.anfitrion) {
      if (m.k === 'hola') {
        if (quien(m.de)) return mandarLista();
        if (m.v !== VERSION) return emitir({ k: 'no', para: m.de, why: 'Todos deben tener la misma versión del juego.' });
        if (sala.jugando) return emitir({ k: 'no', para: m.de, why: 'Esa sala ya empezó a jugar.' });
        if (sala.lista.length >= MAX) return emitir({ k: 'no', para: m.de, why: 'Esa sala ya está llena.' });
        sala.lista.push(nuevoJugador(m.de, limpio(m.nombre)));
        pintarLista(); return mandarLista();
      }
      p = quien(m.de);
      if (!p) return;
      p.visto = ahora();
    } else {
      if (m.k === 'no') { var why = String(m.why || '').slice(0, 100); salir(); return aviso(why); }
      if (m.k === 'lista' && Array.isArray(m.lista)) {
        if (!m.lista.some(function (x) { return x.id === sala.yo; })) return;
        var primera = !sala.host;
        sala.host = m.de; sala.juego = m.juego === 'robo' ? 'robo' : 'vida'; sala.ajustes = m.ajustes; sala.visto = ahora();
        sala.lista = m.lista.slice(0, MAX).map(function (x) { var v = quien(x.id) || nuevoJugador(x.id, limpio(x.nombre)); return v; });
        if (primera) { clearInterval(entrarT); aviso(''); api.usarAjustes(sala.ajustes); mostrar(); } else pintarLista();
        return;
      }
      if (m.de === sala.host) sala.visto = ahora();
      p = quien(m.de);
      if (p) p.visto = ahora();
      if (m.de === sala.host && m.k === 'adios') { salir(); return aviso('Quien creó la sala se salió.'); }
    }
    if (m.k === 'empezar' && m.de === sala.host) return empezar(m.n, m.mazo);
    if (m.k === 'adios') return seFue(m.de);
    if (!sala.jugando || m.n !== sala.n) return;
    if (m.k === 'est' && p) { p.nivel = Math.floor(+m.nivel) || 1; pintarLista(); }
    else if (m.k === 'fuera' && p) { p.fuera = +m.t || 0; pintarLista(); revisar(); }
    else if (m.k === 'pido' && sala.anfitrion) conceder(m.de, m.a, m.b);
    else if (m.k === 'tomado' && m.de === sala.host) tomado(m.id, m.a, m.b);
    else if (m.k === 'fin' && m.de === sala.host) terminar();
  }
  function seFue(id) {
    if (!sala) return;
    if (sala.anfitrion) {
      if (!sala.jugando) sala.lista = sala.lista.filter(function (p) { return p.id !== id; });
      else { var p = quien(id); if (p && !p.ido) { p.ido = true; if (p.fuera === null) p.fuera = 0; } }
      mandarLista();
    } else { var q = quien(id); if (q && sala.jugando && q.fuera === null) { q.fuera = 0; q.ido = true; } }
    pintarLista();
    if (sala.jugando) revisar();
  }
  function latido() {
    if (!sala) return;
    sala.tic = (sala.tic || 0) + 1;
    if (sala.tic % 2 === 0) {
      if (sala.jugando && sala.juego === 'vida' && yoSoy() && yoSoy().fuera === null) emitir({ k: 'est', n: sala.n, nivel: yoSoy().nivel });
      else emitir({ k: 'vivo', n: sala.n });
      if (sala.anfitrion && !sala.jugando) mandarLista();
    }
    var t = ahora();
    if (sala.anfitrion) sala.lista.forEach(function (p) { if (p.id !== sala.yo && !p.ido && t - p.visto > SIN_SENAL_MS) seFue(p.id); });
    else if (sala.host && t - sala.visto > SIN_SENAL_MS) { salir(); aviso('Se perdió la conexión con la sala.'); }
  }

  /* ---------- partida ---------- */
  function jugadorPropio() {
    var board = duelo.querySelector('.board');
    function q(s) { return duelo.querySelector(s); }
    j = { overlay: q('.overlay'), title: q('.overlay h2'), text: q('.overlay p') };
    j.partida = api.crearPartida(
      { canal: 1, propio: true, sinPausa: true, board: board, wrap: q('.board-wrap'), overlay: j.overlay, fill: q('.fill'), time: q('.time'),
        status: q('.status'), cont: q('.overlay button'), ovTitle: j.title, ovText: j.text, ovCount: q('.ov-count'), score: q('.sc'), level: q('.lv') },
      { estado: function () {}, marcador: function () {}, puntos: function () {},
        nivel: function (l) { if (!sala || !sala.jugando) return; yoSoy().nivel = l; emitir({ k: 'est', n: sala.n, nivel: l }); pintarLista(); },
        completo: api.premiar,
        perder: function () {
          if (!sala || !sala.jugando) return;
          var yo = yoSoy();
          yo.fuera = (ahora() - sala.inicio) / 1000;
          emitir({ k: 'fuera', n: sala.n, t: yo.fuera });
          j.title.textContent = 'Quedaste fuera'; j.text.textContent = 'Espera a que terminen los demás.'; j.overlay.hidden = false;
          pintarLista(); revisar();
        } });
    function tocar(e) { var t = e.target.closest('.tile'); if (t) j.partida.tocar(t); }
    board.addEventListener('pointerdown', function (e) { if (e.pointerType === 'mouse' && e.button !== 0) return; tocar(e); });
    board.addEventListener('click', function (e) { if (e.detail === 0) tocar(e); });
  }
  function mazoNuevo() {
    var m = [];
    for (var i = 0; i < 48; i++) m.push(Math.floor(i / 2) % 8);
    for (var k = m.length - 1; k > 0; k--) { var x = Math.floor(Math.random() * (k + 1)), t = m[k]; m[k] = m[x]; m[x] = t; }
    return m;
  }
  function lanzar() {
    if (!sala || !sala.anfitrion || sala.jugando || sala.lista.length < 2) return;
    var n = sala.n + 1, mazo = mazoNuevo();
    mandarLista();
    emitir({ k: 'empezar', n: n, mazo: mazo });
    empezar(n, mazo);
  }
  function empezar(n, mazo) {
    if (!sala || n <= sala.n) return;
    sala.n = n; sala.jugando = true; sala.inicio = 0; sala.sel = null; sala.castigo = 0;
    sala.lista.forEach(function (p) { p.nivel = 1; p.pares = 0; p.fuera = null; p.ido = false; p.visto = ahora(); });
    duelo.hidden = sala.juego !== 'vida';
    robo.hidden = sala.juego !== 'robo';
    pintarLista();
    api.cargarSonidos(); api.stopCurrent();
    if (sala.juego === 'vida') {
      if (!j) jugadorPropio();
      j.partida.reiniciar();
    } else {
      robo.textContent = ''; robo.dataset.diff = 'normal'; robo.className = 'board';
      (Array.isArray(mazo) ? mazo.slice(0, 48) : []).forEach(function (c) { robo.appendChild(api.crearCuadro(api.colores[c % 8])); });
      sala.libres = 48;
    }
    var cuenta = 3;
    estado('Empieza en ' + cuenta + '…');
    clearInterval(cuentaT); clearInterval(roboT);
    cuentaT = setInterval(function () {
      cuenta -= 1;
      if (cuenta > 0) return estado('Empieza en ' + cuenta + '…');
      clearInterval(cuentaT);
      if (!sala || !sala.jugando) return;
      sala.inicio = ahora();
      api.musicSync('playing');
      if (sala.juego === 'vida') { estado('¡Gana el último en pie!'); j.partida.empezar(); }
      else {
        estado('¡Róbate los pares!');
        if (sala.anfitrion) roboT = setInterval(function () { if (ahora() - sala.inicio > ROBO_S * 1000) { emitir({ k: 'fin', n: sala.n }); terminar(); } }, 500);
      }
    }, 700);
  }
  function tiles() { return robo.querySelectorAll('.tile'); }
  function conceder(id, a, b) {
    var t = tiles(), x = t[a], y = t[b];
    if (!x || !y || a === b || x.classList.contains('gone') || y.classList.contains('gone') || x.dataset.color !== y.dataset.color) return;
    emitir({ k: 'tomado', n: sala.n, id: id, a: a, b: b });
    tomado(id, a, b);
  }
  function tomado(id, a, b) {
    var t = tiles(), p = quien(id);
    [t[a], t[b]].forEach(function (x) { if (x) { x.classList.remove('sel'); x.classList.add('gone'); x.disabled = true; } });
    if (sala.sel === t[a] || sala.sel === t[b]) sala.sel = null;
    if (p) p.pares += 1;
    sala.libres -= 2;
    if (id === sala.yo) api.sonido('tap');
    pintarLista();
    if (sala.libres <= 0) terminar();
  }
  function tocarRobo(x) {
    if (!sala || !sala.jugando || !sala.inicio || x.classList.contains('gone') || ahora() < sala.castigo) return;
    if (sala.sel === x) { x.classList.remove('sel'); sala.sel = null; return; }
    if (!sala.sel) { sala.sel = x; x.classList.add('sel'); return; }
    var a = sala.sel; sala.sel = null; a.classList.remove('sel');
    if (a.dataset.color !== x.dataset.color) {
      sala.castigo = ahora() + CASTIGO_MS;
      robo.classList.add('castigado');
      setTimeout(function () { robo.classList.remove('castigado'); }, CASTIGO_MS);
      return;
    }
    var t = Array.prototype.slice.call(tiles()), i = t.indexOf(a), k = t.indexOf(x);
    if (sala.anfitrion) conceder(sala.yo, i, k); else emitir({ k: 'pido', n: sala.n, a: i, b: k });
  }
  function revisar() {
    if (!sala || !sala.jugando || sala.juego !== 'vida') return;
    if (sala.lista.filter(function (p) { return p.fuera === null; }).length <= 1) terminar();
  }
  function terminar() {
    if (!sala || !sala.jugando) return;
    var esRobo = sala.juego === 'robo';
    function valor(p) { return esRobo ? p.pares : p.fuera === null ? Infinity : p.fuera; }
    var orden = sala.lista.slice().sort(function (a, b) { return valor(b) - valor(a); });
    var yo = yoSoy(), mejor = valor(orden[0]), gane = valor(yo) === mejor;
    var empate = orden.filter(function (p) { return valor(p) === mejor; }).length > 1;
    pintarLista();
    sala.jugando = false;
    clearInterval(cuentaT); clearInterval(roboT);
    if (j) j.partida.detener();
    var msg = empate ? (gane ? 'Empate en el primer lugar.' : 'Empate entre otros jugadores.') : gane ? '¡Ganaste!' : 'Ganó ' + orden[0].nombre + '.';
    estado(msg + (sala.anfitrion ? ' Pulsa Empezar para otra ronda.' : ' Espera la siguiente ronda.'));
    if (j && sala.juego === 'vida') { j.title.textContent = gane && !empate ? '¡Ganaste!' : 'Fin'; j.text.textContent = msg; j.overlay.hidden = false; }
    sala.lista = sala.lista.filter(function (p) { return !p.ido; });
    $('g-empezar').hidden = !sala.anfitrion;
    $('g-empezar').disabled = sala.lista.length < 2;
    api.finEnfrentamiento(empate && gane ? 'e' : gane ? 'g' : 'p');
    api.musicSync('over');
    api.sonido(gane ? 'record' : 'fail');
  }

  function salir() {
    if (!sala) return;
    emitir({ k: 'adios', n: sala.n });
    clearInterval(latidoT); clearInterval(entrarT); clearInterval(cuentaT); clearInterval(roboT);
    var c = client, previos = sala.previos, invitado = !sala.anfitrion;
    sala = null; canal = null; client = null;
    setTimeout(function () { if (c) try { c.removeAllChannels(); c.realtime.disconnect(); } catch (e) {} }, 300);
    if (j) j.partida.reiniciar();
    box.hidden = true; duelo.hidden = true; robo.hidden = true;
    ocupado(false); aviso('');
    api.musicSync('idle');
    if (invitado) api.usarAjustes(previos); else api.menu();
  }

  robo.addEventListener('pointerdown', function (e) { if (e.pointerType === 'mouse' && e.button !== 0) return; var t = e.target.closest('.tile'); if (t) tocarRobo(t); });
  $('g-crear').addEventListener('click', crear);
  $('g-unir').addEventListener('click', unirse);
  $('g-empezar').addEventListener('click', lanzar);
  $('g-salir').addEventListener('click', salir);
  $('multi-exit').addEventListener('click', salir);
  window.addEventListener('pagehide', function () { if (sala) emitir({ k: 'adios', n: sala.n }); });
};
