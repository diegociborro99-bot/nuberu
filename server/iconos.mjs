// Iconos propios de Nuberu (nada de emojis): trazo redondeado, como los de la web. En las páginas del servidor (panel,
// página del voto) van en SVG en línea; en el correo, en PNG, porque Gmail y Outlook no muestran SVG. Los PNG se
// generan con scripts/iconos.mjs en src/assets/iconos/ y el servidor los sirve en /correo/iconos/<nombre>.png.

const AZUL = '#0B63C9', MARINO = '#0A2A5E', NARANJA = '#A85000', BLANCO = '#FFFFFF';
const trazo = (color, ancho = 2.4) => `fill="none" stroke="${color}" stroke-width="${ancho}" stroke-linecap="round" stroke-linejoin="round"`;
const PULGAR = c => `<g ${trazo(c, 2.2)}><rect x="3" y="10.5" width="4" height="9.5" rx="1.2"/><path d="M7 11.5l3.6-6.9c.55-1.05 2-1.25 2.75-.35.4.5.55 1.15.4 1.8L13 9.5h5.3c1.35 0 2.35 1.25 2.05 2.55l-1.3 6.15c-.2 1.05-1.1 1.8-2.15 1.8H7"/></g>`;

/** Formas en una caja de 24 × 24; c es el color (también vale «currentColor»). */
export const FORMAS = {
  estrella: c => `<path d="M12 3.2l2.6 5.3 5.8.85-4.2 4.1 1 5.8L12 16.5l-5.2 2.75 1-5.8-4.2-4.1 5.8-.85z" fill="${c}" stroke="${c}" stroke-width="1.6" stroke-linejoin="round"/>`,
  rayo: c => `<path d="M13.5 2.5L5.5 13.5h5.6l-1.1 8 8.5-11.6h-5.8z" fill="${c}" stroke="${c}" stroke-width="1.2" stroke-linejoin="round"/>`,
  calendario: c => `<g ${trazo(c)}><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></g><circle cx="8.5" cy="14.5" r="1.3" fill="${c}"/><circle cx="12" cy="14.5" r="1.3" fill="${c}"/>`,
  'pulgar-arriba': c => PULGAR(c),
  'pulgar-abajo': c => `<g transform="rotate(180 12 12)">${PULGAR(c)}</g>`,
  'flecha-arriba': c => `<path d="M12 19V5M6 11l6-6 6 6" ${trazo(c, 2.8)}/>`,
  'flecha-abajo': c => `<path d="M12 5v14M6 13l6 6 6-6" ${trazo(c, 2.8)}/>`,
  'flecha-derecha': c => `<path d="M5 12h14M13 6l6 6-6 6" ${trazo(c, 2.6)}/>`,
  mas: c => `<path d="M12 5v14M5 12h14" ${trazo(c, 2.8)}/>`,
  reloj: c => `<g ${trazo(c, 2.2)}><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></g>`,
  pregunta: c => `<g ${trazo(c, 2.2)}><circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.5a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.6"/></g><circle cx="12" cy="17" r="1.25" fill="${c}"/>`,
  aviso: c => `<g ${trazo(c, 2.2)}><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5.5"/></g><circle cx="12" cy="16.6" r="1.25" fill="${c}"/>`,
};

/** PNG del correo: nombre → [forma, color]. */
export const ICONOS_CORREO = {
  'estrella-blanca': ['estrella', BLANCO], 'rayo-naranja': ['rayo', NARANJA], 'calendario-marino': ['calendario', MARINO],
  'pulgar-arriba': ['pulgar-arriba', AZUL], 'pulgar-abajo': ['pulgar-abajo', AZUL],
  'flecha-arriba-blanca': ['flecha-arriba', BLANCO], 'flecha-abajo-blanca': ['flecha-abajo', BLANCO], 'mas-blanco': ['mas', BLANCO],
  'flecha-derecha-azul': ['flecha-derecha', AZUL],
};

/** SVG en línea; sin tamaño, se ajusta con CSS. aria-hidden: el texto de al lado ya dice lo que es. */
export const svgIcono = (forma, color = 'currentColor', tam = null) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"${tam ? ` width="${tam}" height="${tam}"` : ''} aria-hidden="true" focusable="false">${FORMAS[forma](color)}</svg>`;

/** Caracteres que no deben salir en nada de lo que ve la gente: emojis, pictogramas y flechas de texto. */
export const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2190}-\u{21FF}\u{2300}-\u{23FF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/u;
