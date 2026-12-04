// Contenido propio de cada página /busco/<instrumento>: lo que hay que saber al buscar ese músico.
// Texto plano (el renderer escapa). Sin datos inventados: consejos prácticos y verificables.
// Los archivos que empiezan por _ en api/ no se despliegan como funciones de Vercel.

/** What a band should say in its ad to find each instrument: practical, specific, no invented facts. */
const INSTRUMENT_TIPS = {
  guitarrista: ['Di si buscáis guitarra rítmica, solista o las dos, y si es eléctrica o acústica.', 'Nombra dos o tres bandas de referencia: dice más del sonido que cualquier etiqueta de estilo.', 'Aclara si hay temas propios, versiones o ambos, y si toca componer.'],
  bajista: ['Di el estilo y si el bajo va con púa, con dedos o slap: cambia mucho el perfil.', 'Si hay contrabajo o bajo de cinco cuerdas en algún tema, dilo desde el principio.', 'Cuenta si el bajista también haría coros.'],
  bateria: ['Di si el local ya tiene batería montada: muchos baterías solo llevan platos, caja y pedal.', 'Indica cuántos días a la semana ensayáis y a qué hora: la batería es el instrumento más difícil de mover.', 'Si tocáis con claqueta o secuencias, avísalo.'],
  cantante: ['Di si buscáis voz principal o coros, y en qué idioma se canta.', 'Si tenéis temas grabados, enlázalos para que pueda ver si encaja con su registro.', 'Aclara si las letras ya están escritas o si el cantante también compondría.'],
  teclista: ['Di si basta con un teclado o hacen falta sintetizadores, órgano o samples.', 'Indica si el local tiene teclado o amplificación para él.', 'Cuenta si hay partes con secuencias o arreglos que tenga que preparar.'],
  pianista: ['Di si es para banda, dúo, coro o acompañamiento, y si hay piano en el local.', 'Indica el repertorio: clásico, jazz, pop, canción de autor…', 'Si es para bolos, di cuántos al mes y si son pagados.'],
  saxofonista: ['Di qué saxo buscáis (alto, tenor, barítono) o si os vale cualquiera.', 'Aclara si son solos, frases con una sección de vientos o ambas cosas.', 'Si tenéis partituras o grabaciones de los arreglos, dilo: ahorra muchos ensayos.'],
  trompetista: ['Di si la trompeta va sola o en sección con saxo o trombón.', 'Indica el estilo: no se toca igual en ska, salsa, funk o una banda de versiones.', 'Aclara si hay arreglos escritos o hay que sacarlos de oído.'],
  violinista: ['Di si buscáis violín clásico, folk o eléctrico con efectos.', 'Aclara si toca melodías, acompañamiento o improvisación.', 'Indica si el violinista necesita pastilla o micro propio para el directo.'],
  percusionista: ['Di qué percusión hace falta: cajón, congas, timbales, pequeña percusión…', 'Aclara si acompaña a una batería o la sustituye.', 'Indica si el local tiene algo de material o lo tiene que llevar todo.'],
};
const GENERIC_TIPS = ['Di el estilo, dos o tres bandas de referencia y si hay temas propios o versiones.', 'Indica en qué zona ensayáis, cuántos días a la semana y si tenéis local.', 'Cuenta qué nivel buscáis y si hay bolos a la vista.'];

