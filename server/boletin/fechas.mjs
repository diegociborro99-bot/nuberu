// Fechas para ti: congresos y sus plazos, convocatorias, oposiciones, normas que entran en vigor, días mundiales y
// cursos que le importan a cada persona según su especialidad (quién es) y sus temas (qué le interesa).
//   · Grupos: uno por especialidad y uno por tema. Cada grupo se investiga una vez cada 4 semanas y lo comparten
//     todos los que lo tienen (ia.investigarFechas: búsqueda y lectura web).
//   · Solo vale lo comprobado: la fecha tiene que leerse tal cual en una página que la IA ha abierto; si no, fuera.
//   · Cada boletín lleva las fechas de las próximas semanas de esa persona, con su enlace y «Añadir al calendario».
import { createHash } from 'node:crypto';
import { ESPECIALIDADES, TEMAS, CATS } from '../datos.mjs';
import { diaLocal } from '../semana.mjs';

export const TIPOS = ['congreso', 'jornada', 'plazo', 'norma', 'dia-mundial', 'curso', 'oposicion', 'otro'];
const RENOVAR = 28 * 864e5, REINTENTO = 24 * 3600e3, VENTANA_DIAS = 366, MAX_GRUPO = 12;
const PROFESION = { med: 'Medicina', enf: 'Enfermería', otr: 'Otras profesiones sanitarias' };
const CATEGORIA = Object.fromEntries(CATS.map(c => [c.id, c.n]));

export const gruposDe = ({ especialidad, temas = [] }) => [`esp:${especialidad}`, ...temas.map(t => `tema:${t}`)];

/** Quién es (especialidad) o qué le interesa (tema), dicho para la búsqueda. */
export function quien(grupo) {
  if (grupo.startsWith('esp:')) {
    const e = grupo.slice(4), prof = ESPECIALIDADES.get(e);
    return { tipo: 'especialidad', nombre: e, texto: `Profesional del hospital de ${PROFESION[prof] || 'una profesión sanitaria'}, especialidad o unidad: «${e}»` };
  }
  const t = grupo.slice(5);
  return { tipo: 'tema', nombre: t, texto: `Profesionales sanitarios del hospital (de cualquier profesión) que han elegido el tema «${t}»${TEMAS.has(t) ? ` (categoría ${CATEGORIA[TEMAS.get(t)]})` : ''}` };
}

