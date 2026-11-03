// Correo del boletín (diseño de la p. 5 del proyecto): HTML con tablas y estilos en línea para que se vea bien
// en Outlook y Gmail, versión de texto, cabeceras de baja en un clic (RFC 8058) y envío con Resend.
// Sin clave de Resend, el correo se guarda en un buzón local (DATA_DIR/correos) para revisarlo.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { rotuloFecha, TIPO_ROTULO } from './fechas.mjs';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const urlSegura = u => (/^https?:\/\/[^\s"'<>]+$/i.test(u || '') ? u : null);
const NIVELES = ['Orbayu', 'Chaparrón', 'Tormenta'];
const corto = n => n.replace(/\s*\(.*\)$/, '').replace(/^Enfermería Obstétrico-Ginecológica$/, 'Matrona').replace(/^Enfermería (de |del )?/, 'Enf. $1');
const FUENTE = "'Inter','Segoe UI',Roboto,Helvetica,Arial,sans-serif", TITULO = "'Poppins','Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const C = { fondo: '#EEF5FF', azul: '#1084FC', boton: '#1572E0', tinta: '#1E2B45', cabecera: '#0A2A5E', gris: '#5A6A84', linea: '#E3ECF8', naranja: '#FF9600', crema: '#FFF4E5', cremaBorde: '#FFD9A6', cremaTexto: '#A85000' };

