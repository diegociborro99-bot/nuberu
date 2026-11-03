// Informe del gasto real en IA a partir de lo anotado en el almacén (un registro por día de Madrid): hoy, últimos 7 y
// 30 días y total, con el coste medio por boletín. En dólares, como factura la API, y en euros aproximados.
import { diaLocal } from './semana.mjs';

const r6 = x => Math.round(x * 1e6) / 1e6;
const menos = (dia, n) => new Date(Date.parse(`${dia}T12:00:00Z`) - n * 864e5).toISOString().slice(0, 10);

/** «¿Te ha servido?» de los boletines de los últimos `dias`: totales, % útil y por fuente, nivel y grupo. */
export function informeValoraciones(boletines, { dias = 30, ahora = Date.now() } = {}) {
  const desde = ahora - dias * 864e5, NIVEL = ['Orbayu', 'Chaparrón', 'Tormenta'];
  const vacio = () => ({ utiles: 0, noUtiles: 0 });
  const r = { ...vacio(), porFuente: {}, porNivel: Object.fromEntries(NIVEL.map(n => [n, vacio()])), porGrupo: { especialidad: vacio(), temas: vacio() } };
  for (const b of boletines) {
    if (!(Date.parse(b.creado) >= desde)) continue;
    for (const i of b.items || []) {
      if (i.voto !== 1 && i.voto !== -1) continue;
      const k = i.voto === 1 ? 'utiles' : 'noUtiles', fuente = String(i.fuente || '¿?').replace(/^PubMed · .*/, 'PubMed');
      r[k]++;
      (r.porFuente[fuente] ||= vacio())[k]++;
      r.porNivel[NIVEL[Number.isInteger(i.nivel) ? i.nivel : b.nivel] || 'Chaparrón'][k]++;
      r.porGrupo[i.grupo === 'especialidad' ? 'especialidad' : 'temas'][k]++;
    }
  }
  const pct = x => (x.utiles + x.noUtiles ? Math.round((100 * x.utiles) / (x.utiles + x.noUtiles)) : null);
  return { dias, utiles: r.utiles, noUtiles: r.noUtiles, porcentaje: pct(r),
    porFuente: Object.entries(r.porFuente).map(([fuente, x]) => ({ fuente, ...x, porcentaje: pct(x) })).sort((a, b) => (b.utiles + b.noUtiles) - (a.utiles + a.noUtiles)).slice(0, 12),
    porNivel: r.porNivel, porGrupo: r.porGrupo };
}

export function informeCostes(gastos, { hoy = diaLocal(), cambio = 0.9 } = {}) {
  const sumar = dias => {
    const t = { usd: 0, llamadas: 0, enLote: 0, boletines: 0, porTarea: {}, porGama: {} };
    for (const d of dias) {
      const g = gastos[d]; if (!g) continue;
      t.usd += g.usd; t.llamadas += g.llamadas; t.enLote += g.enLote || 0; t.boletines += g.boletines || 0;
      for (const k of ['porTarea', 'porGama']) for (const [n, v] of Object.entries(g[k] || {})) t[k][n] = (t[k][n] || 0) + v;
    }
    const redondear = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, r6(v)]));
    return { usd: r6(t.usd), eur: r6(t.usd * cambio), llamadas: t.llamadas, boletines: t.boletines, enLote: r6(t.enLote),
      porBoletin: t.boletines ? r6(t.usd / t.boletines) : null, porTarea: redondear(t.porTarea), porGama: redondear(t.porGama) };
  };
  const dias = Object.keys(gastos).filter(d => d <= hoy).sort();
  const ultimos = n => dias.filter(d => d > menos(hoy, n));
  return {
    moneda: 'USD', cambioEUR: cambio, hoy: sumar([hoy]), semana: sumar(ultimos(7)), mes: sumar(ultimos(30)), total: sumar(dias),
    dias: ultimos(30).reverse().map(d => ({ dia: d, ...sumar([d]) })),
  };
}