/* ---------- comprobación: la fecha se lee tal cual en la página abierta ---------- */
const sinTildes = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const normal = s => sinTildes(String(s || '').normalize('NFC')).toLowerCase()
  .replace(/[«»“”„″]/g, '"').replace(/[‘’´`′]/g, "'").replace(/[‐-―−]/g, '-').replace(/\s+/g, ' ').trim();
export const normalUrl = u => String(u || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/#.*$/, '').replace(/\/+(\?|$)/, '$1');

const MESES = [['enero', 'ene', 'january', 'jan'], ['febrero', 'feb', 'february', 'feb'], ['marzo', 'mar', 'march', 'mar'], ['abril', 'abr', 'april', 'apr'],
  ['mayo', 'may', 'may', 'may'], ['junio', 'jun', 'june', 'jun'], ['julio', 'jul', 'july', 'jul'], ['agosto', 'ago', 'august', 'aug'],
  ['septiembre', 'sept', 'september', 'sep', 'setiembre', 'set'], ['octubre', 'oct', 'october', 'oct'], ['noviembre', 'nov', 'november', 'nov'], ['diciembre', 'dic', 'december', 'dec']];
const pad = n => String(n).padStart(2, '0');
const fechaValida = iso => { if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return false; const d = new Date(`${iso}T12:00:00Z`); return !isNaN(d) && d.toISOString().slice(0, 10) === iso; };

/** ¿La frase dice ese día de ese mes (en letra, en español o inglés, o en cifras)? */
export function citaConfirma(cita, iso) {
  if (!fechaValida(iso)) return false;
  const [y, m, d] = iso.split('-').map(Number), c = normal(cita);
  const dia = new RegExp(`(^|\\D)0?${d}(\\D|$)`).test(c);
  const mes = MESES[m - 1].some(n => new RegExp(`(^|[^a-z])${n}([^a-z]|$)`).test(c))
    || new RegExp(`(^|\\D)0?${d}[/.-]0?${m}([/.-]|\\D|$)`).test(c) || c.includes(`${y}-${pad(m)}-${pad(d)}`);
  return dia && mes;
}
const masDias = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const recorta = (s, max) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Se queda con lo comprobado: página abierta, frase literal que dice la fecha, futura y en los próximos 12 meses. */
export function validarFechas(propuesta, { grupo, paginas, hoy = new Date() }) {
  const hoyIso = diaLocal(hoy), limite = masDias(hoyIso, VENTANA_DIAS);
  const textos = new Map([...paginas].map(([u, t]) => [normalUrl(u), normal(t)]));
  const vistas = new Set(), fechas = [];
  let descartadas = 0;
  for (const p of propuesta?.fechas || []) {
    const titulo = recorta(p.titulo, 140), inicio = String(p.inicio || '').trim(), cita = normal(p.cita);
    const pagina = textos.get(normalUrl(p.url));
    const fin = fechaValida(p.fin) && p.fin >= inicio && citaConfirma(p.cita, p.fin) ? p.fin : '';
    const id = createHash('sha1').update(`${grupo}|${normal(titulo)}|${inicio}`).digest('hex').slice(0, 12);
    const ok = titulo.length >= 3 && fechaValida(inicio) && (fin || inicio) >= hoyIso && inicio <= limite && /^https?:\/\//i.test(p.url || '')
      && pagina && cita.length >= 8 && pagina.includes(cita) && citaConfirma(p.cita, inicio) && !vistas.has(id);
    if (!ok) { descartadas++; continue; }
    vistas.add(id);
    fechas.push({ id, grupo, titulo, tipo: TIPOS.includes(p.tipo) ? p.tipo : 'otro', inicio, fin, lugar: recorta(p.lugar, 80), organiza: recorta(p.organiza, 100),
      url: String(p.url).trim(), porQue: recorta(p.porQue, 220) });
  }
  fechas.sort((a, b) => a.inicio.localeCompare(b.inicio));
  return { fechas: fechas.slice(0, MAX_GRUPO), descartadas: descartadas + Math.max(0, fechas.length - MAX_GRUPO) };
}

/* ---------- agenda: investigación compartida por grupos, renovada cada 4 semanas ---------- */
export function crearAgenda({ almacen, ia, registro = console, ahora = () => new Date(), simultaneas = 2 }) {
  const enCurso = new Map(), cola = [];
  let activas = 0;
  const caducado = g => {
    const e = almacen.fechas.get(g); if (!e) return true;
    const edad = +ahora() - Date.parse(e.actualizado);
    return e.error ? edad >= REINTENTO : edad >= RENOVAR;
  };
  async function investigar(grupo) {
    const previo = almacen.fechas.get(grupo), hoy = ahora();
    try {
      const { propuesta, paginas } = await ia.investigarFechas({ grupo, quien: quien(grupo), hoy });
      const { fechas, descartadas } = validarFechas(propuesta, { grupo, paginas, hoy });
      almacen.fechas.set(grupo, { actualizado: hoy.toISOString(), fechas });
      registro.log?.(`Fechas de ${grupo}: ${fechas.length} comprobadas${descartadas ? `, ${descartadas} descartadas` : ''}.`);
    } catch (e) {
      registro.warn(`Fechas de ${grupo}: la búsqueda ha fallado (${e.message}); se reintentará mañana.`);
      almacen.fechas.set(grupo, { actualizado: hoy.toISOString(), fechas: previo?.fechas || [], error: e.message });
    }
  }
  const bombear = () => {
    while (activas < simultaneas && cola.length) {
      const { grupo, listo } = cola.shift(); activas++;
      investigar(grupo).finally(() => { activas--; enCurso.delete(grupo); listo(); bombear(); });
    }
  };
  const pedir = grupo => {
    if (!enCurso.has(grupo)) enCurso.set(grupo, new Promise(listo => { cola.push({ grupo, listo }); bombear(); }));
    return enCurso.get(grupo);
  };
  return {
    /** Pone en marcha la búsqueda de los grupos de ese perfil que no tengan fechas recientes. Devuelve cuándo acaba. */
    asegurar(perfil) {
      if (!ia?.investigarFechas) return Promise.resolve();
      return Promise.all(gruposDe(perfil).filter(g => enCurso.has(g) || caducado(g)).map(pedir));
    },
    /** Las fechas de esa persona en los próximos `dias`, por orden, sin repetir, como mucho `max`. */
    para(perfil, { dias = 70, max = 5 } = {}) {
      const hoy = diaLocal(ahora()), hasta = masDias(hoy, dias), vistas = new Set();
      return gruposDe(perfil).flatMap(g => almacen.fechas.get(g)?.fechas || [])
        .filter(f => (f.fin || f.inicio) >= hoy && f.inicio <= hasta)
        .sort((a, b) => a.inicio.localeCompare(b.inicio))
        .filter(f => { const k = `${normalUrl(f.url)}|${f.inicio}`; if (vistas.has(k)) return false; vistas.add(k); return true; })
        .slice(0, max);
    },
    buscar: id => Object.values(almacen.fechas.todas()).flatMap(e => e.fechas || []).find(f => f.id === id) || null,
  };
}

/* ---------- «Añadir al calendario» (iCalendar, evento de día completo) ---------- */
const escIcs = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const plegar = linea => { const out = []; let l = linea; while (l.length > 74) { out.push(l.slice(0, 74)); l = ` ${l.slice(74)}`; } out.push(l); return out.join('\r\n'); };
export function calendario(f, { ahora = new Date() } = {}) {
  const sinGuion = iso => iso.replace(/-/g, '');
  const sello = ahora.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nuberu//Fechas para ti//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${f.id}@nuberu`, `DTSTAMP:${sello}`, `DTSTART;VALUE=DATE:${sinGuion(f.inicio)}`, `DTEND;VALUE=DATE:${sinGuion(masDias(f.fin || f.inicio, 1))}`,
    `SUMMARY:${escIcs(f.titulo)}`, ...(f.lugar ? [`LOCATION:${escIcs(f.lugar)}`] : []),
    `DESCRIPTION:${escIcs([f.porQue, f.organiza && `Organiza: ${f.organiza}`, `Fuente: ${f.url}`].filter(Boolean).join('\n'))}`, `URL:${f.url}`,
    'END:VEVENT', 'END:VCALENDAR', '',
  ].map(plegar).join('\r\n');
}

/* ---------- para el correo y la web ---------- */
const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
/** «15 dic», «22–24 oct», «30 nov – 2 dic» (con el año si no es el del boletín). */
export function rotuloFecha({ inicio, fin }, anioBoletin) {
  const parte = iso => { const [y, m, d] = iso.split('-').map(Number); return { y, m, d }; };
  const a = parte(inicio), b = fin ? parte(fin) : null, anio = x => (x.y !== anioBoletin ? ` ${x.y}` : '');
  if (!b || fin === inicio) return `${a.d} ${MES_CORTO[a.m - 1]}${anio(a)}`;
  if (a.m === b.m && a.y === b.y) return `${a.d}–${b.d} ${MES_CORTO[a.m - 1]}${anio(a)}`;
  return `${a.d} ${MES_CORTO[a.m - 1]}${a.y !== b.y ? ` ${a.y}` : ''} – ${b.d} ${MES_CORTO[b.m - 1]}${anio(b)}`;
}
export const TIPO_ROTULO = { congreso: 'Congreso', jornada: 'Jornada', plazo: 'Plazo', norma: 'Norma', 'dia-mundial': 'Día mundial', curso: 'Curso', oposicion: 'Oposiciones', otro: 'Fecha' };
