// Página del panel de costes (/admin): pide la clave (NUBERU_ADMIN), la guarda solo en esta pestaña y muestra
// el gasto real de la IA con /api/admin/costes. Sin datos de nadie: solo importes y recuentos.
export const paginaAdmin = () => `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Nuberu · costes</title>
<style>
:root{--fondo:#f4f8fc;--tarjeta:#fff;--texto:#16324f;--suave:#5b7089;--borde:#d8e4f0;--acento:#2f7fd1}
@media (prefers-color-scheme:dark){:root{--fondo:#0e1824;--tarjeta:#16253a;--texto:#e6eef8;--suave:#9db0c6;--borde:#24384f;--acento:#6fb0f2}}
*{box-sizing:border-box}body{margin:0;background:var(--fondo);color:var(--texto);font:15px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:860px;margin:0 auto;padding:24px 16px}h1{font-size:22px;margin:0 0 4px}p{color:var(--suave);margin:0 0 18px}
form{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:18px}input{flex:1;min-width:200px;padding:10px 12px;border:1px solid var(--borde);border-radius:10px;background:var(--tarjeta);color:var(--texto);font:inherit}
button{padding:10px 16px;border:0;border-radius:10px;background:var(--acento);color:#fff;font:inherit;font-weight:600;cursor:pointer}
.tarjetas{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-bottom:18px}
.t{background:var(--tarjeta);border:1px solid var(--borde);border-radius:14px;padding:14px}.t b{display:block;font-size:22px}.t small{color:var(--suave)}
table{width:100%;border-collapse:collapse;background:var(--tarjeta);border:1px solid var(--borde);border-radius:14px;overflow:hidden;margin-bottom:18px}
th,td{padding:8px 10px;text-align:right;border-bottom:1px solid var(--borde);white-space:nowrap}th:first-child,td:first-child{text-align:left}th{color:var(--suave);font-weight:600;font-size:13px}
.err{color:#c0392b}.envolver{overflow-x:auto}
</style></head><body><main>
<h1>Nuberu · gasto real en IA</h1>
<p>Lo que ha costado cada día, sumado llamada a llamada. Importes en dólares (como factura el proveedor) y en euros aproximados.</p>
<form id="f"><input id="clave" type="password" placeholder="Clave de administración" autocomplete="current-password" required><button>Ver</button></form>
<div id="salida"></div>
</main><script>
const $ = s => document.querySelector(s), salida = $('#salida');
const TAREAS = { filtrar: 'Lista corta', seleccionar: 'Elegir noticias', resumir: 'Resumir' }, GAMAS = { ligero: 'Ligera', intermedio: 'Intermedia', potente: 'Potente' };
const eur = (v, c) => { const x = v * c, d = Math.abs(x) >= 1 ? 2 : 4; return x.toLocaleString('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: d, maximumFractionDigits: d }); };
const usd = v => '$' + v.toLocaleString('es-ES', { maximumFractionDigits: 4 });
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
async function cargar(clave) {
  const r = await fetch('/api/admin/costes', { headers: { 'x-nuberu-admin': clave } });
  if (!r.ok) { salida.innerHTML = '<p class="err">' + (r.status === 401 ? 'Clave incorrecta.' : r.status === 429 ? 'Demasiados intentos. Prueba dentro de un rato.' : 'No disponible.') + '</p>'; return; }
  try { sessionStorage.setItem('nuberu-admin', clave); } catch {}
  const d = await r.json(), c = d.cambioEUR;
  const tarjeta = (titulo, x) => '<div class="t"><small>' + titulo + '</small><b>' + eur(x.usd, c) + '</b><small>' + usd(x.usd) + ' · ' + x.boletines + ' boletines' + (x.porBoletin != null ? ' · ' + eur(x.porBoletin, c) + '/boletín' : '') + '</small></div>';
  const reparto = (titulo, nombres, obj) => '<div class="envolver"><table><tr><th>' + titulo + ' (30 días)</th><th>Gasto</th><th>Parte</th></tr>' + Object.entries(obj).sort((a, b) => b[1] - a[1]).map(([k, v]) =>
    '<tr><td>' + esc(nombres[k] || k) + '</td><td>' + eur(v, c) + '</td><td>' + (d.mes.usd ? Math.round(100 * v / d.mes.usd) : 0) + ' %</td></tr>').join('') + '</table></div>';
  salida.innerHTML = '<div class="tarjetas">' + tarjeta('Hoy', d.hoy) + tarjeta('Últimos 7 días', d.semana) + tarjeta('Últimos 30 días', d.mes) + tarjeta('Total', d.total) + '</div>'
    + reparto('Por tarea', TAREAS, d.mes.porTarea) + reparto('Por gama de modelo', GAMAS, d.mes.porGama)
    + '<div class="envolver"><table><tr><th>Día</th><th>Gasto</th><th>Boletines</th><th>Por boletín</th><th>En lote</th><th>Llamadas</th></tr>' + d.dias.map(x =>
      '<tr><td>' + x.dia + '</td><td>' + eur(x.usd, c) + '</td><td>' + x.boletines + '</td><td>' + (x.porBoletin != null ? eur(x.porBoletin, c) : '—') + '</td><td>' + eur(x.enLote, c) + '</td><td>' + x.llamadas + '</td></tr>').join('') + '</table></div>'
    + '<p>Cambio aproximado: 1 $ = ' + c.toLocaleString('es-ES') + ' €.</p>';
}
$('#f').addEventListener('submit', e => { e.preventDefault(); cargar($('#clave').value); });
try { const g = sessionStorage.getItem('nuberu-admin'); if (g) { $('#clave').value = g; cargar(g); } } catch {}
</script></body></html>`;
