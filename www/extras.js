/* Estadísticas, mascota, temas de fondo y fantasma (carrera contra tu mejor partida o la de un amigo).
   Todo se guarda solo en este teléfono. */
window.PC_EXTRAS = function (api) {
  'use strict';
  var $ = api.$, P = api.prefijo;
  function json(k) { try { var o = JSON.parse(api.leer(P + k)); if (o && typeof o === 'object') return o; } catch (e) {} return {}; }
  function set(k, o) { api.guardar(P + k, JSON.stringify(o)); }
  function dos(n) { return (n < 10 ? '0' : '') + n; }
  function dia(d) { return d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate()); }
  function el(tag, text, cls) { var e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; }

  var st = json('stats');
  st.niv = st.niv || 0; st.partidas = st.partidas || 0; st.errores = st.errores || 0; st.seg = st.seg || 0;
  st.modos = st.modos || {}; st.dias = st.dias || {}; st.col = st.col || {};
  var timer = 0, ultimoColor = Date.now();
  function guardar() { clearTimeout(timer); timer = 0; set('stats', st); }
  function luego() { if (!timer) timer = setTimeout(guardar, 1500); }
  window.addEventListener('pagehide', guardar);
  function modo(id) { return st.modos[id] || (st.modos[id] = { p: 0, max: 0 }); }

  /* ---------- mascota: crece con los niveles que completas ---------- */
  var ETAPAS = [[0, '🥚', 'Huevo'], [10, '🐣', 'Recién nacido'], [50, '🐥', 'Pollito'], [150, '🐤', 'Explorador'], [400, '🦅', 'Águila'], [1000, '🐉', 'Dragón']];
  function pintarMascota() {
    var i = 0;
    while (i + 1 < ETAPAS.length && st.niv >= ETAPAS[i + 1][0]) i++;
    var box = $('pet'), sig = ETAPAS[i + 1], texto = el('div'), barra = el('progress');
    box.textContent = '';
    box.appendChild(el('span', ETAPAS[i][1], 'cara'));
    texto.appendChild(el('span', ETAPAS[i][2] + (sig ? ' · faltan ' + (sig[0] - st.niv) + ' niveles para crecer' : ' · creció al máximo')));
    barra.max = sig ? sig[0] - ETAPAS[i][0] : 1; barra.value = sig ? st.niv - ETAPAS[i][0] : 1;
    texto.appendChild(barra);
    box.appendChild(texto);
  }

  /* ---------- pantalla de estadísticas ---------- */
  function fila(tabla, a, b, c, th) { var tr = el('tr'); [a, b, c].forEach(function (x) { if (x !== undefined) tr.appendChild(el(th ? 'th' : 'td', x)); }); tabla.appendChild(tr); }
  function pintarStats() {
    var box = $('stats-body'), t = el('table'), m = el('table'), barras = el('div', undefined, 'dias');
    box.textContent = '';
    var lento = null;
    Object.keys(st.col).forEach(function (c) { var v = st.col[c]; if (v[1] >= 2 && (!lento || v[0] / v[1] > lento[1])) lento = [c, v[0] / v[1]]; });
    fila(t, 'Partidas jugadas', String(st.partidas));
    fila(t, 'Niveles completados', String(st.niv));
    fila(t, 'Errores', String(st.errores));
    fila(t, 'Tiempo resolviendo', Math.floor(st.seg / 60) + ' min');
    fila(t, 'Tu color más lento', lento ? lento[0] + ' (' + (lento[1] / 1000).toFixed(1) + ' s)' : 'aún sin datos');
    box.appendChild(t);
    box.appendChild(el('h3', 'Por modo'));
    fila(m, 'Modo', 'Partidas', 'Mejor nivel', true);
    api.modos().forEach(function (x) { var d = st.modos[x.id]; if (d) fila(m, x.label, String(d.p), String(d.max)); });
    box.appendChild(m);
    box.appendChild(el('h3', 'Niveles en los últimos 14 días'));
    var vals = [], max = 1;
    for (var i = 13; i >= 0; i--) { var d = new Date(); d.setDate(d.getDate() - i); var n = st.dias[dia(d)] || 0; vals.push(n); max = Math.max(max, n); }
    vals.forEach(function (n) { var b = el('i'); b.style.height = (n / max * 100) + '%'; b.title = n + ' niveles'; barras.appendChild(b); });
    box.appendChild(barras);
  }
  function abrir() { guardar(); pintarStats(); $('ghost-msg').textContent = ''; var d = $('stats-dialog'); if (d.showModal) d.showModal(); else d.setAttribute('open', ''); }
  $('pet').addEventListener('click', abrir);
  $('stats-close').addEventListener('click', function () { var d = $('stats-dialog'); if (d.close) d.close(); else d.removeAttribute('open'); });

  /* ---------- temas ---------- */
  function tema(v) {
    if (['espacio', 'mar', 'retro'].indexOf(v) < 0) v = '';
    if (v) document.documentElement.setAttribute('data-tema', v); else document.documentElement.removeAttribute('data-tema');
    $('tema-opt').value = v;
  }
  tema(api.leer(P + 'tema') || '');
  $('tema-opt').addEventListener('change', function () { api.guardar(P + 'tema', this.value); tema(this.value); });

  /* ---------- fantasma ---------- */
  /* Se guarda, por modo y dificultad, a los cuántos segundos de juego se completó cada nivel (sin contar pausas). */
  var rival = null, mios = [], jugado = 0, clave = '', texto = '';
  var opt = $('ghost-opt'), linea = $('ghost');
  opt.value = api.leer(P + 'fantasma-opcion') || '';
  opt.addEventListener('change', function () { api.guardar(P + 'fantasma-opcion', opt.value); linea.hidden = true; rival = null; });
  function mejor(a, b) { return !b || a.length > b.length || (a.length === b.length && a[a.length - 1] < b[b.length - 1]); }
  function validar(t) {
    if (!Array.isArray(t) || !t.length || t.length > 5000) return false;
    return t.every(function (x, i) { return typeof x === 'number' && isFinite(x) && x >= 0 && (!i || x >= t[i - 1]); });
  }
  function codigo(k) { var t = json('fantasmas')[k]; return t ? 'PF1.' + btoa(JSON.stringify({ k: k, t: t })) : ''; }
  function usar(texto_) {
    var m = String(texto_ || '').trim().match(/^PF1\.([A-Za-z0-9+\/=]+)$/), o = null;
    if (m) try { o = JSON.parse(atob(m[1])); } catch (e) {}
    if (!o || !/^[a-z]+:[a-z]+$/.test(o.k) || !validar(o.t)) return 'Ese código no es válido.';
    var a = json('fantasma-amigo'); a[o.k] = o.t; set('fantasma-amigo', a);
    opt.value = 'amigo'; api.guardar(P + 'fantasma-opcion', 'amigo');
    var p = o.k.split(':'), nombre = api.modos().filter(function (x) { return x.id === p[0]; })[0];
    return 'Listo: fantasma de ' + (nombre ? nombre.label : p[0]) + ' en ' + p[1] + ', llegó al nivel ' + (o.t.length + 1) + '. Juega ese modo para competir.';
  }
  $('ghost-copy').addEventListener('click', function () {
    var c = codigo(api.modo() + ':' + api.dif());
    if (!c) { $('ghost-msg').textContent = 'Aún no tienes fantasma en este modo y dificultad: completa un nivel primero.'; return; }
    $('ghost-code').value = c; $('ghost-code').select();
    var listo = function () { $('ghost-msg').textContent = 'Copiado. Mándaselo a tu amigo.'; };
    if (navigator.clipboard) navigator.clipboard.writeText(c).then(listo, function () { $('ghost-msg').textContent = 'Copia el código de arriba.'; });
    else $('ghost-msg').textContent = 'Copia el código de arriba.';
  });
  $('ghost-use').addEventListener('click', function () { $('ghost-msg').textContent = usar($('ghost-code').value); });
  function pintarFantasma(seg) {
    if (!rival) return;
    var suyo = 1, yo = mios.length + 1;
    while (suyo <= rival.length && rival[suyo - 1] <= seg) suyo++;
    var d = yo - suyo, t = '👻 Fantasma: nivel ' + suyo + (d > 0 ? ' · vas ' + d + ' adelante' : d < 0 ? ' · vas ' + -d + ' atrás' : ' · van parejos');
    if (t !== texto) { texto = t; linea.textContent = t; }
  }

  pintarMascota();
  return {
    partida: function (id) { st.partidas++; modo(id).p++; ultimoColor = Date.now(); luego(); },
    error: function () { st.errores++; luego(); },
    nivel: function (id, l, seg) {
      st.niv++; st.seg += seg; var m = modo(id); m.max = Math.max(m.max, l);
      var h = dia(new Date()); st.dias[h] = (st.dias[h] || 0) + 1;
      Object.keys(st.dias).sort().slice(0, -30).forEach(function (k) { delete st.dias[k]; });
      ultimoColor = Date.now() + 1100;   /* la pausa entre niveles no cuenta */
      pintarMascota(); luego();
    },
    color: function (c) {
      var ahora = Date.now(), ms = ahora - ultimoColor; ultimoColor = ahora;
      if (ms > 0 && ms < 20000) { var v = st.col[c] || (st.col[c] = [0, 0]); v[0] += ms; v[1]++; luego(); }
    },
    fantasmaInicio: function (id, dif) {
      clave = id + ':' + dif; mios = []; jugado = 0; texto = '';
      var src = opt.value === 'amigo' ? json('fantasma-amigo') : opt.value === 'mio' ? json('fantasmas') : {};
      rival = src[clave] && validar(src[clave]) ? src[clave].slice(0) : null;
      linea.hidden = !rival;
      pintarFantasma(0);
    },
    fantasmaNivel: function (id, dif, seg) {
      if (id + ':' + dif !== clave) return;
      jugado += seg; mios.push(Math.round(jugado * 10) / 10);
      var todos = json('fantasmas');
      if (mejor(mios, todos[clave])) { todos[clave] = mios.slice(0); set('fantasmas', todos); }
      pintarFantasma(jugado);
    },
    fantasmaReloj: function (seg) { if (rival) pintarFantasma(jugado + seg); }
  };
};
