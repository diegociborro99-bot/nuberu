// Modo de pruebas (NUBERU_PRUEBAS=1): fuentes de muestra (tests/fixtures) e IA simulada, sin red ni claves.
// Lo usan las pruebas de extremo a extremo; nunca se activa en producción.
import { readFileSync } from 'node:fs';
import { analizarPubmed } from './boletin/pubmed.mjs';
import { analizarFeed } from './boletin/rss.mjs';
import { ESPECIALIDADES, TEMAS } from './datos.mjs';

const fx = n => readFileSync(new URL(`../tests/fixtures/${n}`, import.meta.url), 'utf8');
const NIVEL = ['Orbayu', 'Chaparrón', 'Tormenta'];

export function modoPruebas() {
  const hoy = new Date().toISOString().slice(0, 10);
  const pubmed = analizarPubmed(fx('pubmed-efetch.xml'));
  const prueba = { id: 'prueba', nombre: 'Fuente de prueba', url: 'https://ejemplo.invalid/feed', idioma: 'es', clase: 'divulgacion', tipo: 'Divulgación' };
  const rss = [['rss-aemps.xml', 'AEMPS'], ['atom-conversation.xml', 'The Conversation'], ['rss-elpais.xml', 'El País']]
    .flatMap(([f, nombre]) => analizarFeed(fx(f), { ...prueba, nombre, excluir: /veterinari/i })).map(i => ({ ...i, fecha: hoy }));
  const catalogo = {
    FILTRO_PUBMED: 'hasabstract', FUENTES: { prueba },
    ESPECIALIDADES: Object.fromEntries([...ESPECIALIDADES.keys()].map(n => [n, { pubmed: `esp:${n}`, fuentes: ['prueba'], palabras: /./ }])),
    TEMAS: Object.fromEntries([...TEMAS.keys()].map(t => [t, { pubmed: `tema:${t}`, fuentes: [], dedicadas: ['prueba'], palabras: null }])),
  };
  // cada consulta devuelve copias con id propio, para que haya candidatos de sobra en todos los grupos
  const buscarPubmed = async q => pubmed.map((a, k) => ({ ...a, id: `${a.id}-${q.length}-${k}`, titulo: `${a.titulo} [${q.replace(/^\w+:/, '')}]`, url: `${a.url}?p=${encodeURIComponent(q)}` }));
  const leerFeed = async () => rss;
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const ia = {
    modelo: 'simulado',
    seleccionar: async ({ candidatos, cupos }) => {
      await espera(150);
      const sel = [...candidatos.especialidad.slice(0, cupos.especialidad).map(a => ({ id: a.id, grupo: 'especialidad' })),
        ...Object.entries(cupos.temas).flatMap(([t, n]) => candidatos.temas[t].slice(0, n).map(a => ({ id: a.id, grupo: t })))];
      return { seleccion: sel, pregunta: { id: sel[0].id, enunciado: '¿Qué tipo de documento es la primera noticia?', opciones: ['Un estudio', 'Una receta', 'Una ley'], correcta: 0, explicacion: 'Lo indica la propia fuente.' } };
    },
    // fechas de ejemplo dentro de 2 y 5 semanas, con su «página» para que pasen la comprobación como las reales
    investigarFechas: async ({ quien }) => {
      const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
      const en = dias => { const d = new Date(Date.now() + dias * 864e5); return { iso: d.toISOString().slice(0, 10), texto: `${d.getUTCDate()} de ${MESES[d.getUTCMonth()]} de ${d.getUTCFullYear()}` }; };
      const a = en(14), b = en(35), url = `https://ejemplo.invalid/fechas/${encodeURIComponent(quien.nombre)}`;
      const pagina = `Jornada de prueba de ${quien.nombre}: el ${a.texto}. Plazo de inscripción en el curso de prueba hasta el ${b.texto}.`;
      return { paginas: new Map([[url.replace(/^https:\/\//, ''), pagina]]), propuesta: { fechas: [
        { titulo: `Jornada de prueba de ${quien.nombre}`, tipo: 'jornada', inicio: a.iso, fin: '', lugar: 'Gijón', organiza: 'Nuberu', url, cita: `el ${a.texto}`, porQue: 'Fecha de ejemplo del modo pruebas.' },
        { titulo: `Plazo del curso de prueba (${quien.nombre})`, tipo: 'plazo', inicio: b.iso, fin: '', lugar: 'online', organiza: 'Nuberu', url, cita: `hasta el ${b.texto}`, porQue: 'Fecha de ejemplo del modo pruebas.' },
      ] } };
    },
    resumir: async (a, nivel) => { await espera(60); return { titular: `Prueba: ${a.titulo}`.slice(0, 90), resumen: `Resumen de prueba al nivel ${NIVEL[nivel]}. ${a.resumen.slice(0, 120 * (nivel + 1))}`, minutos: nivel + 1, suficiente: true }; },
  };
  return { catalogo, fuentes: { catalogo, buscarPubmed, leerFeed }, ia };
}
