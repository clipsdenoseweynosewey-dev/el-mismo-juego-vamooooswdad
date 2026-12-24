# Sonidos

Cada carpeta es un tipo de sonido:

| Carpeta            | Cuándo suena                                                        |
| ------------------ | ------------------------------------------------------------------- |
| `toque/`           | Al tocar un cuadrado                                                |
| `nivel-completo/`  | Al completar un nivel con la mitad del tiempo, o en el tiempo mínimo |
| `nuevo-record/`    | Al terminar la partida con un récord nuevo                          |
| `derrota/`         | Al terminar la partida sin récord                                   |

## Añadir un sonido
1. Copia el `.mp3` a la carpeta que corresponda (nombre en minúsculas y con guiones: `golpe-final.mp3`).
2. Desde la raíz del proyecto ejecuta `npm run sonidos`. Lo añade al selector del juego y a la caché offline.
3. (Opcional) Cambia el texto que se ve en el selector editando su `label` en `www/sounds.js`.

Si quieres el mismo sonido en dos categorías, copia el archivo a las dos carpetas.
Para quitar uno, borra el archivo y vuelve a ejecutar `npm run sonidos`.
`npm run check` avisa si algo no coincide.

## Nueva categoría
Crea la carpeta, añádela en `PC_SOUND_DIRS` de `www/sounds.js` y dale un selector en `index.html` / `game.js` (`setupSound`).
