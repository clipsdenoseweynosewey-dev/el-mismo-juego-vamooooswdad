/* CONTEXTO PARA IAs: antes de editar, lee ../CONTEXTO_IA.md (estructura, reglas de los modos, trampas conocidas) y apunta tus cambios en su registro. */
(function () {
  'use strict';

  var COLORS = [
    { n: 'rojo',     c: '#E5484D', clip: 'circle' },
    { n: 'naranja',  c: '#F76B15', clip: 'polygon(50% 5%,95% 90%,5% 90%)' },
    { n: 'amarillo', c: '#E5C100', clip: 'polygon(50% 0,100% 50%,50% 100%,0 50%)' },
    { n: 'verde',    c: '#30A46C', clip: 'polygon(25% 5%,75% 5%,100% 50%,75% 95%,25% 95%,0 50%)' },
    { n: 'azul',     c: '#0090FF', clip: 'polygon(35% 0,65% 0,65% 35%,100% 35%,100% 65%,65% 65%,65% 100%,35% 100%,35% 65%,0 65%,0 35%,35% 35%)' },
    { n: 'violeta',  c: '#8E4EC6', clip: 'inset(0 round 12%)' },
    { n: 'rosa',     c: '#D6409F', clip: 'polygon(50% 0,61% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,39% 35%)' },
    { n: 'turquesa', c: '#12A594', clip: 'polygon(50% 0,100% 38%,82% 100%,18% 100%,0 38%)' },
    { n: 'lima',     c: '#A3D34B', clip: 'polygon(30% 0,70% 0,100% 30%,100% 70%,70% 100%,30% 100%,0 70%,0 30%)' },
    { n: 'marrón',   c: '#9A6B3F', clip: 'polygon(0 0,100% 0,50% 100%)' },
    { n: 'gris',     c: '#7C8794', clip: 'polygon(0 20%,100% 20%,100% 80%,0 80%)' },
    { n: 'índigo',   c: '#3E4FCF', clip: 'polygon(50% 0,100% 100%,50% 75%,0 100%)' }
  ];
  /* columnas x filas, colores distintos, segundos iniciales, segundos que se pierden por nivel, separación en px,
     multiplicador de recompensas (monedas y diamantes): Fácil ×1 · Normal ×1,5 (+50 %) · Extremo ×2 (+100 %).
     Importante: cols*rows debe ser múltiplo de 2*colors para que todo color tenga un número par de cuadrados. */
  var DIFFS = {
    facil:   { label: 'Fácil',   cols: 4, rows: 4, colors: 8,  base: 30, step: 2, gap: 10, reward: 1 },
    normal:  { label: 'Normal',  cols: 6, rows: 4, colors: 12, base: 40, step: 3, gap: 8,  reward: 1.5 },
    extremo: { label: 'Extremo', cols: 8, rows: 6, colors: 12, base: 60, step: 4, gap: 6,  reward: 2 }
  };
  var COINS_EVERY = 5, COINS_REWARD = 20, GEMS_FROM_LEVEL = 100, PAIR_POINTS = 100, SECOND_BONUS = 10, LEVEL_PAUSE_MS = 1100, TIMEUP_MS = 2000;
  var INTRO_TEXT = 'Toca dos cuadrados del mismo color antes de que se acabe el tiempo. Cada nivel tiene menos segundos.';
  var PREFIX = 'pares-de-color-';
  var STORE_KEY = PREFIX + 'record', MIN_KEY = PREFIX + 'minimo', DIFF_KEY = PREFIX + 'dificultad', MODE_KEY = PREFIX + 'modo';
  var SOUND_KEY = PREFIX + 'sonido', ONLY_KEY = PREFIX + 'solo-par', VOL_KEY = PREFIX + 'volumen';
  var ZEN_SLOW_KEY = PREFIX + 'zen-lento';
  var TWO_SOUND_KEY = PREFIX + 'dos-sonido';   /* '0' = sin sonido de toque en Dos colores; por defecto suena */
  var twoSound = true;
  /* Opción «Al equivocarte» (solo Pares y Dos colores): 'ninguna' | 'tiempo' (−2 s por error, ×1,2 recompensas) | 'instakill' (pierdes al primer error, ×1,5) */
  var ERR_KEY = PREFIX + 'penalizacion', ERR_PENALTY_MS = 2000, ERR_BONUS = { ninguna: 1, tiempo: 1.2, instakill: 1.5 };
  var errMode = 'ninguna', syncErrRadiosFn = null;
  /* Por cada segundo que el «Tiempo mínimo» elegido esté por debajo de MIN_REF_S, cada recompensa de monedas suma MIN_BONUS_COINS más. */
  var MIN_REF_S = 8, MIN_BONUS_COINS = 2;
  /* Puntos por nivel según el «Tiempo mínimo»: PTS_AT_REF a PTS_REF_S segundos; a 30 s, 10 veces menos; a 1 s, 10 veces más
     (curva exponencial entre esos puntos, sin tope general). En Pares se escalan igual los puntos de cada pareja (PAIR_POINTS × puntos / PTS_PAIR_BASE). */
  var PTS_REF_S = 15, PTS_AT_REF = 50, PTS_PAIR_BASE = 100;
  /* Tope de puntos que se pueden ganar en UN solo nivel (todas las fuentes juntas): CAP_AT_30 con el tiempo mínimo en 30 s, CAP_AT_1 en 1 s
     (curva exponencial entre ambos). levelGained cuenta lo ganado en el nivel actual; capHit avisa si se llegó al tope. */
  var CAP_AT_30 = 100, CAP_AT_1 = 1000;
  var DUO_LEVEL = 100;   /* nivel de los títulos «en pareja» */
  var LVL_BASE = 100000;   /* ver noteRecordLevel */
  var ERR_REACT_KEY = PREFIX + 'penalizacion-reaccion', errModeReact = 'ninguna';   /* Reacción: 'ninguna' (−1,5 s por error, como siempre) | 'instakill' */
  /* Modo instantáneo (todos los modos menos Zen): sin pausa entre niveles ni aviso de «Tiempo límite»; en Reacción, los rojos salen sin espera. */
  var INSTANT_KEY = PREFIX + 'instantaneo', instant = false;
  /* Reacción + instantáneo: opciones para quitar el sonido de nivel completo y el de toque. Solo valen con ambos activos. */
  var REACT_NOLEVEL_KEY = PREFIX + 'react-sin-nivel', REACT_NOCLICK_KEY = PREFIX + 'react-sin-toque', reactNoLevel = false, reactNoClick = false;
  var LEVELS_KEY = PREFIX + 'niveles-total', BADGE_SEEN_KEY = PREFIX + 'insignias-vistas';   /* niveles completados en total / total en la última entrega de insignias */
  var REC_KEY = PREFIX + 'sonido-record', FAIL_KEY = PREFIX + 'sonido-perder';
  var HALF_KEY = PREFIX + 'sonido-mitad', FLOOR_KEY = PREFIX + 'sonido-minimo';

  var $ = function (id) { return document.getElementById(id); };
  var board = $('board'), wrap = $('board-wrap'), overlay = $('overlay'), setup = $('setup'), fillEl = $('fill'), timeEl = $('time'), statusEl = $('status');
  var minInput = $('min-time'), minOut = $('min-out'), contBtn = $('continue'), backBtn = $('back'), pauseBtn = $('pause');

  /* ---------- almacenamiento seguro ---------- */
  /* Si localStorage no está disponible (modo privado, WebView restringida) se guarda en memoria durante la sesión,
     para que monedas, récords y ajustes sigan funcionando en vez de quedarse siempre en 0. */
  var mem = {};
  function store(key, value) {
    mem[key] = String(value);
    try { localStorage.setItem(key, String(value)); } catch (e) {}
  }
  function load(key) {
    try { var v = localStorage.getItem(key); if (v !== null) return v; } catch (e) {}
    return Object.prototype.hasOwnProperty.call(mem, key) ? mem[key] : null;
  }

  /* ---------- estado ---------- */
  var MODES = window.PC_MODES || [{ id: 'clasico', label: 'Pares', title: 'Encuentra los pares', desc: INTRO_TEXT, available: true }];
  var diffKey = 'facil', cfg = DIFFS.facil, minTime = 8, modeKey = 'clasico';
  function modeById(id) { for (var i = 0; i < MODES.length; i++) if (MODES[i].id === id) return MODES[i]; return null; }
  var best = 0, bestAtStart = 0;   /* récord del modo de un jugador; el resto del estado vive en cada partida (crearPartida) */

  var savedDiff = load(DIFF_KEY);
  if (savedDiff && DIFFS[savedDiff]) diffKey = savedDiff;
  cfg = DIFFS[diffKey];
  var savedMode = modeById(load(MODE_KEY));
  if (savedMode && savedMode.available) modeKey = savedMode.id;

  /* Tiempo mínimo por nivel: de 3 a 30 s; en Reacción se puede bajar hasta 1 s. Cada uno guarda su propio valor
     (Reacción usa la clave 'minimo-reaccion') para que bajar a 1 s no afecte a los demás modos. */
  function minKey() { return modeKey === 'reaccion' ? MIN_KEY + '-reaccion' : MIN_KEY; }
  function minFloor() { return modeKey === 'reaccion' ? 1 : 3; }
  function loadMin() {
    var v = parseInt(load(minKey()), 10);
    minTime = (v >= minFloor() && v <= 30) ? v : 8;
  }
  function syncMinSlider() {
    minInput.min = minFloor();
    minInput.value = minTime;
    minOut.textContent = minTime + ' s';
  }
  loadMin();

  /* El récord del modo clásico conserva las claves originales; los demás modos guardan el suyo aparte. */
  function bestKey() {
    var k = diffKey === 'facil' ? STORE_KEY : STORE_KEY + '-' + diffKey;
    return modeKey === 'clasico' ? k : k + '-' + modeKey;
  }

  /* Modo Zen: sin tiempo, puntos, niveles ni récord. Solo se tocan cuadrados y suena el sonido de toque. */
  function isZen() { return modeKey === 'zen'; }

  /* Modo de error activo: solo cuenta en Pares y Dos colores (Reacción ya tiene su propia penalización). */
  function instantOn() { return instant && !isZen(); }
  function reactOptsOn() { return modeKey === 'reaccion' && instantOn(); }
  function errActive() {
    if (usesErrMode()) return errMode;
    return modeKey === 'reaccion' ? errModeReact : 'ninguna';
  }
  function usesErrMode() { return modeKey !== 'reaccion' && modeKey !== 'zen'; }
  function errCurrentSaved() { return modeKey === 'reaccion' ? errModeReact : errMode; }
  function loadBest() { best = parseInt(load(bestKey()), 10) || 0; }
  /* Récord de nivel: el nivel más alto al que se ha llegado en este modo y dificultad (puede no ser el de la partida con más puntos).
     Si aún no hay dato guardado, se usa el nivel del récord de puntos, si existe. */
  function levelRecordKey(mode, diff) { return recKey(mode, diff) + '-nivelmax'; }
  function bestLevel() {
    var v = Number(load(levelRecordKey(modeKey, diffKey))) || 0, n = Number(load(bestKey() + '-nivel')) || 0;
    return Math.max(v, n % LVL_BASE);
  }
  function showBest() {
    $('best').textContent = best;
    $('best-label').textContent = 'Récord';
    $('best-level').textContent = bestLevel() || '—';
  }
  function levelTime(l) { return Math.max(minTime, cfg.base - cfg.step * (l - 1)); }

  function levelCap() {
    var t = Math.min(30, Math.max(1, minTime));
    return Math.round(CAP_AT_30 * Math.pow(CAP_AT_1 / CAP_AT_30, (30 - t) / 29));
  }
  function levelPoints() {
    var t = Math.min(30, Math.max(1, minTime));
    var p = t <= PTS_REF_S ? PTS_AT_REF * Math.pow(10, (PTS_REF_S - t) / (PTS_REF_S - 1))
                           : PTS_AT_REF * Math.pow(10, -(t - PTS_REF_S) / (30 - PTS_REF_S));
    return Math.max(1, Math.round(p));
  }
  function minBonusCoins() { return Math.max(0, MIN_REF_S - minTime) * MIN_BONUS_COINS; }
  function updateHint() {
    minInput.parentNode.hidden = isZen();   /* en Zen no hay tiempo, así que no se muestra el ajuste */
    if (isZen()) return;
    $('hint').textContent = 'El tiempo baja ' + cfg.step + ' s por nivel, desde ' + cfg.base + ' s, hasta llegar a este mínimo.' +
      ' Por cada segundo por debajo de ' + MIN_REF_S + ' s ganas +' + MIN_BONUS_COINS + ' monedas en cada recompensa' + (minTime < MIN_REF_S ? ' (ahora +' + minBonusCoins() + ').' : '.') +
      ' Cuanto más alto el mínimo, menos puntos por nivel (ahora ' + levelPoints() + ') y menor el máximo que puedes ganar en un nivel (ahora ' + levelCap() + ').';
  }

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* ---------- audio ---------- */
  var soundId = 'toque/madera', onlyMatch = false, volume = 1;
  var recordSoundId = '', failSoundId = '', halfSoundId = '', floorSoundId = '';
  var ctx = null, buffers = {}, loading = {}, currents = {};
  var spack = null;   /* pack de sonidos personalizados equipado (o null): sus sonidos mandan sobre los elegidos en Ajustes de audio */
  var SLOT_VAR = { tap: function () { return soundId; }, record: function () { return recordSoundId; }, fail: function () { return failSoundId; }, half: function () { return halfSoundId; }, floor: function () { return floorSoundId; } };
  function eff(slot) { return spack && spack.slots[slot] ? 'custom/' + spack.id + '/' + slot : SLOT_VAR[slot](); }

  function getCtx() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) { try { ctx = new AC(); } catch (e) { ctx = null; } }
    }
    return ctx;
  }
  function resumeCtx() {
    var c = getCtx();
    if (c && c.state !== 'running') { try { var p = c.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
  }
  /* Los navegadores y las WebViews solo dejan arrancar el audio tras un gesto del usuario. */
  ['pointerdown', 'touchend', 'keydown'].forEach(function (ev) {
    document.addEventListener(ev, resumeCtx, { passive: true });
  });

  /* Ids «custom/<pack>/<hueco>»: sonidos de un pack personalizado (Tienda → Sonidos personalizados); el audio vive en IndexedDB. */
  function isCustom(id) { return id.indexOf('custom/') === 0; }
  function loadSound(id) {
    if (!id || loading[id]) return loading[id];
    var c = getCtx();
    if (!c) { buffers[id] = 'fallback'; return null; }
    var raw = isCustom(id)
      ? blobGet(id.slice(7)).then(function (b) { if (!b) throw new Error('sin audio'); return blobToBuf(b); })
      : fetch('sonidos/' + id + '.mp3').then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.arrayBuffer(); });
    loading[id] = raw
      .then(function (data) {
        return new Promise(function (ok, fail) {
          var p = c.decodeAudioData(data, ok, fail);
          if (p && p.catch) p.catch(fail);
        });
      })
      .then(function (buf) { buffers[id] = buf; })
      .catch(function () { buffers[id] = 'fallback'; });
    return loading[id];
  }

  function parar(canal) {
    if (currents[canal]) { try { currents[canal].stop(); } catch (e) {} delete currents[canal]; }
  }
  function stopCurrent() { Object.keys(currents).forEach(parar); }
  function playSound(id) { reproducir(id, 0); }

  function reproducir(id, canal) {
    if (typeof id !== 'string') id = eff('tap');
    if (!id) return;
    var buf = buffers[id];
    parar(canal);
    if (buf && buf !== 'fallback' && getCtx()) {
      resumeCtx();
      var src = ctx.createBufferSource();
      src.buffer = buf;
      var gain = ctx.createGain();
      gain.gain.value = volume;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.onended = function () { if (currents[canal] === src) delete currents[canal]; };
      src.start(0);
      currents[canal] = src;
    } else if (buf === 'fallback' && isCustom(id)) {
      blobGet(id.slice(7)).then(function (b) {
        if (!b) return;
        var a = new Audio(URL.createObjectURL(b));
        a.volume = volume;
        var pr = a.play();
        if (pr && pr.catch) pr.catch(function () {});
      }).catch(function () {});
    } else if (buf === 'fallback') {
      try {
        var a = new Audio('sonidos/' + id + '.mp3');
        a.volume = volume;
        var pr = a.play();
        if (pr && pr.catch) pr.catch(function () {});
      } catch (e) {}
    } else {
      /* Aún no cargó: se carga y suena en cuanto esté lista, para no perder el primer toque. */
      var ld = loadSound(id);
      if (ld) ld.then(function () { if (buffers[id] && buffers[id] !== 'fallback' && enPartida()) reproducir(id, canal); });
    }
  }

  /* ---------- tablero ---------- */
  /* ---------- tablero (común) ---------- */
  function setGlyph(g, c) {
    g.style.borderRadius = ''; g.style.clipPath = '';
    if (c.clip === 'circle') { g.style.borderRadius = '50%'; } else { g.style.clipPath = c.clip; }
  }
  /* En Fácil y Normal el verde se ve beige (BEIGE), salvo en Reacción; en Extremo se queda como está. Solo cambia lo que se ve:
     la lógica sigue usando el nombre 'verde' (dataset.color). */
  var BEIGE = '#E8D3A9';
  function beigeOn() { return (cfg === DIFFS.facil || cfg === DIFFS.normal) && modeKey !== 'reaccion'; }   /* Reacción conserva el verde */
  function tileHex(c) { return c.n === 'verde' && beigeOn() ? BEIGE : c.c; }
  function paintTile(b, c) {
    b.style.setProperty('--tc', tileHex(c));
    b.dataset.color = c.n;
    b.setAttribute('aria-label', 'Cuadrado ' + (c.n === 'verde' && beigeOn() ? 'beige' : c.n));
    setGlyph(b.firstChild, c);
    applySkin(b, c);
  }
  /* Skin equipada (ver «skins personalizadas»): si hay, el cuadrado muestra la imagen de su color en vez del color y la forma. */
  var skinImgs = null, skinReactImgs = null;   /* skinReactImgs: skin «Exclusiva para Reacción» equipada (solo verde y rojo, solo en ese modo) */
  function skinImgFor(idx) {
    if (modeKey === 'reaccion' && skinReactImgs && skinReactImgs[idx]) return skinReactImgs[idx];
    return skinImgs ? skinImgs[idx] : '';
  }
  function colorByName(n) { for (var i = 0; i < COLORS.length; i++) if (COLORS[i].n === n) return COLORS[i]; return null; }
  function applySkin(b, c) {
    var img = skinImgFor(COLORS.indexOf(c));
    b.style.backgroundImage = img ? 'url("' + img + '")' : '';
    b.classList.toggle('skinned', !!img);
  }
  function makeTile(c) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'tile';
    b.setAttribute('aria-pressed', 'false');
    b.appendChild(document.createElement('span')).className = 'glyph';
    paintTile(b, c);
    return b;
  }
  /* Tamaños posibles por dificultad (columnas x filas). Al subir de nivel se desbloquean los más grandes. */
  var TWO_SIZES = {
    facil:   [[2, 2], [3, 2], [2, 3], [3, 3], [4, 3], [3, 4], [4, 4]],
    normal:  [[3, 3], [4, 3], [4, 4], [5, 4], [6, 4]],
    extremo: [[4, 4], [5, 4], [6, 4], [6, 5], [7, 5], [8, 6]]
  };
  var REACT_COUNT = { facil: 1, normal: 3, extremo: 5 };
  var REACT_PENALTY_MS = 1500, REACT_TAP_POINTS = 50, REACT_MAX_BONUS = 100, REACT_BONUS_WINDOW_MS = 2000;
  var GREEN = null, RED = null;
  COLORS.forEach(function (c) { if (c.n === 'verde') GREEN = c; if (c.n === 'rojo') RED = c; });

  var MODE_TEXT = {
    cadena: { facil: '16 cuadrados', normal: '24 cuadrados', extremo: '48 cuadrados' },
    ritmo: { facil: '8 golpes', normal: '10 golpes', extremo: '12 golpes' },
    confusion: { facil: '4 palabras', normal: '6 palabras', extremo: '8 · dos reglas' },
    memoria: { facil: '12 cuadrados', normal: '16 cuadrados', extremo: '24 cuadrados' },
    orden: { facil: '4 colores seguidos', normal: '6 seguidos', extremo: '8 seguidos' },
    intruso: { facil: '16 cuadrados', normal: '24 cuadrados', extremo: '48 cuadrados' },
    clasico: { facil: '16 cuadrados', normal: '24 cuadrados', extremo: '48 cuadrados' },
    doscolores: { facil: 'hasta 16', normal: 'hasta 24', extremo: 'hasta 48' },
    reaccion: { facil: '16 · 1 rojo', normal: '24 · 3 rojos', extremo: '48 · 5 rojos' },
    zen: { facil: '16 cuadrados', normal: '24 cuadrados', extremo: '48 cuadrados' }
  };

  var zenSlow = false, ZEN_FADE_MS = 900;
  var extras = null;   /* estadísticas, mascota, temas y fantasma (extras.js) */
  /* Opción «Cambiacolores»: cada pocos segundos dos cuadrados intercambian su color. */
  var swapOn = load(PREFIX + 'cambiacolores') === '1', SWAP_S = { facil: 3.5, normal: 2.5, extremo: 1.5 }, SWAP_MODES = ['clasico', 'doscolores', 'orden'];

  /* ---------- una partida ---------- */
  /* Todo el estado y las reglas de UNA partida. Se crea una para el modo de un jugador y dos para Multijugador,
     así cada una tiene su tablero, reloj, nivel y puntos sin pisarse. Los ajustes (modo, dificultad…) son comunes.
     v: elementos de pantalla { canal, board, wrap, overlay, fill, time, status, cont, ovTitle, ovText, ovCount, score, level }
     h: avisos hacia fuera { estado, marcador, puntos, nivel, completo, perder } */
  function crearPartida(v, h) {
  var board = v.board, wrap = v.wrap, overlay = v.overlay, fillEl = v.fill, timeEl = v.time, statusEl = v.status, contBtn = v.cont;
  /* state: idle | playing | paused | between | timeup | over */
  var state = 'idle', level = 1, score = 0;
  var total = cfg.base, deadline = 0, remaining = cfg.base, left = 0, selected = null, raf = 0, levelTimer = 0, timeupTimer = 0;
  var levelGained = 0, capHit = false;
  var errores = 0;   /* equivocaciones en esta partida (título «Intocable») */
  var erroresAntes = 0, swapLeft = 0, swapLast = 0;
  function tickSwap() {
    if (!swapOn || SWAP_MODES.indexOf(modeKey) < 0) return;
    var now = performance.now();
    swapLeft -= Math.min(now - swapLast, 50) / 1000;   /* en pausa no corre */
    swapLast = now;
    if (swapLeft > 0) return;
    swapLeft = SWAP_S[diffKey];
    var free = shuffle(Array.prototype.filter.call(board.querySelectorAll('.tile'), function (t) { return !t.classList.contains('gone') && t !== selected; }));
    for (var i = 1; i < free.length; i++) {
      var a = free[0].dataset.color, b = free[i].dataset.color;
      if (a === b) continue;
      paintTile(free[0], colorByName(b)); paintTile(free[i], colorByName(a));
      [free[0], free[i]].forEach(function (t) { t.classList.remove('swapped'); void t.offsetWidth; t.classList.add('swapped'); });
      return;
    }
  }
  function playSound(id) { reproducir(id, v.canal); }
  function stopCurrent() { parar(v.canal); }

  /* Se llama cada vez que el jugador se equivoca. */
  function applyMistake() {
    errores += 1;
    if (v.propio && extras) extras.error();
    var e = errActive();
    if (e === 'instakill') { gameOver('error'); return; }
    if (e !== 'tiempo') return;
    deadline -= ERR_PENALTY_MS;
    remaining = (deadline - performance.now()) / 1000;
    showTime(remaining);
    if (remaining <= 0) gameOver();
  }

  /* Cambia el estado de la partida; los botones y la música los decide quien la usa (gancho estado). */
  function setState(s) {
    state = s;
    overlay.classList.toggle('paused', s === 'paused');   /* en pausa el tablero no se puede mirar */
    h.estado(s);
  }
  function showStats() {
    v.score.textContent = score;
    v.level.textContent = level;
    h.marcador();
  }
  function addScore(n) {   /* devuelve los puntos realmente sumados (el tope por nivel puede recortarlos) */
    if (!isZen()) {
      var room = Math.max(0, levelCap() - levelGained);
      if (n > room) { n = room; capHit = true; }
      levelGained += n;
    }
    score += n;
    h.puntos(score);
    showStats();
    return n;
  }

  var lastTimeTxt = '', lastLow = null;
  function showTime(sec) {
    var s = Math.max(0, sec);
    var txt = s.toFixed(1) + ' s';
    if (txt !== lastTimeTxt) { timeEl.textContent = txt; lastTimeTxt = txt; }   /* el texto cambia 10 veces por segundo, no 60 */
    fillEl.style.transform = 'scaleX(' + Math.min(1, s / total) + ')';
    var low = s / total < 0.25;
    if (low !== lastLow) { fillEl.classList.toggle('low', low); timeEl.classList.toggle('low', low); lastLow = low; }
  }

  function layoutFixed(cols, rows, gap) {
    board.className = 'board';
    board.dataset.diff = diffKey;   /* el CSS quita las figuras solo en Extremo */
    board.style.backgroundColor = '';   /* el fondo tintado de Zen no debe pasar a otros modos */
    wrap.style.width = '';
    wrap.style.setProperty('--ar', cols / rows);   /* el CSS limita el ancho para que el tablero quepa en la altura de la pantalla */
    board.style.gridTemplateColumns = 'repeat(' + cols + ', 1fr)';
    board.style.gridTemplateRows = 'repeat(' + rows + ', 1fr)';
    board.style.aspectRatio = cols + ' / ' + rows;
    board.style.gap = gap + 'px';
  }
  /* Tablero de tamaño libre: casillas cuadradas de ~96 px como máximo, centrado. */
  function layoutFree(cols, rows, gap) {
    board.className = 'board free';
    board.dataset.diff = diffKey;
    board.style.backgroundColor = '';
    wrap.style.width = 'min(100%, ' + (cols * 96 + (cols - 1) * gap + 26) + 'px, calc(var(--avail) * ' + (cols / rows) + '))';
    board.style.gridTemplateColumns = 'repeat(' + cols + ', 1fr)';
    board.style.gridTemplateRows = '';
    board.style.aspectRatio = 'auto';
    board.style.gap = gap + 'px';
  }

  /* ---------- modo Pares ---------- */
  function buildPairsBoard() {
    board.textContent = '';
    selected = null;
    layoutFixed(cfg.cols, cfg.rows, cfg.gap);
    var n = cfg.cols * cfg.rows;
    var colors = COLORS.slice(0, cfg.colors);
    var copies = n / colors.length;
    var deck = [];
    colors.forEach(function (c) { for (var i = 0; i < copies; i++) deck.push(c); });
    shuffle(deck);
    var frag = document.createDocumentFragment();
    deck.forEach(function (c) { frag.appendChild(makeTile(c)); });
    board.appendChild(frag);
    left = n / 2;
    statusEl.textContent = cfg.label + ' · pares restantes: ' + left;
  }

  function onPairsTile(tile) {
    if (tile.classList.contains('gone')) return;
    if (!onlyMatch) playSound();
    if (tile === selected) { clearSelection(); return; }
    if (!selected) { selected = tile; tile.classList.add('sel'); tile.setAttribute('aria-pressed', 'true'); return; }

    var first = selected;
    clearSelection();
    if (v.propio && extras && first.dataset.color === tile.dataset.color) extras.color(tile.dataset.color);
    if (first.dataset.color === tile.dataset.color) {
      first.classList.add('gone');
      tile.classList.add('gone');
      first.disabled = true; tile.disabled = true;
      left -= 1;
      if (onlyMatch) playSound();
      addScore(Math.max(1, Math.round(PAIR_POINTS * levelPoints() / PTS_PAIR_BASE)));   /* puntos por pareja según el tiempo mínimo */
      statusEl.textContent = left > 0 ? cfg.label + ' · pares restantes: ' + left : '';
      if (left === 0) levelClear();
    } else {
      if (navigator.vibrate) { try { navigator.vibrate(30); } catch (e) {} }
      [first, tile].forEach(function (t) {
        t.classList.remove('wrong');
        void t.offsetWidth;
        t.classList.add('wrong');
      });
      applyMistake();
    }
  }

  /* ---------- modo Dos colores ---------- */
  var twoColors = [], twoTaps = 0, twoSoundTaps = [], twoNeeded = 0;

  function twoCounts() {
    var a = 0, n = board.children.length;
    for (var i = 0; i < n; i++) if (board.children[i].dataset.color === twoColors[0].n) a++;
    return [a, n - a];
  }
  function twoStatus() {
    var c = twoCounts();
    statusEl.textContent = cfg.label + ' · toques mínimos: ' + Math.min(c[0], c[1]);
  }

  function buildTwoBoard() {
    board.textContent = '';
    selected = null;
    var sizes = TWO_SIZES[diffKey];
    var pool = sizes.slice(0, Math.min(sizes.length, level + 1));
    var dim = pool[Math.floor(Math.random() * pool.length)];
    var cols = dim[0], rows = dim[1], n = cols * rows;
    layoutFree(cols, rows, cfg.gap);
    twoColors = shuffle(COLORS.slice()).slice(0, 2);
    var picks, ones;
    do {
      picks = []; ones = 0;
      for (var i = 0; i < n; i++) { var v = Math.random() < 0.5 ? 1 : 0; ones += v; picks.push(v); }
    } while (ones === 0 || ones === n);   /* nunca empieza ya resuelto */
    var frag = document.createDocumentFragment();
    picks.forEach(function (v) { frag.appendChild(makeTile(twoColors[v])); });
    board.appendChild(frag);
    planTwoSounds();
    twoStatus();
  }

  /* El sonido de toque no suena en todos los toques: solo en cada tercer cuadrado.
     Si al final sobran 2 por presionar, suena en el primero de ellos; si sobra 1, suena en ese.
     Ej.: 2 toques → suena el 1.º · 3 → el 3.º · 4 → 3.º y 4.º · 5 → 3.º y 4.º · 7 → 3.º, 6.º y 7.º */
  function planTwoSounds() {
    var c = twoCounts();
    twoNeeded = Math.min(c[0], c[1]);
    twoTaps = 0;
    twoSoundTaps = [];
    var groups = Math.floor(twoNeeded / 3), rest = twoNeeded % 3;
    for (var k = 1; k <= groups; k++) twoSoundTaps.push(k * 3);
    if (rest > 0) twoSoundTaps.push(groups * 3 + 1);
  }
  function twoSoundDue(n) {
    if (n <= twoNeeded) return twoSoundTaps.indexOf(n) >= 0;
    return (n - twoNeeded) % 3 === 0;   /* toques extra por errores: se sigue cada tres */
  }

  function onTwoTile(tile) {
    twoTaps += 1;
    if (twoSound && twoSoundDue(twoTaps)) playSound();   /* twoSound: casilla «Sonido de toque» del menú */
    /* Error = tocar otra vez un bloque que ya habías tocado en este nivel (el bloque sí cambia de color). */
    var repeated = tile.dataset.tapped === '1';
    tile.dataset.tapped = '1';
    paintTile(tile, tile.dataset.color === twoColors[0].n ? twoColors[1] : twoColors[0]);
    if (repeated) {
      applyMistake();
      if (state !== 'playing') return;   /* «Un error» o se acabó el tiempo por la penalización */
    }
    var c = twoCounts();
    if (c[0] === 0 || c[1] === 0) {
      addScore(levelPoints());
      levelClear();
    } else {
      twoStatus();
    }
  }

  /* ---------- modo Reacción ---------- */
  /* Todos los cuadrados son verdes; en un momento al azar N de ellos cambian a rojo y hay que tocarlos todos
     lo más rápido posible. La cuenta regresiva NO corre mientras se espera: empieza justo cuando aparece el primer rojo.
     Tocar un verde (o adelantarse antes del cambio) resta tiempo. */
  var reactShown = false, reactWait = 0, reactLast = 0, reactDebt = 0, reactLeft = 0, reactRevealRem = 0, reactPenalty = 0, levelNote = '';

  function buildReactBoard() {
    board.textContent = '';
    selected = null;
    layoutFixed(cfg.cols, cfg.rows, cfg.gap);
    var frag = document.createDocumentFragment();
    for (var i = 0; i < cfg.cols * cfg.rows; i++) frag.appendChild(makeTile(GREEN));
    board.appendChild(frag);
    /* El primer rojo aparece entre 0,8 y 2,2 s después de empezar. Esa espera no gasta tiempo del nivel. */
    reactShown = false;
    reactWait = instantOn() ? 0 : 0.8 + Math.random() * 1.4;   /* modo instantáneo: sin espera */
    reactLast = performance.now();
    reactDebt = 0;
    reactLeft = REACT_COUNT[diffKey];
    reactPenalty = 0;
    statusEl.textContent = 'Espera… toca el rojo en cuanto aparezca';
  }

  function revealReds(rem) {
    reactShown = true;
    reactRevealRem = rem;
    reactPenalty = 0;
    var tiles = shuffle(Array.prototype.slice.call(board.children));
    for (var i = 0; i < reactLeft; i++) paintTile(tiles[i], RED);
    statusEl.textContent = reactLeft === 1 ? '¡Ahora!' : '¡Ahora! Rojos restantes: ' + reactLeft;
  }

  /* Se ejecuta en cada fotograma ANTES de calcular el tiempo restante. Mientras se espera, mantiene el reloj
     detenido (la fecha límite se va corriendo); la pausa detiene también la espera porque no hay fotogramas. */
  function tickReact() {
    if (reactShown) return;
    var now = performance.now();
    reactWait -= Math.min(now - reactLast, 50) / 1000;   /* tope: si hubo una pausa larga no se descuenta de golpe */
    reactLast = now;
    deadline = now + total * 1000 - reactDebt;           /* reactDebt: castigos por adelantarse */
    if (reactWait <= 0) revealReds((deadline - now) / 1000);
  }

  function reactPenaltyHit(tile) {
    errores += 1;
    if (errActive() === 'instakill') { gameOver('error'); return; }   /* «Un error»: sin castigo de tiempo, se acaba */
    deadline -= REACT_PENALTY_MS;
    if (reactShown) reactPenalty += REACT_PENALTY_MS; else reactDebt += REACT_PENALTY_MS;   /* adelantarse: se descuenta ya, aunque el reloj no corra */
    remaining = (deadline - performance.now()) / 1000;
    showTime(remaining);
    if (navigator.vibrate) { try { navigator.vibrate(40); } catch (e) {} }
    tile.classList.remove('wrong');
    void tile.offsetWidth;
    tile.classList.add('wrong');
    if (remaining <= 0) gameOver();
  }

  function onReactTile(tile) {
    if (tile.classList.contains('gone')) return;
    if (!reactShown || tile.dataset.color !== RED.n) { reactPenaltyHit(tile); return; }
    if (!(reactOptsOn() && reactNoClick)) playSound();   /* «Quitar sonido de toque» */
    tile.classList.add('gone');
    tile.disabled = true;
    reactLeft -= 1;
    addScore(REACT_TAP_POINTS);
    if (reactLeft > 0) { statusEl.textContent = 'Rojos restantes: ' + reactLeft; return; }
    var fresh = (deadline - performance.now()) / 1000;
    remaining = Math.max(0, fresh);
    var ms = Math.max(0, Math.round((reactRevealRem - fresh) * 1000 - reactPenalty));
    var bonus = Math.max(0, Math.round(REACT_MAX_BONUS * (REACT_BONUS_WINDOW_MS - ms) / REACT_BONUS_WINDOW_MS));
    levelNote = 'Reacción: ' + ms + ' ms' + (bonus ? ' (+' + bonus + ' por rapidez).' : '.');
    addScore(levelPoints() + bonus);
    levelClear();
  }

  /* ---------- modo Zen ---------- */
  /* Dos colores al azar en tablero de ajedrez; cada toque cambia ese cuadrado al otro color y suena el sonido de toque
     elegido (en TODOS los toques). No hay tiempo, puntos, niveles, récord ni fin de partida: se sale con «Menú». */
  /* Opción «Cambio lento» (ZEN_SLOW_KEY): al tocar, el cuadrado se desvanece (ZEN_FADE_MS), cambia y reaparece, y el fondo
     del tablero se tiñe despacio del color del último toque. Con «reducir movimiento» del sistema se comporta como el normal. */
  var zenColors = [];
  function zenIsSlow() { return zenSlow && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function buildZenBoard() {
    board.textContent = '';
    selected = null;
    layoutFixed(cfg.cols, cfg.rows, cfg.gap);
    board.classList.toggle('zen-slow', zenIsSlow());
    zenColors = shuffle(COLORS.slice()).slice(0, 2);
    var frag = document.createDocumentFragment();
    for (var r = 0; r < cfg.rows; r++) for (var c = 0; c < cfg.cols; c++) frag.appendChild(makeTile(zenColors[(r + c) % 2]));
    board.appendChild(frag);
    statusEl.textContent = 'Zen · sin tiempo ni puntos. Toca y disfruta.';
  }
  function onZenTile(tile) {
    playSound();
    /* tile._zen = hacia qué color va el cuadrado (0 o 1); así varios toques seguidos durante el desvanecido siguen alternando bien */
    var cur = tile._zen === undefined ? (tile.dataset.color === zenColors[0].n ? 0 : 1) : tile._zen;
    var next = 1 - cur;
    tile._zen = next;
    if (!zenIsSlow()) {
      paintTile(tile, zenColors[next]);
      tile.classList.remove('zen-pop');
      void tile.offsetWidth;
      tile.classList.add('zen-pop');
      return;
    }
    board.style.backgroundColor = tileHex(zenColors[next]) + '40';   /* ~25 % de opacidad: tinte suave */
    tile.classList.add('zen-fade');
    clearTimeout(tile._zenT);
    tile._zenT = setTimeout(function () {
      paintTile(tile, zenColors[next]);
      tile.classList.remove('zen-fade');
    }, ZEN_FADE_MS);
  }

  /* ---------- modo Memoria ---------- */
  /* Parejas boca abajo: primero se ven PEEK segundos (el reloj no corre) y luego se tapan. */
  var MEM_SIZES = { facil: { cols: 4, rows: 3, peek: 3 }, normal: { cols: 4, rows: 4, peek: 4 }, extremo: { cols: 6, rows: 4, peek: 6 } };
  var memPeek = 0, memLast = 0, memShown = [], memTimer = 0;
  function cover(t, yes) { t.classList.toggle('tapado', yes); }
  function buildMemoryBoard() {
    var z = MEM_SIZES[diffKey], n = z.cols * z.rows, deck = [];
    board.textContent = '';
    selected = null; memShown = []; clearTimeout(memTimer);
    layoutFixed(z.cols, z.rows, cfg.gap);
    var colors = shuffle(COLORS.slice(0));
    for (var i = 0; i < n / 2; i++) deck.push(colors[i % colors.length], colors[i % colors.length]);
    shuffle(deck).forEach(function (c) { board.appendChild(makeTile(c)); });
    left = n / 2;
    memPeek = z.peek; memLast = performance.now();
    statusEl.textContent = 'Memoriza los colores…';
  }
  function tickMemory() {
    if (memPeek <= 0) return;
    var now = performance.now();
    memPeek -= Math.min(now - memLast, 50) / 1000;
    memLast = now;
    deadline = now + total * 1000;   /* mientras se memoriza, el reloj no corre */
    if (memPeek <= 0) {
      Array.prototype.forEach.call(board.querySelectorAll('.tile'), function (t) { cover(t, true); });
      statusEl.textContent = 'Parejas restantes: ' + left;
    }
  }
  function hideShown() { clearTimeout(memTimer); memShown.splice(0).forEach(function (t) { cover(t, true); }); }
  function onMemoryTile(tile) {
    if (memPeek > 0 || tile.classList.contains('gone') || tile === selected) return;
    if (memShown.length) hideShown();
    cover(tile, false);
    if (!onlyMatch) playSound();
    if (!selected) { selected = tile; return; }
    var first = selected;
    selected = null;
    if (first.dataset.color === tile.dataset.color) {
      [first, tile].forEach(function (t) { t.classList.add('gone'); t.disabled = true; });
      left -= 1;
      if (onlyMatch) playSound();
      addScore(Math.max(1, Math.round(PAIR_POINTS * levelPoints() / PTS_PAIR_BASE)));
      statusEl.textContent = left > 0 ? 'Parejas restantes: ' + left : '';
      if (left === 0) levelClear();
    } else {
      memShown = [first, tile];
      memTimer = setTimeout(hideShown, 700);
      applyMistake();
    }
  }

  /* ---------- modo Orden ---------- */
  /* Arriba del tablero, una secuencia de colores: hay que tocarlos en ese orden. */
  var ORDER_LEN = { facil: 4, normal: 6, extremo: 8 };
  var orderSeq = [], orderPos = 0;
  function buildOrderBoard() {
    board.textContent = '';
    selected = null; orderPos = 0;
    layoutFixed(cfg.cols, cfg.rows + 1, cfg.gap);   /* una fila extra para la secuencia */
    var row = el('div', 'seqrow'), tiles = [], colors = COLORS.slice(0, cfg.colors);
    board.appendChild(row);
    for (var i = 0; i < cfg.cols * cfg.rows; i++) tiles.push(colors[Math.floor(Math.random() * colors.length)]);
    orderSeq = shuffle(tiles.slice(0)).slice(0, ORDER_LEN[diffKey]);   /* salen del tablero: siempre alcanzan */
    orderSeq.forEach(function (c) { var chip = el('i', 'seqc'); chip.style.background = tileHex(c); row.appendChild(chip); });
    tiles.forEach(function (c) { board.appendChild(makeTile(c)); });
    row.firstChild.classList.add('next');
    statusEl.textContent = 'Toca los colores en orden';
  }
  function onOrderTile(tile) {
    if (tile.classList.contains('gone')) return;
    if (tile.dataset.color !== orderSeq[orderPos].n) {
      tile.classList.remove('wrong'); void tile.offsetWidth; tile.classList.add('wrong');
      applyMistake();
      return;
    }
    playSound();
    tile.classList.add('gone'); tile.disabled = true;
    var chips = board.querySelectorAll('.seqc');
    chips[orderPos].classList.remove('next'); chips[orderPos].classList.add('done');
    orderPos += 1;
    addScore(Math.max(1, Math.round(PAIR_POINTS * levelPoints() / PTS_PAIR_BASE)));
    if (orderPos === orderSeq.length) { levelClear(); return; }
    chips[orderPos].classList.add('next');
  }

  /* ---------- modo Intruso ---------- */
  var ODD_ROUNDS = 3, oddLeft = 0, oddTile = null;
  function newOdd() {
    var color = COLORS[Math.floor(Math.random() * COLORS.length)];
    var duro = board.dataset.diff === 'extremo';
    /* cada nivel el tono se parece más; en Extremo, muchísimo más */
    var diff = duro ? Math.max(0.045, 0.1 - level * 0.002) : Math.max(0.09, 0.28 - level * 0.006);
    board.textContent = '';
    for (var i = 0; i < cfg.cols * cfg.rows; i++) board.appendChild(makeTile(color));
    oddTile = board.children[Math.floor(Math.random() * board.children.length)];
    oddTile.style.filter = 'brightness(' + (duro || Math.random() < 0.5 ? 1 - diff : 1 + diff) + ')';
    statusEl.textContent = 'Encuentra el distinto · faltan ' + oddLeft;
  }
  function buildOddBoard() {
    selected = null; oddLeft = ODD_ROUNDS;
    layoutFixed(cfg.cols, cfg.rows, cfg.gap);
    newOdd();
  }
  function onOddTile(tile) {
    if (tile !== oddTile) {
      tile.classList.remove('wrong'); void tile.offsetWidth; tile.classList.add('wrong');
      applyMistake();
      return;
    }
    playSound();
    oddLeft -= 1;
    addScore(Math.max(1, Math.round(2 * PAIR_POINTS * levelPoints() / PTS_PAIR_BASE)));
    if (oddLeft === 0) levelClear(); else newOdd();
  }

  /* ---------- modo Cadena ---------- */
  var chain = [];
  function buildChainBoard() {
    board.textContent = ''; chain = [];
    var cols = cfg.cols, rows = cfg.rows, n = cols * rows, hex = new Array(n), pool = COLORS.slice(0, Math.min(cfg.colors, 6));
    layoutFixed(cols, rows, cfg.gap);
    function vecinos(i) {
      var v = [];
      if (i % cols > 0) v.push(i - 1);
      if (i % cols < cols - 1) v.push(i + 1);
      if (i >= cols) v.push(i - cols);
      if (i + cols < n) v.push(i + cols);
      return v;
    }
    for (var i = 0; i < n; i++) {
      if (hex[i]) continue;
      var usados = vecinos(i).map(function (k) { return hex[k]; });
      var libres = pool.filter(function (c) { return usados.indexOf(c) < 0; });
      var color = (libres.length ? libres : pool)[Math.floor(Math.random() * (libres.length || pool.length))];
      var grupo = [i], meta = 2 + Math.floor(Math.random() * 3);
      hex[i] = color;
      while (grupo.length < meta) {
        var cand = [];
        grupo.forEach(function (k) { vecinos(k).forEach(function (x) { if (!hex[x]) cand.push(x); }); });
        if (!cand.length) break;
        var sig = cand[Math.floor(Math.random() * cand.length)];
        hex[sig] = color; grupo.push(sig);
      }
      if (grupo.length === 1) { var junto = vecinos(i).filter(function (k) { return k !== i && hex[k]; }); if (junto.length) hex[i] = hex[junto[0]]; }
    }
    hex.forEach(function (c) { board.appendChild(makeTile(c)); });
    left = n;
    statusEl.textContent = 'Une los vecinos del mismo color';
  }
  function chainTiles() { return board.querySelectorAll('.tile'); }
  function adjacent(a, b) { var c = cfg.cols; return Math.abs(a - b) === c || (Math.abs(a - b) === 1 && Math.floor(a / c) === Math.floor(b / c)); }
  function fits(i) {
    var t = chainTiles(), x = t[i];
    return !x.classList.contains('gone') && chain.indexOf(i) < 0 && (!chain.length || (x.dataset.color === t[chain[0]].dataset.color && chain.some(function (k) { return adjacent(k, i); })));
  }
  function regionSize(i) {
    var t = chainTiles(), color = t[i].dataset.color, seen = [i];
    for (var q = 0; q < seen.length; q++) for (var x = 0; x < t.length; x++)
      if (seen.indexOf(x) < 0 && adjacent(seen[q], x) && !t[x].classList.contains('gone') && t[x].dataset.color === color) seen.push(x);
    return seen.length;
  }
  function dropChain() { var t = chainTiles(); chain.splice(0).forEach(function (k) { if (t[k]) t[k].classList.remove('sel'); }); }
  function addToChain(i) {
    var t = chainTiles();
    chain.push(i); t[i].classList.add('sel'); playSound();
    if (chain.length < regionSize(chain[0])) return;
    var n = chain.length;
    chain.splice(0).forEach(function (k) { t[k].classList.remove('sel'); t[k].classList.add('gone'); t[k].disabled = true; });
    left -= n;
    addScore(Math.max(1, Math.round(n / 2 * PAIR_POINTS * levelPoints() / PTS_PAIR_BASE)));
    if (left <= 0) levelClear();
  }
  function onChainTile(tile) {
    if (tile.classList.contains('gone')) return;
    var i = Array.prototype.indexOf.call(chainTiles(), tile);
    if (chain.indexOf(i) >= 0) return;
    if (fits(i)) { addToChain(i); return; }
    dropChain();
    tile.classList.remove('wrong'); void tile.offsetWidth; tile.classList.add('wrong');
    applyMistake();
  }
  board.addEventListener('pointermove', function (e) {   /* arrastrar el dedo: suma vecinos, sin castigar lo demás */
    if (modeKey !== 'cadena' || state !== 'playing' || !(e.buttons & 1) || !chain.length) return;
    var x = document.elementFromPoint(e.clientX, e.clientY), t = x && x.closest ? x.closest('.tile') : null;
    if (!t || t.parentNode !== board) return;
    var i = Array.prototype.indexOf.call(chainTiles(), t);
    if (fits(i)) addToChain(i);
  });

  /* ---------- modo Ritmo ---------- */
  var BEATS = { facil: 8, normal: 10, extremo: 12 }, BEAT_S = { facil: 0.9, normal: 0.75, extremo: 0.55 };
  var beatLeft = 0, beatLast = 0, beatEvery = 1, hitsLeft = 0, lit = null;
  function buildRhythmBoard() {
    board.textContent = ''; lit = null;
    layoutFixed(cfg.cols, cfg.rows, cfg.gap);
    var colors = COLORS.slice(0, cfg.colors);
    for (var i = 0; i < cfg.cols * cfg.rows; i++) { var t = makeTile(colors[i % colors.length]); t.classList.add('dim'); board.appendChild(t); }
    hitsLeft = BEATS[diffKey];
    beatEvery = Math.min(BEAT_S[diffKey], total * 0.75 / hitsLeft);   /* siempre caben todos los golpes en el tiempo */
    beatLeft = beatEvery; beatLast = performance.now();
    statusEl.textContent = 'Golpes restantes: ' + hitsLeft;
  }
  function unlight() { if (lit) { lit.classList.add('dim'); lit.classList.remove('beat'); lit = null; } }
  function tickRhythm() {
    var now = performance.now();
    beatLeft -= Math.min(now - beatLast, 50) / 1000; beatLast = now;
    if (beatLeft > 0) return;
    beatLeft += beatEvery;
    var missed = lit, t = board.querySelectorAll('.tile');
    unlight();
    if (missed) applyMistake();
    if (state !== 'playing') return;
    do { lit = t[Math.floor(Math.random() * t.length)]; } while (lit === missed && t.length > 1);
    lit.classList.remove('dim'); lit.classList.add('beat');
  }
  function onRhythmTile(tile) {
    if (tile !== lit) {
      tile.classList.remove('wrong'); void tile.offsetWidth; tile.classList.add('wrong');
      applyMistake();
      return;
    }
    playSound(); unlight();
    hitsLeft -= 1;
    addScore(Math.max(1, Math.round(PAIR_POINTS / 2 * levelPoints() / PTS_PAIR_BASE)));
    statusEl.textContent = 'Golpes restantes: ' + hitsLeft;
    if (hitsLeft <= 0) levelClear();
  }

  /* ---------- modo Confusión ---------- */
  var WORDS = { facil: 4, normal: 6, extremo: 8 }, wordsLeft = 0, wordTarget = '', wordEl = null;
  function wordPool() { return COLORS.slice(0, cfg.colors).filter(function (c) { return !(c.n === 'verde' && beigeOn()); }); }
  function newWord() {
    var pool = shuffle(wordPool().slice(0)), palabra = pool[0], tinta = pool[1];
    var leer = diffKey === 'extremo' && Math.random() < 0.5;
    wordTarget = (leer ? palabra : tinta).n;
    wordEl.textContent = palabra.n.toUpperCase();
    wordEl.style.color = tileHex(tinta);
    wordEl.dataset.t = wordTarget;
    var all = wordPool(), deck = [], tiles = board.querySelectorAll('.tile');
    for (var i = 0; i < tiles.length; i++) deck.push(all[i % all.length]);
    shuffle(deck);
    deck.forEach(function (c, k) { paintTile(tiles[k], c); });
    statusEl.textContent = (diffKey === 'extremo' ? (leer ? 'Toca lo que DICE' : 'Toca el color de las LETRAS') : 'Toca el color de las letras') + ' · faltan ' + wordsLeft;
  }
  function buildWordBoard() {
    board.textContent = '';
    layoutFixed(cfg.cols, cfg.rows + 1, cfg.gap);
    var row = el('div', 'wordrow');
    wordEl = el('b', 'word'); row.appendChild(wordEl); board.appendChild(row);
    var all = wordPool();
    for (var i = 0; i < cfg.cols * cfg.rows; i++) board.appendChild(makeTile(all[i % all.length]));
    wordsLeft = WORDS[diffKey];
    newWord();
  }
  function onWordTile(tile) {
    if (tile.dataset.color !== wordTarget) {
      tile.classList.remove('wrong'); void tile.offsetWidth; tile.classList.add('wrong');
      applyMistake();
      return;
    }
    playSound();
    wordsLeft -= 1;
    addScore(Math.max(1, Math.round(PAIR_POINTS * levelPoints() / PTS_PAIR_BASE)));
    if (wordsLeft <= 0) { levelClear(); return; }
    newWord();
  }

  /* ---------- reglas por modo ---------- */
  /* Para añadir un modo: define build() (arma el tablero del nivel actual) y tap(tile) (reacciona al toque;
     al completar el nivel llama a levelClear()). El tiempo, la pausa, los récords y "¡Tiempo límite!" son comunes. */
  var MODE_RULES = {
    clasico: {
      build: buildPairsBoard, tap: onPairsTile
    },
    doscolores: {
      build: buildTwoBoard, tap: onTwoTile
    },
    reaccion: {
      build: buildReactBoard, tap: onReactTile, tick: tickReact
    },
    memoria: {
      build: buildMemoryBoard, tap: onMemoryTile, tick: tickMemory
    },
    orden: {
      build: buildOrderBoard, tap: onOrderTile
    },
    intruso: {
      build: buildOddBoard, tap: onOddTile
    },
    cadena: {
      build: buildChainBoard, tap: onChainTile
    },
    ritmo: {
      build: buildRhythmBoard, tap: onRhythmTile, tick: tickRhythm
    },
    confusion: {
      build: buildWordBoard, tap: onWordTile
    },
    zen: {
      build: buildZenBoard, tap: onZenTile
    }
  };
  function rules() { return MODE_RULES[modeKey] || MODE_RULES.clasico; }
  function buildBoard() { rules().build(); }

  function clearSelection() {
    if (selected) { selected.classList.remove('sel'); selected.setAttribute('aria-pressed', 'false'); selected = null; }
  }

  /* ---------- flujo del juego ---------- */
  function startClock() {
    swapLast = performance.now();
    deadline = performance.now() + remaining * 1000;
    setState('playing');
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(frame);
  }

  function beginLevel() {
    levelNote = '';
    levelGained = 0; capHit = false;   /* el tope de puntos es por nivel */
    erroresAntes = errores; swapLeft = SWAP_S[diffKey]; swapLast = performance.now();
    if (!isZen()) h.nivel(level);
    if (v.propio) logrosAlEmpezar(level, errores);
    if (isZen()) {   /* Zen: sin reloj ni niveles; el tablero queda listo para tocar */
      cancelAnimationFrame(raf);
      buildBoard();
      setState('playing');
      return;
    }
    total = levelTime(level);
    remaining = total;
    buildBoard();
    showStats();
    showTime(total);
    /* Primer nivel en el que el tiempo toca el mínimo elegido: aviso de 2 s con todo detenido. */
    var atFloor = level > 1 && total <= minTime && levelTime(level - 1) > minTime;
    if (atFloor) announceLimit(); else runLevel();
  }

  function runLevel() {
    startClock();
    if (document.hidden && !v.sinPausa) pauseGame();
  }

  var countTimer = 0, LIMIT_COUNT_S = 3;   /* segundos de la cuenta regresiva del aviso en modo instantáneo */
  function announceLimit() {
    setState('timeup');
    stopCurrent();
    v.ovTitle.textContent = '¡Tiempo límite!';
    v.ovText.textContent = 'Desde ahora cada nivel dura ' + total + ' s.';
    overlay.classList.add('timeup');
    contBtn.hidden = true;
    overlay.hidden = false;
    clearTimeout(timeupTimer);
    clearInterval(countTimer);
    /* Modo instantáneo: el juego se detiene con una cuenta regresiva hasta que el aviso desaparece. */
    var count = instantOn(), n = LIMIT_COUNT_S, countEl = v.ovCount;
    countEl.hidden = !count;
    if (count) {
      countEl.textContent = n;
      countTimer = setInterval(function () { n -= 1; if (n > 0) countEl.textContent = n; }, 1000);
    }
    timeupTimer = setTimeout(function () {
      clearInterval(countTimer);
      countEl.hidden = true;
      if (state !== 'timeup') return;
      overlay.classList.remove('timeup');
      overlay.hidden = true;
      runLevel();
    }, count ? LIMIT_COUNT_S * 1000 : TIMEUP_MS);
  }

  function frame() {
    if (state !== 'playing') return;
    var r = rules();
    if (r.tick) r.tick();
    if (state !== 'playing') return;   /* Ritmo puede terminar la partida desde su tick */
    tickSwap();
    remaining = (deadline - performance.now()) / 1000;
    showTime(remaining);
    if (v.canal === 0 && extras) extras.fantasmaReloj(total - remaining);
    if (remaining <= 0) { gameOver(); return; }
    raf = requestAnimationFrame(frame);
  }

  function pauseGame() {
    if (state !== 'playing' || isZen()) return;   /* Zen no tiene tiempo: no se pausa */
    remaining = Math.max(0, (deadline - performance.now()) / 1000);
    cancelAnimationFrame(raf);
    setState('paused');
    stopCurrent();
    clearSelection();
    showTime(remaining);
    v.ovTitle.textContent = 'Pausa';
    v.ovText.textContent = 'El tiempo está detenido.';
    overlay.hidden = false;
    contBtn.hidden = false;
    contBtn.textContent = 'Continuar';
  }

  function resumeGame() {
    if (state !== 'paused') return;
    overlay.hidden = true;
    contBtn.hidden = true;
    startClock();
  }

  function levelClear() {
    setState('between');
    cancelAnimationFrame(raf);
    var bonus = addScore(Math.floor(remaining) * SECOND_BONUS);   /* puede quedar recortado por el tope del nivel */
    if (v.propio) logrosAlCompletar(total - remaining, remaining, errores - erroresAntes);
    if (v.propio && extras) { extras.nivel(modeKey, level, total - remaining); if (v.canal === 0) extras.fantasmaNivel(modeKey, diffKey, total - remaining); }
    var reward = h.completo(level);   /* insignias y recompensas (en Multijugador no hay) */
    var levelSound = '';
    if (total <= minTime && eff('floor')) levelSound = eff('floor');
    else if (remaining / total >= 0.5) levelSound = eff('half');
    if (!(reactOptsOn() && reactNoLevel)) playSound(levelSound);   /* «Quitar sonido de nivel completo» (Reacción + instantáneo) */
    statusEl.textContent = 'Nivel ' + level + ' completo. +' + bonus + ' por el tiempo que sobró.' +
      (reward.coins ? ' +' + reward.coins + ' monedas.' : '') + (reward.gems ? ' +' + reward.gems + (reward.gems === 1 ? ' diamante.' : ' diamantes.') : '') + (levelNote ? ' ' + levelNote : '') + (capHit ? ' Máximo de puntos por nivel: ' + levelCap() + '.' : '');
    levelNote = '';
    clearTimeout(levelTimer);
    levelTimer = setTimeout(function () {
      if (state !== 'between') return;
      level += 1;
      beginLevel();
    }, instantOn() ? 0 : LEVEL_PAUSE_MS);   /* modo instantáneo: el siguiente nivel empieza ya */
  }

  function gameOver(why) {   /* why === 'error': terminó por un error en modo «Un error» */
    setState('over');
    cancelAnimationFrame(raf);
    clearTimeout(levelTimer);
    if (why !== 'error') showTime(0);
    h.perder(why);
  }
  function onTile(tile) {
    if (state !== 'playing') return;
    rules().tap(tile);
  }

  /* ---------- control de la partida desde fuera ---------- */
  function pararTodo() {
    cancelAnimationFrame(raf);
    clearTimeout(levelTimer);
    clearTimeout(timeupTimer);
    clearInterval(countTimer);
  }
  function empezar() {
    pararTodo();
    score = 0; level = 1; errores = 0;
    if (v.propio && extras) { extras.partida(modeKey); if (v.canal === 0) extras.fantasmaInicio(modeKey, diffKey); }
    overlay.classList.remove('timeup');
    overlay.hidden = true;
    v.ovCount.hidden = true;
    beginLevel();
  }
  /* Vuelve al nivel 1 sin jugar (tablero de muestra del menú). */
  function reiniciar() {
    pararTodo();
    v.ovCount.hidden = true;
    overlay.classList.remove('timeup');
    stopCurrent();
    setState('idle');
    score = 0; level = 1; total = cfg.base;
    buildBoard();
    statusEl.textContent = '';
    showStats();
    showTime(cfg.base);
  }
  function avanzar() { level += 1; beginLevel(); }
  function frenarAvance() { clearTimeout(levelTimer); }
  /* Pausa en cualquier momento, también entre niveles o en el aviso de tiempo límite (la usa Multijugador:
     mientras un jugador está jugando, el otro puede estar en cualquiera de esos momentos). */
  var held = '';
  function congelar() {
    if (held) return;
    if (state === 'playing') { pauseGame(); held = 'playing'; return; }
    if (state !== 'between' && state !== 'timeup') return;
    held = state;
    pararTodo();
  }
  function seguir() {
    var was = held; held = '';
    if (was === 'playing') resumeGame();
    else if (was === 'between') avanzar();
    else if (was === 'timeup') announceLimit();
  }
  function detener() { held = ''; pararTodo(); stopCurrent(); clearSelection(); v.ovCount.hidden = true; overlay.classList.remove('timeup'); setState('over'); }

  return {
    empezar: empezar, reiniciar: reiniciar, detener: detener, congelar: congelar, seguir: seguir,
    pausar: pauseGame, reanudar: resumeGame, avanzar: avanzar, frenarAvance: frenarAvance, tocar: onTile,
    estado: function () { return state; },
    vencer: function (why) { if (state === 'playing' || state === 'between' || state === 'timeup') { pararTodo(); gameOver(why); } },
    nivel: function () { return level; },
    puntos: function () { return score; },
    segundos: function () { return state === 'playing' ? (deadline - performance.now()) / 1000 : remaining; }
  };
  }

  /* ---------- la partida de un jugador ---------- */
  function uiEstado(s) {   /* barra superior: botones visibles según el estado */
    musicSync(s);   /* música de fondo del pack equipado */
    var inGame = s === 'playing' || s === 'paused' || s === 'between';
    pauseBtn.hidden = !inGame || isZen();   /* en Zen no hay tiempo que pausar */
    pauseBtn.disabled = s === 'between';
    pauseBtn.textContent = s === 'paused' ? 'Reanudar' : 'Pausa';
    backBtn.hidden = !inGame;
    $('badges-open').hidden = s !== 'idle';   /* el botón de Perfil solo se ve en el menú */
    $('title').hidden = s !== 'idle';
  }
  function alPerder(why) {
    var score = solo.puntos(), level = solo.nivel();
    var record = score > bestAtStart && score > 0;
    $('ov-title').textContent = record ? '¡Nuevo récord!' : (why === 'error' ? 'Te equivocaste' : 'Se acabó el tiempo');
    regNoteLevel(level); regNoteScore(score);
    var newTitle = level > XT_LEVEL && !reg.xt.pendejo;   /* título «PENDEJO!»: perder después de pasar el nivel XT_LEVEL */
    if (newTitle) reg.xt.pendejo = true;
    saveRegistro(); syncNube();   /* sube el progreso a la nube (si hay cuenta) */
    $('ov-text').textContent = 'Nivel ' + level + ' en ' + cfg.label + ', con ' + score + ' puntos. Nivel máximo al que has llegado: ' + Math.max(reg.niv, level) + '.' +
      (newTitle ? ' ¡Desbloqueaste el título «PENDEJO!»! Equípalo en Tienda → Marcos y títulos.' : '');
    overlay.hidden = false;
    contBtn.hidden = false;
    lockOver();   /* no se puede saltar el panel durante OVER_LOCK_S segundos */
    statusEl.textContent = '';
    playSound(record ? eff('record') : eff('fail'));
    setTimeout(awardBadges, 700);   /* entrega de insignias nuevas (si las hay) */
  }
  var solo = crearPartida(
    { canal: 0, propio: true, board: board, wrap: wrap, overlay: overlay, fill: fillEl, time: timeEl, status: statusEl, cont: contBtn,
      ovTitle: $('ov-title'), ovText: $('ov-text'), ovCount: $('ov-count'), score: $('score'), level: $('level') },
    { estado: uiEstado,
      marcador: showBest,
      puntos: function (n) { regNoteScore(n); if (n > best) { best = n; store(bestKey(), best); } if (n >= best) noteRecordLevel(n, solo.nivel()); },
      nivel: function (l) {
        regNoteLevel(l);   /* nivel máximo alcanzado (registro cifrado) */
        var clave = levelRecordKey(modeKey, diffKey);
        if (l > (Number(load(clave)) || 0)) { store(clave, l); showBest(); }
        if (solo.puntos() > 0 && solo.puntos() >= best) noteRecordLevel(solo.puntos(), l);
      },
      completo: function (l) { addLevelCount(); return grantRewards(l); },
      perder: alPerder });
  var multi = null;   /* modo Multijugador (multijugador.js) */
  function enPartida() { return solo.estado() !== 'idle' || (multi && multi.activo()); }

  function cargarSonidos() { ['tap', 'record', 'fail', 'half', 'floor'].forEach(function (k) { loadSound(eff(k)); }); }
  function startGame() {
    resumeCtx();
    bestAtStart = best;
    clearInterval(lockTimer); overLocked = false; contBtn.disabled = false;
    setup.hidden = true;
    cargarSonidos();
    solo.empezar();
  }

  /* Panel de fin de partida: el botón «Continuar» (y el botón Atrás) quedan bloqueados OVER_LOCK_S segundos con cuenta atrás. */
  var OVER_LOCK_S = 2, overLocked = false, lockTimer = 0;
  function unlockOver() {
    clearInterval(lockTimer);
    overLocked = false;
    contBtn.disabled = false;
    if (solo.estado() === 'over') { contBtn.textContent = 'Continuar'; contBtn.focus(); }
  }
  function lockOver() {
    var n = OVER_LOCK_S;
    clearInterval(lockTimer);
    overLocked = true;
    contBtn.disabled = true;
    contBtn.textContent = 'Continuar (' + n + ')';
    lockTimer = setInterval(function () {
      n -= 1;
      if (n > 0) contBtn.textContent = 'Continuar (' + n + ')'; else unlockOver();
    }, 1000);
  }
  function showMenu() {
    clearInterval(lockTimer); overLocked = false; contBtn.disabled = false;
    paintMiniAvatar();   /* por si cambió la foto, el marco o el progreso (desbloqueos) */
    xtSkins(false);
    loadBest();
    solo.reiniciar();
    updateHint();
    var m = modeById(modeKey) || MODES[0];
    $('ov-title').textContent = m.title || m.label;
    $('ov-text').textContent = m.desc;
    var dt = (MODE_TEXT[modeKey] || MODE_TEXT.clasico);
    Array.prototype.forEach.call(document.querySelectorAll('input[name="diff"]'), function (r) {
      r.parentNode.querySelector('small').textContent = dt[r.value];
    });
    $('only-match').parentNode.hidden = modeKey !== 'clasico';
    /* Zen: se oculta lo que no aplica (puntos, récord, nivel, cronómetro y bono de recompensas) */
    syncMinSlider();
    $('zen-opts').hidden = !isZen();
    $('two-opts').hidden = modeKey !== 'doscolores';
    $('swap-opts').hidden = SWAP_MODES.indexOf(modeKey) < 0;
    $('err-opts').hidden = isZen();
    pintarResumen();
    if (syncErrRadiosFn) syncErrRadiosFn();
    $('instant-opts').hidden = isZen();
    $('react-opts').hidden = !reactOptsOn();
    document.querySelector('.stats').hidden = isZen();
    document.querySelector('.timer').hidden = isZen();
    Array.prototype.forEach.call(document.querySelectorAll('.diffs:not(.modes) .bonus'), function (b) { b.hidden = isZen(); });
    contBtn.hidden = true;
    setup.hidden = false;
    overlay.hidden = false;
  }

  function pintarResumen() {
    var d = document.querySelector('input[name="diff"]:checked'), e = document.querySelector('input[name="err"]:checked');
    $('more-title').textContent = isZen() ? 'Dificultad' : 'Dificultad y errores';
    var partes = [d, isZen() ? null : e].filter(Boolean).map(function (x) { return x.parentNode.querySelector('b').textContent.replace('Penaliz.', 'Penaliza'); });
    if (!isZen()) partes.push($('min-out').textContent);
    $('more-sum').textContent = partes.join(' · ');
    $('mode-sum').textContent = modeById(modeKey).label;
  }
  $('more-opts').addEventListener('input', pintarResumen);
  $('more-opts').addEventListener('change', pintarResumen);
  function setDifficulty(key) {
    if (!DIFFS[key]) return;
    diffKey = key;
    cfg = DIFFS[key];
    store(DIFF_KEY, key);
    showMenu();
  }

  function setMode(key) {
    var m = modeById(key);
    if (!m || !m.available) return;
    modeKey = key;
    store(MODE_KEY, key);
    loadMin();   /* cada modo tiene su propio tiempo mínimo */
    var radio = document.querySelector('input[name="mode"][value="' + key + '"]');
    if (radio) radio.checked = true;   /* Multijugador cambia de modo sin tocar los botones */
    showMenu();
  }

  /* ---------- eventos ---------- */
  /* Todos los modos responden en pointerdown (menos latencia que click, y no se pierde el toque si el dedo o el ratón se mueven
     un poco entre pulsar y soltar o si el tablero cambia en ese instante). */
  function fastTap() { return true; }
  board.addEventListener('click', function (e) {
    if (fastTap() && e.detail !== 0) return;   /* ya se atendió en pointerdown (detail 0 = teclado) */
    var t = e.target.closest('.tile');
    if (t) solo.tocar(t);
  });
  board.addEventListener('pointerdown', function (e) {
    if (!fastTap() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    var t = e.target.closest('.tile');
    if (t) solo.tocar(t);
  });
  $('play').addEventListener('click', startGame);
  contBtn.addEventListener('click', function () {
    if (overLocked) return;
    if (solo.estado() === 'paused') solo.reanudar(); else showMenu();
  });
  /* Confirmación antes de volver al menú (todos los modos). Si la partida ya terminó no hay nada que perder.
     Al abrirla se pausa el reloj; entre niveles se frena el avance automático y se reanuda si el jugador cancela. */
  var confirmDlg = $('confirm-dialog'), confirmFromBetween = false;
  function closeConfirm() { if (confirmDlg.close) confirmDlg.close(); else confirmDlg.removeAttribute('open'); }
  function askMenu() {
    var state = solo.estado();
    if (state === 'idle' || state === 'over' || state === 'timeup') { showMenu(); return; }
    if (confirmDlg.hasAttribute('open')) return;
    confirmFromBetween = state === 'between';
    if (confirmFromBetween) solo.frenarAvance(); else solo.pausar();   /* pauseGame no hace nada en Zen */
    if (confirmDlg.showModal) confirmDlg.showModal(); else confirmDlg.setAttribute('open', '');
    $('confirm-no').focus();
  }
  $('confirm-yes').addEventListener('click', function () {
    if (multi && multi.activo()) { closeConfirm(); multi.salir(); return; }
    confirmFromBetween = false;
    closeConfirm();
    showMenu();
    $('play').focus();
    setTimeout(awardBadges, 300);   /* por si se ganó una insignia antes de salir */
  });
  $('confirm-no').addEventListener('click', function () {
    closeConfirm();
    if (multi && multi.activo()) { multi.continuar(); return; }
    if (confirmFromBetween && solo.estado() === 'between') { confirmFromBetween = false; solo.avanzar(); }
  });
  confirmDlg.addEventListener('cancel', function () {   /* tecla Esc = seguir jugando */
    if (multi && multi.activo()) { multi.continuar(); return; }
    if (confirmFromBetween && solo.estado() === 'between') { confirmFromBetween = false; solo.avanzar(); }
  });
  backBtn.addEventListener('click', askMenu);
  pauseBtn.addEventListener('click', function () {
    if (solo.estado() === 'playing') solo.pausar(); else solo.reanudar();
  });

  /* Menú de modos: se construye desde modes.js. Los no disponibles salen desactivados. */
  (function buildModes() {
    var box = $('modes');
    MODES.forEach(function (m) {
      var label = document.createElement('label');
      label.className = 'diff';
      var input = document.createElement('input');
      input.type = 'radio'; input.name = 'mode'; input.value = m.id;
      input.checked = m.id === modeKey;
      input.disabled = !m.available;
      var span = document.createElement('span');
      var b = document.createElement('b'); b.textContent = m.label;
      span.appendChild(b);
      if (!m.available) { var small = document.createElement('small'); small.textContent = 'Próximamente'; span.appendChild(small); }
      label.appendChild(input); label.appendChild(span);
      input.addEventListener('change', function () { if (input.checked) { setMode(m.id); $('modes-box').open = false; } });
      box.appendChild(label);
    });
  })();

  /* Pausa lo que se esté jugando (un jugador o Multijugador). */
  function pausarTodo() { if (multi && multi.activo()) multi.pausar(); else solo.pausar(); }
  /* Al salir de la app o cambiar de pestaña el tiempo se detiene en vez de seguir corriendo. */
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      pausarTodo();
      if (ctx && ctx.state === 'running') { try { ctx.suspend(); } catch (e) {} }
    } else {
      resumeCtx();
    }
  });
  window.addEventListener('pagehide', pausarTodo);
  /* En PC, si la ventana pierde el foco (otra ventana, otro monitor) el tiempo también se detiene. */
  window.addEventListener('blur', pausarTodo);

  /* Teclas: Escape pausa / reanuda */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (multi && multi.activo()) { multi.alternar(); return; }
    if (solo.estado() === 'playing') solo.pausar(); else solo.reanudar();
  });

  Array.prototype.forEach.call(document.querySelectorAll('input[name="diff"]'), function (r) {
    var bonus = Math.round(((DIFFS[r.value].reward || 1) - 1) * 100);
    if (bonus > 0) {
      var tag = document.createElement('em');
      tag.className = 'bonus';
      tag.textContent = '+' + bonus + '% recompensas';
      r.parentNode.querySelector('span').appendChild(tag);
      r.setAttribute('aria-label', DIFFS[r.value].label + ': ' + bonus + '% más de recompensas');
    }
    r.checked = (r.value === diffKey);
    r.addEventListener('change', function () { if (r.checked) setDifficulty(r.value); });
  });

  errMode = load(ERR_KEY);
  if (!ERR_BONUS[errMode]) errMode = 'ninguna';
  errModeReact = load(ERR_REACT_KEY) === 'instakill' ? 'instakill' : 'ninguna';
  /* Los radios reflejan el modo actual: en Reacción no existe «Penalización» (ya tiene la suya) y «Normal» cuesta 1,5 s. */
  function syncErrRadios() {
    var react = modeKey === 'reaccion', cur = errCurrentSaved();
    Array.prototype.forEach.call(document.querySelectorAll('input[name="err"]'), function (r) {
      r.checked = (r.value === cur);
      r.parentNode.hidden = react && r.value === 'tiempo';
      if (r.value === 'ninguna') r.parentNode.querySelector('small').textContent = react ? '−1,5 s por error' : 'Sin castigo';
    });
  }
  syncErrRadiosFn = syncErrRadios;
  Array.prototype.forEach.call(document.querySelectorAll('input[name="err"]'), function (r) {
    r.addEventListener('change', function () {
      if (!r.checked) return;
      if (modeKey === 'reaccion') { errModeReact = r.value; store(ERR_REACT_KEY, errModeReact); }
      else { errMode = r.value; store(ERR_KEY, errMode); }
    });
  });
  syncErrRadios();

  instant = load(INSTANT_KEY) === '1';
  var instantBox = $('instant');
  instantBox.checked = instant;
  instantBox.addEventListener('change', function () {
    instant = instantBox.checked;
    store(INSTANT_KEY, instant ? '1' : '0');
    $('react-opts').hidden = !reactOptsOn();
  });
  reactNoLevel = load(REACT_NOLEVEL_KEY) === '1';
  reactNoClick = load(REACT_NOCLICK_KEY) === '1';
  [['react-nolevel', REACT_NOLEVEL_KEY, function (v) { reactNoLevel = v; }, reactNoLevel],
   ['react-noclick', REACT_NOCLICK_KEY, function (v) { reactNoClick = v; }, reactNoClick]].forEach(function (o) {
    var box = $(o[0]);
    box.checked = o[3];
    box.addEventListener('change', function () { o[2](box.checked); store(o[1], box.checked ? '1' : '0'); });
  });

  var twoSoundBox = $('two-sound');
  twoSound = load(TWO_SOUND_KEY) !== '0';
  twoSoundBox.checked = twoSound;
  twoSoundBox.addEventListener('change', function () {
    twoSound = twoSoundBox.checked;
    store(TWO_SOUND_KEY, twoSound ? '1' : '0');
  });

  var zenSlowBox = $('zen-slow');
  zenSlow = load(ZEN_SLOW_KEY) === '1';
  zenSlowBox.checked = zenSlow;
  zenSlowBox.addEventListener('change', function () {
    zenSlow = zenSlowBox.checked;
    store(ZEN_SLOW_KEY, zenSlow ? '1' : '0');
  });

  syncMinSlider();
  minInput.addEventListener('input', function () {
    minTime = parseInt(minInput.value, 10);
    minOut.textContent = minTime + ' s';
    store(minKey(), minTime);
    updateHint();
  });

  /* ---------- selectores de sonido ---------- */
  function fillSelect(sel, list) {
    list.forEach(function (s) {
      var o = document.createElement('option');
      o.value = s.id;
      o.textContent = s.label;
      sel.appendChild(o);
    });
  }

  /* Configura un selector: categoría (carpeta de sonidos/), clave de almacenamiento, setter y valor por defecto.
     En el almacenamiento se guarda solo el id ("madera"); el juego usa internamente la ruta "toque/madera"
     (carpeta + id), porque un mismo id puede existir en varias carpetas. */
  function setupSound(selId, cat, key, assign, def) {
    var list = SND[cat] || [], dir = DIRS[cat] || cat;
    var sel = $(selId), savedId = def || '';
    function path(id) { return id ? dir + '/' + id : ''; }
    fillSelect(sel, list);
    var raw = load(key);
    if (raw !== null) savedId = raw;
    if (savedId && !list.some(function (s) { return s.id === savedId; })) savedId = '';
    sel.value = savedId;
    assign(path(savedId));
    sel.addEventListener('change', function () {
      var id = sel.value, k = path(id);
      assign(k);
      store(key, id);
      if (!id) return;
      resumeCtx();
      var ld = loadSound(k);
      Promise.resolve(ld).then(function () { if (sel.value === id) playSound(k); });
    });
  }

  var SND = window.PC_SOUNDS || { tap: [], level: [], record: [], fail: [] };
  var DIRS = window.PC_SOUND_DIRS || { tap: 'toque', level: 'nivel-completo', record: 'nuevo-record', fail: 'derrota' };
  setupSound('sound', 'tap', SOUND_KEY, function (v) { soundId = v; }, 'madera');
  setupSound('sound-record', 'record', REC_KEY, function (v) { recordSoundId = v; }, 'reto-completado');
  setupSound('sound-fail', 'fail', FAIL_KEY, function (v) { failSoundId = v; }, 'violin-triste');
  setupSound('sound-half', 'level', HALF_KEY, function (v) { halfSoundId = v; }, 'exito');
  setupSound('sound-floor', 'level', FLOOR_KEY, function (v) { floorSoundId = v; }, 'critico');

  var onlyBox = $('only-match'), volInput = $('volume'), volOut = $('vol-out'), volTimer = 0;
  onlyMatch = load(ONLY_KEY) === '1';
  onlyBox.checked = onlyMatch;
  onlyBox.addEventListener('change', function () {
    onlyMatch = onlyBox.checked;
    store(ONLY_KEY, onlyMatch ? '1' : '0');
  });
  var sv = parseInt(load(VOL_KEY), 10);
  if (sv >= 0 && sv <= 100) volume = sv / 100;
  volInput.value = Math.round(volume * 100);
  volOut.textContent = Math.round(volume * 100) + '%';
  volInput.addEventListener('input', function () {
    volume = parseInt(volInput.value, 10) / 100;
    volOut.textContent = volInput.value + '%';
    store(VOL_KEY, volInput.value);
    clearTimeout(volTimer);
    volTimer = setTimeout(function () { playSound(); }, 150);
  });

  /* ---------- monedas y diamantes ---------- */
  var COINS_KEY = PREFIX + 'monedas', GEMS_KEY = PREFIX + 'diamantes';
  var COIN_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#F5B301"/><circle cx="12" cy="12" r="6.5" fill="none" stroke="#B57F00" stroke-width="2"/></svg>';
  var GEM_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12l4 6-10 12L2 9z" fill="#2FB7F3"/><path d="M2 9h20M9 3l-3 6 6 12 6-12-3-6" fill="none" stroke="#0B7FB5" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  var shown = { coins: 0, gems: 0 };   /* lo que muestra el contador (sube moneda a moneda mientras llegan) */

  function saved(key) { return parseInt(load(key), 10) || 0; }
  function paintWallet() {
    $('coins').textContent = shown.coins;
    $('diamonds').textContent = shown.gems;
    $('shop-coins').textContent = shown.coins;
    $('shop-diamonds').textContent = shown.gems;
  }
  function showWallet() {
    shown.coins = saved(COINS_KEY);
    shown.gems = saved(GEMS_KEY);
    paintWallet();
  }

  /* Premios: cada 5 niveles completados, 20 monedas (el doble desde el nivel 100).
     Desde el nivel 100, además, 1 diamante por cada nivel completado.
     Todo se multiplica por el bono de la dificultad (cfg.reward). Los diamantes con ×1,5 salen alternando 1 y 2
     (media exacta de 1,5 por nivel), así nunca hay fracciones. */
  function rewardForLevel(l) {
    var m = (cfg.reward || 1) * ERR_BONUS[errActive()];   /* bono de dificultad × bono de «Al equivocarte» */
    var coins = l % COINS_EVERY === 0 ? COINS_REWARD * (l >= GEMS_FROM_LEVEL ? 2 : 1) : 0;
    var gems = 0;
    if (l >= GEMS_FROM_LEVEL) {
      var k = l - GEMS_FROM_LEVEL + 1;
      gems = Math.floor(k * m + 1e-9) - Math.floor((k - 1) * m + 1e-9);
    }
    return { coins: coins ? Math.round(coins * m) + (isZen() ? 0 : minBonusCoins()) : 0, gems: gems };   /* + bono por tiempo mínimo bajo */
  }
  function grantRewards(l, sinAnimacion) {   /* sinAnimacion: Multijugador, el monedero no está a la vista */
    var r = rewardForLevel(l);
    if (r.coins) store(COINS_KEY, saved(COINS_KEY) + r.coins);   /* se guarda al instante; la animación solo mueve el contador */
    if (r.gems) store(GEMS_KEY, saved(GEMS_KEY) + r.gems);
    if (r.coins || r.gems) { if (sinAnimacion) showWallet(); else flyRewards(r); }
    revisarDinero();
    return r;
  }

  /* Cascada: las monedas salen de la parte superior del cronómetro y viajan hasta su contador. */
  var fxLayer = null;
  function flyRewards(r) {
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !document.body.animate) { showWallet(); return; }
    if (!fxLayer) { fxLayer = document.createElement('div'); fxLayer.className = 'fx'; fxLayer.setAttribute('aria-hidden', 'true'); document.body.appendChild(fxLayer); }
    var track = document.querySelector('.track').getBoundingClientRect();
    /* Como mucho FX_MAX_PIECES piezas animadas: si hay más unidades, cada pieza lleva varias (el contador sube igual y llega al total). */
    var FX_MAX_PIECES = 20, queue = [], units = r.coins + r.gems;
    var pc = r.coins, pg = r.gems;
    if (units > FX_MAX_PIECES) {
      pc = r.coins ? Math.max(1, Math.round(FX_MAX_PIECES * r.coins / units)) : 0;
      pg = r.gems ? Math.max(1, FX_MAX_PIECES - pc) : 0;
      if (!r.gems) pc = FX_MAX_PIECES;
    }
    function split(units, pieces, kind) {
      for (var i = 0; i < pieces; i++) queue.push({ kind: kind, v: Math.floor(units / pieces) + (i < units % pieces ? 1 : 0) });
    }
    split(r.coins, pc, 'coins');
    split(r.gems, pg, 'gems');
    var STEP = queue.length > 12 ? 30 : 45;     /* ms entre una pieza y la siguiente */
    var last = 0, lands = [];
    queue.forEach(function (piece, n) {
      var kind = piece.kind;
      var chip = (kind === 'coins' ? $('coins') : $('diamonds')).parentNode.getBoundingClientRect();
      var size = kind === 'coins' ? 20 : 26;
      var sx = track.left + 12 + Math.random() * Math.max(0, track.width - 24);
      var sy = track.top - size / 2;
      var tx = chip.left + 8 + 11 - size / 2, ty = chip.top + chip.height / 2 - size / 2;
      var p = document.createElement('div');
      p.className = 'fx-item';
      p.style.cssText = 'left:' + (sx - size / 2) + 'px;top:' + sy + 'px;width:' + size + 'px;height:' + size + 'px';
      p.innerHTML = kind === 'coins' ? COIN_SVG : GEM_SVG;
      fxLayer.appendChild(p);
      var dx = tx - sx + size / 2, dy = ty - sy;
      var spread = (Math.random() - 0.5) * 70, dur = 650 + Math.random() * 250, delay = n * STEP;
      last = Math.max(last, delay + dur);
      var anim = p.animate([
        { transform: 'translate(0,0) scale(0.5)', opacity: 0 },
        { transform: 'translate(' + spread + 'px,18px) scale(1)', opacity: 1, offset: 0.25 },
        { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(0.8)', opacity: 1 }
      ], { duration: dur, delay: delay, easing: 'cubic-bezier(.45,.05,.55,.95)', fill: 'both' });
      var done = false;
      function land() {
        if (done) return; done = true;
        p.remove();
        shown[kind] += piece.v;
        paintWallet();
        var chipEl = (kind === 'coins' ? $('coins') : $('diamonds')).parentNode;
        chipEl.classList.remove('pulse'); void chipEl.offsetWidth; chipEl.classList.add('pulse');
      }
      anim.onfinish = land;
      lands.push(function () { anim.cancel(); land(); });
    });
    /* Red de seguridad: si el navegador pausa las animaciones (app en segundo plano), las piezas que no
       llegaron se acreditan igual y el contador queda correcto. */
    setTimeout(function () { lands.forEach(function (f) { f(); }); }, last + 300);
  }

  /* ---------- ventanas (ajustes de audio y tienda) ---------- */
  function bindDialog(openBtn, dlg, closeBtn) {
    openBtn.addEventListener('click', function () {
      resumeCtx();
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    });
    function close() {
      stopCurrent();
      if (dlg.close) dlg.close(); else dlg.removeAttribute('open');
      openBtn.focus();
    }
    closeBtn.addEventListener('click', close);
    dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); });   /* toque fuera de la ventana */
    dlg.addEventListener('close', stopCurrent);
  }
  bindDialog($('gear'), $('audio-dialog'), $('audio-close'));
  bindDialog($('shop-open'), $('shop-dialog'), $('shop-close'));

  /* ---------- skins personalizadas (Tienda → «Personalizado» · Inventario) ---------- */
  /* Una skin = nombre + 12 imágenes (una por cada color/forma de COLORS, en el mismo orden) que sustituyen a los cuadrados.
     Se guardan SOLO en este dispositivo (localStorage, como data-URL ya recortada a cuadrado y reducida a SKIN_PX).
     Cuesta SKIN_COINS monedas + SKIN_GEMS diamantes; se pueden comprar varias y se equipan desde el Inventario.
     La partida usa skinImgs (las 12 imágenes de la skin equipada, o null = clásico) en paintTile() → applySkin(). */
  var SKINS_KEY = PREFIX + 'skins', SKIN_ON_KEY = PREFIX + 'skin-equipada';
  var SKIN_COINS = 200, SKIN_GEMS = 60, SKIN_NAME_MAX = 20, SKIN_PX = 192;
  /* Skin «Exclusiva para Reacción» (k.react = true): solo lleva imagen de verde y rojo (el resto de huecos queda en ''), se equipa aparte
     (SKIN_REACT_ON_KEY) y solo se ve en el modo Reacción. Su precio se puede cambiar aquí. */
  var SKIN_REACT_COINS = 200, SKIN_REACT_GEMS = 60, SKIN_REACT_ON_KEY = PREFIX + 'skin-reaccion';
  var REACT_IDX = [COLORS.indexOf(GREEN), COLORS.indexOf(RED)];   /* huecos de la skin de Reacción: verde y rojo */
  var reactSkinId = '';
  var DATA_IMG = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+\/=]+$/;
  var skins = [], equippedId = '', draft = { name: '', imgs: [], react: false }, pickSlot = -1;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }
  function cap(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function chipHtml(svg, n) { return '<span class="chip">' + svg + '<strong>' + n + '</strong></span>'; }   /* solo constantes y números */
  function findSkin(id) { for (var i = 0; i < skins.length; i++) if (skins[i].id === id) return skins[i]; return null; }
  function validSkin(k) {
    if (!k || typeof k.id !== 'string' || typeof k.name !== 'string' || !Array.isArray(k.imgs) || k.imgs.length !== COLORS.length) return false;
    var ok = function (u) { return typeof u === 'string' && DATA_IMG.test(u); };
    if (k.react === true) return REACT_IDX.every(function (i) { return ok(k.imgs[i]); }) && k.imgs.every(function (u, i) { return REACT_IDX.indexOf(i) >= 0 || u === ''; });
    return k.imgs.every(ok);
  }

  /* Devuelve false solo si el dispositivo NO tiene espacio (entonces no se cobra nada).
     Si localStorage no existe (modo privado) se guarda en memoria durante la sesión, como el resto de datos. */
  function saveSkins(list) {
    var json = JSON.stringify(list);
    try { localStorage.setItem(SKINS_KEY, json); mem[SKINS_KEY] = json; return true; } catch (e) {}
    try { localStorage.setItem(PREFIX + 'test', '1'); localStorage.removeItem(PREFIX + 'test'); return false; } catch (e2) {}
    mem[SKINS_KEY] = json;
    return true;
  }
  function applyEquipped() {
    var k = findSkin(equippedId);
    if (k && k.react) k = null;   /* las de Reacción no ocupan el hueco de la skin normal */
    skinImgs = k ? k.imgs : null;
    if (!k) equippedId = '';
    var r = findSkin(reactSkinId);
    if (r && !r.react) r = null;
    skinReactImgs = r ? r.imgs : null;
    if (!r) reactSkinId = '';
  }
  function skinsInit() {
    try {
      var arr = JSON.parse(load(SKINS_KEY) || '[]');
      skins = Array.isArray(arr) ? arr.filter(validSkin) : [];
    } catch (e) { skins = []; }
    equippedId = load(SKIN_ON_KEY) || '';
    reactSkinId = load(SKIN_REACT_ON_KEY) || '';
    applyEquipped();
  }
  function repaintBoard() {
    Array.prototype.forEach.call(board.children, function (t) {
      var c = colorByName(t.dataset.color);
      if (c) applySkin(t, c);
    });
  }

  /* Cuadradito de vista previa: la imagen de la skin, o el color y la forma originales si no hay imagen. */
  function previewCell(i, img) {
    var c = el('span', 'pv');
    if (img) { c.style.backgroundImage = 'url("' + img + '")'; return c; }
    c.style.setProperty('--tc', COLORS[i].c);
    var g = el('span', 'glyph');
    setGlyph(g, COLORS[i]);
    c.appendChild(g);
    return c;
  }
  function previewGrid(box, imgs, only) {   /* only: lista de huecos a mostrar (skin de Reacción) */
    box.textContent = '';
    box.classList.toggle('pv-react', !!only);
    COLORS.forEach(function (c, i) { if (!only || only.indexOf(i) >= 0) box.appendChild(previewCell(i, imgs ? imgs[i] : '')); });
  }

  /* Imagen → data-URL cuadrada de «px» píxeles (por defecto SKIN_PX; recorta el centro). WebP si el navegador lo permite; si no, JPEG. */
  function readImage(file, px) {
    var N = px || SKIN_PX;
    return new Promise(function (ok, fail) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        try {
          var side = Math.min(img.naturalWidth, img.naturalHeight);
          if (!side) throw new Error('vacía');
          var cv = document.createElement('canvas');
          cv.width = cv.height = N;
          var g = cv.getContext('2d');
          g.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, N, N);
          var out = cv.toDataURL('image/webp', 0.85);
          if (out.indexOf('data:image/webp') !== 0) {
            g.globalCompositeOperation = 'destination-over';
            g.fillStyle = '#1B1F27';
            g.fillRect(0, 0, N, N);
            out = cv.toDataURL('image/jpeg', 0.85);
          }
          ok(out);
        } catch (e) { fail(e); }
        URL.revokeObjectURL(url);
      };
      img.onerror = function () { URL.revokeObjectURL(url); fail(new Error('no se pudo leer')); };
      img.src = url;
    });
  }

  /* --- pestañas y paneles --- */
  function showPanel(name) {
    stopPreview();   /* si estaba sonando una escucha previa de música */
    ['shop', 'create', 'sndcreate', 'muscreate', 'inv', 'cosm'].forEach(function (n) { $('panel-' + n).hidden = n !== name; });
    var tab = name === 'create' || name === 'sndcreate' || name === 'muscreate' ? 'shop' : name;   /* el creador de skins cuelga de la pestaña Tienda */
    ['shop', 'inv', 'cosm'].forEach(function (n) { $('tab-' + n).setAttribute('aria-selected', n === tab ? 'true' : 'false'); });
  }
  function setTab(t, note) {
    if (t === 'inv') { renderInventory(); $('inv-note').textContent = note || ''; showPanel('inv'); }
    else if (t === 'cosm') { renderCosmetics(note); showPanel('cosm'); }
    else { renderShop(); showPanel('shop'); }
  }

  /* --- Tienda --- */
  function renderShop() {
    renderSpackShop();
    renderMpackShop();
    $('skin-price').innerHTML = chipHtml(COIN_SVG, SKIN_COINS) + chipHtml(GEM_SVG, SKIN_GEMS);
    previewGrid($('skin-sample'), null);
    var needC = Math.max(0, SKIN_COINS - saved(COINS_KEY)), needG = Math.max(0, SKIN_GEMS - saved(GEMS_KEY));
    var lack = needC > 0 || needG > 0, parts = [];
    if (needC) parts.push(needC + (needC === 1 ? ' moneda' : ' monedas'));
    if (needG) parts.push(needG + (needG === 1 ? ' diamante' : ' diamantes'));
    $('skin-price').classList.toggle('lack', lack);
    $('skin-lack').hidden = !lack;
    $('skin-lack').textContent = lack ? 'Te faltan ' + parts.join(' y ') + '. Puedes preparar tu skin mientras tanto.' : '';
  }

  /* --- Creador --- */
  function skinMsg(text, good) {
    var m = $('skin-msg');
    m.textContent = text || '';
    m.classList.toggle('ok', !!good);
  }
  function slotIdx() { if (draft.react) return REACT_IDX; var a = []; for (var i = 0; i < COLORS.length; i++) a.push(i); return a; }   /* huecos del borrador */
  function skinPrice() { return draft.react ? { c: SKIN_REACT_COINS, g: SKIN_REACT_GEMS } : { c: SKIN_COINS, g: SKIN_GEMS }; }
  function filledCount() { return slotIdx().filter(function (i) { return draft.imgs[i]; }).length; }
  function renderSlots() {
    var box = $('skin-slots');
    box.textContent = '';
    box.classList.toggle('two', !!draft.react);
    slotIdx().forEach(function (i) {
      var c = COLORS[i];
      var wrap = el('div', 'slot-wrap'), b = el('button', 'slot'), has = !!draft.imgs[i];
      b.type = 'button';
      b.setAttribute('aria-label', 'Imagen para ' + c.n + (has ? ' (cambiar)' : ' (elegir)'));
      if (has) { b.classList.add('filled'); b.style.backgroundImage = 'url("' + draft.imgs[i] + '")'; }
      else { b.appendChild(previewCell(i, '')); b.appendChild(el('span', 'plus', '+')); }
      b.addEventListener('click', function () { pickSlot = i; $('skin-file').value = ''; $('skin-file').click(); });
      wrap.appendChild(b);
      wrap.appendChild(el('small', '', cap(c.n)));
      box.appendChild(wrap);
    });
    $('img-count').textContent = filledCount() + '/' + slotIdx().length;
    var p = skinPrice();
    $('skin-buy').textContent = 'Comprar por ' + p.c + ' monedas y ' + p.g + ' diamantes';
    $('skin-react-note').hidden = !draft.react;
  }
  function openCreator() {
    $('skin-name').value = draft.name;
    $('name-count').textContent = draft.name.length + '/' + SKIN_NAME_MAX;
    $('skin-react').checked = !!draft.react;
    skinMsg('');
    renderSlots();
    showPanel('create');
  }
  /* slot >= 0: cambia esa imagen. slot < 0: rellena los huecos vacíos en orden. */
  function putImages(files, slot) {
    if (!files.length) return;
    var targets = [];
    if (slot >= 0) targets = [slot];
    else slotIdx().forEach(function (i) { if (!draft.imgs[i] && targets.length < files.length) targets.push(i); });
    if (!targets.length) { skinMsg('Todos los huecos están llenos. Toca uno para cambiar su imagen.'); return; }
    skinMsg('Procesando imágenes…', true);
    var jobs = targets.map(function (t, n) {
      return readImage(files[n]).then(function (url) { draft.imgs[t] = url; return true; }, function () { return false; });
    });
    Promise.all(jobs).then(function (r) {
      var bad = r.filter(function (x) { return !x; }).length;
      renderSlots();
      skinMsg(bad ? (bad === 1 ? 'No se pudo leer 1 imagen.' : 'No se pudieron leer ' + bad + ' imágenes.') + ' Prueba con otro archivo.' : '', !bad);
    });
  }
  function newSkinId() { return 's' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); }
  function buySkin() {
    var name = draft.name.replace(/\s+/g, ' ').trim().slice(0, SKIN_NAME_MAX);
    if (!name) { skinMsg('Ponle un nombre a la skin.'); $('skin-name').focus(); return; }
    var need = slotIdx().length, missing = need - filledCount(), price = skinPrice();
    if (missing) { skinMsg('Faltan ' + missing + (missing === 1 ? ' imagen' : ' imágenes') + ': se necesitan las ' + need + '.'); return; }
    var coins = saved(COINS_KEY), gems = saved(GEMS_KEY);
    if (coins < price.c || gems < price.g) {
      var f = [];
      if (coins < price.c) f.push((price.c - coins) + ' monedas');
      if (gems < price.g) f.push((price.g - gems) + ' diamantes');
      skinMsg('No te alcanza: te faltan ' + f.join(' y ') + '.');
      return;
    }
    var skin = { id: newSkinId(), name: name, imgs: draft.imgs.slice(0, COLORS.length) };
    if (draft.react) {   /* solo verde y rojo; el resto vacío */
      skin.react = true;
      skin.imgs = COLORS.map(function (c, i) { return REACT_IDX.indexOf(i) >= 0 ? draft.imgs[i] : ''; });
    }
    var next = skins.concat([skin]);
    if (!saveSkins(next)) { skinMsg('No hay espacio en este dispositivo para otra skin. No se ha cobrado nada.'); return; }
    skins = next;
    xtSkins(true);
    store(COINS_KEY, coins - price.c);
    store(GEMS_KEY, gems - price.g);
    showWallet();
    draft = { name: '', imgs: [], react: false };
    setTab('inv', '¡Compraste «' + name + '»! Equípala cuando quieras.');
  }

  /* --- Inventario --- */
  function invCard(k) {
    var isR = !!k.react, on = isR ? reactSkinId === k.id : equippedId === k.id;
    var card = el('div', 'inv-card' + (on ? ' on' : '')), grid = el('div', 'pv-grid'), info = el('div', 'inv-info');
    grid.setAttribute('aria-hidden', 'true');
    previewGrid(grid, k.imgs, isR ? REACT_IDX : null);
    info.appendChild(el('b', '', k.name));
    if (!k.imgs) info.appendChild(el('p', '', 'Los cuadrados originales.'));
    if (isR) info.appendChild(el('p', '', 'Exclusiva de Reacción: solo cambia el verde y el rojo y solo se usa en ese modo.'));
    var btn = el('button', 'equip', isR ? (on ? 'Quitar' : 'Equipar') : (on ? 'Equipada' : 'Equipar'));
    btn.type = 'button';
    btn.disabled = !isR && on;
    btn.setAttribute('aria-label', (isR && on ? 'Quitar ' : on ? 'Equipada: ' : 'Equipar ') + k.name);
    btn.addEventListener('click', function () {
      if (isR) {   /* la de Reacción se equipa en su propio hueco y se puede quitar */
        reactSkinId = on ? '' : k.id;
        store(SKIN_REACT_ON_KEY, reactSkinId);
      } else {
        equippedId = k.id;
        store(SKIN_ON_KEY, equippedId);
      }
      applyEquipped();
      repaintBoard();
      renderInventory();
      $('inv-note').textContent = isR ? (on ? '«' + k.name + '» quitada.' : '«' + k.name + '» equipada en Reacción.') : (k.imgs ? '«' + k.name + '» equipada.' : 'Skin original equipada.');
    });
    info.appendChild(btn);
    card.appendChild(grid);
    card.appendChild(info);
    return card;
  }
  function renderInventory() {
    var box = $('inv-list');
    box.textContent = '';
    box.appendChild(invCard({ id: '', name: 'Clásico', imgs: null }));
    skins.forEach(function (k) { box.appendChild(invCard(k)); });
    if (spacks.length) {
      box.appendChild(el('h3', 'inv-h', 'Sonidos personalizados'));
      spacks.forEach(function (k) { box.appendChild(packCard(k)); });
    }
    if (mpacks.length) {
      box.appendChild(el('h3', 'inv-h', 'Música de fondo'));
      mpacks.forEach(function (k) { box.appendChild(mpackCard(k)); });
    }
    $('inv-foot').textContent = skins.length || spacks.length || mpacks.length ? 'Las skins, los sonidos y la música se guardan solo en este dispositivo.' : 'Todavía no tienes skins, sonidos ni música personalizados: cómpralos en la Tienda. Se guardan solo en este dispositivo.';
  }

  /* --- eventos --- */
  $('shop-open').addEventListener('click', function () { setTab('shop'); });
  $('inv-open').addEventListener('click', function () {
    setTab('inv');
    resumeCtx();
    var d = $('shop-dialog');
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
  });
  $('tab-shop').addEventListener('click', function () { setTab('shop'); });
  $('tab-inv').addEventListener('click', function () { setTab('inv'); });
  $('tab-cosm').addEventListener('click', function () { setTab('cosm'); });
  $('skin-open').addEventListener('click', openCreator);
  $('skin-react').addEventListener('change', function () { draft.react = $('skin-react').checked; skinMsg(''); renderSlots(); });
  $('create-back').addEventListener('click', function () { setTab('shop'); });
  $('skin-name').addEventListener('input', function () {
    draft.name = $('skin-name').value;
    $('name-count').textContent = draft.name.length + '/' + SKIN_NAME_MAX;
  });
  $('skin-file').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0];
    if (f && pickSlot >= 0) putImages([f], pickSlot);
  });
  $('skin-multi').addEventListener('click', function () { $('skin-files').value = ''; $('skin-files').click(); });
  $('skin-files').addEventListener('change', function (e) { putImages(Array.prototype.slice.call(e.target.files || [], 0, COLORS.length), -1); });
  $('skin-buy').addEventListener('click', buySkin);

  /* ---------- sonidos personalizados (Tienda → «Sonidos personalizados» · Inventario) ---------- */
  /* Un pack = nombre + hasta 5 sonidos que eliges de tus archivos (uno por situación; mínimo 1). Los huecos vacíos siguen usando el sonido
     de Ajustes de audio. Cuesta SPACK_COINS monedas + SPACK_GEMS diamantes; se pueden comprar varios y se equipa uno desde el Inventario.
     Los datos del pack (nombre y nombres de archivo) van en localStorage; el audio, en IndexedDB (clave «<pack>/<hueco>»).
     Se guardan SOLO en este dispositivo. La partida usa eff(hueco) → 'custom/<pack>/<hueco>' cuando hay pack equipado. */
  var SPACKS_KEY = PREFIX + 'sonidos-pack', SPACK_ON_KEY = PREFIX + 'sonido-pack-equipado';
  var SPACK_COINS = 4000, SPACK_GEMS = 300, SPACK_NAME_MAX = 20, SPACK_MAX_BYTES = 3 * 1024 * 1024, SPACK_MAX_SEC = 15;
  var SPACK_SLOTS = [
    { k: 'tap', label: 'Al tocar un cuadrado' },
    { k: 'record', label: 'Nuevo récord' },
    { k: 'fail', label: 'Al perder (sin récord)' },
    { k: 'half', label: 'Nivel con la mitad del tiempo' },
    { k: 'floor', label: 'Nivel en el tiempo mínimo' }
  ];
  var spacks = [], spackId = '', sdraft = { name: '', files: {}, names: {} }, spickSlot = '';

  /* IndexedDB: un almacén «blobs» con los audios. */
  var idbP = null;
  function idb() {
    if (idbP) return idbP;
    idbP = new Promise(function (ok, fail) {
      if (!window.indexedDB) { fail(new Error('sin IndexedDB')); return; }
      var rq = indexedDB.open('pares-sonidos', 1);
      rq.onupgradeneeded = function () { rq.result.createObjectStore('blobs'); };
      rq.onsuccess = function () { ok(rq.result); };
      rq.onerror = function () { fail(rq.error || new Error('idb')); };
    });
    idbP.catch(function () { idbP = null; });
    return idbP;
  }
  function idbDo(mode, fn) {
    return idb().then(function (db) {
      return new Promise(function (ok, fail) {
        var tx = db.transaction('blobs', mode), res = fn(tx.objectStore('blobs'));
        tx.oncomplete = function () { ok(res && res.result); };
        tx.onerror = tx.onabort = function () { fail(tx.error || new Error('idb')); };
      });
    });
  }
  function blobGet(key) { return idbDo('readonly', function (st) { return st.get(key); }); }
  function blobPutAll(entries) { return idbDo('readwrite', function (st) { entries.forEach(function (e) { st.put(e.blob, e.key); }); }); }
  function blobDelAll(keys) { return idbDo('readwrite', function (st) { keys.forEach(function (k) { st.delete(k); }); }).catch(function () {}); }
  function blobToBuf(b) {
    if (b.arrayBuffer) return b.arrayBuffer();
    return new Promise(function (ok, fail) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = fail; r.readAsArrayBuffer(b); });
  }

  function findPack(id) { for (var i = 0; i < spacks.length; i++) if (spacks[i].id === id) return spacks[i]; return null; }
  function validPack(k) {
    if (!k || typeof k.id !== 'string' || !/^[\w-]{1,40}$/.test(k.id) || typeof k.name !== 'string' || !k.slots || typeof k.slots !== 'object') return false;
    var any = false;
    for (var i = 0; i < SPACK_SLOTS.length; i++) { var v = k.slots[SPACK_SLOTS[i].k]; if (v !== undefined && typeof v !== 'string') return false; if (v) any = true; }
    return any;
  }
  function savePacks(list) {
    var json = JSON.stringify(list);
    try { localStorage.setItem(SPACKS_KEY, json); mem[SPACKS_KEY] = json; return true; } catch (e) {}
    try { localStorage.setItem(PREFIX + 'test', '1'); localStorage.removeItem(PREFIX + 'test'); return false; } catch (e2) {}
    mem[SPACKS_KEY] = json;
    return true;
  }
  function applySpack() {
    spack = findPack(spackId);
    if (!spack) spackId = '';
    var note = $('spack-note');
    note.hidden = !spack;
    note.textContent = spack ? 'Pack «' + spack.name + '» equipado: sus sonidos tienen prioridad sobre los de abajo. Quítalo en Inventario para volver a usar estos.' : '';
    if (spack) SPACK_SLOTS.forEach(function (d) { if (spack.slots[d.k]) loadSound(eff(d.k)); });
  }
  function spacksInit() {
    try {
      var arr = JSON.parse(load(SPACKS_KEY) || '[]');
      spacks = Array.isArray(arr) ? arr.filter(validPack) : [];
    } catch (e) { spacks = []; }
    spackId = load(SPACK_ON_KEY) || '';
    applySpack();
  }

  /* --- Tienda --- */
  function renderSpackShop() {
    $('snd-price').innerHTML = chipHtml(COIN_SVG, SPACK_COINS) + chipHtml(GEM_SVG, SPACK_GEMS);
    var needC = Math.max(0, SPACK_COINS - saved(COINS_KEY)), needG = Math.max(0, SPACK_GEMS - saved(GEMS_KEY));
    var lack = needC > 0 || needG > 0, parts = [];
    if (needC) parts.push(needC + (needC === 1 ? ' moneda' : ' monedas'));
    if (needG) parts.push(needG + (needG === 1 ? ' diamante' : ' diamantes'));
    $('snd-price').classList.toggle('lack', lack);
    $('snd-lack').hidden = !lack;
    $('snd-lack').textContent = lack ? 'Te faltan ' + parts.join(' y ') + '. Puedes preparar tu pack mientras tanto.' : '';
  }

  /* --- Creador --- */
  function sndMsg(text, good) {
    var m = $('snd-msg');
    m.textContent = text || '';
    m.classList.toggle('ok', !!good);
  }
  function sndFilled() { return SPACK_SLOTS.filter(function (d) { return sdraft.files[d.k]; }).length; }
  function renderSndRows() {
    var box = $('snd-rows');
    box.textContent = '';
    SPACK_SLOTS.forEach(function (d) {
      var has = !!sdraft.files[d.k], row = el('div', 'snd-row' + (has ? ' filled' : ''));
      var info = el('div', 'snd-row-info');
      info.appendChild(el('b', '', d.label));
      info.appendChild(el('small', '', has ? sdraft.names[d.k] : 'Sin elegir: usará el sonido de Ajustes de audio'));
      row.appendChild(info);
      var acts = el('div', 'snd-row-acts');
      var pick = el('button', 'back', has ? 'Cambiar' : 'Elegir archivo');
      pick.type = 'button';
      pick.setAttribute('aria-label', (has ? 'Cambiar el archivo de ' : 'Elegir archivo para ') + d.label);
      pick.addEventListener('click', function () { spickSlot = d.k; $('snd-file').value = ''; $('snd-file').click(); });
      acts.appendChild(pick);
      if (has) {
        var test = el('button', 'back', '▶');
        test.type = 'button';
        test.setAttribute('aria-label', 'Escuchar ' + d.label);
        test.addEventListener('click', function () { resumeCtx(); playSound('custom/borrador/' + d.k); });
        var del = el('button', 'back', '✕');
        del.type = 'button';
        del.setAttribute('aria-label', 'Quitar el archivo de ' + d.label);
        del.addEventListener('click', function () { delete sdraft.files[d.k]; delete sdraft.names[d.k]; delete buffers['custom/borrador/' + d.k]; delete loading['custom/borrador/' + d.k]; sndMsg(''); renderSndRows(); });
        acts.appendChild(test);
        acts.appendChild(del);
      }
      row.appendChild(acts);
      box.appendChild(row);
    });
    $('snd-count').textContent = sndFilled() + '/' + SPACK_SLOTS.length;
    $('snd-buy').textContent = 'Comprar por ' + SPACK_COINS + ' monedas y ' + SPACK_GEMS + ' diamantes';
  }
  function openSndCreator() {
    sdraft = { name: '', files: {}, names: {} };
    $('snd-name').value = '';
    $('snd-name-count').textContent = '0/' + SPACK_NAME_MAX;
    sndMsg('');
    renderSndRows();
    showPanel('sndcreate');
  }
  /* Comprueba y decodifica el archivo elegido; si es válido lo deja en el borrador y listo para escucharlo (buffers['custom/borrador/<hueco>']). */
  function putSound(file, slot) {
    var name = String(file.name || 'audio').slice(0, 40);
    if (file.size > SPACK_MAX_BYTES) { sndMsg('«' + name + '» pesa ' + (file.size / 1048576).toFixed(1) + ' MB; el máximo es ' + (SPACK_MAX_BYTES / 1048576) + ' MB.'); return; }
    if (!file.size) { sndMsg('«' + name + '» está vacío.'); return; }
    var c = getCtx();
    if (!c) { sndMsg('Este dispositivo no puede reproducir audio personalizado.'); return; }
    sndMsg('Revisando el archivo…', true);
    blobToBuf(file).then(function (data) {
      return new Promise(function (ok, fail) { var p = c.decodeAudioData(data, ok, fail); if (p && p.catch) p.catch(fail); });
    }).then(function (buf) {
      if (buf.duration > SPACK_MAX_SEC) { sndMsg('«' + name + '» dura ' + Math.round(buf.duration) + ' s; el máximo es ' + SPACK_MAX_SEC + ' s.'); return; }
      var id = 'custom/borrador/' + slot;
      buffers[id] = buf; loading[id] = Promise.resolve();
      sdraft.files[slot] = file; sdraft.names[slot] = name;
      sndMsg('');
      renderSndRows();
      resumeCtx();
      playSound(id);
    }).catch(function () { sndMsg('No se pudo leer «' + name + '». Prueba con un MP3, WAV u OGG.'); });
  }
  function newPackId() { return 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); }
  function buyPack() {
    var name = sdraft.name.replace(/\s+/g, ' ').trim().slice(0, SPACK_NAME_MAX);
    if (!name) { sndMsg('Ponle un nombre al pack.'); $('snd-name').focus(); return; }
    if (!sndFilled()) { sndMsg('Elige al menos un sonido de tus archivos.'); return; }
    var coins = saved(COINS_KEY), gems = saved(GEMS_KEY);
    if (coins < SPACK_COINS || gems < SPACK_GEMS) {
      var f = [];
      if (coins < SPACK_COINS) f.push((SPACK_COINS - coins) + (SPACK_COINS - coins === 1 ? ' moneda' : ' monedas'));
      if (gems < SPACK_GEMS) f.push((SPACK_GEMS - gems) + (SPACK_GEMS - gems === 1 ? ' diamante' : ' diamantes'));
      sndMsg('No te alcanza: te faltan ' + f.join(' y ') + '.');
      return;
    }
    var id = newPackId(), slots = {}, entries = [];
    SPACK_SLOTS.forEach(function (d) { if (sdraft.files[d.k]) { slots[d.k] = sdraft.names[d.k]; entries.push({ key: id + '/' + d.k, blob: sdraft.files[d.k] }); } });
    var btn = $('snd-buy');
    btn.disabled = true;
    sndMsg('Guardando…', true);
    /* Primero se guarda el audio y los datos; solo si todo salió bien se cobra. */
    blobPutAll(entries).then(function () {
      var next = spacks.concat([{ id: id, name: name, slots: slots }]);
      if (!savePacks(next)) { blobDelAll(entries.map(function (e) { return e.key; })); throw new Error('espacio'); }
      spacks = next;
      store(COINS_KEY, coins - SPACK_COINS);
      store(GEMS_KEY, gems - SPACK_GEMS);
      showWallet();
      sdraft = { name: '', files: {}, names: {} };
      Object.keys(buffers).forEach(function (k) { if (k.indexOf('custom/borrador/') === 0) { delete buffers[k]; delete loading[k]; } });
      setTab('inv', '¡Compraste «' + name + '»! Equípalo cuando quieras.');
    }).catch(function () {
      sndMsg('No hay espacio o permiso para guardar audio en este dispositivo. No se ha cobrado nada.');
    }).then(function () { btn.disabled = false; });
  }

  /* --- Inventario --- */
  function packCard(k) {
    var on = spackId === k.id, card = el('div', 'inv-card' + (on ? ' on' : '')), ico = el('div', 'snd-ico'), info = el('div', 'inv-info');
    ico.setAttribute('aria-hidden', 'true');
    ico.innerHTML = SPEAKER_SVG;
    info.appendChild(el('b', '', k.name));
    SPACK_SLOTS.forEach(function (d) {
      if (!k.slots[d.k]) return;
      var row = el('div', 'snd-mini'), t = el('span', '', d.label + ': ' + k.slots[d.k]), pl = el('button', 'back', '▶');
      pl.type = 'button';
      pl.setAttribute('aria-label', 'Escuchar ' + d.label + ' de ' + k.name);
      pl.addEventListener('click', function () { var id = 'custom/' + k.id + '/' + d.k; resumeCtx(); Promise.resolve(loadSound(id)).then(function () { playSound(id); }); });
      row.appendChild(t);
      row.appendChild(pl);
      info.appendChild(row);
    });
    var btn = el('button', 'equip', on ? 'Quitar' : 'Equipar');
    btn.type = 'button';
    btn.setAttribute('aria-label', (on ? 'Quitar ' : 'Equipar ') + k.name);
    btn.addEventListener('click', function () {
      spackId = on ? '' : k.id;
      store(SPACK_ON_KEY, spackId);
      applySpack();
      renderInventory();
      $('inv-note').textContent = on ? '«' + k.name + '» quitado.' : '«' + k.name + '» equipado.';
    });
    info.appendChild(btn);
    card.appendChild(ico);
    card.appendChild(info);
    return card;
  }
  var SPEAKER_SVG = '<svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';

  $('snd-open').addEventListener('click', openSndCreator);
  $('snd-back').addEventListener('click', function () { setTab('shop'); });
  $('snd-name').addEventListener('input', function () {
    sdraft.name = $('snd-name').value;
    $('snd-name-count').textContent = sdraft.name.length + '/' + SPACK_NAME_MAX;
  });
  $('snd-file').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0];
    if (f && spickSlot) putSound(f, spickSlot);
  });
  $('snd-buy').addEventListener('click', buyPack);

  /* ---------- música de fondo (Tienda → «Música de fondo» · Inventario) ---------- */
  /* Un pack de música = nombre + de 1 a MPACK_MAX_TRACKS canciones de tus archivos. Cuesta MPACK_COINS monedas + MPACK_GEMS diamantes;
     se pueden comprar varios y se equipa uno desde el Inventario. Suena en bucle (una canción tras otra) mientras juegas
     (estados playing y between); se pausa en pausa o al salir de la app y se detiene al terminar o volver al menú.
     Datos del pack en localStorage; audio en IndexedDB (clave «musica/<pack>/<n>»). Se guardan SOLO en este dispositivo.
     Volumen propio (MUSIC_VOL_KEY), aparte del de los efectos. */
  var MPACKS_KEY = PREFIX + 'musica-pack', MPACK_ON_KEY = PREFIX + 'musica-pack-equipado', MUSIC_VOL_KEY = PREFIX + 'musica-volumen';
  var MPACK_COINS = 7000, MPACK_GEMS = 500, MPACK_NAME_MAX = 20, MPACK_MAX_TRACKS = 5, MPACK_MAX_BYTES = 15 * 1024 * 1024;
  var mpacks = [], mpackId = '', mpack = null, mdraft = { name: '', files: [], names: [], durs: [] }, musicVol = 0.6;
  var mAudio = null, mWant = false, mIdx = 0, mErr = 0, mUrlsFor = '', mUrlsP = null, prevAudio = null, prevUrl = '';

  function validMpack(k) {
    return !!k && typeof k.id === 'string' && /^[\w-]{1,40}$/.test(k.id) && typeof k.name === 'string' && Array.isArray(k.tracks) &&
      k.tracks.length >= 1 && k.tracks.length <= MPACK_MAX_TRACKS && k.tracks.every(function (t) { return t && typeof t.n === 'string'; });
  }
  function fmtDur(sec) { sec = Math.round(sec || 0); return Math.floor(sec / 60) + ':' + ('0' + (sec % 60)).slice(-2); }
  function saveMpacks(list) {
    var json = JSON.stringify(list);
    try { localStorage.setItem(MPACKS_KEY, json); mem[MPACKS_KEY] = json; return true; } catch (e) {}
    try { localStorage.setItem(PREFIX + 'test', '1'); localStorage.removeItem(PREFIX + 'test'); return false; } catch (e2) {}
    mem[MPACKS_KEY] = json;
    return true;
  }

  /* --- reproducción --- */
  function musicLoad() {
    if (mUrlsP && mUrlsFor === mpack.id) return mUrlsP;
    mUrlsFor = mpack.id;
    var id = mpack.id;
    mUrlsP = Promise.all(mpack.tracks.map(function (t, i) { return blobGet('musica/' + id + '/' + i).catch(function () { return null; }); }))
      .then(function (blobs) { return blobs.filter(Boolean).map(function (b) { return URL.createObjectURL(b); }); });
    return mUrlsP;
  }
  function musicPlayAt(i) {
    if (!mpack) return;
    musicLoad().then(function (urls) {
      if (!mWant || !mAudio || !urls.length) return;
      mIdx = ((i % urls.length) + urls.length) % urls.length;
      mAudio.src = urls[mIdx];
      mAudio.volume = musicVol;
      var pr = mAudio.play();
      if (pr && pr.catch) pr.catch(function () {});
    });
  }
  function musicPlay() {
    if (!mpack) return;
    mWant = true;
    if (!mAudio) {
      mAudio = new Audio();
      mAudio.addEventListener('ended', function () { mErr = 0; musicPlayAt(mIdx + 1); });
      mAudio.addEventListener('error', function () {   /* canción dañada: salta a la siguiente, sin entrar en bucle si fallan todas */
        if (!mWant || !mAudio.getAttribute('src')) return;
        if (++mErr > mpack.tracks.length) { musicStop(); return; }
        musicPlayAt(mIdx + 1);
      });
    }
    mAudio.volume = musicVol;
    if (mAudio.getAttribute('src')) { var pr = mAudio.play(); if (pr && pr.catch) pr.catch(function () {}); }   /* reanuda donde iba */
    else musicPlayAt(0);
  }
  function musicPause() { mWant = false; if (mAudio) mAudio.pause(); }
  function musicStop() {
    mWant = false; mIdx = 0; mErr = 0;
    if (mAudio) { mAudio.pause(); try { mAudio.removeAttribute('src'); mAudio.load(); } catch (e) {} }
  }
  var musicState = 'idle';   /* último estado avisado (de un jugador o de Multijugador) */
  function musicSync(st) {
    musicState = st;
    if (!mpack) return;
    if (st === 'playing' || st === 'between') musicPlay();
    else if (st === 'paused') musicPause();
    else musicStop();
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { if (mAudio) mAudio.pause(); stopPreview(); }
    else if (mpack && mWant && (musicState === 'playing' || musicState === 'between') && mAudio && mAudio.getAttribute('src')) { var pr = mAudio.play(); if (pr && pr.catch) pr.catch(function () {}); }
  });

  /* Escucha previa (creador e inventario): un solo reproductor, se detiene al cerrar la tienda o al cambiar de panel. */
  function stopPreview() {
    if (prevAudio) { prevAudio.pause(); prevAudio.removeAttribute('src'); }
    if (prevUrl) { URL.revokeObjectURL(prevUrl); prevUrl = ''; }
    document.querySelectorAll('.prev-on').forEach(function (b) { b.classList.remove('prev-on'); b.textContent = '▶'; });
  }
  function previewBlob(blob, btn) {
    var was = btn.classList.contains('prev-on');
    stopPreview();
    if (was || !blob) return;
    if (!prevAudio) { prevAudio = new Audio(); prevAudio.addEventListener('ended', stopPreview); }
    prevUrl = URL.createObjectURL(blob);
    prevAudio.src = prevUrl;
    prevAudio.volume = musicVol;
    btn.classList.add('prev-on');
    btn.textContent = '■';
    var pr = prevAudio.play();
    if (pr && pr.catch) pr.catch(function () { stopPreview(); });
  }
  $('shop-dialog').addEventListener('close', stopPreview);

  function applyMpack() {
    var was = mpack && mpack.id;
    mpack = findIn(mpacks, mpackId);
    if (!mpack) mpackId = '';
    mUrlsP = null; mUrlsFor = '';
    musicStop();
    $('music-box').hidden = !mpack;
    $('music-note').textContent = mpack ? 'Pack «' + mpack.name + '» equipado: suena mientras juegas.' : '';
    if (mpack && (musicState === 'playing' || musicState === 'between')) musicPlay();
    return was;
  }
  function findIn(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function mpacksInit() {
    try {
      var arr = JSON.parse(load(MPACKS_KEY) || '[]');
      mpacks = Array.isArray(arr) ? arr.filter(validMpack) : [];
    } catch (e) { mpacks = []; }
    mpackId = load(MPACK_ON_KEY) || '';
    var v = parseInt(load(MUSIC_VOL_KEY), 10);
    if (v >= 0 && v <= 100) musicVol = v / 100;
    $('music-vol').value = Math.round(musicVol * 100);
    $('music-out').textContent = Math.round(musicVol * 100) + '%';
    applyMpack();
  }
  $('music-vol').addEventListener('input', function () {
    musicVol = parseInt($('music-vol').value, 10) / 100;
    $('music-out').textContent = $('music-vol').value + '%';
    store(MUSIC_VOL_KEY, $('music-vol').value);
    if (mAudio) mAudio.volume = musicVol;
    if (prevAudio) prevAudio.volume = musicVol;
  });

  /* --- Tienda --- */
  function renderMpackShop() {
    $('mus-price').innerHTML = chipHtml(COIN_SVG, MPACK_COINS) + chipHtml(GEM_SVG, MPACK_GEMS);
    var needC = Math.max(0, MPACK_COINS - saved(COINS_KEY)), needG = Math.max(0, MPACK_GEMS - saved(GEMS_KEY));
    var lack = needC > 0 || needG > 0, parts = [];
    if (needC) parts.push(needC + (needC === 1 ? ' moneda' : ' monedas'));
    if (needG) parts.push(needG + (needG === 1 ? ' diamante' : ' diamantes'));
    $('mus-price').classList.toggle('lack', lack);
    $('mus-lack').hidden = !lack;
    $('mus-lack').textContent = lack ? 'Te faltan ' + parts.join(' y ') + '. Puedes preparar tu pack mientras tanto.' : '';
  }

  /* --- Creador --- */
  function musMsg(text, good) {
    var m = $('mus-msg');
    m.textContent = text || '';
    m.classList.toggle('ok', !!good);
  }
  function renderMusRows() {
    var box = $('mus-rows');
    box.textContent = '';
    mdraft.files.forEach(function (f, i) {
      var row = el('div', 'snd-row filled'), info = el('div', 'snd-row-info'), acts = el('div', 'snd-row-acts');
      info.appendChild(el('b', '', (i + 1) + '. ' + mdraft.names[i]));
      info.appendChild(el('small', '', fmtDur(mdraft.durs[i]) + ' · ' + (f.size / 1048576).toFixed(1) + ' MB'));
      var test = el('button', 'back', '▶');
      test.type = 'button';
      test.setAttribute('aria-label', 'Escuchar la canción ' + (i + 1));
      test.addEventListener('click', function () { previewBlob(f, test); });
      var del = el('button', 'back', '✕');
      del.type = 'button';
      del.setAttribute('aria-label', 'Quitar la canción ' + (i + 1));
      del.addEventListener('click', function () { stopPreview(); mdraft.files.splice(i, 1); mdraft.names.splice(i, 1); mdraft.durs.splice(i, 1); musMsg(''); renderMusRows(); });
      acts.appendChild(test);
      acts.appendChild(del);
      row.appendChild(info);
      row.appendChild(acts);
      box.appendChild(row);
    });
    $('mus-count').textContent = mdraft.files.length + '/' + MPACK_MAX_TRACKS;
    $('mus-add').hidden = mdraft.files.length >= MPACK_MAX_TRACKS;
    $('mus-buy').textContent = 'Comprar por ' + MPACK_COINS + ' monedas y ' + MPACK_GEMS + ' diamantes';
  }
  function openMusCreator() {
    stopPreview();
    mdraft = { name: '', files: [], names: [], durs: [] };
    $('mus-name').value = '';
    $('mus-name-count').textContent = '0/' + MPACK_NAME_MAX;
    musMsg('');
    renderMusRows();
    showPanel('muscreate');
  }
  /* Comprueba que el navegador pueda leer el archivo y obtiene su duración. */
  function probeAudio(file) {
    return new Promise(function (ok, fail) {
      var url = URL.createObjectURL(file), a = new Audio(), done = false;
      function end(good, v) { if (done) return; done = true; clearTimeout(t); a.removeAttribute('src'); URL.revokeObjectURL(url); good ? ok(v) : fail(v); }
      var t = setTimeout(function () { end(false); }, 8000);
      a.preload = 'metadata';
      a.addEventListener('loadedmetadata', function () { end(true, isFinite(a.duration) ? a.duration : 0); });
      a.addEventListener('error', function () { end(false); });
      a.src = url;
    });
  }
  function addSongs(files) {
    var room = MPACK_MAX_TRACKS - mdraft.files.length;
    if (room <= 0) { musMsg('Ya tienes ' + MPACK_MAX_TRACKS + ' canciones, el máximo.'); return; }
    var list = files.slice(0, room), skipped = files.length - list.length, msgs = [];
    musMsg('Revisando…', true);
    list.reduce(function (chain, f) {
      return chain.then(function () {
        var name = String(f.name || 'audio').slice(0, 40);
        if (!f.size) { msgs.push('«' + name + '» está vacío.'); return; }
        if (f.size > MPACK_MAX_BYTES) { msgs.push('«' + name + '» pesa ' + (f.size / 1048576).toFixed(1) + ' MB; el máximo es ' + (MPACK_MAX_BYTES / 1048576) + ' MB.'); return; }
        return probeAudio(f).then(function (d) { mdraft.files.push(f); mdraft.names.push(name); mdraft.durs.push(d); }, function () { msgs.push('No se pudo leer «' + name + '». Prueba con un MP3, M4A, WAV u OGG.'); });
      });
    }, Promise.resolve()).then(function () {
      if (skipped > 0) msgs.push('Solo caben ' + MPACK_MAX_TRACKS + ' canciones: se omitieron ' + skipped + '.');
      musMsg(msgs.join(' '));
      renderMusRows();
    });
  }
  function buyMpack() {
    var name = mdraft.name.replace(/\s+/g, ' ').trim().slice(0, MPACK_NAME_MAX);
    if (!name) { musMsg('Ponle un nombre al pack.'); $('mus-name').focus(); return; }
    if (!mdraft.files.length) { musMsg('Elige al menos una canción de tus archivos.'); return; }
    var coins = saved(COINS_KEY), gems = saved(GEMS_KEY);
    if (coins < MPACK_COINS || gems < MPACK_GEMS) {
      var f = [];
      if (coins < MPACK_COINS) f.push((MPACK_COINS - coins) + (MPACK_COINS - coins === 1 ? ' moneda' : ' monedas'));
      if (gems < MPACK_GEMS) f.push((MPACK_GEMS - gems) + (MPACK_GEMS - gems === 1 ? ' diamante' : ' diamantes'));
      musMsg('No te alcanza: te faltan ' + f.join(' y ') + '.');
      return;
    }
    stopPreview();
    var id = newPackId(), entries = mdraft.files.map(function (b, i) { return { key: 'musica/' + id + '/' + i, blob: b }; });
    var tracks = mdraft.names.map(function (n, i) { return { n: n, d: Math.round(mdraft.durs[i] || 0) }; });
    var btn = $('mus-buy');
    btn.disabled = true;
    musMsg('Guardando…', true);
    /* Primero se guarda el audio y los datos; solo si todo salió bien se cobra. */
    blobPutAll(entries).then(function () {
      var next = mpacks.concat([{ id: id, name: name, tracks: tracks }]);
      if (!saveMpacks(next)) { blobDelAll(entries.map(function (e) { return e.key; })); throw new Error('espacio'); }
      mpacks = next;
      store(COINS_KEY, coins - MPACK_COINS);
      store(GEMS_KEY, gems - MPACK_GEMS);
      showWallet();
      mdraft = { name: '', files: [], names: [], durs: [] };
      setTab('inv', '¡Compraste «' + name + '»! Equípalo cuando quieras.');
    }).catch(function () {
      musMsg('No hay espacio o permiso para guardar audio en este dispositivo. No se ha cobrado nada.');
    }).then(function () { btn.disabled = false; });
  }

  /* --- Inventario --- */
  var NOTE_SVG = '<svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>';
  function mpackCard(k) {
    var on = mpackId === k.id, card = el('div', 'inv-card' + (on ? ' on' : '')), ico = el('div', 'snd-ico'), info = el('div', 'inv-info');
    ico.setAttribute('aria-hidden', 'true');
    ico.innerHTML = NOTE_SVG;
    info.appendChild(el('b', '', k.name));
    k.tracks.forEach(function (t, i) {
      var row = el('div', 'snd-mini'), pl = el('button', 'back', '▶');
      row.appendChild(el('span', '', (i + 1) + '. ' + t.n + (t.d ? ' (' + fmtDur(t.d) + ')' : '')));
      pl.type = 'button';
      pl.setAttribute('aria-label', 'Escuchar ' + t.n);
      pl.addEventListener('click', function () { blobGet('musica/' + k.id + '/' + i).then(function (b) { previewBlob(b, pl); }).catch(function () {}); });
      row.appendChild(pl);
      info.appendChild(row);
    });
    var btn = el('button', 'equip', on ? 'Quitar' : 'Equipar');
    btn.type = 'button';
    btn.setAttribute('aria-label', (on ? 'Quitar ' : 'Equipar ') + k.name);
    btn.addEventListener('click', function () {
      mpackId = on ? '' : k.id;
      store(MPACK_ON_KEY, mpackId);
      stopPreview();
      applyMpack();
      renderInventory();
      $('inv-note').textContent = on ? '«' + k.name + '» quitado.' : '«' + k.name + '» equipado. Suena mientras juegas.';
    });
    info.appendChild(btn);
    card.appendChild(ico);
    card.appendChild(info);
    return card;
  }

  $('mus-open').addEventListener('click', openMusCreator);
  $('mus-back').addEventListener('click', function () { stopPreview(); setTab('shop'); });
  $('mus-name').addEventListener('input', function () {
    mdraft.name = $('mus-name').value;
    $('mus-name-count').textContent = mdraft.name.length + '/' + MPACK_NAME_MAX;
  });
  $('mus-add').addEventListener('click', function () { $('mus-file').value = ''; $('mus-file').click(); });
  $('mus-file').addEventListener('change', function (e) { addSongs(Array.prototype.slice.call(e.target.files || [])); });
  $('mus-buy').addEventListener('click', buyMpack);

  /* ---------- insignias ---------- */
  /* Se cuentan TODOS los niveles completados (Pares, Dos colores y Reacción; Zen no tiene niveles), sin importar el modo.
     Bronce 100 · Plata 200 · Oro 500 · Diamante 1000 y, además, la insignia «Prestigio»: la primera a los 1100 niveles
     (PRESTIGE.first) y después una por cada 1000 (2000 = 2, 3000 = 3…).
     BADGE_SEEN_KEY guarda el total en la última entrega, así cada insignia se celebra una sola vez.
     Colores: hi/mid/lo = metal, rim = contorno oscuro, gem* = gema; wl = nivel de alas (0 = sin alas); sym = I, II, III, gem o star. */
  var BADGE_TIERS = [
    { id: 'bronce',   name: 'Bronce',   at: 100,  sym: 'I',    wl: 0, hi: '#F8C393', mid: '#C97D3A', lo: '#7A4318', rim: '#41210E', gem: '#FFAA3C', gemHi: '#FFE3AE', gemLo: '#B35A12' },
    { id: 'plata',    name: 'Plata',    at: 200,  sym: 'II',   wl: 0, hi: '#FFFFFF', mid: '#C4CBD5', lo: '#76818F', rim: '#323945', gem: '#35CFC6', gemHi: '#C4FFF8', gemLo: '#127E7A' },
    { id: 'oro',      name: 'Oro',      at: 500,  sym: 'III',  wl: 1, hi: '#FFF0A0', mid: '#F2B722', lo: '#97650A', rim: '#533500', gem: '#FFE48A', gemHi: '#FFFFFF', gemLo: '#C7921A' },
    { id: 'diamante', name: 'Diamante', at: 1000, sym: 'gem',  wl: 2, hi: '#E6F9FF', mid: '#62CDF5', lo: '#1B6EAB', rim: '#0B3254', gem: '#9BEBFF', gemHi: '#FFFFFF', gemLo: '#1E8FD0' }
  ];
  var PRESTIGE = { id: 'prestigio', name: 'Prestigio', per: 1000, first: 1100, sym: 'star', wl: 3,
    hi: '#EFCBFF', mid: '#A85FE6', lo: '#582096', rim: '#29104A', gem: '#FF84DC', gemHi: '#FFD6F4', gemLo: '#B5329A',
    wing: { hi: '#FFF0A0', mid: '#F2B722', lo: '#97650A', rim: '#533500' } };   /* alas y laurel dorados sobre el cuerpo morado */
  /* Prestigios conseguidos con «t» niveles, y niveles que pide el número «k». */
  function prestigeCount(t) { return t < PRESTIGE.first ? 0 : Math.max(1, Math.floor(t / PRESTIGE.per)); }
  function prestigeAt(k) { return k <= 1 ? PRESTIGE.first : k * PRESTIGE.per; }
  /* Foto y marco del perfil (aún sin selector: ver renderProfileHead). */
  var PHOTO_KEY = PREFIX + 'foto-perfil', FRAME_KEY = PREFIX + 'marco-perfil';
  var totalLevels = 0;   /* = reg.tot; se completa al descifrar el registro */
  var badgeUid = 0, awardQueue = [];

  /* ---------- foto de perfil, marcos y títulos ---------- */
  /* FOTO: se sube desde el Perfil con el mismo proceso que las imágenes de las skins (readImage: recorte cuadrado y reducción)
     y se guarda solo en este dispositivo en PHOTO_KEY como data-URL.
     MARCOS y TÍTULOS: cada uno se desbloquea al conseguir una insignia (need = id de BADGE_TIERS) o está disponible desde el inicio
     (need = ''). Solo se guarda el equipado: FRAME_KEY ('' = sin marco) y TITLE_KEY (sin valor = «Principiante»; '' = sin título).
     Para añadir uno: una entrada en FRAMES o TITLES y, si es un marco, su CSS  .avatar[data-frame="id"]  en styles.css.
     Se ven en el Perfil y se equipan en Tienda → pestaña «Marcos y títulos». */
  var TITLE_KEY = PREFIX + 'titulo-perfil', PHOTO_PX = 256;
  var XT_LEVEL = 300;   /* «PENDEJO!»: perder habiendo pasado este nivel */
  var PHOTO_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/;
  /* Un marco por cada rango (insignia): se desbloquea en el mismo momento que la insignia. «prestigio» se abre con la primera (1100 niveles). */
  var FIRE_STREAK = 5, ICE_LEVELS = 100, NEON_PRICE = 500, RIVAL_GAMES = 10, LOSE_STREAK = 5, PERFECT_LEVEL = 500, EAGLE_LEVEL = 400, STREAK_FRAME = 30;
  var FRAMES = [
    { id: 'bronce', name: 'Marco de Bronce', short: 'Bronce', need: 'bronce' },
    { id: 'plata', name: 'Marco de Plata', short: 'Plata', need: 'plata' },
    { id: 'oro', name: 'Marco de Oro', short: 'Oro', need: 'oro' },
    { id: 'diamante', name: 'Marco de Diamante', short: 'Diamante', need: 'diamante' },
    { id: 'prestigio', name: 'Marco de Prestigio', short: 'Prestigio', need: 'prestigio' },
    { id: 'fuego', name: 'Marco de Fuego', short: 'Fuego', need: 'x:fuego', how: 'Gana ' + FIRE_STREAK + ' partidas seguidas en Multijugador.' },
    { id: 'hielo', name: 'Marco de Hielo', short: 'Hielo', need: 'x:hielo', how: 'Completa ' + ICE_LEVELS + ' niveles en Reacción.' },
    { id: 'arcoiris', name: 'Marco Arcoíris', short: 'Arcoíris', need: 'x:arcoiris', how: 'Juega todos los modos.' },
    { id: 'doble', name: 'Marco Doble', short: 'Doble', need: 'x:doble', how: 'Lleguen los dos al nivel ' + DUO_LEVEL + ' en Multijugador.' },
    { id: 'neon', name: 'Marco Neón', short: 'Neón', need: 'x:neon', how: 'Cómpralo con diamantes.', gems: NEON_PRICE },
    { id: 'constancia', name: 'Marco Constancia', short: 'Constancia', need: 'x:constancia', how: 'Completa el reto diario ' + STREAK_FRAME + ' días seguidos.' },
    { id: 'navidad', name: 'Marco Navideño', short: 'Navidad', need: 'x:navidad', how: 'Juega entre el 15 de diciembre y el 6 de enero.' }
  ];
  /* need: id de una insignia (se abre con ella) o «x:<id>» = logro guardado en reg.xt. `how` = cómo se consiguió: solo se enseña cuando ya es tuyo. */
  var TITLES = [
    { id: 'principiante', name: 'Principiante', short: 'Principiante', need: '' },
    { id: 'ojalata', name: 'Hombre de ojalata', short: 'Hombre de ojalata', need: 'plata' },
    { id: 'dorado', name: 'El dorado', short: 'El dorado', need: 'oro' },
    { id: 'adiamantado', name: 'Adiamantado', short: 'Adiamantado', need: 'diamante' },
    { id: 'fan', name: 'Verdadero fan', short: 'Verdadero fan', need: 'prestigio' },
    { id: 'pendejo', name: 'PENDEJO!', short: 'PENDEJO!', need: 'x:pendejo', how: 'Lo conseguiste al perder una partida después de pasar el nivel ' + XT_LEVEL + '.' },
    { id: 'disenador', name: 'Diseñador', short: 'Diseñador', need: 'x:disenador', how: 'Lo conseguiste al tener 5 skins.' },
    { id: 'sixseven', name: 'six seven', short: 'six seven', need: 'n:67', how: 'Llegaste al nivel 67 en una sola partida.' },
    { id: 'generacion', name: 'Primera generación', short: 'Primera generación', need: 'n:151', how: 'Llegaste al nivel 151 en una sola partida.' },
    { id: 'bendito', name: 'Gracias a dios llegué', short: 'Gracias a dios llegué', need: 'n:666', how: 'Llegaste al nivel 666 en una sola partida.' },
    { id: 'micasatio', name: 'MI CASA TIO', short: 'MI CASA TIO', need: 'n:777', how: 'Llegaste al nivel 777 en una sola partida.' },
    { id: 'historia', name: 'Para entender la historia...', short: 'Para entender la historia...', need: 't:1983', how: 'Llegaste a 1983 niveles en total.' },
    { id: 'biscochologo', name: 'BISCOCHOLOGO', short: 'BISCOCHOLOGO', need: 't:2000', how: 'Llegaste a Prestigio 2 (2000 niveles en total).' },
    { id: 'heroico', name: 'HEROICO', short: 'HEROICO', need: 't:3000', how: 'Llegaste a Prestigio 3 (3000 niveles en total).' },
    { id: 'pasado', name: 'OOOH ME LO HE PASADO', short: 'OOOH ME LO HE PASADO', need: 't:5020', how: 'Llegaste a 5020 niveles en total.' },
    { id: 'zenpaz', name: 'Nalie me lobala mi paz', short: 'Nalie me lobala mi paz', need: 'x:zen', how: 'Jugaste 10 minutos en total en el modo Zen.' },
    { id: 'amiguis', name: 'Amiguis', short: 'Amiguis', need: 'x:amiguis', how: 'Los dos llegaron al nivel 1 en Multijugador local.' },
    { id: 'mejores', name: 'Mejores amigos', short: 'Mejores amigos', need: 'x:mejores', how: 'Los dos llegaron al nivel ' + DUO_LEVEL + ' en Multijugador local.' },
    /* Online todavía no existe: estos dos quedan bloqueados hasta que multijugador llame a lograr('autismo' / 'distancia'). */
    { id: 'autismo', name: 'Amigos de autismo', short: 'Amigos de autismo', need: 'x:autismo', how: 'Los dos llegaron al nivel 1 en Multijugador online.' },
    { id: 'distancia', name: 'Relación a distancia', short: 'Relación a distancia', need: 'x:distancia', how: 'Los dos llegaron al nivel ' + DUO_LEVEL + ' en Multijugador online.' },
    { id: 'parpadeo', name: 'Ni parpadeó', short: 'Ni parpadeó', need: 'x:parpadeo', how: 'Completaste un nivel de Pares en menos de 3 segundos.' },
    { id: 'pelo', name: 'Por un pelo', short: 'Por un pelo', need: 'x:pelo', how: 'Completaste un nivel con menos de medio segundo restante.' },
    { id: 'intocable', name: 'Intocable', short: 'Intocable', need: 'x:intocable', how: 'Llegaste al nivel ' + PERFECT_LEVEL + ' sin equivocarte.' },
    { id: 'buho', name: 'Búho', short: 'Búho', need: 'x:buho', how: 'Jugaste de madrugada, entre las 3 y las 6.' },
    { id: 'rivalidad', name: 'Rivalidad', short: 'Rivalidad', need: 'x:rivalidad', how: 'Jugaste ' + RIVAL_GAMES + ' partidas online con la misma persona.' },
    { id: 'dejeganar', name: 'Me dejé ganar', short: 'Me dejé ganar', need: 'x:dejeganar', how: 'Perdiste ' + LOSE_STREAK + ' partidas seguidas en Multijugador.' },
    { id: 'millonario', name: 'Millonario', short: 'Millonario', need: 'x:millonario', how: 'Tuviste 100 000 monedas.' },
    { id: 'multimillonario', name: 'Multimillonario', short: 'Multimillonario', need: 'x:multimillonario', how: 'Tuviste un millón de monedas.' },
    { id: 'aguila', name: 'Vista de águila', short: 'Vista de águila', need: 'x:aguila', how: 'Llegaste al nivel ' + EAGLE_LEVEL + ' en Intruso sin equivocarte.' },
    { id: 'palacio', name: 'Palacio mental', short: 'Palacio mental', need: 'x:palacio', how: 'Completaste un nivel de Memoria en Extremo sin equivocarte.' }
  ];
  var ZEN_SECONDS = 600;
  /* Logro (título o marco) que se guarda en reg.xt y avisa la primera vez. */
  function lograr(id) {
    if (!reg.xt || reg.xt[id]) return;
    reg.xt[id] = true; saveRegistro();
    announceTitle(id);
    var f = findCosm(FRAMES, id);
    if (f) toast('Nuevo marco: «' + f.name + '». Equípalo en Tienda → Marcos y títulos.');
  }
  /* Progreso sencillo para algunos logros (modos jugados, niveles de Reacción, rachas, rivales). */
  function progreso() { try { var o = JSON.parse(load(PREFIX + 'logros')); if (o && typeof o === 'object') return o; } catch (e) {} return {}; }
  function guardarProgreso(o) { store(PREFIX + 'logros', JSON.stringify(o)); }
  function logrosAlEmpezar(nivel, errores) {
    var d = new Date(), h = d.getHours(), mes = d.getMonth(), dia = d.getDate();
    if (h >= 3 && h < 6) lograr('buho');
    if ((mes === 11 && dia >= 15) || (mes === 0 && dia <= 6)) lograr('navidad');
    if (nivel >= PERFECT_LEVEL && errores === 0) lograr('intocable');
    if (modeKey === 'intruso' && nivel >= EAGLE_LEVEL && errores === 0) lograr('aguila');
    var p = progreso(), j = p.modos || (p.modos = {});
    if (!j[modeKey]) { j[modeKey] = 1; guardarProgreso(p); }
    if (MODES.every(function (m) { return !m.available || j[m.id]; })) lograr('arcoiris');
  }
  function logrosAlCompletar(tardado, sobrante, fallos) {
    if (modeKey === 'memoria' && diffKey === 'extremo' && fallos === 0) lograr('palacio');
    if (modeKey === 'clasico' && tardado < 3) lograr('parpadeo');
    if (sobrante < 0.5) lograr('pelo');
    if (modeKey !== 'reaccion') return;
    var p = progreso();
    p.react = (p.react || 0) + 1;
    guardarProgreso(p);
    if (p.react >= ICE_LEVELS) lograr('hielo');
  }
  /* Fin de un enfrentamiento de Multijugador (una partida o una serie). res: 'g' gané, 'p' perdí, 'e' empate. rival: nombre (solo online). */
  function finEnfrentamiento(res, rival) {
    var p = progreso();
    p.ganadas = res === 'g' ? (p.ganadas || 0) + 1 : 0;
    p.perdidas = res === 'p' ? (p.perdidas || 0) + 1 : 0;
    if (rival) {
      var k = 'r:' + rival.toLowerCase(), t = p.rivales || (p.rivales = {});
      t[k] = (t[k] || 0) + 1;
      if (t[k] >= RIVAL_GAMES) lograr('rivalidad');
    }
    guardarProgreso(p);
    if (p.ganadas >= FIRE_STREAK) lograr('fuego');
    if (p.perdidas >= LOSE_STREAK) lograr('dejeganar');
  }
  function revisarDinero() {
    if (saved(COINS_KEY) >= 100000) lograr('millonario');
    if (saved(COINS_KEY) >= 1000000) lograr('multimillonario');
  }
  /* Aviso al conseguir un título (también en plena partida: no tapa el tablero ni se puede tocar). */
  function toast(text) {
    var t = el('div', 'toast', text);
    $('toasts').appendChild(t);
    setTimeout(function () { t.classList.add('out'); setTimeout(function () { t.remove(); }, 400); }, 5200);
  }
  function announceTitle(id) { var c = findCosm(TITLES, id); if (c) toast('Nuevo título: «' + c.name + '». Equípalo en Tienda → Marcos y títulos.'); }
  /* Títulos «n:» y «t:» (nivel en una partida / niveles en total): se avisa al cruzar el umbral. */
  function announceCross(kind, before, after) {
    TITLES.forEach(function (c) {
      var m = /^([nt]):(\d+)$/.exec(c.need || ''), n = m ? parseInt(m[2], 10) : 0;
      if (m && m[1] === kind && before < n && after >= n) announceTitle(c.id);
    });
  }
  function xtSkins(loud) {   /* «Diseñador»: 5 skins */
    if (skins.length >= 5 && reg.xt && !reg.xt.disenador) { reg.xt.disenador = true; saveRegistro(); if (loud) announceTitle('disenador'); }
  }
  /* «Nalie me lobala mi paz»: 10 minutos en total jugando Zen. Cuenta segundos de partida Zen en marcha y con la app a la vista. */
  var zenDirty = false;
  setInterval(function () {
    if (!regReady) return;
    if (solo.estado() === 'playing' && isZen() && !document.hidden) {
      reg.zs += 1; zenDirty = true;
      if (reg.zs >= ZEN_SECONDS && !reg.xt.zen) { reg.xt.zen = true; saveRegistro(); zenDirty = false; announceTitle('zenpaz'); }
      else if (reg.zs % 15 === 0) { saveRegistro(); zenDirty = false; }
    } else if (zenDirty) { saveRegistro(); zenDirty = false; }
  }, 1000);
  function findCosm(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function badgeTier(id) { return id === PRESTIGE.id ? { id: PRESTIGE.id, name: PRESTIGE.name, at: PRESTIGE.first } : findCosm(BADGE_TIERS, id); }
  function cosmUnlocked(c) {
    if (!c.need) return true;
    var sp = /^([xnt]):(.+)$/.exec(c.need);   /* x: logro guardado en reg.xt · n: nivel máximo en una partida (reg.niv) · t: niveles en total */
    if (sp) return sp[1] === 'x' ? !!(reg.xt && reg.xt[sp[2]]) : (sp[1] === 'n' ? reg.niv : totalLevels) >= parseInt(sp[2], 10);
    var t = badgeTier(c.need);
    return !!t && totalLevels >= t.at;
  }
  /* Lo equipado solo vale si sigue desbloqueado (p. ej. tras cerrar sesión el progreso vuelve a 0). */
  function equippedFrameId() { var id = load(FRAME_KEY) || '', c = findCosm(FRAMES, id); return c && cosmUnlocked(c) ? id : ''; }
  function equippedTitleId() {
    var v = load(TITLE_KEY);
    if (v === null) v = 'principiante';
    var c = findCosm(TITLES, v);
    return c && cosmUnlocked(c) ? v : '';
  }
  function profilePhoto() { var p = load(PHOTO_KEY) || ''; return PHOTO_RE.test(p) ? p : ''; }
  function paintAvatar(node, photo, frame) {
    if (photo) { node.style.backgroundImage = 'url("' + photo + '")'; node.classList.add('has-photo'); }
    else { node.style.backgroundImage = ''; node.classList.remove('has-photo'); }
    node.setAttribute('data-frame', frame || '');
  }
  /* El botón de Perfil de arriba es un avatar pequeño: muestra tu foto y tu marco. */
  function paintMiniAvatar() { paintAvatar($('badges-open'), profilePhoto(), equippedFrameId()); }

  /* Devuelve false solo si el dispositivo NO tiene espacio (como saveSkins). */
  function savePhoto(url) {
    try { localStorage.setItem(PHOTO_KEY, url); mem[PHOTO_KEY] = url; return true; } catch (e) {}
    try { localStorage.setItem(PREFIX + 'test', '1'); localStorage.removeItem(PREFIX + 'test'); return false; } catch (e2) {}
    mem[PHOTO_KEY] = url;
    return true;
  }
  function photoMsg(text, isError) { var m = $('photo-msg'); m.textContent = text || ''; m.classList.toggle('ok', !isError); }
  $('photo-btn').addEventListener('click', function () { $('photo-file').value = ''; $('photo-file').click(); });
  $('photo-file').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0];
    if (!f) return;
    photoMsg('Procesando la imagen…', false);
    readImage(f, PHOTO_PX).then(function (url) {
      if (!PHOTO_RE.test(url)) { photoMsg('No se pudo usar esa imagen. Prueba con otra.', true); return; }
      if (!savePhoto(url)) { photoMsg('No hay espacio en este dispositivo para guardar la foto.', true); return; }
      renderProfileHead();
      photoMsg('Foto actualizada.', false);
    }, function () { photoMsg('No se pudo leer esa imagen. Prueba con un JPG, PNG o WebP.', true); });
  });
  $('photo-del').addEventListener('click', function () {
    store(PHOTO_KEY, '');
    renderProfileHead();
    photoMsg('Foto quitada.', false);
  });

  /* Tarjeta de la pestaña «Marcos y títulos». kind = 'frame' | 'title'. */
  function cosmCard(kind, c) {
    var open = cosmUnlocked(c), on = (kind === 'frame' ? equippedFrameId() : equippedTitleId()) === c.id;
    var card = el('div', 'inv-card cos' + (on ? ' on' : '') + (open ? '' : ' locked')), info = el('div', 'inv-info');
    if (kind === 'frame') {   /* vista previa: tu foto (o tu inicial) con ese marco */
      var pv = el('div', 'avatar sm');
      pv.appendChild(el('span', 'av-letter', (reg.nom || 'J').charAt(0).toUpperCase()));
      pv.setAttribute('aria-hidden', 'true');
      paintAvatar(pv, profilePhoto(), c.id);
      card.appendChild(pv);
      info.appendChild(el('b', '', c.name));
    } else {
      var pill = el('span', 'title-pill', c.name);
      pill.setAttribute('data-title', c.id);
      info.appendChild(pill);
    }
    var t = c.need && !/^[xnt]:/.test(c.need) ? badgeTier(c.need) : null, why;
    if (!c.need) why = 'Disponible desde el inicio.';
    else if (kind === 'title' && !open) why = 'Título secreto: sigue jugando para descubrir cómo conseguirlo.';   /* el método solo se enseña cuando ya lo tienes */
    else if (open) why = t ? 'Desbloqueado con la insignia de ' + t.name + '.' : c.how;
    else if (!t) why = c.gems ? 'Precio: ' + c.gems + ' diamantes.' : c.how;
    else why = 'Se desbloquea con la insignia de ' + t.name + ' (' + t.at + ' niveles). Te faltan ' + (t.at - totalLevels) + '.';
    info.appendChild(el('p', '', why));
    var compra = !open && c.gems;
    var btn = el('button', 'equip', compra ? 'Comprar' : !open ? 'Bloqueado' : on ? 'Quitar' : 'Equipar');
    btn.type = 'button';
    btn.disabled = !open && !(compra && saved(GEMS_KEY) >= c.gems);
    btn.setAttribute('aria-label', (!open ? 'Bloqueado: ' : on ? 'Quitar ' : 'Equipar ') + c.name);
    btn.addEventListener('click', function () {
      if (compra) {
        if (reg.xt[c.id] || saved(GEMS_KEY) < c.gems) return;
        store(GEMS_KEY, saved(GEMS_KEY) - c.gems);
        lograr(c.id); showWallet();
      }
      store(kind === 'frame' ? FRAME_KEY : TITLE_KEY, on ? '' : c.id);
      renderProfileHead();
      renderCosmetics(on ? '«' + c.name + '» quitado.' : '«' + c.name + '» equipado.');
    });
    info.appendChild(btn);
    card.appendChild(info);
    return card;
  }
  function renderCosmetics(note) {
    var f = $('frame-list'), t = $('title-list');
    f.textContent = ''; t.textContent = '';
    FRAMES.forEach(function (c) { f.appendChild(cosmCard('frame', c)); });
    TITLES.forEach(function (c) { t.appendChild(cosmCard('title', c)); });
    $('cosm-note').textContent = note || '';
  }
  /* Desde el Perfil: cierra el Perfil y abre la tienda en la pestaña de marcos y títulos. */
  function openCosmetics() {
    var p = $('badges-dialog');
    if (p.close) p.close(); else p.removeAttribute('open');
    setTab('cosm');
    resumeCtx();
    var d = $('shop-dialog');
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
  }
  $('cosm-marco').addEventListener('click', openCosmetics);
  $('cosm-titulo').addEventListener('click', openCosmetics);

  /* ---------- registro cifrado ("carpeta" de progreso) ---------- */
  /* Guarda el nivel máximo alcanzado (niv), los niveles pasados en total (tot) y el puntaje máximo (pts), cifrado con AES-GCM
     (clave derivada con PBKDF2 de un secreto de la app + una sal aleatoria de esta instalación). El cifrado autentica el dato:
     si alguien edita el texto guardado, no se puede descifrar y el registro se reinicia. Es protección contra ediciones
     casuales, no contra alguien que desmonte la app (la clave vive en el propio juego).
     Antes de descifrar, los cambios se acumulan en `reg` y luego se fusionan (niv/pts: el mayor; tot: se suman). */
  var REG_KEY = PREFIX + 'registro', REG_SALT_KEY = PREFIX + 'registro-sal', REG_SECRET = 'pares-de-color/registro/v1';
  var reg = { niv: 0, tot: 0, pts: 0, nom: '', ses: '', skip: false, xt: {}, zs: 0 }, regReady = false, regChain = Promise.resolve(), regTimer = 0, regKeyP = null;
  var hasSubtle = !!(window.crypto && crypto.subtle && window.TextEncoder);

  function toB64(bytes) { var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s); }
  function fromB64(str) { var s = atob(str), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }
  function regSalt() {
    var v = load(REG_SALT_KEY);
    if (v) { try { return fromB64(v); } catch (e) {} }
    var salt = new Uint8Array(16);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(salt); else for (var i = 0; i < 16; i++) salt[i] = Math.floor(Math.random() * 256);
    store(REG_SALT_KEY, toB64(salt));
    return salt;
  }
  function regCryptoKey() {
    if (!regKeyP) {
      var enc = new TextEncoder(), salt = regSalt();
      regKeyP = crypto.subtle.importKey('raw', enc.encode(REG_SECRET), 'PBKDF2', false, ['deriveKey'])
        .then(function (base) {
          return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: 100000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
        });
    }
    return regKeyP;
  }
  /* Sin Web Crypto (WebView muy antiguo) se usa un ofuscado XOR con la misma sal: peor, pero nunca queda en texto plano. */
  function xorBytes(bytes) {
    var key = new TextEncoder().encode(REG_SECRET + toB64(regSalt())), out = new Uint8Array(bytes.length);
    for (var i = 0; i < bytes.length; i++) out[i] = bytes[i] ^ key[i % key.length] ^ ((i * 31) & 255);
    return out;
  }
  function regEncrypt(text) {
    if (!hasSubtle) return Promise.resolve('x1.' + toB64(xorBytes(new TextEncoder().encode(text))));
    var iv = new Uint8Array(12); crypto.getRandomValues(iv);
    return regCryptoKey().then(function (k) { return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, new TextEncoder().encode(text)); })
      .then(function (ct) { var c = new Uint8Array(ct), all = new Uint8Array(12 + c.length); all.set(iv, 0); all.set(c, 12); return 'v1.' + toB64(all); });
  }
  function regDecrypt(str) {
    try {
      if (str.indexOf('x1.') === 0) return Promise.resolve(JSON.parse(new TextDecoder().decode(xorBytes(fromB64(str.slice(3))))));
      if (str.indexOf('v1.') !== 0 || !hasSubtle) return Promise.reject(new Error('formato'));
      var all = fromB64(str.slice(3));
      return regCryptoKey().then(function (k) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, k, all.slice(12)); })
        .then(function (pt) { return JSON.parse(new TextDecoder().decode(pt)); });
    } catch (e) { return Promise.reject(e); }
  }

  function saveRegistro() {
    clearTimeout(regTimer);
    if (!regReady) return regChain;
    var snap = JSON.stringify(reg);
    regChain = regChain.then(function () { return regEncrypt(snap); }).then(function (s) { store(REG_KEY, s); }).catch(function () {});
    return regChain;
  }
  function scheduleRegSave() { clearTimeout(regTimer); regTimer = setTimeout(saveRegistro, 600); }
  /* reg.xt = títulos especiales conseguidos por logros que no se pueden deducir de otro dato (pendejo, disenador, zen). Solo se aceptan ids conocidos con valor true. */
  var XT_IDS = ['pendejo', 'disenador', 'zen', 'amiguis', 'mejores', 'autismo', 'distancia', 'parpadeo', 'pelo', 'intocable', 'buho', 'rivalidad', 'dejeganar',
    'millonario', 'multimillonario', 'fuego', 'hielo', 'arcoiris', 'doble', 'neon', 'navidad', 'aguila', 'palacio', 'constancia'];
  function cleanXt(x) { var o = {}; XT_IDS.forEach(function (id) { if (x && x[id] === true) o[id] = true; }); return o; }
  function mergeXt(a, b) { var o = cleanXt(a), c = cleanXt(b); Object.keys(c).forEach(function (k) { o[k] = true; }); return o; }
  function regNoteLevel(l) { if (l > reg.niv) { var before = reg.niv; reg.niv = l; scheduleRegSave(); announceCross('n', before, l); } }
  function regNoteScore(s) { if (s > reg.pts) { reg.pts = s; scheduleRegSave(); } }

  function loadRegistro() {
    var legacy = parseInt(load(LEVELS_KEY), 10) || 0, raw = load(REG_KEY);
    (raw ? regDecrypt(raw) : Promise.resolve(null)).catch(function () { return null; }).then(function (d) {
      var ok = d && typeof d.tot === 'number';
      var base = ok ? { niv: d.niv | 0, tot: d.tot | 0, pts: d.pts | 0, nom: typeof d.nom === 'string' ? d.nom : '', ses: typeof d.ses === 'string' ? d.ses : '', skip: d.skip === true, xt: cleanXt(d.xt), zs: Math.max(0, d.zs | 0) } : { niv: 0, tot: legacy, pts: 0, nom: '', ses: '', skip: false, xt: {}, zs: 0 };   /* sin registro: migra el contador antiguo */
      reg = { niv: Math.max(base.niv, reg.niv), tot: base.tot + reg.tot, pts: Math.max(base.pts, reg.pts), nom: base.nom || reg.nom, ses: base.ses || reg.ses, skip: base.skip || reg.skip, xt: mergeXt(base.xt, reg.xt), zs: base.zs + reg.zs };
      totalLevels = reg.tot;
      regReady = true;
      paintMiniAvatar();   /* ya se sabe cuántos niveles hay: puede que el marco equipado ya valga */
      try { localStorage.removeItem(LEVELS_KEY); } catch (e) {}
      delete mem[LEVELS_KEY];
      saveRegistro();
      startAccount();
    });
  }
  loadRegistro();

  /* ---------- cuenta de jugador y nube (Supabase) ---------- */
  /* Con nube configurada (www/nube-config.js) se pide nombre + contraseña: «Crear cuenta» o «Ya tengo cuenta». La contraseña
     solo viaja al servidor (se guarda con bcrypt allí); el dispositivo guarda un token de sesión en el registro cifrado (reg.ses).
     Se sincronizan niv/tot/pts y los récords por modo y dificultad (el servidor solo deja subir los valores). Ver supabase/LEEME.md.
     Sin nube configurada, o con «Jugar sin cuenta», solo se guarda el nombre en el dispositivo (reg.nom) como antes. */
  var NUBE = window.PARES_NUBE || {};
  var cloudOn = !!(NUBE.url && NUBE.key);
  var nameDlg = $('name-dialog'), nameInput = $('name-input'), nameError = $('name-error');
  var passInput = $('pass-input'), pass2Input = $('pass2-input'), okBtn = $('name-ok'), skipBtn = $('name-skip');
  var CLOUD_MSG = {
    nombre_invalido: 'Usa de 3 a 16 caracteres: letras, números, espacios, _ . o -',
    clave_invalida: 'La contraseña debe tener entre 6 y 72 caracteres.',
    nombre_en_uso: 'Ese nombre ya está registrado. Elige otro, o usa «Ya tengo cuenta» si es tuyo.',
    datos_incorrectos: 'Nombre o contraseña incorrectos.',
    bloqueado: 'Demasiados intentos fallidos. Espera 15 minutos para volver a probar.'
  };

  function validName(v) {
    v = String(v).replace(/\s+/g, ' ').trim();
    return /^[\p{L}\p{N} _.-]{3,16}$/u.test(v) ? v : null;
  }
  /* Llamada a una función del servidor. Rechaza con {red:true} si no hay conexión o {http:n} si el servidor no responde bien. */
  function nubeRpc(fn, body, keep) {
    var h = { 'Content-Type': 'application/json', apikey: NUBE.key };
    if (NUBE.key.indexOf('sb_') !== 0) h.Authorization = 'Bearer ' + NUBE.key;   /* las claves sb_… no son JWT */
    return fetch(NUBE.url.replace(/\/+$/, '') + '/rest/v1/rpc/' + fn, { method: 'POST', headers: h, body: JSON.stringify(body), keepalive: !!keep })
      .then(function (r) {
        return r.json().then(function (j) { return { ok: r.ok, status: r.status, j: j }; }, function () { return { ok: r.ok, status: r.status, j: {} }; });
      }, function () { throw { red: true }; })
      .then(function (x) { if (!x.ok) throw { http: x.status }; return x.j || {}; });
  }

  /* Récords por modo y dificultad ↔ claves de localStorage (mismo esquema que bestKey()). */
  function recKey(mode, diff) {
    var k = diff === 'facil' ? STORE_KEY : STORE_KEY + '-' + diff;
    return mode === 'clasico' ? k : k + '-' + mode;
  }
  /* Nivel de cada récord. Se guarda como UN número, puntos × LVL_BASE + nivel, para que al quedarse con el mayor
     (aquí y en el servidor) el nivel siempre sea el de la partida con más puntos. En la nube la clave es 'n' + modo:dificultad. */
  function noteRecordLevel(pts, lvl) {
    var key = bestKey() + '-nivel', v = pts * LVL_BASE + lvl;
    if (v > (Number(load(key)) || 0)) store(key, v);
  }
  function collectRecords() {
    var o = {};
    MODES.forEach(function (m) {
      if (m.id === 'zen') return;
      Object.keys(DIFFS).forEach(function (d) { var v = parseInt(load(recKey(m.id, d)), 10) || 0; if (v > 0) o[m.id + ':' + d] = v;
        var n = Number(load(recKey(m.id, d) + '-nivel')) || 0; if (n > 0) o['n' + m.id + ':' + d] = n;
        var x = Number(load(levelRecordKey(m.id, d))) || 0; if (x > 0) o['m' + m.id + ':' + d] = x; });
    });
    return o;
  }
  function applyRecords(rec) {
    if (!rec || typeof rec !== 'object') return;
    Object.keys(rec).forEach(function (name) {
      var p = name.split(':'), tipo = '';   /* prefijos: 'n' nivel del récord de puntos · 'm' récord de nivel */
      if (!MODES.some(function (m) { return m.id === p[0]; })) { tipo = p[0].charAt(0); p[0] = p[0].slice(1); }
      if (p.length !== 2 || !DIFFS[p[1]] || p[0] === 'zen' || !MODES.some(function (m) { return m.id === p[0]; })) return;
      var v = Math.floor(Number(rec[name])), key = recKey(p[0], p[1]) + (tipo === 'n' ? '-nivel' : tipo === 'm' ? '-nivelmax' : '');
      if (v > 0 && v > (Number(load(key)) || 0)) store(key, v);
    });
    if (solo.estado() === 'idle') { loadBest(); showBest(); }
  }
  /* Mezcla lo que devuelve el servidor con lo local: niv/tot/pts y récords, siempre el mayor. */
  function mergeFromCloud(res) {
    reg.niv = Math.max(reg.niv, res.niv | 0);
    reg.tot = Math.max(reg.tot, res.tot | 0);
    reg.pts = Math.max(reg.pts, Number(res.pts) || 0);
    if (typeof res.nombre === 'string' && res.nombre) reg.nom = res.nombre;
    totalLevels = reg.tot;
    paintMiniAvatar();
    applyRecords(res.records);
  }

  /* Monedas y diamantes por cuenta. Se manda la DIFERENCIA desde la última vez (puede ser negativa: compras), así gastar en un
     teléfono no se deshace en otro. Cada envío lleva un número (op): si la respuesta se pierde y se repite, el servidor no suma dos veces.
     MONEDERO guarda {cuenta, c, g: saldo que tenía el servidor, pend: envío sin confirmar}. */
  var MONEDERO = PREFIX + 'monedero', monederoEnCurso = null;
  function monedero() { try { var o = JSON.parse(load(MONEDERO)); if (o && typeof o === 'object') return o; } catch (e) {} return {}; }
  function syncMonedero(keep) {
    if (!cloudOn || !reg.ses || !regReady) return Promise.resolve(false);
    if (monederoEnCurso) return monederoEnCurso;
    var cuenta = String(reg.nom).toLowerCase(), link = monedero(), p = link.pend;
    if (!p || p.cuenta !== cuenta) {
      var mismo = link.cuenta === cuenta, ajeno = !!link.cuenta && !mismo;   /* monedas de otra cuenta: no se pasan a esta */
      p = { cuenta: cuenta, op: Date.now().toString(36) + Math.random().toString(36).slice(2, 10), primera: !mismo,
        c: saved(COINS_KEY), g: saved(GEMS_KEY),
        dc: mismo ? saved(COINS_KEY) - link.c : ajeno ? 0 : saved(COINS_KEY),
        dg: mismo ? saved(GEMS_KEY) - link.g : ajeno ? 0 : saved(GEMS_KEY) };
      link.pend = p;
      store(MONEDERO, JSON.stringify(link));
    }
    var token = reg.ses;
    monederoEnCurso = nubeRpc('sincronizar_monedero', { p_token: token, p_op: p.op, p_primera: p.primera, p_c: p.dc, p_g: p.dg }, keep).then(function (res) {
      if (reg.ses !== token || typeof res.monedas !== 'number' || typeof res.diamantes !== 'number') return false;
      /* lo ganado o gastado mientras iba y venía se conserva y sube la próxima vez */
      store(COINS_KEY, Math.max(0, res.monedas + saved(COINS_KEY) - p.c));
      store(GEMS_KEY, Math.max(0, res.diamantes + saved(GEMS_KEY) - p.g));
      store(MONEDERO, JSON.stringify({ cuenta: cuenta, c: res.monedas, g: res.diamantes }));
      showWallet(); revisarDinero();
      return true;
    }).catch(function () { return false; }).then(function (ok) { monederoEnCurso = null; return ok; });
    return monederoEnCurso;
  }

  /* Mascota, estadísticas y fantasmas: cada teléfono escribe solo su parte y recibe la de todos (extras.js). */
  var extrasEnCurso = null;
  function syncExtras(keep) {
    if (!cloudOn || !reg.ses || !regReady || !extras) return Promise.resolve(false);
    if (extrasEnCurso) return extrasEnCurso;
    var token = reg.ses;
    extras.cuenta(String(reg.nom).toLowerCase());
    extrasEnCurso = extras.sincronizar(function (disp, datos) {
      return nubeRpc('sincronizar_progreso', { p_token: token, p_disp: disp, p_datos: datos }, keep && JSON.stringify(datos).length < 60000);
    }).catch(function () { return false; }).then(function (ok) { extrasEnCurso = null; return ok; });
    return extrasEnCurso;
  }

  /* Sube el progreso. Devuelve una promesa con true si quedó guardado en la nube. */
  function syncNube(keep) {
    if (!cloudOn || !reg.ses || !regReady) return Promise.resolve(false);
    syncMonedero(keep);
    syncExtras(keep);
    return nubeRpc('sincronizar', { p_token: reg.ses, p_niv: reg.niv, p_tot: reg.tot, p_pts: reg.pts, p_records: collectRecords() }, keep).then(function (res) {
      if (res.error === 'sesion') {   /* sesión caducada o revocada: hay que volver a entrar con la contraseña */
        reg.ses = '';
        saveRegistro();
        openAccountDialog('entrar', 'Tu sesión caducó. Vuelve a entrar con tu contraseña.');
        return false;
      }
      mergeFromCloud(res);
      saveRegistro();
      return true;
    }).catch(function () { return false; });   /* sin conexión: se reintentará en la próxima partida */
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) syncNube(true); });

  function accMode() { var r = document.querySelector('input[name="acc"]:checked'); return r ? r.value : 'crear'; }
  function renderAccount() {
    var mode = accMode();
    $('acc-mode').hidden = !cloudOn;
    $('pass-box').hidden = !cloudOn;
    $('pass2-box').hidden = !cloudOn || mode !== 'crear';
    skipBtn.hidden = !cloudOn;
    okBtn.textContent = !cloudOn ? 'Guardar' : mode === 'crear' ? 'Crear cuenta' : 'Entrar';
    passInput.setAttribute('autocomplete', mode === 'crear' ? 'new-password' : 'current-password');
    $('name-intro').textContent = !cloudOn
      ? 'Elige el nombre con el que aparecerás en tu registro y, más adelante, en la tabla de clasificación.'
      : mode === 'crear'
        ? 'Crea tu cuenta para guardar tu progreso y tus récords en la nube. Con tu nombre y contraseña podrás entrar desde cualquier dispositivo.'
        : 'Escribe el nombre y la contraseña con los que te registraste para recuperar tu progreso.';
  }
  function showNameError(msg) { nameError.textContent = msg; nameError.hidden = !msg; }
  function setBusy(on) {
    [okBtn, skipBtn, nameInput, passInput, pass2Input].forEach(function (e) { e.disabled = on; });
    if (on) okBtn.textContent = 'Un momento…'; else renderAccount();
  }
  function openAccountDialog(mode, msg) {
    var radio = document.querySelector('input[name="acc"][value="' + (mode === 'entrar' ? 'entrar' : 'crear') + '"]');
    if (radio) radio.checked = true;
    nameInput.value = mode === 'entrar' && !msg ? '' : (reg.nom || nameInput.value || '');
    passInput.value = ''; pass2Input.value = '';
    renderAccount();
    showNameError(msg || '');
    if (!nameDlg.hasAttribute('open')) { if (nameDlg.showModal) nameDlg.showModal(); else nameDlg.setAttribute('open', ''); }
    nameInput.focus();
  }
  function closeAccountDialog() {
    passInput.value = ''; pass2Input.value = '';
    if (nameDlg.close) nameDlg.close(); else nameDlg.removeAttribute('open');
  }
  /* Un diálogo quedaría encima de la animación de arranque: espera a que termine. */
  function trasCarga(fn) {
    var b = $('boot');
    if (!b || getComputedStyle(b).visibility === 'hidden') { fn(); return; }
    b.addEventListener('animationend', function fin(e) {
      if (e.target !== b) return;
      b.removeEventListener('animationend', fin); fn();
    });
  }
  /* Al abrir el juego: con sesión se sincroniza; sin ella se pide la cuenta (o solo el nombre si no hay nube). */
  function startAccount() {
    if (!cloudOn) { if (!reg.nom) trasCarga(function () { openAccountDialog('crear'); }); return; }
    if (reg.ses) { syncNube(); return; }
    if (reg.skip && reg.nom) return;   /* eligió jugar sin cuenta */
    trasCarga(function () { openAccountDialog('crear'); });
  }
  function submitName() {
    var v = validName(nameInput.value);
    if (!v) { showNameError(CLOUD_MSG.nombre_invalido); nameInput.focus(); return; }
    if (!cloudOn) {   /* sin nube: solo nombre local */
      reg.nom = v; saveRegistro(); closeAccountDialog(); return;
    }
    var mode = accMode(), pass = passInput.value;
    if (pass.length < 6 || pass.length > 72) { showNameError(CLOUD_MSG.clave_invalida); passInput.focus(); return; }
    if (mode === 'crear' && pass !== pass2Input.value) { showNameError('Las contraseñas no coinciden.'); pass2Input.focus(); return; }
    showNameError('');
    setBusy(true);
    var req = mode === 'crear'
      ? nubeRpc('registrar', { p_nombre: v, p_clave: pass, p_niv: reg.niv, p_tot: reg.tot, p_pts: reg.pts, p_records: collectRecords() })
      : nubeRpc('entrar', { p_nombre: v, p_clave: pass });
    req.then(function (res) {
      setBusy(false);
      if (res.error) { showNameError(CLOUD_MSG[res.error] || 'No se pudo completar. Inténtalo de nuevo.'); return; }
      if (typeof res.token !== 'string' || !res.token) { showNameError('Respuesta inesperada del servidor.'); return; }
      reg.ses = res.token; reg.skip = false;
      if (mode === 'entrar') {   /* los logros que ya tenía en la cuenta no se celebran otra vez */
        store(BADGE_SEEN_KEY, String(Math.max(parseInt(load(BADGE_SEEN_KEY), 10) || 0, res.tot | 0)));
      }
      mergeFromCloud(res);
      saveRegistro();
      closeAccountDialog();
      syncNube();   /* sube lo que solo estaba en este dispositivo */
    }, function (e) {
      setBusy(false);
      showNameError(e && e.red ? 'No hay conexión con el servidor. Revisa tu internet o elige «Jugar sin cuenta».'
                              : 'El servidor no respondió bien (' + (e && e.http ? e.http : 'error') + '). Revisa la configuración de Supabase.');
    });
  }
  /* «Jugar sin cuenta»: solo nombre local; se puede crear la cuenta más tarde desde Perfil. */
  function skipAccount() {
    var v = validName(nameInput.value);
    if (!v) { showNameError(CLOUD_MSG.nombre_invalido); nameInput.focus(); return; }
    reg.nom = v; reg.skip = true;
    saveRegistro();
    closeAccountDialog();
  }
  okBtn.addEventListener('click', submitName);
  skipBtn.addEventListener('click', skipAccount);
  Array.prototype.forEach.call(document.querySelectorAll('input[name="acc"]'), function (r) { r.addEventListener('change', function () { showNameError(''); renderAccount(); }); });
  [nameInput, passInput, pass2Input].forEach(function (inp) {
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); submitName(); } });
  });
  nameDlg.addEventListener('cancel', function (e) { e.preventDefault(); });   /* Esc no lo cierra */

  /* Cerrar sesión: antes se guarda el progreso en la nube y después se borra del dispositivo (así no se mezcla con otra cuenta). */
  function clearLocalProgress() {
    reg = { niv: 0, tot: 0, pts: 0, nom: '', ses: '', skip: false, xt: {}, zs: 0 };
    totalLevels = 0;
    store(PHOTO_KEY, ''); store(FRAME_KEY, ''); store(TITLE_KEY, 'principiante');   /* lo personal no pasa a la siguiente cuenta */
    paintMiniAvatar();
    store(BADGE_SEEN_KEY, '0');
    MODES.forEach(function (m) { Object.keys(DIFFS).forEach(function (d) { store(recKey(m.id, d), 0); }); });
    saveRegistro();
    if (solo.estado() === 'idle') { loadBest(); showBest(); }
  }
  function renderAccountRow() {
    $('acc-row').hidden = !cloudOn;
    if (!cloudOn) return;
    $('acc-status').textContent = reg.ses ? 'Cuenta «' + reg.nom + '» guardada en la nube.' : 'Sin cuenta: tu progreso solo está en este dispositivo.';
    $('acc-btn').textContent = reg.ses ? 'Cerrar sesión' : 'Crear cuenta o entrar';
  }
  $('acc-btn').addEventListener('click', function () {
    if (!reg.ses) { openAccountDialog('crear'); return; }
    var btn = $('acc-btn');
    btn.disabled = true;
    syncNube().then(function (ok) {
      btn.disabled = false;
      if (!ok) { $('acc-status').textContent = 'No se pudo guardar tu progreso en la nube. Conéctate a internet e inténtalo de nuevo.'; return; }
      /* si las monedas quedaron guardadas en la cuenta, no se quedan en el teléfono para la siguiente */
      syncExtras().then(function () { return syncMonedero(); }).then(function () { return syncMonedero(); }).then(function (guardadas) {
        if (guardadas) {
          store(MONEDERO, JSON.stringify({ cuenta: String(reg.nom).toLowerCase(), c: 0, g: 0 }));
          store(COINS_KEY, 0); store(GEMS_KEY, 0); showWallet();
        }
        nubeRpc('cerrar_sesion', { p_token: reg.ses }).catch(function () {});
        clearLocalProgress();
        if (extras) extras.cuenta('');   /* lo de esta cuenta queda archivado, no pasa a la siguiente */
        renderBadges();
        openAccountDialog('entrar');
      });
    });
  });

  function addLevelCount() {
    var before = reg.tot;
    reg.tot += 1;
    totalLevels = reg.tot;
    saveRegistro();
    announceCross('t', before, reg.tot);
  }

  /* Dibujo de la insignia (SVG): escudo con laurel, gema hexagonal, placa con el símbolo y alas de plumas
     que aparecen desde Oro. Combina laurel (medalla), marco de gema (hexágono) y escudo con alas.
     Para Prestigio, debajo va el número. Piezas auxiliares con prefijo bd. */
  function bdN(n) { return Math.round(n * 100) / 100; }
  function bdHex(cx, cy, r) {
    var p = [];
    for (var k = 0; k < 6; k++) { var a = (-90 + 60 * k) * Math.PI / 180; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
    return p;
  }
  function bdPts(arr) { return arr.map(function (p) { return bdN(p[0]) + ',' + bdN(p[1]); }).join(' '); }
  function bdStar(cx, cy, R, r) {
    var d = '';
    for (var i = 0; i < 10; i++) { var a = (-90 + 36 * i) * Math.PI / 180, rr = i % 2 ? r : R; d += (i ? 'L' : 'M') + bdN(cx + rr * Math.cos(a)) + ' ' + bdN(cy + rr * Math.sin(a)); }
    return d + 'Z';
  }
  function bdShield(cx, top, w, h) {
    var hw = w / 2;
    return 'M' + bdN(cx - hw) + ' ' + bdN(top + h * 0.1) + 'Q' + bdN(cx - hw * 0.5) + ' ' + bdN(top + h * 0.13) + ' ' + bdN(cx) + ' ' + bdN(top) +
      'Q' + bdN(cx + hw * 0.5) + ' ' + bdN(top + h * 0.13) + ' ' + bdN(cx + hw) + ' ' + bdN(top + h * 0.1) +
      'L' + bdN(cx + hw) + ' ' + bdN(top + h * 0.52) + 'Q' + bdN(cx + hw) + ' ' + bdN(top + h * 0.8) + ' ' + bdN(cx) + ' ' + bdN(top + h) +
      'Q' + bdN(cx - hw) + ' ' + bdN(top + h * 0.8) + ' ' + bdN(cx - hw) + ' ' + bdN(top + h * 0.52) + 'Z';
  }
  function bdLeaf(x, y, ang, len, w, attrs) {
    return '<path d="M0 0C' + bdN(len * 0.3) + ' ' + bdN(-w) + ' ' + bdN(len * 0.75) + ' ' + bdN(-w * 0.8) + ' ' + bdN(len) + ' 0C' + bdN(len * 0.75) + ' ' + bdN(w * 0.8) + ' ' + bdN(len * 0.3) + ' ' + bdN(w) + ' 0 0Z" transform="translate(' + bdN(x) + ' ' + bdN(y) + ') rotate(' + bdN(ang) + ')" ' + attrs + '/>';
  }
  /* Media corona de laurel (lado izquierdo); la derecha es el espejo. */
  function bdLaurel(cx, cy, R, a0, a1, n, len, w, attrs) {
    var s = '';
    for (var i = 0; i < n; i++) {
      var t = n === 1 ? 0 : i / (n - 1), a = a0 + (a1 - a0) * t;
      var x = cx - R * Math.sin(a), y = cy + R * Math.cos(a);
      var dir = Math.atan2(-Math.sin(a), -Math.cos(a)) * 180 / Math.PI, L = len * (1 - 0.22 * t);
      s += bdLeaf(x, y, dir - 34, L, w, attrs) + bdLeaf(x, y, dir + 34, L * 0.9, w, attrs);
    }
    return s;
  }
  /* Ala de plumas (lado izquierdo) que sale del hombro (sx,sy). */
  function bdWing(sx, sy, count, len, attrs) {
    var s = '';
    for (var i = count - 1; i >= 0; i--) {
      var t = count === 1 ? 0 : i / (count - 1), L = len * (0.62 + 0.38 * t);   /* 0 = pluma de arriba (corta), 1 = la de abajo (larga) */
      s += bdLeaf(sx, sy, -98 - 54 * t, L, L * 0.27, attrs);
    }
    return s;
  }
  function bdMirror(inner) { return '<g transform="translate(100 0) scale(-1 1)">' + inner + '</g>'; }
  function bdDefs(id, t) {
    var W = t.wing || t;
    function lin(n, c, rev) {
      return '<linearGradient id="' + id + n + '" x1="0" y1="' + (rev ? 1 : 0) + '" x2="0" y2="' + (rev ? 0 : 1) + '"><stop offset="0" stop-color="' + c.hi + '"/><stop offset=".5" stop-color="' + c.mid + '"/><stop offset="1" stop-color="' + c.lo + '"/></linearGradient>';
    }
    return '<defs>' + lin('m', t, false) + lin('r', t, true) + lin('w', W, false) +
      '<radialGradient id="' + id + 'g" cx=".38" cy=".32" r=".85"><stop offset="0" stop-color="' + t.gemHi + '"/><stop offset=".5" stop-color="' + t.gem + '"/><stop offset="1" stop-color="' + t.gemLo + '"/></radialGradient></defs>';
  }
  function bdHexGem(id, t, cx, cy, r) {
    var o = bdHex(cx, cy, r), m = bdHex(cx, cy, r * 0.8), g = bdHex(cx, cy, r * 0.63), s = '';
    s += '<polygon points="' + bdPts(o) + '" fill="url(#' + id + 'm)" stroke="' + t.rim + '" stroke-width="' + bdN(Math.max(1, r * 0.13)) + '" stroke-linejoin="round"/>';
    s += '<polygon points="' + bdPts(m) + '" fill="' + t.rim + '"/>';
    s += '<polygon points="' + bdPts(g) + '" fill="url(#' + id + 'g)"/>';
    for (var k = 0; k < 6; k++) {
      var p = g[k], q = g[(k + 1) % 6];
      s += '<polygon points="' + bdN(cx) + ',' + bdN(cy) + ' ' + bdN(p[0]) + ',' + bdN(p[1]) + ' ' + bdN(q[0]) + ',' + bdN(q[1]) + '" fill="' + (k % 2 ? '#000' : '#fff') + '" fill-opacity="' + (k % 2 ? 0.16 : 0.2) + '"/>';
    }
    s += '<ellipse cx="' + bdN(cx - r * 0.22) + '" cy="' + bdN(cy - r * 0.26) + '" rx="' + bdN(r * 0.17) + '" ry="' + bdN(r * 0.09) + '" fill="#fff" fill-opacity=".85" transform="rotate(-35 ' + bdN(cx - r * 0.22) + ' ' + bdN(cy - r * 0.26) + ')"/>';
    return s;
  }
  function bdSlabI(cx, cy, h, fill) {
    var w = h * 0.2, sw = h * 0.5, sh = h * 0.14;
    return '<rect x="' + bdN(cx - w / 2) + '" y="' + bdN(cy - h / 2) + '" width="' + bdN(w) + '" height="' + bdN(h) + '" fill="' + fill + '"/>' +
      '<rect x="' + bdN(cx - sw / 2) + '" y="' + bdN(cy - h / 2) + '" width="' + bdN(sw) + '" height="' + bdN(sh) + '" rx="' + bdN(sh * 0.3) + '" fill="' + fill + '"/>' +
      '<rect x="' + bdN(cx - sw / 2) + '" y="' + bdN(cy + h / 2 - sh) + '" width="' + bdN(sw) + '" height="' + bdN(sh) + '" rx="' + bdN(sh * 0.3) + '" fill="' + fill + '"/>';
  }
  function bdDiamond(cx, cy, h, fill, line) {
    var hw = h * 0.42;
    return '<polygon points="' + bdN(cx - hw * 0.62) + ',' + bdN(cy - h / 2) + ' ' + bdN(cx + hw * 0.62) + ',' + bdN(cy - h / 2) + ' ' + bdN(cx + hw) + ',' + bdN(cy - h * 0.12) + ' ' + bdN(cx) + ',' + bdN(cy + h / 2) + ' ' + bdN(cx - hw) + ',' + bdN(cy - h * 0.12) + '" fill="' + fill + '" stroke="' + line + '" stroke-width="' + bdN(h * 0.06) + '" stroke-linejoin="round"/>' +
      '<path d="M' + bdN(cx - hw) + ' ' + bdN(cy - h * 0.12) + 'H' + bdN(cx + hw) + 'M' + bdN(cx - hw * 0.3) + ' ' + bdN(cy - h / 2) + 'L' + bdN(cx - hw * 0.2) + ' ' + bdN(cy - h * 0.12) + 'L' + bdN(cx) + ' ' + bdN(cy + h / 2) + 'L' + bdN(cx + hw * 0.2) + ' ' + bdN(cy - h * 0.12) + 'L' + bdN(cx + hw * 0.3) + ' ' + bdN(cy - h / 2) + '" fill="none" stroke="' + line + '" stroke-width="' + bdN(h * 0.05) + '" stroke-linejoin="round" stroke-opacity=".8"/>';
  }
  /* Símbolo central: I / II / III (numeral romano), gema (diamante) o estrella (prestigio). */
  function bdSymbol(t, cx, cy, h, fill, line) {
    if (t.sym === 'star') return '<path d="' + bdStar(cx, cy + h * 0.04, h * 0.62, h * 0.26) + '" fill="' + fill + '" stroke="' + line + '" stroke-width="' + bdN(h * 0.07) + '" stroke-linejoin="round"/>';
    if (t.sym === 'gem') return bdDiamond(cx, cy, h * 0.95, fill, line);
    var n = t.sym.length, gap = h * 0.38, s = '';
    for (var i = 0; i < n; i++) s += bdSlabI(cx + (i - (n - 1) / 2) * gap, cy, h * 0.9, fill);
    return s;
  }
  function badgeHTML(t, num) {
    var id = 'pb' + (++badgeUid), W = t.wing || t, s = '';
    var lf = 'fill="url(#' + id + 'w)" stroke="' + W.rim + '" stroke-width=".7"';
    if (t.wl > 0) {   /* alas detrás: salen de los hombros del escudo, por encima de las puntas del laurel */
      var wing = bdWing(30, 38, 4 + t.wl, 24 + t.wl * 4, 'fill="url(#' + id + 'w)" stroke="' + W.rim + '" stroke-width=".8"');
      s += wing + bdMirror(wing);
    }
    /* con alas, el laurel sube menos para dejarles espacio */
    var half = bdLaurel(50, 58, 42, 0.5, t.wl > 0 ? 1.5 : 1.95, t.wl > 0 ? 5 : 6, 13.5, 4.4, lf);
    s += half + bdMirror(half);
    s += '<path d="' + bdShield(50, 12, 54, 90) + '" fill="url(#' + id + 'm)" stroke="' + t.rim + '" stroke-width="2.6" stroke-linejoin="round"/>';
    s += '<path d="' + bdShield(50, 18, 43, 78) + '" fill="url(#' + id + 'r)" stroke="' + t.hi + '" stroke-opacity=".55" stroke-width="1" stroke-linejoin="round"/>';
    s += bdHexGem(id, t, 50, 44, 16);
    s += '<rect x="35" y="70" width="30" height="17" rx="4.5" fill="' + t.rim + '" fill-opacity=".92" stroke="' + t.hi + '" stroke-opacity=".6" stroke-width=".9"/>';
    s += bdSymbol(t, 50, 78.5, 11, t.hi, t.rim);
    var svg = '<svg viewBox="0 0 100 110" aria-hidden="true" style="overflow:visible">' + bdDefs(id, t) + s + '</svg>';
    return '<div class="badge b-' + t.id + '">' + svg + (num !== undefined ? '<div class="badge-num">' + num + '</div>' : '') + '</div>';
  }

  /* Insignias conseguidas al pasar del total «a» al total «b», en orden. */
  function badgesBetween(a, b) {
    var out = [];
    BADGE_TIERS.forEach(function (t) { if (t.at > a && t.at <= b) out.push({ t: t }); });
    for (var k = prestigeCount(a) + 1; k <= prestigeCount(b); k++) out.push({ t: PRESTIGE, num: k });
    return out;
  }

  /* Cabecera del perfil: foto, nombre, título y marco (ver «foto de perfil, marcos y títulos» más arriba).
     Sin foto se muestra la inicial del nombre. Las tarjetas Marcos/Títulos muestran lo equipado y abren la tienda. */
  function renderProfileHead() {
    var nom = reg.nom || 'Jugador', av = $('avatar'), photo = profilePhoto();
    $('profile-name').textContent = nom;
    $('avatar-initial').textContent = nom.charAt(0).toUpperCase();
    paintAvatar(av, photo, equippedFrameId());
    av.setAttribute('aria-label', 'Foto de perfil de ' + nom);
    var ti = findCosm(TITLES, equippedTitleId()), pill = $('profile-title');
    pill.hidden = !ti;
    if (ti) { pill.textContent = ti.name; pill.setAttribute('data-title', ti.id); }
    var fr = findCosm(FRAMES, equippedFrameId());
    $('cosm-marco-sub').textContent = fr ? fr.short : 'Sin marco';
    $('cosm-titulo-sub').textContent = ti ? ti.short : 'Sin título';
    $('photo-btn').textContent = photo ? 'Cambiar foto' : 'Subir foto';
    $('photo-del').hidden = !photo;
    paintMiniAvatar();
  }

  function renderBadges() {
    renderProfileHead();
    $('badges-total').textContent = 'Niveles completados: ' + totalLevels;
    $('reg-stats').textContent = 'Nivel máximo: ' + reg.niv + ' · Puntaje máximo: ' + reg.pts;
    renderAccountRow();
    var html = '';
    BADGE_TIERS.forEach(function (t) {
      var ok = totalLevels >= t.at;
      html += '<div class="badge-card' + (ok ? '' : ' locked') + '">' + badgeHTML(t) + '<b>' + t.name + '</b><small>' +
        (ok ? '¡Conseguida!' : t.at + ' niveles · faltan ' + (t.at - totalLevels)) + '</small></div>';
    });
    var k = prestigeCount(totalLevels);
    html += '<div class="badge-card' + (k ? '' : ' locked') + '">' + badgeHTML(PRESTIGE, k) + '<b>Prestigio</b><small>' +
      'La primera a los ' + PRESTIGE.first + ' niveles, luego una por cada ' + PRESTIGE.per + ' · faltan ' + (prestigeAt(k + 1) - totalLevels) + '</small></div>';
    $('badges-list').innerHTML = html;
  }

  var awardDlg = $('award-dialog');
  function showNextAward() {
    var a = awardQueue.shift();
    if (!a) return;
    $('award-badge').innerHTML = badgeHTML(a.t, a.num);
    $('award-title').textContent = a.num ? 'Prestigio ' + a.num : 'Insignia de ' + a.t.name;
    var extra = '';
    if (!a.num || a.num === 1) {   /* Prestigio: solo la primera desbloquea el marco */
      FRAMES.concat(TITLES).forEach(function (c) { if (c.need === a.t.id) extra += ' Desbloqueaste «' + c.name + '»: equípalo en Tienda → Marcos y títulos.'; });
    }
    $('award-text').textContent = (a.num
      ? 'Has completado ' + prestigeAt(a.num) + ' niveles en total.'
      : 'Has completado ' + a.t.at + ' niveles en total.') + extra;
    $('award-ok').textContent = awardQueue.length ? 'Siguiente' : 'Continuar';
    if (awardDlg.showModal) awardDlg.showModal(); else awardDlg.setAttribute('open', '');
    $('award-ok').focus();
  }
  function awardBadges() {
    var seen = parseInt(load(BADGE_SEEN_KEY), 10) || 0;
    if (totalLevels <= seen || awardDlg.hasAttribute('open')) return;
    store(BADGE_SEEN_KEY, String(totalLevels));   /* se marcan como entregadas ya, para que no se repitan */
    awardQueue = awardQueue.concat(badgesBetween(seen, totalLevels));
    if (awardQueue.length) showNextAward();
  }
  $('award-ok').addEventListener('click', function () { if (awardDlg.close) awardDlg.close(); else awardDlg.removeAttribute('open'); });
  awardDlg.addEventListener('close', function () {
    if (awardQueue.length) showNextAward();
    else if (!contBtn.hidden) contBtn.focus();
  });
  $('badges-open').addEventListener('click', renderBadges);
  bindDialog($('badges-open'), $('badges-dialog'), $('badges-close'));

  /* ---------- clasificación (tabla de la nube) ---------- */
  /* «general» = puntaje máximo de cada jugador (función clasificacion); «modo:dificultad» = récord de ese modo (clasificacion_modo). */
  var rankDlg = $('rank-dialog'), rankSel = $('rank-cat'), rankList = $('rank-list'), rankMsg = $('rank-msg'), rankSeq = 0;
  function buildRankCats() {
    if (rankSel.options.length) return;
    rankSel.appendChild(new Option('General · puntaje máximo', 'general'));
    MODES.forEach(function (m) {
      if (!m.available || m.id === 'zen') return;
      Object.keys(DIFFS).forEach(function (d) { rankSel.appendChild(new Option(m.label + ' · ' + DIFFS[d].label, m.id + ':' + d)); });
    });
    rankSel.value = modeKey !== 'zen' ? modeKey + ':' + diffKey : 'general';
    if (rankSel.selectedIndex < 0) rankSel.value = 'general';
  }
  function showRank(rows) {
    rankList.textContent = '';
    var me = (reg.nom || '').toLowerCase();
    rows.forEach(function (r, i) {
      var li = el('li', 'rank-row' + (i < 3 ? ' top' + (i + 1) : '') + (me && String(r.nombre).toLowerCase() === me ? ' me' : ''));
      li.appendChild(el('span', 'rk-pos', String(i + 1)));
      li.appendChild(el('span', 'rk-name', String(r.nombre)));
      /* General: nivel máximo del jugador. Por modo: nivel del récord (sin dato en récords antiguos). */
      var niv = Math.floor(Number(r.niv) || 0);
      var dato = li.appendChild(el('span', 'rk-score'));
      if (niv > 0) dato.appendChild(el('span', 'rk-lvl', (rankSel.value === 'general' ? 'Nivel máx. ' : 'Nivel ') + niv));
      dato.appendChild(el('span', 'rk-val', String(Math.floor(Number(r.pts) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')));
      rankList.appendChild(li);
    });
  }
  function loadRank() {
    var seq = ++rankSeq, cat = rankSel.value;
    rankList.textContent = '';
    if (!cloudOn) { rankMsg.textContent = 'La clasificación necesita la nube. Falta configurar www/nube-config.js (ver supabase/LEEME.md).'; return; }
    rankMsg.textContent = 'Cargando…';
    /* Primero se sube tu progreso, para que tu puntaje ya salga en la tabla. */
    syncNube().then(function () {
      return cat === 'general' ? nubeRpc('clasificacion', { p_limite: 50 }) : nubeRpc('clasificacion_modo', { p_clave: cat, p_limite: 50 });
    }).then(function (rows) {
      if (seq !== rankSeq) return;   /* llegó tarde: ya se eligió otra categoría */
      rows = Array.isArray(rows) ? rows : [];
      rankMsg.textContent = rows.length ? '' : 'Todavía no hay puntajes aquí. ¡Sé el primero!';
      showRank(rows);
    }).catch(function (e) {
      if (seq !== rankSeq) return;
      rankMsg.textContent = e && e.red ? 'Sin conexión. Inténtalo de nuevo cuando tengas internet.' : 'No se pudo cargar la clasificación. Revisa que ejecutaste la última versión de supabase/esquema.sql.';
    });
  }
  $('rank-open').addEventListener('click', function () { buildRankCats(); loadRank(); });
  rankSel.addEventListener('change', loadRank);
  bindDialog($('rank-open'), rankDlg, $('rank-close'));

  /* ---------- aviso de versión nueva (solo en la app nativa) ---------- */
  /* El flujo de GitHub publica cada compilación como «release» con el APK y escribe www/build.js (PARES_BUILD = nº de compilación,
     PARES_REPO = usuario/repositorio). Al abrir la app se consulta la última release; si su etiqueta («v12») es mayor que la
     compilación instalada, se muestra el aviso con el enlace de descarga. Android no permite instalar solo: la persona toca el APK. */
  (function updateCheck() {
    var cap = window.Capacitor, build = window.PARES_BUILD | 0, repo = window.PARES_REPO || '';
    if (!build || !/^[\w.-]+\/[\w.-]+$/.test(repo)) return;
    if (!(cap && cap.isNativePlatform && cap.isNativePlatform())) return;
    var bar = $('update-bar'), SKIP_KEY = PREFIX + 'aviso-ignorado', LAST_KEY = PREFIX + 'aviso-ultima';
    function show(tag, num, url) {
      if (load(SKIP_KEY) === String(num)) return;
      $('update-text').textContent = 'Hay una versión nueva del juego (' + tag + ').';
      $('update-go').href = url;
      bar.hidden = false;
      $('update-later').onclick = function () { store(SKIP_KEY, String(num)); bar.hidden = true; };
    }
    var cached = null;
    try { cached = JSON.parse(load(LAST_KEY) || 'null'); } catch (e) {}
    if (cached && Date.now() - cached.t < 6 * 3600 * 1000) { if (cached.num > build) show(cached.tag, cached.num, cached.url); return; }   /* máx. una consulta cada 6 h */
    fetch('https://api.github.com/repos/' + repo + '/releases/latest', { headers: { Accept: 'application/vnd.github+json' } })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (rel) {
        var num = parseInt(String(rel.tag_name || '').replace(/\D/g, ''), 10) || 0, url = rel.html_url, a = rel.assets || [];
        for (var i = 0; i < a.length; i++) if (/\.apk$/i.test(a[i].name)) { url = a[i].browser_download_url; break; }
        if (!num || typeof url !== 'string' || url.indexOf('https://github.com/') !== 0) return;
        store(LAST_KEY, JSON.stringify({ t: Date.now(), num: num, tag: String(rel.tag_name), url: url }));
        if (num > build) show(String(rel.tag_name), num, url);
      })
      .catch(function () {});   /* sin internet o sin releases: no pasa nada */
  })();

  /* ---------- integración con la app nativa (Capacitor) ---------- */
  /* Todo está protegido: en el navegador o en Electron no hay Capacitor y simplemente no se ejecuta. */
  (function nativeShell() {
    var cap = window.Capacitor;
    if (!cap || !(cap.isNativePlatform && cap.isNativePlatform())) return;
    var P = cap.Plugins || {};
    /* Botón Atrás de Android: jugando → pausa · pausa/partida → menú · en el menú → salir de la app. */
    if (P.App && P.App.addListener) {
      P.App.addListener('backButton', function () {
        if (document.querySelector('dialog[open]')) { var d = document.querySelector('dialog[open]'); if (d.id !== 'name-dialog' && d.close) d.close(); return; }   /* el del nombre no se puede cerrar */
        if (!$('reto').hidden) { $('reto-salir').click(); return; }
        if (!$('grupo').hidden) { $('g-salir').click(); return; }
        if (multi && (multi.activo() || multi.enMenu())) { multi.atras(); return; }
        var state = solo.estado();
        if (state === 'playing') { if (isZen()) askMenu(); else solo.pausar(); }
        else if (state === 'paused' || state === 'between') askMenu();
        else if (state === 'over' || state === 'timeup') { if (!overLocked) showMenu(); }   /* el panel final no se salta hasta que acabe el bloqueo */
        else if (P.App.exitApp) P.App.exitApp();
      });
    }
    /* En teléfonos el juego está pensado en vertical; en tabletas se deja libre. */
    if (P.ScreenOrientation && P.ScreenOrientation.lock && Math.min(screen.width, screen.height) < 600) {
      try { var r = P.ScreenOrientation.lock({ orientation: 'portrait' }); if (r && r.catch) r.catch(function () {}); } catch (e) {}
    }
  })();

  /* ---------- arranque ---------- */
  $('swap').checked = swapOn;
  $('swap').addEventListener('change', function () { swapOn = this.checked; store(PREFIX + 'cambiacolores', swapOn ? '1' : '0'); });
  showWallet();
  spacksInit();
  mpacksInit();
  skinsInit();   /* antes de showMenu() para que el primer tablero ya use la skin equipada */
  showMenu();
  /* Ajustes de una sala online: se aplican mientras dura, sin guardarlos en el teléfono. */
  function ajustesActuales() {
    return { modo: modeKey, dif: diffKey, minimo: minTime, error: errMode, errorReact: errModeReact, instantaneo: instant, sinNivel: reactNoLevel, sinClic: reactNoClick, cambia: swapOn };
  }
  function usarAjustes(a) {
    a = a || {};
    if (a.modo !== 'zen' && modeById(a.modo)) modeKey = a.modo;
    if (DIFFS[a.dif]) { diffKey = a.dif; cfg = DIFFS[a.dif]; }
    var m = Math.floor(Number(a.minimo));
    if (m >= minFloor() && m <= 30) minTime = m;
    if (ERR_BONUS[a.error]) errMode = a.error;
    errModeReact = a.errorReact === 'instakill' ? 'instakill' : 'ninguna';
    instant = a.instantaneo === true; reactNoLevel = a.sinNivel === true; reactNoClick = a.sinClic === true;
    swapOn = a.cambia === true; $('swap').checked = swapOn;
    var r = document.querySelector('input[name="mode"][value="' + modeKey + '"]'), d = document.querySelector('input[name="diff"][value="' + diffKey + '"]');
    if (r) r.checked = true;
    if (d) d.checked = true;
    showMenu();
  }
  extras = window.PC_EXTRAS({
    $: $, prefijo: PREFIX, leer: load, guardar: store, modos: function () { return MODES; }, modo: function () { return modeKey; }, dif: function () { return diffKey; }
  });
  syncExtras();
  window.PC_SALA({
    $: $, crearPartida: crearPartida, premiar: function (l) { return grantRewards(l, true); }, finEnfrentamiento: finEnfrentamiento,
    nombre: function () { return reg.nom || 'Jugador'; }, ajustes: ajustesActuales, usarAjustes: usarAjustes, menu: showMenu,
    colores: COLORS, crearCuadro: makeTile, sonido: function (slot) { playSound(eff(slot)); }, resumeCtx: resumeCtx,
    cargarSonidos: cargarSonidos, stopCurrent: stopCurrent, musicSync: musicSync
  });
  multi = window.PC_MULTI({
    ajustes: ajustesActuales, usarAjustes: usarAjustes, nombre: function () { return reg.nom || 'Jugador'; },
    $: $, crearPartida: crearPartida, premiar: function (l) { return grantRewards(l, true); }, finEnfrentamiento: finEnfrentamiento, lograr: lograr, nivelPareja: DUO_LEVEL, cargarSonidos: cargarSonidos, resumeCtx: resumeCtx, stopCurrent: stopCurrent, musicSync: musicSync,
    reproducir: function (slot) { playSound(eff(slot)); }, preguntar: function () { var d = $('confirm-dialog'); if (d.showModal) d.showModal(); else d.setAttribute('open', ''); $('confirm-no').focus(); },
    modo: function () { return modeKey; }, setModo: setMode, menu: showMenu, instantaneo: instantOn,
    monedas: function () { return saved(COINS_KEY); },
    mover: function (n) { store(COINS_KEY, Math.max(0, saved(COINS_KEY) + n)); showWallet(); revisarDinero(); }
  });
  window.PC_RETO({
    $: $, colores: COLORS, crearCuadro: makeTile, baraja: shuffle, tocar: function () { playSound(eff('tap')); },
    sonido: function (slot) { playSound(eff(slot)); }, resumeCtx: resumeCtx, lograr: lograr, diasMarco: STREAK_FRAME,
    leer: function () { return load(PREFIX + 'reto'); }, guardar: function (t) { store(PREFIX + 'reto', t); },
    premio: function (coins, gems) { store(COINS_KEY, saved(COINS_KEY) + coins); if (gems) store(GEMS_KEY, saved(GEMS_KEY) + gems); showWallet(); revisarDinero(); },
    conCuenta: function () { return cloudOn && !!reg.ses; }, hayNube: function () { return cloudOn; },
    subir: function (fecha, ms) { return nubeRpc('reto_guardar', { p_token: reg.ses, p_fecha: fecha, p_ms: ms }); },
    tabla: function (fecha) { return nubeRpc('reto_tabla', { p_fecha: fecha, p_limite: 20 }); }
  });
  setTimeout(revisarDinero, 2000);   /* monedas que ya se tenían antes de existir estos títulos */
  /* Precarga solo el sonido de toque; el resto se carga al pulsar Jugar o al elegirlo. */
  loadSound(eff('tap'));
})();
