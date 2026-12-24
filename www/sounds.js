/* Catálogo de sonidos. Cada categoría es una carpeta dentro de sonidos/.
   Para añadir uno: copia el .mp3 a la carpeta que corresponda y ejecuta  npm run sonidos  (actualiza esta lista y sw.js).
   Para cambiar el texto que se ve en el selector, edita el "label" aquí. */
window.PC_SOUND_DIRS = { tap: 'toque', level: 'nivel-completo', record: 'nuevo-record', fail: 'derrota' };
window.PC_SOUNDS = {
  // Al tocar un cuadrado  →  sonidos/toque/
  tap: [
    { id: 'madera', label: 'Madera' },
    { id: 'cuadro-de-texto', label: 'Cuadro de texto' },
    { id: 'parry', label: 'Parry' },
    { id: 'sol', label: 'Sol' },
    { id: 'corte-x', label: 'Corte X' },
    { id: 'sacar-arma', label: 'Sacar arma' },
    { id: 'adrenalina', label: 'Adrenalina' },
    { id: 'killpop', label: 'Killpop' },
    { id: 'amarillo', label: 'Amarillo' },
    { id: 'golpe-critico', label: 'Golpe crítico' },
    { id: 'power-up-mario', label: 'Power up (Mario)' },
    { id: 'golpe-bate', label: 'Golpe de bate' },
    { id: 'teletransporte', label: 'Teletransporte' },
    { id: 'salto-donkey-kong', label: 'Salto (Donkey Kong)' },
    { id: 'golpe-final', label: 'Golpe final (Smash)' },
    { id: 'copiar-habilidad', label: 'Copiar habilidad (Kirby)' },
    { id: 'moneda-mario', label: 'Moneda (Mario)' },
    { id: 'notificacion-mando', label: 'Notificación de mando (Mario Galaxy)' },
    { id: 'experiencia', label: 'Experiencia (Minecraft)' },
    { id: 'menu-melee', label: 'Selección de menú (Melee)' },
    { id: 'recoger-minecraft', label: 'Recoger (Minecraft)' },
    { id: 'pokebola', label: 'Pokébola' },
    { id: 'boton-roblox', label: 'Botón (Roblox)' },
    { id: 'choque', label: 'Choque' },
    { id: 'salto-giratorio', label: 'Salto giratorio (Mario)' }
  ],
  // Al completar un nivel (con la mitad del tiempo / en el tiempo mínimo)  →  sonidos/nivel-completo/
  level: [
    { id: 'critico', label: 'Crítico' },
    { id: 'notificacion', label: 'Notificación' },
    { id: 'spray', label: 'Spray' },
    { id: 'exito', label: 'Éxito' },
    { id: 'sobre', label: 'Tienes un sobre' },
    { id: 'amarillo', label: 'Amarillo' },
    { id: 'invocacion-de-luz', label: 'Invocación de luz' }
  ],
  // Al batir el récord  →  sonidos/nuevo-record/
  record: [
    { id: 'reto-completado', label: 'Reto completado' },
    { id: 'notificacion', label: 'Notificación' },
    { id: 'exito', label: 'Éxito' },
    { id: 'sobre', label: 'Tienes un sobre' },
    { id: 'invocacion-de-luz', label: 'Invocación de luz' },
    { id: 'fanfarria-ff7', label: 'Fanfarria de victoria (Final Fantasy VII)' },
    { id: 'objeto-wind-waker', label: 'Conseguir objeto (Wind Waker)' },
    { id: 'logro-steam', label: 'Logro (Steam)' },
    { id: 'victoria', label: 'Victoria' },
    { id: 'logro-xbox', label: 'Logro (Xbox 360)' }
  ],
  // Al perder sin récord  →  sonidos/derrota/
  fail: [
    { id: 'muerte-geometry-dash', label: 'Muerte (Geometry Dash)' },
    { id: 'kill-fortnite', label: 'Kill (Fortnite)' },
    { id: 'partida-perdida', label: 'Partida perdida (Brawl Stars)' },
    { id: 'risa', label: 'Risa (Kolossos)' },
    { id: 'pierdes-una-vida', label: 'Pierdes una vida (Mario)' },
    { id: 'violin-triste', label: 'Violín triste' },
    { id: 'ominoso', label: 'Ominoso' },
    { id: 'mario-bros-2', label: 'Super Mario Bros 2' },
    { id: 'inicio-batalla', label: 'Inicio de batalla (Undertale)' },
    { id: 'muerte-undertale', label: 'Muerte (Undertale)' },
    { id: 'yunque', label: 'Yunque (Minecraft)' }
  ]
};
