/* Comprobación rápida antes de empaquetar: node scripts/check.js (o npm run check).
   Revisa que los IDs del HTML existan, que cada sonido listado tenga su mp3 y esté en la caché offline (sw.js),
   y que los iconos del manifest existan. Termina con código 1 si encuentra algún problema. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const www = path.join(__dirname, '..', 'www');
const read = (f) => fs.readFileSync(path.join(www, f), 'utf8');
let problems = 0;
const bad = (m) => { problems++; console.log('✗ ' + m); };

const html = read('index.html'), game = read('game.js'), multi = read('multijugador.js') + read('online.js') + read('reto.js') + read('sala.js') + read('extras.js');
const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
new Set([...(game + multi).matchAll(/\$\('([^']+)'\)/g)].map((m) => m[1])).forEach((i) => { if (!ids.has(i)) bad('game.js usa #' + i + ' pero no existe en index.html'); });

const sandbox = { window: {} };
vm.runInNewContext(read('sounds.js'), sandbox);
const DIRS = sandbox.window.PC_SOUND_DIRS || {};
const swList = new Set([...read('sw.js').matchAll(/'(sonidos\/[^']+)'/g)].map((m) => m[1]));
const catalogued = new Set();
Object.keys(sandbox.window.PC_SOUNDS).forEach((cat) => {
  if (!DIRS[cat]) return bad('la categoría "' + cat + '" no tiene carpeta en PC_SOUND_DIRS');
  sandbox.window.PC_SOUNDS[cat].forEach((s) => {
    const rel = 'sonidos/' + DIRS[cat] + '/' + s.id + '.mp3';
    catalogued.add(rel);
    if (!fs.existsSync(path.join(www, rel))) bad('falta ' + rel);
    if (!swList.has(rel)) bad(rel + ' no está en la caché de sw.js (ejecuta npm run sonidos)');
  });
});
Object.values(DIRS).forEach((d) => {
  const dir = path.join(www, 'sonidos', d);
  if (!fs.existsSync(dir)) return bad('falta la carpeta sonidos/' + d);
  fs.readdirSync(dir).filter((f) => /\.mp3$/i.test(f)).forEach((f) => { if (!catalogued.has('sonidos/' + d + '/' + f)) bad('sonidos/' + d + '/' + f + ' no está en el catálogo (ejecuta npm run sonidos)'); });
});
swList.forEach((f) => { if (!catalogued.has(f)) bad('sw.js lista ' + f + ' que no está en el catálogo (ejecuta npm run sonidos)'); });

JSON.parse(read('manifest.webmanifest')).icons.forEach((i) => { if (!fs.existsSync(path.join(www, i.src))) bad('falta el icono ' + i.src); });
['index.html', 'styles.css', 'game.js', 'multijugador.js', 'online.js', 'reto.js', 'sala.js', 'extras.js', 'sounds.js', 'modes.js', 'build.js'].forEach((f) => { if (!read('sw.js').includes("'" + f + "'")) bad(f + ' no está en la caché de sw.js'); });

if (JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'capacitor.config.json'), 'utf8')).appId.includes('tuempresa')) console.log('! Recuerda cambiar el appId en capacitor.config.json y en package.json (build.appId) antes de publicar.');
console.log(problems ? '\n' + problems + ' problema(s).' : '✓ Todo en orden.');
process.exit(problems ? 1 : 0);
