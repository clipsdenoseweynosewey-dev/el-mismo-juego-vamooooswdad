#!/usr/bin/env node
/* Un solo comando:  npm run publicar
   Sube versionCode → compila el APK firmado siempre con la misma clave → lo sube a Supabase Storage (builds/app.apk)
   → avisa por Discord. Si un paso falla, se detiene y no envía el enlace. Secretos: solo en .env.local y signing/. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { spawnSync } = require('child_process');
const RAIZ = path.resolve(__dirname, '..'), WIN = process.platform === 'win32';
const en = (...p) => path.join(RAIZ, ...p);
const ENV = en('.env.local'), CLAVE = en('signing', 'release.keystore'), VERSION = en('version.json'), ALIAS = 'pares';
const BUCKET = 'builds', OBJETO = 'app.apk';
let paso = 'preparación';

function fallar(msg) { throw new Error(msg); }
function leerEnv() {
  if (!fs.existsSync(ENV)) fallar('Falta el archivo .env.local en la carpeta del proyecto.');
  const e = {};
  for (const l of fs.readFileSync(ENV, 'utf8').split(/\r?\n/)) { const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(l); if (m) e[m[1]] = m[2]; }
  return e;
}
function correr(cmd, args, op) {
  const q = a => WIN && /[\s&()^]/.test(a) ? '"' + a + '"' : a;
  const r = spawnSync(q(cmd), args.map(q), Object.assign({ cwd: RAIZ, stdio: 'inherit', shell: WIN }, op));
  if (r.error || r.status !== 0) fallar('Falló «' + path.basename(cmd) + ' ' + args[0] + '»' + (r.error ? ': ' + r.error.message : ' (mira el texto de arriba).'));
}
const primero = lista => lista.filter(Boolean).find(p => fs.existsSync(p));

function herramientas() {
  const sdk = primero([process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk'),
    path.join(os.homedir(), 'Library', 'Android', 'sdk'), path.join(os.homedir(), 'Android', 'Sdk')]);
  if (!sdk) fallar('No encuentro el SDK de Android. Instala Android Studio, ábrelo una vez y vuelve a probar.');
  const java = primero([process.env.JAVA_HOME, 'C:\\Program Files\\Android\\Android Studio\\jbr',
    '/Applications/Android Studio.app/Contents/jbr/Contents/Home']);
  const bin = n => java ? path.join(java, 'bin', n + (WIN ? '.exe' : '')) : n;
  const v = spawnSync(bin('java'), ['-version'], { encoding: 'utf8' });
  const num = parseInt((/version "(\d+)/.exec(v.stderr || '') || [])[1], 10);
  if (!(num >= 21)) fallar('Hace falta Java 21 o más nuevo (viene con Android Studio). Encontrado: ' + (num || 'ninguno') + '.');
  return { env: Object.assign({}, process.env, { ANDROID_HOME: sdk }, java ? { JAVA_HOME: java } : {}), keytool: bin('keytool') };
}

/* La clave se crea una sola vez. Su huella queda en version.json: si el archivo se pierde, no se inventa otra. */
function claveDeFirma(env, ver, keytool) {
  if (!fs.existsSync(CLAVE)) {
    if (ver.huella) fallar('Falta signing/release.keystore y ya se publicó con ella. Restaura tu respaldo (y KEYSTORE_PASSWORD en .env.local); con otra clave nadie podría actualizar.');
    env.KEYSTORE_PASSWORD = env.KEYSTORE_PASSWORD || crypto.randomBytes(18).toString('hex');
    if (!/^KEYSTORE_PASSWORD=.+$/m.test(fs.readFileSync(ENV, 'utf8'))) fs.appendFileSync(ENV, '\n# Contraseña de signing/release.keystore\nKEYSTORE_PASSWORD=' + env.KEYSTORE_PASSWORD + '\n');
    fs.mkdirSync(en('signing'), { recursive: true });
    correr(keytool, ['-genkeypair', '-keystore', CLAVE, '-storetype', 'PKCS12', '-alias', ALIAS, '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000',
      '-storepass:env', 'KEYSTORE_PASSWORD', '-dname', 'CN=Pares de color'], { env: Object.assign({}, process.env, { KEYSTORE_PASSWORD: env.KEYSTORE_PASSWORD }), shell: false });
    console.log('\n*** CLAVE NUEVA. Respalda AHORA estos dos archivos fuera del proyecto (USB o gestor de contraseñas):\n    ' + CLAVE + '\n    ' + ENV + '\n    Si los pierdes, no podrás publicar actualizaciones. ***\n');
  }
  if (!env.KEYSTORE_PASSWORD) fallar('Falta KEYSTORE_PASSWORD en .env.local.');
  const r = spawnSync(keytool, ['-list', '-v', '-keystore', CLAVE, '-storepass:env', 'KEYSTORE_PASSWORD', '-alias', ALIAS], { encoding: 'utf8', env: Object.assign({}, process.env, { KEYSTORE_PASSWORD: env.KEYSTORE_PASSWORD }) });
  const huella = (/SHA-?256\)?:\s*([0-9A-F:]{95})/i.exec(r.stdout || '') || [])[1];
  if (!huella) fallar('No pude abrir la clave de firma: ¿la contraseña de .env.local es la correcta?');
  if (ver.huella && ver.huella !== huella) fallar('Esta clave no es la misma con la que se publicó antes. No sigo.');
  return huella;
}

