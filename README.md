# Nuberu · demo

**Nuberu** es un boletín semanal con inteligencia artificial que envía a cada profesional sanitario unas 10 novedades de su especialidad y de los temas que elija, resumidas a su nivel y siempre enlazadas a la fuente original.

Este repositorio contiene la **demo que funciona de verdad**: la interfaz de alta y un servidor que busca en fuentes fiables, elige y resume las noticias con IA (Claude, de Anthropic) y envía el boletín por correo con sus tres botones operativos.

![Diez pantallas de la interfaz en el móvil](docs/pantallas.png)

## Qué hace la demo

1. **Te das de alta** con el correo corporativo, la especialidad, hasta 5 temas y el nivel (Orbayu, Chaparrón o Tormenta). El primer boletín se ve al momento en la web; por correo llega antes un enlace para **confirmar la dirección** y, al confirmarla, el boletín.
2. **Nuberu busca** en PubMed, organismos oficiales, revistas médicas, prensa sanitaria y, para los temas no laborales, medios de referencia (ver [Fuentes](#fuentes)).
3. **Filtra y resume**: la IA elige 10 noticias respetando la regla del 50 % (5 de la especialidad y 5 repartidas entre tus temas; sin temas, las 10 de la especialidad) y las resume en español al nivel elegido, solo con lo que dice la fuente. Cada tarea la hace el modelo justo para ella (ver [Costes](#costes)).
4. **Te llega el boletín** al correo (y lo ves al momento en el móvil de la vista previa): con la pregunta relámpago, los botones **Más complejo**, **Más sencillo** y **Añadir tema**, y la baja en un clic. Cada semana que lo abres ganas una **estrella** (la insignia naranja de la nube); solo la ves tú.
5. **Fechas para ti**: Nuberu deduce quién eres por tu especialidad (por ejemplo, «Cardiología» en Medicina es un cardiólogo) y busca las fechas que te importan: congresos de tus sociedades científicas y sus plazos, convocatorias, oposiciones, normas que entran en vigor, días mundiales y cursos. También busca las de tus temas. Salen en el boletín (botón del calendario con «N fechas» en la web y «Fechas que vienen» en el correo), con su fuente y «Añadir al calendario».
6. **Tú decides**: los botones del correo cambian tus preferencias de verdad. En cada noticia, **«¿Te ha servido? Sí / No»** (en el correo y en la web): las valoraciones salen agregadas en el panel de administración. Para volver a entrar, pon tu correo en la web: si ya estás suscrito, te llega un **código de 6 cifras** y, al escribirlo, entras en tus preferencias. En la web, **Ver el próximo boletín** genera la siguiente entrega con los cambios, para enseñar en directo cómo se adapta.
7. **Cada lunes a las 8:00** (hora de Madrid) llega el boletín de la semana a todas las suscripciones activas y confirmadas, sin intervención. Se prepara de madrugada en lote, a mitad de precio. Quien ya recibió uno esa semana (al darse de alta o al confirmar) no recibe otro.

Mientras se genera, la nube cuenta en qué paso va (buscando, eligiendo, resumiendo, enviando). Lo que más tarda es la IA: cuenta con alrededor de un minuto.

**Plan B.** Si la IA no está configurada o falla, el boletín sale igual con los textos reales de las fuentes, sin resumir. Si el servidor no está, `dist/index.html` abierto con doble clic sigue funcionando como prototipo sin conexión.

## Probar en local

Requisitos: [Node.js](https://nodejs.org) 22 o superior.

```bash
npm install
npm run demo
```

Abre http://localhost:3000 (la demo de la ponencia) o http://localhost:3000/alta (la web de alta). `npm run demo` es el **modo pruebas**: usa fuentes de muestra e IA simulada, sin red ni claves. Los correos se guardan en `datos/correos/` para abrirlos en el navegador.

Para probar con fuentes reales, IA y correo, crea un archivo `.env` (no se sube al repositorio) con las variables de la tabla de abajo y arranca así:

```bash
node --env-file=.env server/index.mjs
```

Sin `ANTHROPIC_API_KEY`, se usa el plan B. Sin `RESEND_API_KEY`, los correos quedan en `datos/correos/`.

Para trabajar solo en la interfaz, sin servidor: `npm run dev` (http://localhost:5173, se reconstruye al guardar) y `npm run build` (genera `dist/index.html` y `dist/ponencia.html`).

## Demo de la ponencia

Para la **Jornada Técnica Pasqal 2026** hay una demo interactiva de qué será Nuberu y qué se espera de él, y es la **portada** del sitio (http://localhost:3000 con `npm run demo`; también en `/ponencia`). La web de alta está en **`/alta`**, para que el público se apunte en directo con el QR del último capítulo. Los enlaces de los correos (`/?t=…`, también los ya enviados) y `/?ensayo` siguen llevando a la web de alta: el servidor los redirige a `/alta`. Sin el bloque `ponencia` en la configuración, la portada vuelve a ser la web de alta.

Son once capítulos que se pasan como diapositivas: portada, el problema (un contador de PubMed en directo y cuántas horas haría falta leer), qué es Nuberu, **pruébelo** (un simulador de especialidad, temas, regla del 50 % y nivel, con el boletín cambiando en un móvil), cómo funciona (el motor paso a paso, con quién hace cada paso: el código o qué gama de IA), **el boletín** (la edición de ejemplo de Marta, enfermera de UCI, con sus fuentes reales enlazadas a PubMed y al DOI, la misma noticia en los tres niveles y una pregunta relámpago), **fuentes y garantías** (las cinco familias del catálogo y las comprobaciones de cada noticia), qué se espera (indicadores del piloto y una calculadora de coste y horas de revisión), el plan por fases, **el alta** (la web de alta de verdad dentro de un móvil, en modo ensayo, para recorrerla en directo, y un QR para que el público la pruebe en su teléfono) y el cierre con el QR del alta real.

- **Proyector o portátil**: un escenario de 16:9 que se escala solo, sin scroll. **Móvil**: cada capítulo baja con su scroll.
- **Teclado y mandos de presentación**: → / ← (o Av Pág / Re Pág, o espacio) para avanzar y retroceder, Inicio y Fin, los números 1–9 y 0 (el 10) para saltar a un capítulo, **F** pantalla completa y **N** modo noche. Av Pág / Re Pág mandan siempre, aunque el foco esté en un control; con el teclado dentro de un grupo de opciones (niveles, pestañas), las flechas eligen la opción vecina. En el móvil y en la tableta, deslizar a los lados. Cada capítulo tiene su dirección (`/ponencia#6`).
- **Parámetros**: `?noche` o `?dia` fuerzan el tema; `?url=https://…` fija la dirección de los QR (por defecto, la de la propia web).
- **Modo ensayo** (`/alta?ensayo`): la misma web de alta, de principio a fin, pero sin servidor: no se guarda nada ni se envía ningún correo, y vale cualquier correo. Es lo que se ve en el móvil del capítulo «El alta» y a donde lleva su QR. Con el foco dentro de ese móvil, el mando de presentaciones (Av Pág / Re Pág) sigue pasando de capítulo, cambiar a día o noche no borra lo que lleve hecho el voluntario, y «Empezar de nuevo» vuelve al primer paso para el siguiente voluntario. Por eso la web de alta se deja enmarcar solo desde el propio sitio (`frame-ancestors 'self'`).
- **Sin conexión**: `dist/ponencia.html` funciona con doble clic, con las fuentes y los catálogos dentro; el móvil del alta usa el `dist/index.html` de al lado. Abierta así, los QR solo aparecen si se le pasa `?url=`.
- El evento, el ponente y su cargo se cambian en `nuberu.config.json` (ver [Configuración del centro](#configuración-del-centro)). Los enlaces de prensa del boletín de ejemplo no se abren: son una muestra.

## Variables de entorno

| Variable | Obligatoria | Uso |
|---|---|---|
| `ANTHROPIC_API_KEY` | Sí, para resumir | Clave de la API de Anthropic. Sin ella, plan B (textos de las fuentes sin resumir) |
| `RESEND_API_KEY` | Sí, para enviar | Clave de [Resend](https://resend.com) con permiso de envío para el dominio del remitente |
| `NUBERU_REMITENTE` | No | Remitente de los correos. Por defecto `Nuberu <nuberu@shiftia.es>` |
| `NUBERU_URL` | Sí, en producción | Dirección pública de la demo (p. ej. `https://nuberu-demo.up.railway.app`); con ella se construyen los enlaces del correo. En Railway se toma sola del dominio público si no se define |
| `DATA_DIR` | Sí, en producción | Carpeta de datos (suscripciones, boletines, resúmenes). En Railway, la del volumen: `/data` |
| `NCBI_API_KEY`, `NCBI_EMAIL` | Recomendadas | Clave gratuita de NCBI: sube el límite de PubMed de 3 a 10 peticiones por segundo |
| `NUBERU_ADMIN_USUARIO`, `NUBERU_ADMIN_CONTRASENA` | Recomendadas | Usuario (por defecto `admin`) y contraseña (8 caracteres o más) del panel de gasto. Con ellas aparece el botón «Administrador» en el pie de la web; sin contraseña, no hay panel |
| `NUBERU_ADMIN_HORAS` | No | Horas que dura la sesión del panel (por defecto 8) |
| `NUBERU_MODELO_LIGERO`, `NUBERU_MODELO_INTERMEDIO`, `NUBERU_MODELO_POTENTE` | No | Modelo de cada gama. Por defecto `claude-haiku-5-5`, `claude-sonnet-5-5` y `claude-opus-5-5` |
| `NUBERU_ESFUERZO_SELECCION`, `NUBERU_ESFUERZO_RESUMEN`, `NUBERU_ESFUERZO_FECHAS` | No | Esfuerzo de razonamiento (`low`, `medium`, `high`…). Por defecto `medium`; `low` es más rápido y barato |
| `NUBERU_ENVIO_SEMANAL` | No | `0` desactiva el envío automático de los lunes. Necesita `NUBERU_URL`. En el modo pruebas está apagado salvo con `1` |
| `NUBERU_HORA_PREPARAR`, `NUBERU_HORA_ENVIO` | No | Hora (de Madrid) a la que se empiezan a preparar los boletines del lunes y a la que salen. Por defecto 4 y 8 |
| `NUBERU_EUR_POR_USD` | No | Cambio para mostrar en euros el gasto del panel (por defecto 0,9) |
| `CONFIRMAR_CORREO` | No | `0` desactiva la confirmación del correo (el boletín sale por correo nada más darse de alta). Por defecto se pide confirmar |
| `DOMINIOS_EXTRA` | No | Dominios de correo admitidos además de los de `nuberu.config.json`, separados por comas (p. ej. para ensayar con otro correo) |
| `LIMITE_ALTAS_IP` | No | Altas por conexión y hora (por defecto 100: el público en la misma wifi comparte conexión) |
| `LIMITE_ALTAS_HORA` | No | Tope de altas por hora en toda la demo (por defecto 300) |
| `LIMITE_BOLETINES_PERSONA` | No | Boletines por persona y hora (por defecto 6) |
| `LIMITE_BOLETINES_DIA` | No | Tope de boletines al día en toda la demo (por defecto 300), para que nadie dispare el gasto de IA escaneando el QR |
| `LIMITE_TRABAJOS_SIMULTANEOS` | No | Boletines que se generan a la vez (por defecto 4); los demás esperan en cola y la web muestra su turno |
| `PORT`, `HOST` | No | Puerto y dirección de escucha (Railway define `PORT` solo) |

## Publicar online en Railway

Los nombres de los menús pueden cambiar; los pasos son estos:

1. **Clave de Resend.** En Resend: **API Keys → Create API Key**, con permiso *Sending access* y el dominio `shiftia.es`.
2. **Proyecto.** En [railway.com](https://railway.com): **New Project → Deploy from GitHub repo** → `nuberu`. Elige la rama con esta demo, o `main` si ya está fusionada.
3. **Volumen.** Añade un **Volume** al servicio y móntalo en `/data`. Sin volumen, las suscripciones se pierden en cada despliegue.
4. **Dominio.** **Settings → Networking → Generate Domain**. Copia la dirección.
5. **Variables.** En **Variables** añade `ANTHROPIC_API_KEY`, `RESEND_API_KEY`, `DATA_DIR=/data`, `NUBERU_URL=https://…` (la del paso 4) y `NUBERU_ADMIN_USUARIO` y `NUBERU_ADMIN_CONTRASENA` (para el panel de gasto), y opcionalmente `NCBI_API_KEY` y `NCBI_EMAIL`.
6. **Arranque.** Railway ejecuta `npm start` (en `package.json`). Como comprobación de salud puedes poner la ruta `/salud`.

Con la web publicada, el **cartel con QR** de la propia demo rellena solo la dirección.

### Antes de la demo

- **Date de alta tú** con tu correo del hospital: primero llega «Confirma tu correo» y, al confirmar, el boletín. Comprueba que los dos llegan a la bandeja de entrada y no a cuarentena; si el correo corporativo los retiene, pide a Sistemas que admita el remitente (`nuberu@shiftia.es`). Si en la demo no quieres depender de ese primer correo, `CONFIRMAR_CORREO=0`.
- **Prueba los tres botones** desde el correo y la baja con su anulación.
- **Si repites el alta con el mismo correo**, no entra en la cuenta: Nuberu manda a ese correo un enlace para entrar en las preferencias. Para enseñar el alta desde cero, usa otro correo del hospital (o añade un dominio de ensayo con `DOMINIOS_EXTRA`).
- **Mira el límite diario de envíos de tu plan de Resend** si esperas que se apunte mucha gente: el lunes sale un correo por persona.
- **Entra en el panel de gasto** (botón «Administrador» del pie, con tu usuario y contraseña) tras unas altas de prueba: verás lo que ha costado cada día y cada boletín.
- **Para enseñarlo en directo**, el panel tiene dos botones: **«Ver el correo de…»** genera el correo de cualquier perfil (profesión, especialidad, temas y nivel) y lo muestra tal cual, sin darse de alta; **«Enviar ahora a…»** manda ya el boletín de la semana a una suscripción confirmada (cuenta como el de esa semana).
- **Ten preparado el plan B**: `dist/index.html` en el portátil funciona sin conexión.
- **Forzar el tema** para el proyector: añade `?dia` o `?noche` a la dirección. Si el texto se ve pequeño, amplía con Ctrl + (la página se reajusta sola).

## Cómo funciona

```
src/                    interfaz (HTML, CSS y JS sin framework; el build lo junta en un solo archivo)
  js/datos.js           catálogos: especialidades, temas y niveles
  js/app.js             alta, maquetación sin scroll, mascota y pasos
  js/servidor.js        modo conectado: alta real, progreso, boletín real, lectura y pregunta relámpago
server/
  index.mjs             arranque: construye la página, sirve la web y la API y programa el envío de los lunes
  app.mjs               API (alta, preferencias, baja, boletines), trabajos en segundo plano, límites y panel de costes
  semanal.mjs           envío de los lunes: preparación de madrugada en lote y salida a las 8:00
  almacen.mjs           datos en un archivo JSON con escritura atómica, y el gasto de cada día
  costes.mjs, admin.mjs informe del gasto real y página del panel (/admin), con usuario y contraseña
  enlaces.mjs           enlaces de cada correo
  validacion.mjs        validación de lo que llega de la interfaz
  boletin/catalogo.mjs  fuentes fiables por especialidad y por tema
  boletin/pubmed.mjs    búsqueda en PubMed (E-utilities)
  boletin/rss.mjs       lectura de RSS y Atom
  boletin/candidatos.mjs  reúne candidatos por grupo, recientes y sin duplicados
  boletin/reparto.mjs   la regla del 50 %
  boletin/modelos.mjs   reparto de tareas entre gamas de modelo, tarifas y coste de cada llamada
  boletin/ia.mjs        Claude: lista corta, elección y resúmenes (salidas estructuradas, escalado, caché de prompts)
  boletin/lote.mjs      peticiones en lote (Message Batches, a mitad de precio) con hora límite
  boletin/fechas.mjs    fechas para ti: grupos, comprobación de cada fecha en su fuente, agenda compartida y calendario (.ics)
  boletin/textocompleto.mjs  texto completo en acceso abierto (Europe PMC) para los resúmenes Tormenta
  voto.mjs              página del «¿Te ha servido?» del correo
  boletin/generar.mjs   orquesta el boletín por pasos, comparte lo caro y aplica el plan B
  boletin/correo.mjs    plantilla del correo y envío con Resend
  pruebas.mjs           modo pruebas: fuentes de muestra e IA simulada
scripts/                build, servidor de desarrollo y comprobación de fuentes
tests/                  pruebas unitarias (node:test) y de extremo a extremo (Playwright)
```

**Garantías del diseño**

- **Todo enlazado.** El enlace a la fuente lo pone el código, nunca la IA. La IA solo puede elegir entre los candidatos que le da el código, y el código valida la elección (ids, cupos y regla del 50 %) y rellena los huecos.
- **Solo lo que dice la fuente.** El resumen se basa únicamente en el texto de la fuente. El texto se trata como material, no como instrucciones. Nuberu informa, no prescribe.
- **Tormenta honesta.** En Tormenta, una noticia clínica cuya fuente no da para tanto (una nota breve) se resume en Chaparrón y lo dice («Esta, a nivel Chaparrón: la fuente no da para más»); así nadie se queda sin novedades y no se gasta la gama potente en tres líneas. Si el artículo de PubMed está en **acceso abierto** (Europe PMC, con licencia que permite reutilizarlo), la IA lo resume con el **texto completo** (resultados, limitaciones y conclusiones enteros; introducción y métodos recortados), no solo con el abstract.
- **Iconos propios, sin emojis.** El correo usa iconos de Nuberu en PNG (Gmail y Outlook no muestran SVG), servidos en `/correo/iconos/`; la web, el panel y la página del voto los dibujan en SVG. Se regeneran con `node scripts/iconos.mjs`.
- **Valoraciones sin votos falsos.** El «Sí / No» del correo lleva a una página que pide confirmarlo con un toque: ni abrir el enlace ni ejecutar su JavaScript vota, porque los correos corporativos abren (y a veces ejecutan) todos los enlaces para analizarlos. En el panel solo cuentan los votos de correos confirmados.
- **Fechas comprobadas.** Una fecha solo se acepta si la IA abrió la página de la fuente y la frase con esa fecha aparece tal cual en ella; si no, se descarta. Solo se guardan fechas futuras de los próximos 12 meses, siempre con su enlace. Si la búsqueda web falla o está desactivada en la organización de Anthropic, el boletín sale igual, sin fechas.
- **Entrar con un código.** El código de 6 cifras llega al correo, vale una vez, caduca en 15 minutos y admite 5 intentos; como mucho se envían 3 por hora. Quien solo conoce un correo ajeno no puede entrar en su cuenta.
- **Lo caro, una vez.** Cada resumen se genera una vez por artículo y nivel, aunque salga en muchos boletines; la lista corta, una vez por grupo y semana; la elección, una vez por perfil y semana (vale para los tres niveles).
- **Gasto a la vista, solo para quien administra.** Cada llamada a la IA anota lo que cuesta y cada boletín guarda el suyo; el panel de gasto (botón «Administrador», con usuario y contraseña, sesión con caducidad y límite de intentos) lo suma por día, tarea y gama. La API pública no enseña el coste.
- **Datos mínimos.** A la IA solo le llegan la especialidad, los temas, el nivel y los textos de las fuentes; nunca el correo de nadie. El correo solo lo conocen el servidor y el proveedor de envío.
- **Doble opt-in.** Sin confirmar la dirección no sale ningún boletín por correo: quien escriba un correo ajeno solo consigue que a esa persona le llegue un «Confirma tu correo».
- **La estrella, solo para ti.** Se anota la semana en que se abre el boletín (al cargar sus imágenes o al verlo en la web) para dar la estrella; nunca se usa para evaluar a nadie.
- **Botones seguros.** Los correos corporativos abren todos los enlaces para analizarlos («Vínculos seguros»). Por eso los botones del correo no cambian nada en el servidor al abrirse: llevan a la web, que es la que aplica el cambio, y la baja se confirma con un clic. La baja en un clic del gestor de correo usa la cabecera estándar `List-Unsubscribe` (RFC 8058).
- **Tu cuenta es tuya.** Darse de alta con un correo que ya está suscrito no da acceso a nada: se envía a ese correo un enlace para entrar. Fuera de los enlaces del correo, el token viaja en una cabecera, no en la dirección.
- **Preparado para mucha gente a la vez.** Las búsquedas idénticas se comparten, los boletines se generan en cola (la web muestra el turno), los correos salen de uno en uno con reintentos, y hay límites por conexión, por persona y por día.
- **Transparencia sobre la IA.** Cada boletín indica que los resúmenes se generan con IA (art. 50 del Reglamento europeo de IA).

## Fuentes

El catálogo (`server/boletin/catalogo.mjs`) asigna a cada una de las 82 especialidades y a cada uno de los 60 temas sus fuentes. Solo se usan fuentes fiables, de cinco tipos:

- **Evidencia:** PubMed/MEDLINE, que también incluye las revisiones Cochrane y las guías publicadas en revistas. Se priorizan las guías, las revisiones sistemáticas, los metaanálisis y los ensayos.
- **Organismos oficiales:** AEMPS, EMA, ECDC, CDC (*Emerging Infectious Diseases*), OMS y BOE.
- **Revistas médicas:** *NEJM*, *The Lancet*, *JAMA*, *The BMJ* y *Nature Medicine*.
- **Prensa sanitaria y divulgación:** Diario Médico, Redacción Médica, EFE Salud, The Conversation, Scientific American y Xataka Ciencia.
- **Temas no laborales y Asturias:** El País (Ciencia, Salud y bienestar, Cultura, Babelia, Cine, Televisión, El Viajero y El Comidista), Fotogramas, Xataka, Genbeta, Fundéu, OCU, El Comercio, Europa Press Asturias y RTPA.

En total, 112 fuentes: el resto (FDA, MHRA, las revistas de especialidad de las familias Lancet y BMJ, revistas de enfermería y españolas, STAT, la BBC, The Guardian…) está en el catálogo.

Para comprobar que todas las fuentes responden y que cada búsqueda devuelve novedades recientes:

```bash
npm run fuentes
```

## Configuración del centro

Los datos del centro están en `nuberu.config.json`:

| Campo | Uso |
|---|---|
| `hospital` | Nombre que aparece en el pie del cartel y del correo |
| `dominios` | Dominios de correo admitidos; el primero se muestra como ejemplo en el campo de correo |
| `dpd` | Correo del Delegado de Protección de Datos, en la hoja de protección de datos |
| `ponencia.evento` | Nombre del evento en la demo de la ponencia (portada, cabecera y título de la pestaña). Sin el bloque `ponencia`, no se genera la demo: la portada es la web de alta y `/ponencia` da 404 |
| `ponencia.ponente`, `ponencia.cargo` | Quién presenta y su cargo; solo salen en la portada de la ponencia (opcionales) |

## Pruebas

```bash
npx playwright install chromium   # solo la primera vez
npm test
```

- **Unitarias** (`tests/unidad/`): fuentes (con muestras reales de PubMed, AEMPS, The Conversation y El País), reparto del 50 %, IA con cliente simulado (reparto entre gamas, escalado, caché de prompts, lote y coste), motor por pasos, validación, plan B, envío de los lunes con un reloj simulado, panel de costes, servidor y correo.
- **Interfaz** (`tests/alta.spec.js`): el alta completa en 9 tamaños de pantalla, de día y de noche. En cada paso comprueba que no haya scroll, elementos fuera de pantalla o recortados, solapes ni botones demasiado pequeños.
- **Ponencia** (`tests/ponencia.spec.js`): los once capítulos en los mismos tamaños, de día y de noche, con las mismas comprobaciones de maquetación, y cada interacción: teclado y mando (también con el foco en un control), deslizar en una tableta, contador, simulador, niveles, calculadora, el alta en ensayo dentro del móvil y los QR.
- **Demo conectada** (`tests/conectado.spec.js`): el servidor en modo pruebas, en móvil, móvil horizontal y escritorio. Cubre el alta, el boletín real, la lectura, la pregunta relámpago, el «Más complejo» desde el correo, el próximo boletín, la baja y su anulación, y el modo ensayo dentro de la ponencia (sin una sola llamada a la API).

## Costes

Cada tarea va a la gama de modelo que necesita (`server/boletin/modelos.mjs`):

| Tarea | Gama (modelo por defecto) | Por qué |
|---|---|---|
| Lista corta de cada grupo con muchos candidatos | Ligera (`claude-haiku-5-5`) | Clasificar en masa; una vez por grupo y semana |
| Resúmenes Orbayu y noticias no clínicas | Ligera | Texto corto, sin cifras delicadas |
| Elegir las 10 noticias y la pregunta relámpago | Intermedia (`claude-sonnet-5-5`) | Criterio editorial; una vez por perfil y semana |
| Resúmenes Chaparrón de noticias clínicas | Intermedia | Datos clave y aplicación práctica |
| Resúmenes Tormenta de noticias clínicas | Potente (`claude-opus-5-5`) | Cifras, intervalos y limitaciones: donde un error cuesta más |
| Buscar las fechas de cada especialidad y tema (búsqueda y lectura web) | Intermedia | Una vez por grupo cada 4 semanas, compartida por todos; las búsquedas web cuestan 10 $ por cada 1000 |

Si una gama rechaza la petición o responde mal, la tarea pasa a la siguiente (salvo con la clave mal). Además:

- **Caché de prompts.** Las instrucciones y el bloque de candidatos de cada especialidad se leen de la caché (a un 10 % del precio) cuando se repiten.
- **Lote.** El lunes de madrugada todo va por la Message Batches API, a mitad de precio. Lo que no esté a las 7:45 se pide en directo, así que el boletín sale a las 8:00 igualmente.

Con los prompts reales y precios de noviembre de 2026, un boletín cuesta del orden de **0,04–0,06 €** (2–3 € por persona y año), frente a 0,30–0,50 € si todo lo hiciera el modelo más potente sin compartir nada. Es una estimación; el gasto real se ve en el panel de gasto. Los límites por persona y por día acotan el gasto de la demo.

## Estado

Demo para presentar el proyecto. Antes de un piloto real:

- **Protección de datos:** el texto es orientativo y hay que validarlo con el Delegado de Protección de Datos del centro, junto con la base jurídica, los encargados del tratamiento (proveedor de IA y de correo), la ubicación de los datos y el plazo de conservación.
- **Revisión humana** de los resúmenes y **estadísticas** del piloto: pendientes.
- **Almacén:** un archivo JSON es suficiente para la demo; para el piloto, una base de datos.

La configuración de ejemplo corresponde a la Fundación Hospital de Jove (Gijón), donde se propone el piloto.

## Publicar solo la interfaz en GitHub Pages

El flujo **Publicar en GitHub Pages** construye con `npm run build -- --pages` y publica, sin servidor, la **demo de la ponencia como portada** (también en `/ponencia.html`) y la web de alta en **`/alta.html`**, como prototipo estático: se recorre entera, pero no guarda suscripciones ni envía correos. El móvil del capítulo «El alta» y los QR apuntan a `/alta.html`.

1. **Settings → Pages → Source: GitHub Actions**.
2. **Actions → Publicar en GitHub Pages → Run workflow**. Para publicar en cada push a `main`, crea la variable de repositorio `PUBLICAR_EN_PAGES=true`.

En repositorios privados, GitHub Pages requiere un plan de pago.

## Fuentes de los catálogos

- [Plazas MIR 2027 por especialidad (Redacción Médica)](https://www.redaccionmedica.com/formacion/mir/20260726/todas-las-plazas-mir-por-especialidad-urgencias-es-la-que-mas-crece/347716_0.html)
- [Plazas EIR 2027 (Redopositor)](https://redopositor.com/blog/es-plazas-eir-2027-convocatoria-fechas/)

## Créditos y licencia

coded by **Highkey Labs** · © 2026 Highkey Labs. Todos los derechos reservados: consulta [LICENSE](LICENSE).

Los componentes de terceros (tipografías Poppins e Inter con licencia SIL OFL 1.1, qrcode-generator con licencia MIT y las dependencias del servidor) se detallan en [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
