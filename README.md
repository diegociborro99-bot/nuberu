# Nuberu · interfaz de alta

Prototipo de la pantalla de alta de **Nuberu**, un boletín semanal con inteligencia artificial que envía a cada profesional sanitario unas 10 novedades de su especialidad y de los temas que elija.

![Diez pantallas de la interfaz en el móvil](docs/pantallas.png)

> Este repositorio contiene solo la interfaz. No guarda datos ni envía correos: el registro real de altas, el envío del boletín y los resúmenes con IA irán en un servicio aparte.

## Qué incluye

- **Una sola pantalla, sin scroll ni desplegables.** La nube Nuberu, animada, acompaña todo el proceso y reacciona a cada paso.
- **Alta con correo corporativo**: solo se admiten los dominios configurados, con casilla de consentimiento e información de protección de datos.
- **Especialidad**, con buscador:
  - Medicina: las 47 especialidades con plazas MIR en la convocatoria 2026-2027.
  - Enfermería: las 6 especialidades EIR y 15 unidades del hospital.
  - Otras: 14 profesiones.
- **Temas de interés**: 60 temas en 6 categorías. Al menos el 50 % del boletín es siempre de la especialidad, así que se pueden elegir hasta 5 temas.
- **Tres niveles de detalle**: Orbayu, Chaparrón y Tormenta.
- **Vista previa del boletín** con sus botones operativos (más complejo, más sencillo, añadir tema).
- **Preferencias, baja en un clic** (con opción de anularla) y **cartel A4 con código QR** para imprimir.
- **Modo noche automático** de 21:00 a 08:00, vibración en el móvil y animaciones reducidas si el sistema lo pide.
- **Un único archivo HTML de unos 320 KB** que funciona sin conexión: fuentes, estilos, mascota y código van en línea.

## Empezar

Requisitos: [Node.js](https://nodejs.org) 20 o superior.

```bash
npm install
npm run dev      # http://localhost:5173 · se reconstruye al guardar
npm run build    # genera dist/index.html
```

`dist/index.html` se abre con doble clic o se sube tal cual a cualquier alojamiento estático.

- **Probarlo en el móvil** (misma red wifi): `HOST=0.0.0.0 npm run dev` y abrir `http://<IP-del-ordenador>:5173`.
- **Forzar el tema**: añadir `?noche` o `?dia` a la dirección.

## Configuración

Los datos del centro están en `nuberu.config.json`:

| Campo | Uso |
|---|---|
| `hospital` | Nombre que aparece en el pie del cartel |
| `dominios` | Dominios de correo admitidos; el primero se muestra como ejemplo en el campo de correo |
| `dpd` | Correo del Delegado de Protección de Datos, en la hoja de protección de datos |

Las especialidades, los temas y los niveles están en `src/js/datos.js`.

## Estructura

```
src/
  index.html          marcado de la interfaz
  styles.css          estilos (temas de día y de noche)
  js/datos.js         catálogos: especialidades, temas, niveles
  js/app.js           lógica: maquetación sin scroll, mascota y pasos del alta
  assets/nuberu.svg   mascota (trazado vectorial)
scripts/
  build.mjs           genera dist/index.html en un solo archivo
  dev.mjs             servidor local con reconstrucción automática
tests/
  alta.spec.js        recorrido completo con Playwright
nuberu.config.json    datos del centro
```

## Pruebas

```bash
npx playwright install chromium   # solo la primera vez
npm test
```

La prueba recorre el alta completa en 9 tamaños de pantalla: escritorio, portátil, tableta y móvil (360 y 390 px de ancho, en vertical y en horizontal), de día y de noche. En cada paso comprueba lo siguiente:

- que no haya scroll;
- que ningún elemento quede fuera de pantalla o recortado;
- que la nube y su bocadillo no tapen el contenido;
- que los botones tengan un tamaño cómodo para el dedo.

También verifica la validación del correo, el límite de 5 temas, las preferencias, el cartel con QR y la baja, y que no haya errores en la consola.

## Publicar en GitHub Pages

1. En el repositorio: **Settings → Pages → Source: GitHub Actions**.
2. **Actions → Publicar en GitHub Pages → Run workflow**.
3. Para publicar automáticamente en cada push a `main`, crea la variable de repositorio `PUBLICAR_EN_PAGES` con el valor `true` (**Settings → Secrets and variables → Actions → Variables**).

En repositorios privados, GitHub Pages requiere un plan de pago. Con la web publicada, el cartel rellena solo la dirección del QR.

## Estado

Prototipo. Antes de un piloto real:

- **Protección de datos:** el texto es orientativo; hay que validarlo con el Delegado de Protección de Datos del centro.
- **Vista previa:** las noticias del boletín de ejemplo son ilustrativas.
- **Servicio aparte:** el alta debe conectarse a un servicio que guarde las suscripciones y envíe el boletín.

La configuración de ejemplo corresponde a la Fundación Hospital de Jove (Gijón), donde se propone el piloto.

## Fuentes de los catálogos

- [Plazas MIR 2027 por especialidad (Redacción Médica)](https://www.redaccionmedica.com/formacion/mir/20260726/todas-las-plazas-mir-por-especialidad-urgencias-es-la-que-mas-crece/347716_0.html)
- [Plazas EIR 2027 (Redopositor)](https://redopositor.com/blog/es-plazas-eir-2027-convocatoria-fechas/)

## Créditos y licencia

coded by **Highkey Labs** · © 2026 Highkey Labs. Todos los derechos reservados: consulta [LICENSE](LICENSE).

Los componentes de terceros (tipografías Poppins e Inter con licencia SIL OFL 1.1, y qrcode-generator con licencia MIT) se detallan en [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