function sinSecretos(env) {
  const secretos = [env.DISCORD_WEBHOOK, env.SUPABASE_SERVICE_ROLE_KEY, env.KEYSTORE_PASSWORD].filter(Boolean);
  (function ver(d) {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) ver(p);
      else if (/^\.env|\.(keystore|jks)$/.test(f.name) || secretos.some(s => fs.readFileSync(p).includes(s))) fallar('Hay un secreto dentro de la app (' + p + '). Quítalo antes de publicar.');
    }
  })(en('www'));
}

function compilar(env, t, ver) {
  if (!fs.existsSync(en('node_modules', '@capacitor', 'android'))) correr('npm', ['install']);
  correr('node', ['scripts/check.js']);
  if (!fs.existsSync(en('android'))) correr('npx', ['cap', 'add', 'android']);
  fs.mkdirSync(en('assets'), { recursive: true });
  fs.copyFileSync(en('icon-source-1024.png'), en('assets', 'icon-only.png'));
  correr('npx', ['capacitor-assets', 'generate', '--android', '--iconBackgroundColor', '#0F1115', '--iconBackgroundColorDark', '#0F1115']);
  correr('npx', ['cap', 'sync', 'android']);
  /* mismo arranque e icono que la compilación de GitHub */
  const res = en('android', 'app', 'src', 'main', 'res');
  for (const d of fs.readdirSync(res)) fs.rmSync(path.join(res, d, 'splash.png'), { force: true });
  const estilos = path.join(res, 'values', 'styles.xml');
  let x = fs.readFileSync(estilos, 'utf8');
  if (!x.includes('windowSplashScreenBackground')) fs.writeFileSync(estilos, x.replace('<item name="android:background">@drawable/splash</item>',
    '<item name="android:background">@drawable/splash</item><item name="android:windowBackground">@drawable/splash</item><item name="windowSplashScreenBackground">#0F1115</item><item name="windowSplashScreenAnimatedIcon">@android:color/transparent</item>'));
  fs.cpSync(en('android-res'), res, { recursive: true });
  const gradle = en('android', 'app', 'build.gradle');
  let g = fs.readFileSync(gradle, 'utf8').replace(/versionCode \d+/, 'versionCode ' + ver.code).replace(/versionName "[^"]*"/, 'versionName "' + ver.name + '"');
  if (!g.includes('// firma-pares')) g += `
// firma-pares
android {
  signingConfigs { pares {
    storeFile file('../../signing/release.keystore'); storePassword System.getenv('KEYSTORE_PASSWORD')
    keyAlias '${ALIAS}'; keyPassword System.getenv('KEYSTORE_PASSWORD')
  } }
  buildTypes { release { signingConfig signingConfigs.pares } }
}
`;
  fs.writeFileSync(gradle, g);
  const apk = en('android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
  fs.rmSync(apk, { force: true });
  correr(WIN ? 'gradlew.bat' : './gradlew', ['assembleRelease'], { cwd: en('android'), env: Object.assign({}, t.env, { KEYSTORE_PASSWORD: env.KEYSTORE_PASSWORD }) });
  if (!fs.existsSync(apk)) fallar('Gradle terminó pero no dejó el APK.');
  return apk;
}

async function api(env, metodo, ruta, body, cab) {
  const k = env.SUPABASE_SERVICE_ROLE_KEY;
  const r = await fetch(env.SUPABASE_URL + '/storage/v1' + ruta, { method: metodo, body, headers: Object.assign({ apikey: k, authorization: 'Bearer ' + k }, cab) });
  return { ok: r.ok, status: r.status, texto: await r.text() };
}
async function subir(env, apk) {
  const json = { 'content-type': 'application/json' }, datos = JSON.stringify({ id: BUCKET, name: BUCKET, public: true });
  let r = await api(env, 'GET', '/bucket/' + BUCKET);
  if (!r.ok) {
    if (!/not.?found/i.test(r.texto)) fallar('Supabase no me dejó consultar el bucket (' + r.status + '): ' + r.texto);
    r = await api(env, 'POST', '/bucket', datos, json);
    if (!r.ok) fallar('No pude crear el bucket (' + r.status + '): ' + r.texto);
  } else if (!JSON.parse(r.texto).public) {
    r = await api(env, 'PUT', '/bucket/' + BUCKET, datos, json);
    if (!r.ok) fallar('No pude hacer público el bucket (' + r.status + '): ' + r.texto);
  }
  const bytes = fs.readFileSync(apk);
  r = await api(env, 'POST', '/object/' + BUCKET + '/' + OBJETO, bytes, { 'content-type': 'application/vnd.android.package-archive', 'cache-control': 'max-age=0', 'x-upsert': 'true' });
  if (!r.ok) fallar('La subida falló (' + r.status + '): ' + r.texto);
  const link = env.SUPABASE_URL + '/storage/v1/object/public/' + BUCKET + '/' + OBJETO + '?download=' + OBJETO;
  const c = await fetch(link, { headers: { 'cache-control': 'no-cache' } });
  if (!c.ok || !Buffer.from(await c.arrayBuffer()).equals(bytes)) fallar('El enlace público no devuelve el APK recién subido (' + c.status + ').');
  return link;
}

async function main() {
  const env = leerEnv();
  if (!/^https?:\/\/\S+\/api\/webhooks\/\S+/.test(env.DISCORD_WEBHOOK || '')) fallar('DISCORD_WEBHOOK de .env.local no es válido.');
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) fallar('Falta SUPABASE_SERVICE_ROLE_KEY (o SUPABASE_URL) en .env.local.');
  const t = herramientas();

  paso = '1. versión';
  const ver = fs.existsSync(VERSION) ? JSON.parse(fs.readFileSync(VERSION, 'utf8')) : { code: 100 };   /* 100: por encima de las de GitHub */
  ver.code += 1; ver.name = '1.' + ver.code;

  paso = '2. compilar';
  ver.huella = claveDeFirma(env, ver, t.keytool);
  sinSecretos(env);
  const apk = compilar(env, t, ver);
  fs.writeFileSync(VERSION, JSON.stringify(ver, null, 2) + '\n');

  paso = '3. subir a Supabase';
  const link = await subir(env, apk);

  paso = '4. avisar en Discord';
  const fecha = new Date().toLocaleString('es-MX', { timeZone: 'America/Mexico_City', dateStyle: 'long', timeStyle: 'short' });
  const r = await fetch(env.DISCORD_WEBHOOK + '?wait=true', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ content: '**Pares de color ' + ver.name + '** (versionCode ' + ver.code + ') — ' + fecha + '\nDescargar APK: ' + link }) });
  if (!r.ok) fallar('El APK ya está subido, pero Discord rechazó el aviso (' + r.status + ').');
  console.log('\nListo: versión ' + ver.name + ' publicada.\n' + link);
}
main().catch(e => {
  let m = String(e && e.message || e) + (e && e.cause ? ' (' + e.cause.message + ')' : '');
  console.error('\nSE DETUVO en el paso «' + paso + '»: ' + m.replace(/https:\/\/discord(app)?\.com\/api\/webhooks\/\S+/g, '[webhook]'));
  process.exit(1);
});
