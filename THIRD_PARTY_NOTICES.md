# Componentes de terceros

El archivo generado (`dist/index.html`) incluye en línea los siguientes componentes, que conservan sus propias licencias.

| Componente | Uso | Licencia | Texto |
|---|---|---|---|
| [Poppins](https://github.com/itfoundry/Poppins), vía [@fontsource/poppins](https://www.npmjs.com/package/@fontsource/poppins) | Tipografía de títulos y botones | SIL Open Font License 1.1 | [licencias/OFL-1.1-Poppins.txt](licencias/OFL-1.1-Poppins.txt) |
| [Inter](https://github.com/rsms/inter), vía [@fontsource/inter](https://www.npmjs.com/package/@fontsource/inter) | Tipografía de texto | SIL Open Font License 1.1 | [licencias/OFL-1.1-Inter.txt](licencias/OFL-1.1-Inter.txt) |
| [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 1.4.4, de Kazuhiko Arase | Código QR del cartel | MIT | [licencias/MIT-qrcode-generator.txt](licencias/MIT-qrcode-generator.txt) |

«QR Code» es una marca registrada de DENSO WAVE INCORPORATED.

Las herramientas de desarrollo ([Playwright](https://playwright.dev), Apache-2.0; [Terser](https://terser.org), BSD-2-Clause) solo se usan para construir y probar; no forman parte del archivo generado.

El servidor de la demo (`server/`) usa además, sin incluirlas en la página, estas dependencias de npm, que conservan sus licencias en `node_modules`: el [SDK de Anthropic para TypeScript](https://github.com/anthropics/anthropic-sdk-typescript) (`@anthropic-ai/sdk`, Apache-2.0) y [Zod](https://zod.dev) (MIT).

Los contenidos de los boletines (resúmenes, titulares y fragmentos) proceden de las fuentes enlazadas en cada noticia, que conservan sus derechos; Nuberu siempre enlaza a la fuente original.