/** A short, specific intro per instrument: what changes when you look for that musician. */
const INSTRUMENT_INTRO = {
  guitarrista: [
    'La guitarra es el instrumento con más músicos disponibles, así que el reto no es encontrar a alguien, sino encontrar a quien encaja. Lo que más filtra es el estilo y el papel: no buscáis lo mismo si queréis riffs de rock, arpegios de indie o rasgueo para versiones acústicas.',
    'Pide siempre algo grabado, aunque sea un vídeo con el móvil, y fíjate en el sonido además de la técnica: el equipo y la forma de usar los efectos dicen mucho de si encajará con vuestro grupo.',
  ],
  bajista: [
    'Se suele decir que faltan bajistas, y en muchas provincias es verdad: hay menos que guitarristas y suelen tocar en más de una banda. Por eso conviene escribir pronto y dejar claro el compromiso que pedís.',
    'Un buen bajista se nota más en directo que en un vídeo: si podéis, haced la primera prueba tocando juntos con la batería, que es con quien más tiene que entenderse.',
  ],
  bateria: [
    'La batería marca el ritmo de toda la banda y es el puesto más difícil de cubrir en muchas zonas. Lo práctico manda: dónde ensayáis, si el local tiene batería montada y a qué hora, porque un batería no puede llevar su kit a cualquier sitio.',
    'Si tocáis con claqueta, secuencias o pads electrónicos, decidlo desde el principio: no todos los baterías están acostumbrados y cambia mucho la preparación.',
  ],
  cantante: [
    'La voz es lo primero que escucha el público, y encontrar cantante suele ser lo que más tarda. Lo que más ayuda es tener algo grabado de la banda: así quien canta puede ver si los temas le quedan bien de tono y de estilo antes de quedar.',
    'Aclarad también si buscáis a alguien que solo cante o que además escriba letras, toque algún instrumento o lleve la imagen de la banda en redes.',
  ],
  teclista: [
    'El teclista cubre muchos papeles distintos: pianos, órganos, sintetizadores, cuerdas o samples. Antes de buscar, decide qué sonidos necesitáis de verdad en vuestros temas.',
    'Pregunta qué equipo tiene, porque un teclado de escenario y un sintetizador analógico no sirven para lo mismo, y si se maneja con secuencias o programación si vuestra música lo pide.',
  ],
  pianista: [
    'Buscar pianista es distinto según para qué sea: acompañar a un cantante, tocar en un trío de jazz, formar parte de una banda de pop o cubrir actuaciones en eventos. Cuanto más concreto seas con el repertorio, más fácil será encontrar a la persona adecuada.',
    'Ten en cuenta dónde se va a tocar: muchos locales y salas no tienen piano, así que pregunta si el pianista tiene teclado de 88 teclas propio y cómo lo transporta.',
  ],
  saxofonista: [
    'El saxo da mucho color a estilos como el funk, el soul, el ska, el jazz o las bandas de versiones. Antes de buscar, decide si queréis a alguien para solos, para hacer una sección de vientos con otros músicos o para ambas cosas.',
    'No todos los saxofonistas tocan todos los saxos: el alto y el tenor son los más habituales. Si vuestros temas piden uno en concreto, dilo en el anuncio.',
  ],
  trompetista: [
    'La trompeta es clave en el ska, la salsa, el funk, el jazz o las charangas, y suele ir acompañada de otros vientos. Aclara si buscáis a alguien para una sección o para tocar sola.',
    'Pregunta si lee partitura o saca los arreglos de oído: cambia mucho la forma de preparar los ensayos.',
  ],
  violinista: [
    'El violín encaja en folk, música celta, pop, rock o canción de autor, pero cada estilo pide algo distinto: melodías, acompañamiento o improvisación. Di cuál es el vuestro.',
    'Para el directo, pregunta si tiene pastilla o violín eléctrico: amplificar un violín acústico en un escenario con batería no es sencillo.',
  ],
  percusionista: [
    'La percusión suma mucho en flamenco, música latina, fusión o pop acústico. Antes de buscar, decide qué instrumentos queréis: cajón, congas, timbales o pequeña percusión.',
    'Aclara si acompaña a una batería o si es la única percusión de la banda, porque cambia el papel y el material que tiene que llevar.',
  ],
};

/** Questions people ask about each instrument, beyond the shared ones. */
const INSTRUMENT_FAQ = {
  guitarrista: [
    ['¿Busco guitarra rítmica o solista?', 'Depende de cuántas guitarras haya ya. Si sois una sola guitarra, necesitáis a alguien que haga las dos cosas. Si ya hay una, decid qué papel falta para que se presente quien encaja.'],
  ],
  bajista: [
    ['¿Por qué cuesta encontrar bajista?', 'Suele haber menos bajistas que guitarristas y muchos tocan en varias bandas. Ayuda escribir pronto, ser claro con los horarios y ofrecer un ensayo de prueba concreto.'],
  ],
  bateria: [
    ['¿El batería tiene que llevar su batería al local?', 'Lo habitual es que el local tenga una batería montada y el batería lleve platos, caja y pedal. Si vuestro local no tiene, dilo en el anuncio porque es lo primero que preguntarán.'],
  ],
  cantante: [
    ['¿Cómo hago la prueba a un cantante?', 'Pasadle antes dos o tres temas con el tono en que los tocáis y dejad que proponga si necesita bajarlos. Grabad la prueba con el móvil: se escucha mejor después que en el momento.'],
  ],
  teclista: [
    ['¿Qué diferencia hay entre teclista y pianista?', 'El pianista suele centrarse en el piano y su repertorio; el teclista maneja también sintetizadores, órganos y sonidos programados. En una banda de pop, rock o electrónica normalmente buscáis teclista.'],
  ],
  pianista: [
    ['¿Puedo buscar pianista para una boda o un evento?', 'Sí. En BandYou hay pianistas que hacen bolos: mira sus perfiles, sus estilos y escríbeles directamente con la fecha, el lugar y el repertorio que buscas.'],
  ],
  saxofonista: [
    ['¿Saxo alto o tenor?', 'El alto tiene un sonido más brillante y el tenor más grave y cálido. En funk, soul y rock se usan mucho los dos; si vuestros temas piden uno, dilo, y si no, deja que el saxofonista proponga.'],
  ],
  trompetista: [
    ['¿Necesito más de un viento?', 'No siempre. Una trompeta sola funciona bien en muchos estilos; en ska, funk o salsa suele sonar mejor una sección con saxo o trombón.'],
  ],
  violinista: [
    ['¿Cómo se amplifica un violín en directo?', 'Con una pastilla, un micro de pinza o un violín eléctrico. Pregúntalo en la primera conversación: es lo que más condiciona cómo sonará en la sala.'],
  ],
  percusionista: [
    ['¿Percusionista o batería?', 'Una batería marca el ritmo con bombo, caja y platos; un percusionista aporta color con cajón, congas o pequeña percusión. Hay bandas que tienen ambos y otras que solo necesitan uno.'],
  ],
};

module.exports = { INSTRUMENT_TIPS, GENERIC_TIPS, INSTRUMENT_INTRO, INSTRUMENT_FAQ };