function fechas(creado) {
  const d = new Date(creado), tz = { timeZone: 'Europe/Madrid' };
  const hora = +new Intl.DateTimeFormat('es-ES', { ...tz, hour: 'numeric', hourCycle: 'h23' }).format(d);
  const dia = new Intl.DateTimeFormat('es-ES', { ...tz, weekday: 'long', day: 'numeric', month: 'long' }).format(d);
  const j = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); j.setUTCDate(j.getUTCDate() + 4 - (j.getUTCDay() || 7));
  const semana = Math.ceil(((j - Date.UTC(j.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
  return { saludo: hora >= 6 && hora < 13 ? '¡Buenos días!' : hora >= 13 && hora < 21 ? '¡Buenas tardes!' : '¡Buenas noches!', dia: dia.charAt(0).toUpperCase() + dia.slice(1), semana };
}

export function componerCorreo(b, sus, enlaces, { hospital = '' } = {}) {
  const n = b.items.length, nEsp = b.items.filter(i => i.grupo === 'especialidad').length, esp = corto(b.especialidad);
  const { saludo, dia, semana } = fechas(b.creado);
  const estrellas = (sus.semanas || []).length;   // la insignia naranja: una por cada semana que se abre el boletín
  const novedades = `${n} ${n === 1 ? 'novedad' : 'novedades'}`;
  const reparto = nEsp === n ? ` de ${esp}` : `: ${nEsp} de ${esp} y ${n - nEsp} de tus temas`;
  const asunto = `Nuberu · ${novedades} de ${esp}${nEsp < n ? ' y tus temas' : ''}`;
  const bajadas = b.items.filter(i => i.bajado && !i.sinIA).length;
  // iconos propios en PNG (los gestores de correo no muestran SVG), servidos por el propio Nuberu
  const ico = (nombre, tam) => urlSegura(enlaces.base) ? `<img src="${esc(enlaces.base)}/correo/iconos/${nombre}.png" width="${tam}" height="${tam}" alt="" style="display:inline-block;vertical-align:-3px;border:0">` : '';
  const conIco = (nombre, tam, texto) => { const i = ico(nombre, tam); return i ? `${i}&nbsp;${texto}` : texto; };
  const a = (href, texto, estilo) => `<a href="${esc(href)}" style="${estilo}" target="_blank">${texto}</a>`;
  const boton = (href, texto, fondo) => `<td style="padding:3px"><a href="${esc(href)}" target="_blank" style="display:block;padding:11px 8px;border-radius:12px;background:${fondo};color:#ffffff;font:600 13px ${TITULO};text-align:center;text-decoration:none">${texto}</a></td>`;
  const etiqueta = (texto, tema) => `<span style="display:inline-block;padding:3px 9px;border-radius:999px;background:${tema ? C.crema : C.fondo};border:1px solid ${tema ? C.cremaBorde : '#C9DCF6'};color:${tema ? C.cremaTexto : '#0B63C9'};font:600 11px ${FUENTE}">${esc(texto)}</span>`;

  const voto = (k, v, texto) => a(enlaces.voto(k, v), texto, `color:#0B63C9;font:600 12.5px ${FUENTE};text-decoration:none`);
  const noticias = b.items.map((i, k) => {
    const u = urlSegura(i.url);
    return `<tr><td style="padding:0 0 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border:1px solid ${C.linea};border-radius:14px"><tr><td style="padding:14px 16px">
<div>${etiqueta(i.etiqueta, i.grupo !== 'especialidad')} <span style="color:${C.gris};font:12px ${FUENTE}">&nbsp;${esc(i.tipo)} · ${esc(i.fuente)} · ${esc(i.minutos)} min</span></div>
<div style="margin:8px 0 6px;color:${C.cabecera};font:700 16px/1.35 ${TITULO}">${esc(i.titular)}</div>
<div style="color:${C.tinta};font:14px/1.55 ${FUENTE}">${esc(i.resumen)}</div>
${i.sinIA ? `<div style="margin-top:6px;color:${C.gris};font:italic 12px ${FUENTE}">Texto original de la fuente, sin resumir.</div>` : ''}
${i.bajado && !i.sinIA ? `<div style="margin-top:6px;color:${C.gris};font:italic 12px ${FUENTE}">Esta, a nivel ${NIVELES[i.nivel]}: la fuente no da para más.</div>` : ''}
${i.textoCompleto && !i.sinIA ? `<div style="margin-top:6px;color:${C.gris};font:italic 12px ${FUENTE}">Resumida con el artículo completo en acceso abierto.</div>` : ''}
${u ? `<div style="margin-top:8px">${a(u, `Leer la fuente${ico('flecha-derecha-azul', 13) ? `&nbsp;${ico('flecha-derecha-azul', 13)}` : ''}`, `color:#0B63C9;font:600 13px ${FUENTE};text-decoration:none`)}</div>` : ''}
${typeof enlaces.voto === 'function' ? `<div style="margin-top:9px;padding-top:8px;border-top:1px solid ${C.linea};color:${C.gris};font:12.5px ${FUENTE}">¿Te ha servido? &nbsp;${voto(k, 1, conIco('pulgar-arriba', 15, 'Sí'))} &nbsp;·&nbsp; ${voto(k, -1, conIco('pulgar-abajo', 15, 'No'))}</div>` : ''}
</td></tr></table></td></tr>`;
  }).join('\n');

  const pregunta = b.pregunta ? `<tr><td style="padding:4px 0 14px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.crema};border:1px solid ${C.cremaBorde};border-radius:14px"><tr><td style="padding:14px 16px">
<div style="color:${C.cremaTexto};font:700 14px ${TITULO}">${conIco('rayo-naranja', 16, 'Pregunta relámpago: ¿te atreves?')}</div>
<div style="margin:6px 0 10px;color:${C.tinta};font:14px/1.5 ${FUENTE}">${esc(b.pregunta.enunciado)}</div>
${a(enlaces.pregunta, 'Responder', `display:inline-block;padding:9px 16px;border-radius:10px;background:${C.naranja};color:#ffffff;font:600 13px ${TITULO};text-decoration:none`)}
</td></tr></table></td></tr>` : '';

  // fechas para ti: las de las próximas semanas, según especialidad y temas, con su fuente y «Añadir al calendario»
  const anio = Number(String(b.creado || '').slice(0, 4)) || new Date().getFullYear();
  const listaFechas = (b.fechas || []).filter(f => urlSegura(f.url));
  const filaFecha = f => `<tr><td style="padding:10px 0;border-top:1px solid ${C.linea}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td width="74" valign="top" style="padding-right:10px"><div style="padding:7px 4px;border-radius:10px;background:${C.fondo};color:${C.cabecera};font:700 13px/1.25 ${TITULO};text-align:center">${esc(rotuloFecha(f, anio))}</div></td>
<td valign="top"><div style="color:${C.gris};font:600 11px ${FUENTE};text-transform:uppercase;letter-spacing:.04em">${esc(TIPO_ROTULO[f.tipo] || 'Fecha')}${f.lugar ? ` · ${esc(f.lugar)}` : ''}</div>
<div style="margin:2px 0 3px;color:${C.cabecera};font:700 14px/1.35 ${TITULO}">${a(f.url, esc(f.titulo), `color:${C.cabecera};text-decoration:none`)}</div>
${f.porQue ? `<div style="color:${C.tinta};font:13px/1.45 ${FUENTE}">${esc(f.porQue)}</div>` : ''}
<div style="margin-top:5px;font:600 12px ${FUENTE}">${a(f.url, 'Ver la fuente', 'color:#0B63C9;text-decoration:none')} &nbsp;·&nbsp; ${a(`${enlaces.base}/api/fechas/${f.id}.ics`, 'Añadir al calendario', 'color:#0B63C9;text-decoration:none')}</div>
</td></tr></table></td></tr>`;
  const seccionFechas = listaFechas.length ? `<tr><td style="padding:4px 0 14px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border:1px solid ${C.linea};border-radius:14px"><tr><td style="padding:14px 16px 4px">
<div style="color:${C.cabecera};font:700 15px ${TITULO}">${conIco('calendario-marino', 18, 'Fechas que vienen')}</div>
<div style="margin:3px 0 4px;color:${C.gris};font:12px/1.45 ${FUENTE}">Según tu especialidad y tus temas, comprobadas en su fuente.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${listaFechas.map(filaFecha).join('')}</table>
</td></tr></table></td></tr>` : '';

  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(asunto)}</title></head>
<body style="margin:0;padding:0;background:${C.fondo}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(b.items[0]?.titular || '')}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.fondo}"><tr><td align="center" style="padding:20px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
<tr><td style="padding:0 0 14px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="padding-right:10px"><img src="${esc(enlaces.base)}/correo/nuberu.png" width="48" height="42" alt="Nuberu" style="display:block;border:0"></td>
<td><div style="color:${C.cabecera};font:700 18px ${TITULO}">Nuberu semanal${estrellas ? ` <span title="Una estrella por cada semana que abres tu boletín" style="display:inline-block;margin-left:6px;padding:2px 9px;border-radius:999px;background:${C.naranja};color:#ffffff;font:700 12px ${TITULO};vertical-align:middle">${ico('estrella-blanca', 12) ? `${ico('estrella-blanca', 12)}&nbsp;` : 'Estrellas: '}${estrellas}</span>` : ''}</div><div style="color:${C.gris};font:12px ${FUENTE}">Semana ${semana} · ${esc(dia)}</div></td></tr></table></td></tr>
<tr><td style="padding:0 0 12px"><div style="padding:14px 16px;border-radius:14px;background:${C.boton};color:#ffffff;font:15px/1.5 ${FUENTE}">${saludo} Esta semana te traigo <b>${novedades}</b>${esc(reparto)}.</div></td></tr>
<tr><td style="padding:0 0 14px">${etiqueta(`Nivel: ${NIVELES[b.nivel]}`, false)} ${b.temas.map(t => etiqueta(t, true)).join(' ')}</td></tr>
${bajadas ? `<tr><td style="padding:0 0 12px;color:${C.gris};font:13px/1.5 ${FUENTE}">Esta semana, ${bajadas === 1 ? '1 noticia va' : `${bajadas} noticias van`} a nivel ${NIVELES[b.nivel - 1]}: sus fuentes no daban para ${NIVELES[b.nivel]}. Así no te quedas sin ellas.</td></tr>` : ''}
${b.items.length && b.items.every(i => i.sinIA) ? `<tr><td style="padding:0 0 12px;color:${C.gris};font:13px/1.5 ${FUENTE}">Esta semana la IA no ha podido resumir: te dejo los textos de las fuentes sin resumir, cada uno con su enlace.</td></tr>` : ''}
${noticias}
${pregunta}
${seccionFechas}
<tr><td style="padding:4px 0 6px;color:${C.gris};font:12px ${FUENTE};text-align:center">Elige cómo quieres el próximo boletín:</td></tr>
<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
${boton(enlaces.masComplejo, conIco('flecha-arriba-blanca', 14, 'Más complejo'), C.boton)}${boton(enlaces.masSencillo, conIco('flecha-abajo-blanca', 14, 'Más sencillo'), C.boton)}${boton(enlaces.anadirTema, conIco('mas-blanco', 14, 'Añadir tema'), C.naranja)}
</tr></table></td></tr>
<tr><td style="padding:18px 8px 0;color:${C.gris};font:12px/1.6 ${FUENTE};text-align:center">
Resúmenes generados con inteligencia artificial a partir de las fuentes enlazadas. Nuberu informa, no prescribe: no sustituye a los protocolos del hospital ni a tu juicio clínico.<br>
${a(enlaces.preferencias, 'Preferencias', 'color:#0B63C9')} · ${a(enlaces.baja, 'Darte de baja', 'color:#0B63C9')}<br>
Recibes este correo porque te diste de alta con ${esc(sus.email)}.<br>Proyecto Nuberu · Piloto${hospital ? ` · ${esc(hospital)}` : ''}
</td></tr></table>${urlSegura(enlaces.apertura) ? `<img src="${esc(enlaces.apertura)}" width="1" height="1" alt="" style="display:block;border:0;width:1px;height:1px">` : ''}</td></tr></table></body></html>`;

  const texto = [`NUBERU SEMANAL · Semana ${semana} · ${dia}${estrellas ? ` · Estrellas: ${estrellas}` : ''}`, '', `${saludo} Esta semana te traigo ${novedades}${reparto}. Nivel: ${NIVELES[b.nivel]}.`,
    ...(bajadas ? [`Esta semana, ${bajadas === 1 ? '1 noticia va' : `${bajadas} noticias van`} a nivel ${NIVELES[b.nivel - 1]}: sus fuentes no daban para ${NIVELES[b.nivel]}.`] : []), '',
    ...b.items.map((i, k) => `• [${i.etiqueta} · ${i.tipo} · ${i.fuente}${i.bajado && !i.sinIA ? ` · nivel ${NIVELES[i.nivel]}` : ''}] ${i.titular}\n  ${i.resumen}`
      + `${i.sinIA ? '\n  (Texto original de la fuente, sin resumir.)' : i.textoCompleto ? '\n  (Resumida con el artículo completo en acceso abierto.)' : ''}`
      + `${urlSegura(i.url) ? `\n  Fuente: ${i.url}` : ''}${typeof enlaces.voto === 'function' ? `\n  ¿Te ha servido? Sí: ${enlaces.voto(k, 1)} · No: ${enlaces.voto(k, -1)}` : ''}\n`),
    ...(b.pregunta ? [`Pregunta relámpago: ${b.pregunta.enunciado}`, `  Responder: ${enlaces.pregunta}`, ''] : []),
    ...(listaFechas.length ? ['Fechas que vienen (según tu especialidad y tus temas)', ...listaFechas.map(f => `• ${rotuloFecha(f, anio)} · ${TIPO_ROTULO[f.tipo] || 'Fecha'}: ${f.titulo}${f.lugar ? ` (${f.lugar})` : ''}\n  ${f.url}\n  Añadir al calendario: ${enlaces.base}/api/fechas/${f.id}.ics`), ''] : []),
    `Más complejo: ${enlaces.masComplejo}`, `Más sencillo: ${enlaces.masSencillo}`, `Añadir tema: ${enlaces.anadirTema}`, '',
    'Resúmenes generados con inteligencia artificial a partir de las fuentes enlazadas. Nuberu informa, no prescribe.',
    `Preferencias: ${enlaces.preferencias}`, `Darte de baja: ${enlaces.baja}`].join('\n');

  return { asunto, html, texto, cabeceras: { 'List-Unsubscribe': `<${enlaces.bajaUnClic}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } };
}

/** Correo breve con el enlace para entrar (cuando alguien intenta darse de alta con un correo ya suscrito). */
/** Código de 6 cifras para volver a entrar (cambiar preferencias) con un correo ya suscrito. */
export function componerCodigo(sus, codigo, { base = null, hospital = '' } = {}) {
  const asunto = 'Tu código para entrar en Nuberu';
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(asunto)}</title></head>
<body style="margin:0;padding:0;background:${C.fondo}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.fondo}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid ${C.linea};border-radius:16px"><tr><td style="padding:22px 22px 18px">
${base ? `<img src="${esc(base)}/correo/nuberu.png" width="48" height="42" alt="Nuberu" style="display:block;border:0;margin-bottom:10px">` : ''}
<div style="color:${C.cabecera};font:700 18px ${TITULO}">Tu código para entrar</div>
<div style="margin:8px 0 14px;color:${C.tinta};font:14px/1.55 ${FUENTE}">Escríbelo en la web de Nuberu para entrar en las preferencias de ${esc(sus.email)}.</div>
<div style="display:inline-block;padding:12px 20px;border-radius:12px;background:${C.fondo};color:${C.cabecera};font:700 30px/1 ${TITULO};letter-spacing:6px">${esc(codigo)}</div>
<div style="margin-top:14px;color:${C.tinta};font:13px/1.5 ${FUENTE}">Caduca en 15 minutos y solo vale una vez.</div>
<div style="margin-top:14px;color:${C.gris};font:12px/1.5 ${FUENTE}">Si no has sido tú, ignora este correo: no ha cambiado nada.${hospital ? `<br>Proyecto Nuberu · Piloto · ${esc(hospital)}` : ''}</div>
</td></tr></table></td></tr></table></body></html>`;
  const texto = `Tu código para entrar en Nuberu: ${codigo}\n\nEscríbelo en la web de Nuberu para entrar en las preferencias de ${sus.email}. Caduca en 15 minutos y solo vale una vez.\n\nSi no has sido tú, ignora este correo: no ha cambiado nada.`;
  return { asunto, html, texto };
}

/** Correo de confirmación del alta (doble opt-in): sin confirmar, el boletín no sale por correo. */
export function componerConfirmacion(sus, enlaces, { hospital = '' } = {}) {
  const asunto = 'Confirma tu correo para recibir Nuberu';
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(asunto)}</title></head>
<body style="margin:0;padding:0;background:${C.fondo}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.fondo}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid ${C.linea};border-radius:16px"><tr><td style="padding:22px 22px 18px">
<img src="${esc(enlaces.base)}/correo/nuberu.png" width="48" height="42" alt="Nuberu" style="display:block;border:0;margin-bottom:10px">
<div style="color:${C.cabecera};font:700 18px ${TITULO}">¡Un último paso!</div>
<div style="margin:8px 0 16px;color:${C.tinta};font:14px/1.55 ${FUENTE}">Confirma que ${esc(sus.email)} es tu correo y te mando ahora tu primer boletín de Nuberu. Después, uno cada lunes a primera hora.</div>
<a href="${esc(enlaces.confirmar)}" target="_blank" style="display:inline-block;padding:11px 18px;border-radius:12px;background:${C.boton};color:#ffffff;font:600 14px ${TITULO};text-decoration:none">Confirmar mi correo</a>
<div style="margin-top:16px;color:${C.gris};font:12px/1.5 ${FUENTE}">Si no te has dado de alta, ignora este correo: no recibirás nada más.${hospital ? `<br>Proyecto Nuberu · Piloto · ${esc(hospital)}` : ''}</div>
</td></tr></table></td></tr></table></body></html>`;
  const texto = `¡Un último paso!\n\nConfirma que ${sus.email} es tu correo y te mando ahora tu primer boletín de Nuberu. Después, uno cada lunes a primera hora.\nConfirmar: ${enlaces.confirmar}\n\nSi no te has dado de alta, ignora este correo: no recibirás nada más.`;
  return { asunto, html, texto };
}

const dormir = ms => new Promise(r => setTimeout(r, ms));

/**
 * Devuelve enviar(boletin, suscripcion, enlaces) → { ok, id?, simulado?, error? }, enviar.confirmacion(suscripcion, enlaces)
 * y enviar.codigo(suscripcion, codigo, base).
 * Nunca lanza. Con Resend, los correos salen de uno en uno (límite de peticiones por segundo) y se reintentan
 * los 429 y 5xx respetando retry-after; la clave de idempotencia evita duplicados al reintentar.
 */
export function crearEnvio({ resendKey, remitente, buzon, hospital, fetch = globalThis.fetch, espera = 1000, intervalo = 550 } = {}) {
  let cola = Promise.resolve();
  const enSerie = fn => { const p = cola.then(fn, fn); cola = p.then(() => dormir(intervalo), () => dormir(intervalo)); return p; };

  async function guardarEnBuzon(nombre, para, c) {
    try {
      await mkdir(buzon, { recursive: true });
      const base = `${new Date().toISOString().replace(/[:.]/g, '-')}-${nombre}`;
      await writeFile(path.join(buzon, `${base}.html`), c.html);
      await writeFile(path.join(buzon, `${base}.txt`), `Para: ${para}\nAsunto: ${c.asunto}\n\n${c.texto}`);
      return { ok: true, simulado: true };
    } catch (e) { return { ok: false, error: `Buzón local: ${e.message}` }; }
  }
  async function mandar(para, c, idem) {
    for (let intento = 0; ; intento++) {
      let r, d;
      try {
        r = await fetch('https://api.resend.com/emails', {
          method: 'POST', signal: AbortSignal.timeout(20_000),
          headers: { authorization: `Bearer ${resendKey}`, 'content-type': 'application/json', 'idempotency-key': idem },
          body: JSON.stringify({ from: remitente, to: [para], subject: c.asunto, html: c.html, text: c.texto, ...(c.cabeceras ? { headers: c.cabeceras } : {}) }),
        });
        d = await r.json().catch(() => ({}));
      } catch (e) { if (intento >= 3) return { ok: false, error: `Resend: ${e.message}` }; await dormir(espera * 2 ** intento); continue; }
      if (r.ok) return { ok: true, id: d.id };
      if (intento >= 3 || (r.status !== 429 && r.status < 500)) return { ok: false, error: d.message || `Resend: HTTP ${r.status}` };
      const ra = r.headers.get('retry-after');
      await dormir(ra !== null && Number.isFinite(+ra) ? +ra * 1000 : espera * 2 ** intento);
    }
  }
  const enviar = (para, c, idem, nombre) => (resendKey ? enSerie(() => mandar(para, c, idem)) : guardarEnBuzon(nombre, para, c));

  const boletin = async (b, sus, enlaces) => enviar(sus.email, componerCorreo(b, sus, enlaces, { hospital }), `boletin-${b.id}`, b.id);
  boletin.confirmacion = async (sus, enlaces) => enviar(sus.email, componerConfirmacion(sus, enlaces, { hospital }), `confirmar-${sus.id}-${Date.now()}`, `confirmar-${sus.id || 'x'}`);
  boletin.codigo = async (sus, codigo, base) => enviar(sus.email, componerCodigo(sus, codigo, { base, hospital }), `codigo-${sus.id}-${Date.now()}`, `codigo-${sus.id || 'x'}`);
  return boletin;
}
