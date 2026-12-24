/* Sincroniza el catálogo de sonidos con las carpetas: node scripts/sync-sounds.js (o npm run sonidos).
   - Cada carpeta de www/sonidos/ es una categoría (ver DIRS en www/sounds.js).
   - Los .mp3 nuevos que pongas en una carpeta se añaden solos al selector (el nombre del archivo da el texto:
     "golpe-final.mp3" → "Golpe final"; puedes cambiarlo luego en sounds.js).
   - Se actualiza también la lista de la caché offline (www/sw.js).
   - Las entradas cuyo archivo ya no existe se quitan del catálogo. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const www = path.join(__dirname, '..', 'www');
const soundsFile = path.join(www, 'sounds.js'), swFile = path.join(www, 'sw.js');

const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(soundsFile, 'utf8'), sandbox);
const DIRS = sandbox.window.PC_SOUND_DIRS || { tap: 'toque', level: 'nivel-completo', record: 'nuevo-record', fail: 'derrota' };
const OLD = sandbox.window.PC_SOUNDS || {};
const TITLES = {
  tap: 'Al tocar un cuadrado', level: 'Al completar un nivel (con la mitad del tiempo / en el tiempo mínimo)',
  record: 'Al batir el récord', fail: 'Al perder sin récord'
};

const q = (s) => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
const nice = (id) => { const t = id.replace(/[-_]+/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };

const result = {}, swPaths = [];
for (const cat of Object.keys(DIRS)) {
  const dir = path.join(www, 'sonidos', DIRS[cat]);
  fs.mkdirSync(dir, { recursive: true });
  const files = fs.readdirSync(dir).filter((f) => /\.mp3$/i.test(f)).map((f) => f.replace(/\.mp3$/i, '')).sort();
  const onDisk = new Set(files);
  const list = [];
  (OLD[cat] || []).forEach((s) => { if (onDisk.has(s.id)) { list.push(s); onDisk.delete(s.id); } else console.log('− quitado de "' + cat + '" (ya no existe el archivo): ' + s.id); });
  files.filter((f) => onDisk.has(f)).forEach((f) => { list.push({ id: f, label: nice(f) }); console.log('+ nuevo en "' + cat + '": ' + f); });
  result[cat] = list;
  list.forEach((s) => swPaths.push('sonidos/' + DIRS[cat] + '/' + s.id + '.mp3'));
}

let out = '/* Catálogo de sonidos. Cada categoría es una carpeta dentro de sonidos/.\n' +
  '   Para añadir uno: copia el .mp3 a la carpeta que corresponda y ejecuta  npm run sonidos  (actualiza esta lista y sw.js).\n' +
  '   Para cambiar el texto que se ve en el selector, edita el "label" aquí. */\n';
out += 'window.PC_SOUND_DIRS = { ' + Object.keys(DIRS).map((k) => k + ': ' + q(DIRS[k])).join(', ') + ' };\n';
out += 'window.PC_SOUNDS = {\n' + Object.keys(result).map((cat) =>
  '  // ' + TITLES[cat] + '  →  sonidos/' + DIRS[cat] + '/\n  ' + cat + ': [\n' +
  result[cat].map((s) => '    { id: ' + q(s.id) + ', label: ' + q(s.label) + ' }').join(',\n') + '\n  ]').join(',\n') + '\n};\n';
fs.writeFileSync(soundsFile, out);

const sw = fs.readFileSync(swFile, 'utf8');
const block = '  // SONIDOS:inicio (generado por scripts/sync-sounds.js, no editar a mano)\n' +
  swPaths.map((p) => '  ' + q(p)).join(',\n') + '\n  // SONIDOS:fin';
let next;
if (/\/\/ SONIDOS:inicio[\s\S]*\/\/ SONIDOS:fin/.test(sw)) {
  next = sw.replace(/ {2}\/\/ SONIDOS:inicio[\s\S]*\/\/ SONIDOS:fin/, () => block);
} else {
  /* Primera vez: reemplaza las líneas 'sonidos/...' sueltas por el bloque generado. */
  const lines = sw.split('\n');
  const first = lines.findIndex((l) => /^\s*'sonidos\//.test(l));
  let last = first;
  while (/^\s*'sonidos\//.test(lines[last + 1])) last++;
  const beforeComma = lines[first - 1].replace(/,?\s*$/, ',');
  lines.splice(first - 1, last - first + 2, beforeComma, block);
  next = lines.join('\n');
}
fs.writeFileSync(swFile, next);
console.log('✓ Catálogo: ' + swPaths.length + ' sonidos en ' + Object.keys(DIRS).length + ' carpetas.');
