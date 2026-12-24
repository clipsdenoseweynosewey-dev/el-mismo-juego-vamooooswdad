# Pares de color

> 🤖 **¿Eres una IA o vas a pedirle ayuda a una?** Lee primero [`CONTEXTO_IA.md`](CONTEXTO_IA.md): explica el proyecto, las reglas, la estructura y las trampas conocidas.

Juego web (HTML + CSS + JS, sin dependencias) listo para empaquetarse como app de **Android, iOS y escritorio (Windows / macOS / Linux)**.

```
www/                  ← todo el juego (lo que se empaqueta en todas las plataformas)
  index.html  styles.css  game.js  sounds.js  modes.js
  sw.js  manifest.webmanifest   ← modo offline / PWA
  icons/  sonidos/{toque,nivel-completo,nuevo-record,derrota}/
electron/main.js      ← envoltura de escritorio (Electron)
capacitor.config.json ← configuración para Android / iOS
scripts/check.js      ← verificador previo a empaquetar (npm run check)
icon-source-1024.png  ← icono base para generar los de la tienda
supabase/             ← esquema SQL y guía para las cuentas y el progreso en la nube (www/nube-config.js)
```

## Probar en el navegador
`npm start` (o cualquier servidor estático apuntando a `www/`). No abrir con `file://`: los sonidos se cargan con `fetch`.
Antes de empaquetar, ejecuta siempre `npm run check`.

## Opción A: PWA
Sube `www/` a un hosting con HTTPS (Netlify, GitHub Pages, Firebase Hosting…). En el móvil: menú del navegador → «Instalar app». En PC (Chrome/Edge): icono de instalar en la barra de direcciones. Funciona sin conexión y se actualiza solo cuando hay red.

## Opción B: Android / iOS con Capacitor
```
npm install
npx cap add android      # y/o: npx cap add ios  (iOS requiere Mac + Xcode)
npm run assets           # genera los iconos nativos desde icon-source-1024.png
npx cap sync
npx cap open android     # Android Studio → Build → Generate Signed Bundle
```
Antes de publicar:
1. Cambiar `appId` en `capacitor.config.json` (p. ej. `com.tunombre.paresdecolor`) y `build.appId` en `package.json`.
2. El botón Atrás de Android y el bloqueo en vertical (solo teléfonos) ya están programados en `game.js` con los plugins `@capacitor/app` y `@capacitor/screen-orientation`; tras `npx cap sync` quedan activos.
3. Cada vez que cambies `www/`, ejecuta `npx cap sync`.

## Obtener el APK (Android)
**Sin instalar nada (recomendado):** sube esta carpeta a un repositorio de GitHub → pestaña **Actions** → «Compilar APK» → **Run workflow**. Al terminar (unos 5–10 min), entra en esa ejecución y descarga **pares-de-color-apk** (dentro está `app-debug.apk`). Cópialo al móvil y ábrelo (hay que permitir «instalar apps de origen desconocido»). El flujo está en `.github/workflows/apk.yml`.
**En tu PC:** instala Node, JDK 21 y Android Studio y ejecuta los pasos de la Opción B; luego `cd android && ./gradlew assembleDebug` deja el APK en `android/app/build/outputs/apk/debug/app-debug.apk` (o en Android Studio: Build → Build APK(s)).
El APK de depuración sirve para instalar en tu móvil; para **Google Play** hace falta un AAB firmado con tu propia clave (Opción B) y cambiar antes el `appId`.

## Opción C: Escritorio con Electron
```
npm install
npm run desktop          # abre el juego en una ventana
npm run dist:win         # instalador .exe (hazlo en Windows)
npm run dist:mac         # .dmg (hazlo en un Mac)
npm run dist:linux       # AppImage (hazlo en Linux)
```
Los instaladores quedan en `dist/`. El juego se sirve con un protocolo propio (`app://`) para que los récords y monedas guardados no se pierdan. F11 = pantalla completa.

## Derechos de los sonidos
Muchos sonidos son de juegos y franquicias de terceros (Mario, Pokémon, Final Fantasy VII, Undertale, Minecraft, Fortnite, Xbox, Steam, Roblox, Brawl Stars, Smash, Zelda, Kirby, Geometry Dash…). Sirven para uso personal, pero **las tiendas pueden rechazar o retirar la app** por infracción de copyright. Antes de publicar, sustituir por sonidos propios o con licencia libre (CC0, Pixabay, freesound CC0…).
Para cambiarlos: reemplaza o añade los `.mp3` en la carpeta de `www/sonidos/` que corresponda y ejecuta `npm run sonidos` (actualiza el catálogo y la caché offline solo). Más detalles en `www/sonidos/LEEME.md`.
