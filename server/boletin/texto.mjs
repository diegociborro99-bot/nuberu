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

/** Fecha ISO (AAAA-MM-DD) desde RFC 822, ISO u otras formas que entienda Date; null si no es válida. */
export function fechaISO(s) {
  if (!s) return null;
  const d = new Date(String(s).trim());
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
