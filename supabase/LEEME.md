# Conectar el juego con Supabase (cuentas + progreso en la nube)

1. Crea una cuenta gratis en <https://supabase.com> y un proyecto nuevo (guarda la contraseña de la base de datos).
2. En el proyecto: **SQL Editor → New query**, pega el contenido de `esquema.sql` y pulsa **Run**. Debe decir *Success*.
3. En **Project Settings → API** copia:
   - **Project URL** (`https://xxxxxxxx.supabase.co`)
   - la clave pública: **anon / public** (empieza por `eyJ…`) o **Publishable key** (`sb_publishable_…`).
   ⚠️ NO copies la clave `service_role` / `secret`: esa nunca debe ir en el juego.
4. Abre `www/nube-config.js`, pega la URL y la clave pública entre las comillas y vuelve a empaquetar la app.

Mientras `nube-config.js` esté vacío, el juego funciona como antes: solo pide un nombre y todo se guarda en el dispositivo.

## Qué se guarda en la nube
Por cada nombre: contraseña (bcrypt, nunca en claro), nivel máximo, niveles totales, puntaje máximo y los récords de cada modo y dificultad.
Monedas, diamantes y skins siguen guardándose solo en el dispositivo.

## Reglas
- El nombre es único sin distinguir mayúsculas («Ana» = «ana»). 3–16 caracteres: letras, números, espacios, `_ . -`.
- Contraseña: 6 a 72 caracteres. 5 contraseñas erróneas seguidas bloquean ese nombre 15 minutos.
- Lo guardado solo puede subir: el servidor nunca baja un nivel, puntaje o récord ya registrado.

## Tabla de clasificación
En el menú principal está el botón **Clasificación**: muestra el top 50 y se puede elegir «General · puntaje máximo» o un modo y dificultad concretos.
Usa las funciones `clasificacion` (general) y `clasificacion_modo` (por modo y dificultad) de `esquema.sql`.
**Si ya habías ejecutado una versión anterior de `esquema.sql`, vuelve a pegarlo y ejecutarlo** (es seguro repetirlo) para crear `clasificacion_modo`.
Antes de abrir la tabla el juego sube tu progreso, así que tu puntaje sale al momento. Solo aparecen jugadores con cuenta.
Desde fuera del juego: `POST {URL}/rest/v1/rpc/clasificacion` con `{"p_limite": 50}` o `POST .../rpc/clasificacion_modo` con `{"p_clave": "clasico:facil", "p_limite": 50}`, con las cabeceras `apikey` (y `Authorization: Bearer` si usas la clave `eyJ…`).

## Nivel en la clasificación
La tabla muestra el nivel junto al puntaje. **Vuelve a pegar y ejecutar `esquema.sql`** para verlo en las tablas por modo y dificultad.
Los récords hechos antes de este cambio no tienen nivel guardado hasta que se superen.

## Límite conocido
Los puntajes los calcula y envía el propio juego, así que alguien con conocimientos podría enviar valores falsos
(el servidor solo limita cifras absurdas). Para una clasificación a prueba de trampas habría que validar las partidas en el servidor.
