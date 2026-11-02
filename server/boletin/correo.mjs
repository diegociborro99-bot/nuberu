// Correo del boletín (diseño de la p. 5 del proyecto): HTML con tablas y estilos en línea para que se vea bien
// en Outlook y Gmail, versión de texto, cabeceras de baja en un clic (RFC 8058) y envío con Resend.
// Sin clave de Resend, el correo se guarda en un buzón local (DATA_DIR/correos) para revisarlo.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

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
  const novedades = `${n} ${n === 1 ? 'novedad' : 'novedades'}`;
  const reparto = nEsp === n ? ` de ${esp}` : `: ${nEsp} de ${esp} y ${n - nEsp} de tus temas`;
  const asunto = `Nuberu · ${novedades} de ${esp}${nEsp < n ? ' y tus temas' : ''}`;
  const a = (href, texto, estilo) => `<a href="${esc(href)}" style="${estilo}" target="_blank">${texto}</a>`;
  const boton = (href, texto, fondo) => `<td style="padding:3px"><a href="${esc(href)}" target="_blank" style="display:block;padding:11px 8px;border-radius:12px;background:${fondo};color:#ffffff;font:600 13px ${TITULO};text-align:center;text-decoration:none">${texto}</a></td>`;
  const etiqueta = (texto, tema) => `<span style="display:inline-block;padding:3px 9px;border-radius:999px;background:${tema ? C.crema : C.fondo};border:1px solid ${tema ? C.cremaBorde : '#C9DCF6'};color:${tema ? C.cremaTexto : '#0B63C9'};font:600 11px ${FUENTE}">${esc(texto)}</span>`;

  const noticias = b.items.map(i => {
    const u = urlSegura(i.url);
    return `<tr><td style="padding:0 0 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border:1px solid ${C.linea};border-radius:14px"><tr><td style="padding:14px 16px">
<div>${etiqueta(i.etiqueta, i.grupo !== 'especialidad')} <span style="color:${C.gris};font:12px ${FUENTE}">&nbsp;${esc(i.tipo)} · ${esc(i.fuente)} · ${esc(i.minutos)} min</span></div>
<div style="margin:8px 0 6px;color:${C.cabecera};font:700 16px/1.35 ${TITULO}">${esc(i.titular)}</div>
<div style="color:${C.tinta};font:14px/1.55 ${FUENTE}">${esc(i.resumen)}</div>
${i.sinIA ? `<div style="margin-top:6px;color:${C.gris};font:italic 12px ${FUENTE}">Texto original de la fuente, sin resumir.</div>` : ''}
${u ? `<div style="margin-top:8px">${a(u, 'Leer la fuente →', `color:#0B63C9;font:600 13px ${FUENTE};text-decoration:none`)}</div>` : ''}
</td></tr></table></td></tr>`;
  }).join('\n');

  const pregunta = b.pregunta ? `<tr><td style="padding:4px 0 14px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.crema};border:1px solid ${C.cremaBorde};border-radius:14px"><tr><td style="padding:14px 16px">
<div style="color:${C.cremaTexto};font:700 14px ${TITULO}">⚡ Pregunta relámpago: ¿te atreves?</div>
<div style="margin:6px 0 10px;color:${C.tinta};font:14px/1.5 ${FUENTE}">${esc(b.pregunta.enunciado)}</div>
${a(enlaces.pregunta, 'Responder', `display:inline-block;padding:9px 16px;border-radius:10px;background:${C.naranja};color:#ffffff;font:600 13px ${TITULO};text-decoration:none`)}
</td></tr></table></td></tr>` : '';

  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(asunto)}</title></head>
<body style="margin:0;padding:0;background:${C.fondo}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(b.items[0]?.titular || '')}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.fondo}"><tr><td align="center" style="padding:20px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
<tr><td style="padding:0 0 14px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="padding-right:10px"><img src="${esc(enlaces.base)}/correo/nuberu.png" width="48" height="42" alt="Nuberu" style="display:block;border:0"></td>
<td><div style="color:${C.cabecera};font:700 18px ${TITULO}">Nuberu semanal</div><div style="color:${C.gris};font:12px ${FUENTE}">Semana ${semana} · ${esc(dia)}</div></td></tr></table></td></tr>
<tr><td style="padding:0 0 12px"><div style="padding:14px 16px;border-radius:14px;background:${C.boton};color:#ffffff;font:15px/1.5 ${FUENTE}">${saludo} Esta semana te traigo <b>${novedades}</b>${esc(reparto)}.</div></td></tr>
<tr><td style="padding:0 0 14px">${etiqueta(`Nivel: ${NIVELES[b.nivel]}`, false)} ${b.temas.map(t => etiqueta(t, true)).join(' ')}</td></tr>
${b.modo === 'basico' ? `<tr><td style="padding:0 0 12px;color:${C.gris};font:13px/1.5 ${FUENTE}">Esta semana la IA no ha podido resumir: te dejo los textos de las fuentes sin resumir, cada uno con su enlace.</td></tr>` : ''}
${noticias}
${pregunta}
<tr><td style="padding:4px 0 6px;color:${C.gris};font:12px ${FUENTE};text-align:center">Elige cómo quieres el próximo boletín:</td></tr>
<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
${boton(enlaces.masComplejo, '↑ Más complejo', C.boton)}${boton(enlaces.masSencillo, '↓ Más sencillo', C.boton)}${boton(enlaces.anadirTema, '+ Añadir tema', C.naranja)}
</tr></table></td></tr>
<tr><td style="padding:18px 8px 0;color:${C.gris};font:12px/1.6 ${FUENTE};text-align:center">
Resúmenes generados con inteligencia artificial a partir de las fuentes enlazadas. Nuberu informa, no prescribe: no sustituye a los protocolos del hospital ni a tu juicio clínico.<br>
${a(enlaces.preferencias, 'Preferencias', 'color:#0B63C9')} · ${a(enlaces.baja, 'Darte de baja', 'color:#0B63C9')}<br>
Recibes este correo porque te diste de alta con ${esc(sus.email)}.<br>Proyecto Nuberu · Piloto${hospital ? ` · ${esc(hospital)}` : ''}
</td></tr></table></td></tr></table></body></html>`;

  const texto = [`NUBERU SEMANAL · Semana ${semana} · ${dia}`, '', `${saludo} Esta semana te traigo ${novedades}${reparto}. Nivel: ${NIVELES[b.nivel]}.`, '',
    ...b.items.map(i => `• [${i.etiqueta} · ${i.tipo} · ${i.fuente}] ${i.titular}\n  ${i.resumen}${urlSegura(i.url) ? `\n  Fuente: ${i.url}` : ''}\n`),
    ...(b.pregunta ? [`⚡ Pregunta relámpago: ${b.pregunta.enunciado}`, `  Responder: ${enlaces.pregunta}`, ''] : []),
    `Más complejo: ${enlaces.masComplejo}`, `Más sencillo: ${enlaces.masSencillo}`, `Añadir tema: ${enlaces.anadirTema}`, '',
    'Resúmenes generados con inteligencia artificial a partir de las fuentes enlazadas. Nuberu informa, no prescribe.',
    `Preferencias: ${enlaces.preferencias}`, `Darte de baja: ${enlaces.baja}`].join('\n');

  return { asunto, html, texto, cabeceras: { 'List-Unsubscribe': `<${enlaces.bajaUnClic}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } };
}

/** Devuelve enviar(boletin, suscripcion, enlaces) → { ok, id? , simulado?, error? }. Nunca lanza. */
export function crearEnvio({ resendKey, remitente, buzon, hospital, fetch = globalThis.fetch } = {}) {
  return async (b, sus, enlaces) => {
    const c = componerCorreo(b, sus, enlaces, { hospital });
    if (!resendKey) {
      try {
        await mkdir(buzon, { recursive: true });
        const nombre = `${new Date().toISOString().replace(/[:.]/g, '-')}-${b.id}`;
        await writeFile(path.join(buzon, `${nombre}.html`), c.html);
        await writeFile(path.join(buzon, `${nombre}.txt`), `Para: ${sus.email}\nAsunto: ${c.asunto}\n\n${c.texto}`);
        return { ok: true, simulado: true };
      } catch (e) { return { ok: false, error: `Buzón local: ${e.message}` }; }
    }
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST', signal: AbortSignal.timeout(20_000),
        headers: { authorization: `Bearer ${resendKey}`, 'content-type': 'application/json', 'idempotency-key': `boletin-${b.id}` },
        body: JSON.stringify({ from: remitente, to: [sus.email], subject: c.asunto, html: c.html, text: c.texto, headers: c.cabeceras }),
      });
      const d = await r.json().catch(() => ({}));
      return r.ok ? { ok: true, id: d.id } : { ok: false, error: d.message || `Resend: HTTP ${r.status}` };
    } catch (e) { return { ok: false, error: `Resend: ${e.message}` }; }
  };
}
