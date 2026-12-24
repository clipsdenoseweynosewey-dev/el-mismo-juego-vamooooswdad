/* Multijugador ONLINE: cada teléfono juega SU partida (crearPartida de game.js) y avisa al rival cómo va.
   - Encontrarse: sala con código por Supabase Realtime.
   - Mensajes: conexión directa entre teléfonos (WebRTC). Si la red no la permite, pasan por Supabase.
   - Pierde quien primero se quede sin tiempo (o falle con «Un error»), salga, o no dé señales en 10 s. No hay pausa.
   - Cada quien gana sus monedas y diamantes. No hay récords ni insignias.
   Cada teléfono informa su propio resultado: sirve entre conocidos, no está blindado contra trampas. */
window.PC_ONLINE = function (api) {
  'use strict';
  var $ = api.$, body = document.body;
  var VERSION = 3, LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  var SIN_SENAL_MS = 10000, DIRECTA_MS = 6000, EMPATE_S = 0.15;
  var box = $('online'), againBtn = $('on-again'), exitBtn = $('on-exit');
  var lib = null, client = null, canal = null, pc = null, dc = null, iceEnCola = [];
  var sala = null;   /* { codigo, anfitrion, yo, rival, rivalNombre, ajustes, previos } */
  var j = null;      /* mi partida y sus elementos */
  var ronda = null;  /* { n, inicio, tMio, tRival, rival:{nivel,puntos,seg,cuando}, fin } */
  var cierreT = 0, tictac = 0, cuentaT = 0, entrarT = 0, directaT = 0, ultimaVez = 0, ultimaSenal = 0, ultimoEnvio = 0, ocultoDesde = 0;
  var quiereRevancha = false, rivalQuiere = false;

  function q(sel) { return box.querySelector(sel); }
  function aviso(text) { $('on-msg').textContent = text || ''; }
  function ahora() { return Date.now(); }
  function azar(n) { var s = ''; for (var i = 0; i < n; i++) s += LETRAS.charAt(Math.floor(Math.random() * LETRAS.length)); return s; }
  function limpio(t) { return String(t || '').replace(/[\u0000-\u001f<>]/g, '').slice(0, 20) || 'Rival'; }
  function botones(ocupado) { $('on-create').disabled = $('on-join').disabled = $('on-bet').disabled = ocupado; }
  /* Apuesta: cada quien pone las monedas al empezar el enfrentamiento; el ganador se lleva las dos partes. */
  var APUESTAS = [0, 100, 500, 1000, 5000];
  function apostar() {
    if (!sala.apuesta || sala.puesta) return;
    sala.puesta = sala.apuesta;
    api.mover(-sala.puesta);
  }
  function cobrar(veces) {   /* 2 = gané · 1 = devolución · 0 = perdí */
    if (!sala || !sala.puesta) return;
    if (veces) api.mover(sala.puesta * veces);
    sala.puesta = 0;
  }
  function sinFondos() { return sala.apuesta > api.monedas() && !sala.puesta; }
  function preguntarApuesta(monto) { sala.pregunta = monto; $('on-bet-ask').hidden = false; aviso('Esta sala apuesta ' + monto + ' monedas. El ganador se lleva ' + monto * 2 + '. ¿Aceptas?'); }

  /* ---------- transporte ---------- */
  function cargarLib(listo) {
    if (window.supabase) return listo();
    var s = document.createElement('script');
    s.src = 'supabase.js';
    s.onload = listo;
    s.onerror = function () { s.remove(); botones(false); aviso('No se pudo cargar el modo online. Revisa tu internet.'); };
    document.head.appendChild(s);
  }
  function emitir(m) {   /* por Supabase */
    if (!canal || !sala) return;
    m.de = sala.yo;
    canal.send({ type: 'broadcast', event: 'm', payload: m });
  }
  function directa() { return !!(dc && dc.readyState === 'open'); }
  function enviar(d) {   /* mensaje de juego: directo si se puede */
    if (!sala || !sala.rival) return;
    if (directa()) { try { dc.send(JSON.stringify(d)); return; } catch (e) {} }
    emitir({ k: 'juego', para: sala.rival, d: d });
  }
  function abrirCanal(listo) {
    var cfg = window.PARES_NUBE;
    client = window.supabase.createClient(cfg.url, cfg.key,
      { auth: { persistSession: false, autoRefreshToken: false }, realtime: { vsn: '1.0.0' } });
    var yaListo = false;
    canal = client.channel('pares-sala-' + sala.codigo, { config: { broadcast: { self: false } } });
    canal.on('broadcast', { event: 'm' }, function (e) { recibirSala(e.payload || {}); });
    canal.subscribe(function (estado) {
      if (estado === 'SUBSCRIBED' && !yaListo) { yaListo = true; listo(); }
      else if ((estado === 'CHANNEL_ERROR' || estado === 'TIMED_OUT') && !yaListo) { salir(); aviso('No se pudo conectar con el servidor. Inténtalo otra vez.'); }
    });
  }
  function prepararDirecta() {
    if (!window.RTCPeerConnection) return;
    try { pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }); } catch (e) { pc = null; return; }
    pc.onicecandidate = function (e) { if (e.candidate) emitir({ k: 'ice', para: sala.rival, c: e.candidate.toJSON() }); };
    if (sala.anfitrion) {
      usarCanalDirecto(pc.createDataChannel('pares'));
      pc.createOffer().then(function (o) { return pc.setLocalDescription(o); })
        .then(function () { emitir({ k: 'sdp', para: sala.rival, sdp: pc.localDescription.toJSON() }); }).catch(function () {});
    } else pc.ondatachannel = function (e) { usarCanalDirecto(e.channel); };
  }
  function usarCanalDirecto(c) {
    dc = c;
    dc.onopen = function () { pintarRuta(); if (sala && sala.anfitrion && !ronda) empezarRonda(1); };
    dc.onclose = pintarRuta;
    dc.onmessage = function (e) { var d; try { d = JSON.parse(e.data); } catch (x) { return; } recibirJuego(d); };
  }
  function recibirSdp(desc) {
    if (!pc) return;
    pc.setRemoteDescription(desc).then(function () {
      iceEnCola.splice(0).forEach(function (c) { pc.addIceCandidate(c).catch(function () {}); });
      if (desc.type !== 'offer') return;
      return pc.createAnswer().then(function (a) { return pc.setLocalDescription(a); })
        .then(function () { emitir({ k: 'sdp', para: sala.rival, sdp: pc.localDescription.toJSON() }); });
    }).catch(function () {});
  }

  /* ---------- sala ---------- */
  function recibirSala(m) {
    if (!sala || (m.para && m.para !== sala.yo)) return;
    if (sala.anfitrion && m.k === 'hola') {
      if (sala.rival && sala.rival !== m.de) return emitir({ k: 'llena', para: m.de });
      if (m.v !== VERSION) return emitir({ k: 'version', para: m.de });
      if (sala.apuesta && m.apuesta !== sala.apuesta) return emitir({ k: 'apuesta', para: m.de, monto: sala.apuesta });
      var nuevo = !sala.rival;
      sala.rival = m.de; sala.rivalNombre = limpio(m.nombre);
      emitir({ k: 'bienvenida', para: m.de, nombre: api.nombre(), ajustes: sala.ajustes, serie: sala.serie, apuesta: sala.apuesta });
      if (nuevo) conectado();
      return;
    }
    if (!sala.anfitrion && !sala.rival) {
      if (m.k === 'llena' || m.k === 'version') { salir(); return aviso(m.k === 'llena' ? 'Esa sala ya está llena.' : 'Los dos deben tener la misma versión del juego.'); }
      if (m.k === 'apuesta') {
        if (sala.pregunta || APUESTAS.indexOf(m.monto) < 1) return;
        clearInterval(entrarT);
        if (m.monto > api.monedas()) { salir(); return aviso('Esa sala apuesta ' + m.monto + ' monedas y no te alcanzan.'); }
        return preguntarApuesta(m.monto);
      }
      if (m.k !== 'bienvenida') return;
      if ((+m.apuesta || 0) !== sala.apuesta) return;
      clearInterval(entrarT);
      sala.rival = m.de; sala.rivalNombre = limpio(m.nombre);
      sala.serie = m.serie === true;
      api.usarAjustes(m.ajustes);   /* solo para esta partida: no se guardan en tu teléfono */
      conectado();
      return;
    }
    if (m.de !== sala.rival) return;
    if (m.k === 'sdp') recibirSdp(m.sdp);
    else if (m.k === 'ice' && pc) { if (pc.remoteDescription) pc.addIceCandidate(m.c).catch(function () {}); else iceEnCola.push(m.c); }
    else if (m.k === 'juego') recibirJuego(m.d || {});
  }
  function conectado() {
    mostrarPartida();
    mensaje('Conectando…', 'Rival: ' + sala.rivalNombre);
    prepararDirecta();
    ultimaSenal = ultimaVez = ahora();
    tictac = setInterval(latido, 500);
    if (sala.anfitrion) directaT = setTimeout(function () { if (!ronda) empezarRonda(1); }, DIRECTA_MS);   /* sin conexión directa: por Supabase */
  }

  function crear() {
    if (sala) return;
    botones(true); aviso('Creando sala…'); api.resumeCtx();
    cargarLib(function () {
      var monto = APUESTAS.indexOf(+$('on-bet').value) > 0 ? +$('on-bet').value : 0;
      if (monto > api.monedas()) { botones(false); return aviso('No te alcanzan las monedas para apostar ' + monto + '.'); }
      sala = { apuesta: monto, puesta: 0, codigo: azar(5), anfitrion: true, yo: azar(10), rival: null, ajustes: api.ajustes(), previos: api.ajustes(), serie: $('multi-bo3').checked, marcador: [0, 0] };
      abrirCanal(function () { aviso('Tu código: ' + sala.codigo + ' — compártelo y espera aquí.'); });
    });
  }
  function unirse() {
    if (sala) return;
    var codigo = $('on-code').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (codigo.length !== 5) return aviso('El código tiene 5 letras o números.');
    botones(true); aviso('Buscando la sala…'); api.resumeCtx();
    cargarLib(function () {
      sala = { apuesta: 0, puesta: 0, pregunta: 0, codigo: codigo, anfitrion: false, yo: azar(10), rival: null, previos: api.ajustes(), serie: false, marcador: [0, 0] };
      abrirCanal(function () {
        var intentos = 0;
        function hola() {
          if (++intentos > 6) { salir(); return aviso('No encontré esa sala. Revisa el código.'); }
          emitir({ k: 'hola', v: VERSION, nombre: api.nombre(), apuesta: sala.apuesta });
        }
        sala.entrar = function () { intentos = 0; clearInterval(entrarT); hola(); entrarT = setInterval(hola, 1500); };
        hola();
        entrarT = setInterval(hola, 1500);
      });
    });
  }

  /* ---------- partida ---------- */
  function crearJugador() {
    var board = q('.board');
    j = { overlay: q('.overlay'), title: q('.overlay h2'), text: q('.overlay p') };
    j.partida = api.crearPartida(
      { canal: 1, propio: true, sinPausa: true, board: board, wrap: q('.board-wrap'), overlay: j.overlay, fill: q('.fill'), time: q('.time'),
        status: q('.status'), cont: q('.overlay button'), ovTitle: j.title, ovText: j.text, ovCount: q('.ov-count'),
        score: q('.sc'), level: q('.lv') },
      { estado: function () {}, marcador: function () {}, puntos: function () {},
        nivel: function () { titulos(); mandarEstado(); },
        completo: function (n) {
          var r = api.premiar(n);
          ronda.coins += r.coins; ronda.gems += r.gems;
          return r;
        },
        perder: perdi });
    function tocar(e) { var t = e.target.closest('.tile'); if (t) j.partida.tocar(t); }
    board.addEventListener('pointerdown', function (e) { if (e.pointerType === 'mouse' && e.button !== 0) return; tocar(e); });
    board.addEventListener('click', function (e) { if (e.detail === 0) tocar(e); });
  }
  function mensaje(title, text) { j.title.textContent = title; j.text.textContent = text; j.overlay.hidden = false; }
  function mostrarPartida() {
    box.hidden = false;
    body.classList.add('versus-on');
    if (!j) crearJugador();
    j.partida.reiniciar();
    againBtn.hidden = true;
    q('.on-rival b').textContent = sala.rivalNombre;
    pintarRival(); pintarRuta();
  }
  function pintarRuta() { $('on-route').textContent = sala && sala.rival ? (directa() ? 'Conexión directa' : 'Conexión por el servidor') : ''; }
  function pintarRival() {
    var r = ronda && ronda.rival;
    q('.on-lv').textContent = r ? r.nivel : 1;
    q('.on-sc').textContent = r ? r.puntos : 0;
    var seg = r ? Math.max(0, r.seg - (ronda.fin ? 0 : (ahora() - r.cuando) / 1000)) : null;   /* entre avisos, el reloj sigue bajando */
    q('.on-time').textContent = seg === null ? '–' : seg.toFixed(1) + ' s';
  }

  function empezarRonda(n) {
    clearTimeout(directaT); clearInterval(cuentaT);
    if (sala.anfitrion) enviar({ k: 'empezar', n: n });
    cerrarRonda();
    ronda = { n: n, inicio: 0, tMio: null, tRival: null, rival: null, fin: false, coins: 0, gems: 0 };
    quiereRevancha = rivalQuiere = false;
    againBtn.hidden = true;
    api.cargarSonidos(); api.stopCurrent();
    j.partida.reiniciar();
    apostar();
    pintarRival(); pintarRuta();
    var cuenta = 3, esta = ronda;
    mensaje('3', 'Prepárate…');
    cuentaT = setInterval(function () {
      cuenta -= 1;
      if (cuenta > 0) return mensaje(String(cuenta), 'Prepárate…');
      clearInterval(cuentaT);
      if (ronda !== esta || esta.fin) return;
      ronda.inicio = ahora();
      api.musicSync('playing');
      j.partida.empezar();
    }, 700);
  }
  /* Rondas ganadas, contando la que está en pantalla. */
  function cuentaRondas() {
    var c = sala.marcador.slice(), r = ronda && ronda.res;
    if (r === 'g') c[0] += 1; else if (r === 'p') c[1] += 1;
    return c;
  }
  function serieTerminada() { var c = cuentaRondas(); return !sala.serie || c[0] >= 2 || c[1] >= 2; }
  /* El resultado puede corregirse si los dos pierden casi a la vez: se anota al pasar unos instantes (o al seguir). */
  function cerrarRonda() {
    if (!sala || !ronda || !ronda.res || ronda.anotada) return;
    clearTimeout(cierreT);
    ronda.anotada = true;
    var fin = serieTerminada(), c = cuentaRondas();
    if (fin) api.finEnfrentamiento(sala.serie ? (c[0] >= 2 ? 'g' : 'p') : ronda.res, sala.rivalNombre);
    if (fin) cobrar(c[0] > c[1] ? 2 : c[0] < c[1] ? 0 : 1);
    sala.marcador = fin ? [0, 0] : c;
    ronda.res = null;
  }
  function titulos() {
    if (!ronda || !ronda.inicio || !ronda.rival) return;
    var min = Math.min(j.partida.nivel(), ronda.rival.nivel);
    if (min >= 1) api.lograr('autismo');
    if (min >= api.nivelPareja) { api.lograr('distancia'); api.lograr('doble'); }
  }
  function mandarEstado() {
    if (!ronda || !ronda.inicio || ronda.fin) return;
    ultimoEnvio = ahora();
    enviar({ k: 'est', n: ronda.n, nivel: j.partida.nivel(), puntos: j.partida.puntos(), seg: Math.max(0, j.partida.segundos()) });
  }

  function perdi(why) {
    if (!ronda) return;
    ronda.tMio = (ahora() - ronda.inicio) / 1000;
    enviar({ k: 'perdi', n: ronda.n, t: ronda.tMio });
    var antes = ronda.tRival;
    if (antes === null) resultado('Perdiste', why === 'error' ? 'Te equivocaste.' : why === 'salida' ? 'Saliste de la app demasiado tiempo.' : 'Se acabó tu tiempo.', 'fail');
  }
  function rivalPerdio(t) {
    ronda.tRival = t;
    if (ronda.tMio === null) return resultado('¡Ganaste!', sala.rivalNombre + ' perdió.', 'record');
    var d = ronda.tMio - t;   /* los dos perdieron casi a la vez: gana quien aguantó más; los dos teléfonos hacen la misma cuenta */
    if (Math.abs(d) < EMPATE_S) resultado('Empate', 'Perdieron al mismo tiempo.', 'fail');
    else if (d > 0) resultado('¡Ganaste!', sala.rivalNombre + ' perdió antes.', 'record');
    else resultado('Perdiste', 'Aguantaste menos.', 'fail');
  }
  function resultado(title, why, sonido) {
    var primero = !ronda.fin;
    ronda.fin = true;
    clearInterval(cuentaT);
    j.partida.detener();
    var premio = ronda.coins || ronda.gems ? ' Recompensa: +' + ronda.coins + ' monedas' + (ronda.gems ? ' y +' + ronda.gems + ' diamantes' : '') + '.' : '';
    var rondas = '';
    if (!ronda.anotada) {
      ronda.res = title === '¡Ganaste!' ? 'g' : title === 'Perdiste' ? 'p' : 'e';
      var c = cuentaRondas();
      if (sala.serie) {
        rondas = ' Rondas: ' + c[0] + ' – ' + c[1] + '.';
        if (serieTerminada()) title = c[0] >= 2 ? '¡Ganaste la serie!' : 'Perdiste la serie';
      }
      ronda.otra = serieTerminada() ? 'Revancha' : 'Siguiente ronda';
      clearTimeout(cierreT);
      cierreT = setTimeout(cerrarRonda, 1500);
    }
    mensaje(title, why + ' Nivel ' + j.partida.nivel() + ' · ' + j.partida.puntos() + ' puntos.' + rondas + premio);
    api.musicSync('over');
    if (primero) api.reproducir(sonido);
    againBtn.hidden = !sala.rival;
    againBtn.disabled = false;
    againBtn.textContent = rivalQuiere ? aceptar() : ronda.otra || 'Revancha';
    if (ronda.otra === 'Revancha' && sala.apuesta) {   /* la apuesta se ve antes de aceptar */
      againBtn.textContent += ' (' + sala.apuesta + ')';
      if (sala.apuesta > api.monedas() + (ronda.res === 'g' ? sala.apuesta * 2 : ronda.res === 'e' ? sala.apuesta : 0)) againBtn.disabled = true;
    }
  }
  /* El rival salió o dejó de dar señales. */
  function seFue(why, aviso_) {
    cerrarRonda();
    if (ronda && !ronda.fin) sala.serie = false;   /* si se va a media ronda, ganas el enfrentamiento */
    if (ronda && !ronda.fin) resultado('¡Ganaste!', why, 'record');
    else mensaje('El rival se fue', why);
    cerrarRonda();
    cobrar(aviso_ ? 2 : 1);   /* si solo se perdió la señal, se devuelve: no sabemos quién falló */
    againBtn.hidden = true;
    sala.rival = null;
    clearInterval(tictac); clearTimeout(directaT);
    pintarRuta();
  }
  function aceptar() { return ronda.otra === 'Siguiente ronda' ? 'Aceptar' : 'Aceptar revancha'; }
  function revancha() {
    if (!ronda || !ronda.fin || !sala || !sala.rival) return;
    cerrarRonda();
    if (sinFondos()) { againBtn.disabled = true; return; }
    quiereRevancha = true;
    againBtn.disabled = true;
    againBtn.textContent = 'Esperando…';
    enviar({ k: 'revancha', n: ronda.n });
    if (sala.anfitrion && rivalQuiere) empezarRonda(ronda.n + 1);
  }
  function recibirJuego(d) {
    if (!sala || !sala.rival) return;
    ultimaSenal = ahora();
    if (d.k === 'adios') return seFue(sala.rivalNombre + ' salió de la partida.', true);
    if (d.k === 'empezar') { if (!sala.anfitrion && (!ronda || d.n > ronda.n)) empezarRonda(d.n); return; }
    if (!ronda || d.n !== ronda.n) return;   /* mensajes atrasados de otra ronda */
    if (d.k === 'est') {
      ronda.rival = { nivel: Math.floor(+d.nivel) || 1, puntos: Math.floor(+d.puntos) || 0, seg: +d.seg || 0, cuando: ahora() };
      pintarRival(); titulos();
    } else if (d.k === 'perdi') { if (ronda.tRival === null) rivalPerdio(+d.t || 0); }
    else if (d.k === 'revancha') {
      rivalQuiere = true;
      if (sala.anfitrion && quiereRevancha) empezarRonda(ronda.n + 1);
      else if (!quiereRevancha) againBtn.textContent = aceptar();
    }
  }
  /* Cada medio segundo: señal de vida, reloj del rival y detección de salidas. */
  function latido() {
    if (!sala || !sala.rival) return;
    var t = ahora(), dormido = t - ultimaVez > SIN_SENAL_MS;
    ultimaVez = t;
    var jugando = ronda && ronda.inicio && !ronda.fin;
    if (jugando && (dormido || (ocultoDesde && t - ocultoDesde > SIN_SENAL_MS))) return j.partida.vencer('salida');
    if (dormido) ultimaSenal = t;
    if (jugando && document.hidden && j.partida.segundos() <= 0) return j.partida.vencer();   /* en segundo plano no corre la animación */
    if (t - ultimoEnvio >= (directa() ? 1000 : 2000)) {
      if (jugando) mandarEstado(); else { ultimoEnvio = t; enviar({ k: 'vivo', n: ronda ? ronda.n : 0 }); }
    }
    if (t - ultimaSenal > SIN_SENAL_MS) {
      if (navigator.onLine === false) { salir(); return aviso('Se perdió tu conexión a internet.'); }
      return seFue('Se perdió la conexión con ' + sala.rivalNombre + '.');
    }
    pintarRival();
  }

  /* Sale de la sala y vuelve al menú de Multijugador. */
  function salir() {
    if (!sala) return;
    cerrarRonda();
    if (sala.rival) enviar({ k: 'adios', n: ronda ? ronda.n : 0 });
    clearInterval(tictac); clearInterval(cuentaT); clearInterval(entrarT); clearTimeout(directaT);
    var p = pc, c = client, previos = sala.previos, invitado = !sala.anfitrion;
    $('on-bet-ask').hidden = true;
    sala = null; ronda = null; canal = null; client = null; pc = null; dc = null; iceEnCola = [];
    setTimeout(function () {   /* da tiempo a que salga el «adiós» */
      if (p) try { p.close(); } catch (e) {}
      if (c) try { c.removeAllChannels(); c.realtime.disconnect(); } catch (e) {}
    }, 300);
    if (j) j.partida.reiniciar();
    box.hidden = true;
    body.classList.remove('versus-on');
    botones(false); aviso('');
    api.musicSync('idle');
    if (invitado) api.usarAjustes(previos); else api.menu();
  }
  function pedirSalir() {
    if (!ronda || ronda.fin || !sala.rival) return salir();
    if (!$('confirm-dialog').hasAttribute('open')) api.preguntar();   /* la partida sigue: online no hay pausa */
  }

  document.addEventListener('visibilitychange', function () { ocultoDesde = document.hidden ? ahora() : 0; });
  window.addEventListener('pagehide', function () { if (sala && sala.rival) enviar({ k: 'adios', n: ronda ? ronda.n : 0 }); });
  $('on-create').addEventListener('click', crear);
  $('on-bet-yes').addEventListener('click', function () {
    if (!sala || !sala.pregunta) return;
    $('on-bet-ask').hidden = true; sala.apuesta = sala.pregunta; aviso('Entrando…'); sala.entrar();
  });
  $('on-bet-no').addEventListener('click', function () { salir(); });
  $('on-join').addEventListener('click', unirse);
  againBtn.addEventListener('click', revancha);
  exitBtn.addEventListener('click', pedirSalir);

  return { activo: function () { return !box.hidden; }, ocupado: function () { return !!sala; }, salir: salir, atras: pedirSalir };
};
