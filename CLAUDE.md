# Pares de color

## Al terminar una compilación
Cada vez que termines una compilación (cambios listos para que los reciban los jugadores), ejecuta:

    npm run publicar

Sube el versionCode, compila el APK con la clave fija, lo sube a Supabase (`builds/app.apk`) y avisa en Discord.
Si falla, no mandes el enlace a mano: explica el error.

## Secretos
`.env.local` y `signing/release.keystore` no se suben a GitHub, no se copian a `www/` y no se pegan en el chat.
