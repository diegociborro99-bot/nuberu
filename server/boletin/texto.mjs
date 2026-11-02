// Utilidades de texto para las fuentes: XML/HTML a texto plano, fechas y huellas cortas.
import { createHash } from 'node:crypto';

const NOMBRADAS = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', laquo: '«', raquo: '»', ndash: '–', mdash: '—',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', middot: '·', bull: '•', iexcl: '¡', iquest: '¿', ordf: 'ª', ordm: 'º', deg: '°',
  euro: '€', copy: '©', reg: '®', times: '×', plusmn: '±', micro: 'µ', alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', mu: 'μ',
  le: '≤', ge: '≥', ccedil: 'ç', Ccedil: 'Ç', ntilde: 'ñ', Ntilde: 'Ñ', uuml: 'ü', Uuml: 'Ü',
};
for (const [v, l] of [['a', 'áàâä'], ['e', 'éèêë'], ['i', 'íìîï'], ['o', 'óòôö'], ['u', 'úùû']]) {
  ['acute', 'grave', 'circ', 'uml'].forEach((s, i) => { if (l[i]) { NOMBRADAS[v + s] = l[i]; NOMBRADAS[v.toUpperCase() + s] = l[i].toUpperCase(); } });
}

export function entidades(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; }
    return NOMBRADAS[e] ?? NOMBRADAS[e.toLowerCase()] ?? m;
  });
}

/** Texto plano a partir de XML/HTML: quita CDATA, comentarios, scripts y etiquetas, decodifica entidades y une espacios. */
export function textoPlano(s = '') {
  let t = String(s).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  // contenido HTML escapado dentro del XML (&lt;p&gt;…): primero se decodifica y luego se limpian las etiquetas
  if (/&lt;\/?[a-z]/i.test(t)) t = entidades(t);
  t = t.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|figure|figcaption)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|li|h\d)>|<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '');
  return entidades(t).replace(/\s+/g, ' ').trim();
}

const MESES = { jan: 1, ene: 1, feb: 2, mar: 3, apr: 4, abr: 4, may: 5, jun: 6, jul: 7, aug: 8, ago: 8, sep: 9, set: 9, oct: 10, nov: 11, dec: 12, dic: 12 };
const dosCifras = n => String(n).padStart(2, '0');
function fechaValida(y, m, d) {
  const f = new Date(Date.UTC(y, m - 1, d));
  return f.getUTCFullYear() === y && f.getUTCMonth() === m - 1 && f.getUTCDate() === d ? `${y}-${dosCifras(m)}-${dosCifras(d)}` : null;
}

/**
 * Fecha AAAA-MM-DD tal como la escribe la fuente (sin pasarla a UTC, que la movería un día):
 * ISO («2026-10-20T00:45-07:00», «2026-11»), día-mes-año («02-11-2026 22:10», «25/12/2026»),
 * RFC 822 y fechas con el mes en inglés o en español («02 Nov 2026», «30 octubre 2026», «2 de noviembre de 2026»).
 */
export function fechaISO(s) {
  if (!s) return null;
  const t = String(s).trim();
  let m;
  if ((m = t.match(/^(\d{4})-(\d{2})(?:-(\d{2}))?/))) return fechaValida(+m[1], +m[2], +(m[3] || 1));
  if ((m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b/))) return fechaValida(+m[3], +m[2], +m[1]);
  if ((m = t.match(/(\d{1,2})\s+(?:de\s+)?([A-Za-zÁÉÍÓÚáéíóú]+)\.?\s+(?:de\s+)?(\d{4})/))) {
    const mes = MESES[m[2].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().slice(0, 3)];
    if (mes) return fechaValida(+m[3], mes, +m[1]);
  }
  const d = new Date(t);
  return Number.isNaN(+d) ? null : d.toISOString().slice(0, 10);
}

export const huella = s => createHash('sha1').update(String(s)).digest('hex').slice(0, 12);

/** Primer contenido de una etiqueta (sin atributos de por medio) o ''. */
export function etiqueta(xml, nombre) {
  const m = xml.match(new RegExp(`<${nombre}(?:\\s[^>]*)?>([\\s\\S]*?)</${nombre}>`, 'i'));
  return m ? m[1] : '';
}
export function etiquetas(xml, nombre) {
  return [...xml.matchAll(new RegExp(`<${nombre}(?:\\s[^>]*)?>([\\s\\S]*?)</${nombre}>`, 'gi'))].map(m => m[1]);
}
