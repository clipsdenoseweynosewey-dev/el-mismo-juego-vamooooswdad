/* Catálogo de modos de juego.
   Para activar un modo nuevo: pon available: true, añade sus reglas a MODE_RULES en game.js
   (build + tap) y, si hace falta, su tabla de tamaños. El récord de cada modo se guarda por separado.
   Un modo con available: false aparece desactivado con la etiqueta "Próximamente". */
window.PC_MODES = [
  { id: 'clasico',      label: 'Pares',        title: 'Encuentra los pares', desc: 'Toca dos cuadrados del mismo color antes de que se acabe el tiempo. Cada nivel tiene menos segundos.', available: true },
  { id: 'doscolores',   label: 'Dos colores',  title: 'Un solo color', desc: 'Cada toque cambia un cuadrado al otro color. Deja todos del mismo color antes de que se acabe el tiempo.', available: true },
  { id: 'reaccion',     label: 'Reacción',     title: 'Reacción', desc: 'Todos los cuadrados son verdes. El tiempo empieza a correr cuando aparece el primer rojo: tócalos lo más rápido que puedas. Si tocas uno verde pierdes 1,5 s.', available: true },
  { id: 'memoria',      label: 'Memoria',      title: 'Memoria', desc: 'Mira los colores unos segundos; luego se tapan. Encuentra las parejas antes de que se acabe el tiempo.', available: true },
  { id: 'orden',        label: 'Orden',        title: 'En orden', desc: 'Toca los colores en la secuencia que aparece arriba del tablero antes de que se acabe el tiempo.', available: true },
  { id: 'intruso',      label: 'Intruso',      title: 'El intruso', desc: 'Todos tienen el mismo color menos uno, apenas distinto. Encuéntralo tres veces en cada nivel.', available: true },
  { id: 'cadena',       label: 'Cadena',       title: 'Cadena', desc: 'Une con el dedo (o toca uno por uno) todos los cuadrados vecinos del mismo color. Limpia el tablero antes de que se acabe el tiempo.', available: true },
  { id: 'ritmo',        label: 'Ritmo',        title: 'Al ritmo', desc: 'Toca el cuadrado que se enciende antes de que llegue el siguiente golpe.', available: false },
  { id: 'confusion',    label: 'Confusión',    title: 'Confusión', desc: 'El nombre de un color aparece pintado de otro. Toca el color de las letras (en Extremo, fíjate qué te pide).', available: true },
  { id: 'zen',          label: 'Zen',          title: 'Zen', desc: 'Sin tiempo, sin puntos y sin perder. Solo dos colores que se alternan con cada toque, con su sonido. Elige el sonido en los ajustes (engranaje) y relájate.', available: true }
];
