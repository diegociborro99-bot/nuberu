// Página del panel de gasto (/admin), a la que lleva el botón «Administrador» del pie de la web. Pide usuario y
// contraseña (NUBERU_ADMIN_USUARIO y NUBERU_ADMIN_CONTRASENA), guarda solo la sesión en esta pestaña y muestra el gasto
// real de la IA con /api/admin/costes. Sin datos de nadie: solo importes y recuentos.
export const paginaAdmin = () => `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Nuberu · administración</title>
<style>
:root{--fondo:#f4f8fc;--tarjeta:#fff;--texto:#16324f;--suave:#5b7089;--borde:#d8e4f0;--acento:#2f7fd1}
@media (prefers-color-scheme:dark){:root{--fondo:#0e1824;--tarjeta:#16253a;--texto:#e6eef8;--suave:#9db0c6;--borde:#24384f;--acento:#6fb0f2}}
*{box-sizing:border-box}body{margin:0;background:var(--fondo);color:var(--texto);font:15px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:860px;margin:0 auto;padding:24px 16px}h1{font-size:22px;margin:0 0 4px}p{color:var(--suave);margin:0 0 18px}
.cab{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:6px}.cab a,.cab button{font-size:14px}
a{color:var(--acento)}
#entrar{max-width:360px;margin:8vh auto 0;background:var(--tarjeta);border:1px solid var(--borde);border-radius:16px;padding:22px}
#entrar h1{margin-bottom:14px}label{display:block;font-size:13px;color:var(--suave);margin:10px 0 4px}
input{width:100%;padding:11px 12px;border:1px solid var(--borde);border-radius:10px;background:var(--fondo);color:var(--texto);font:inherit}
button{padding:11px 16px;border:0;border-radius:10px;background:var(--acento);color:#fff;font:inherit;font-weight:600;cursor:pointer}
#entrar button{width:100%;margin-top:16px}.salir{background:none;color:var(--acento);padding:6px 4px;text-decoration:underline}
.tarjetas{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-bottom:18px}
.t{background:var(--tarjeta);border:1px solid var(--borde);border-radius:14px;padding:14px}.t b{display:block;font-size:22px}.t small{color:var(--suave)}
table{width:100%;border-collapse:collapse;background:var(--tarjeta);border:1px solid var(--borde);border-radius:14px;overflow:hidden;margin-bottom:18px}
th,td{padding:8px 10px;text-align:right;border-bottom:1px solid var(--borde);white-space:nowrap}th:first-child,td:first-child{text-align:left}th{color:var(--suave);font-weight:600;font-size:13px}
.err{color:#c0392b;margin:10px 0 0}.envolver{overflow-x:auto}[hidden]{display:none!important}
</style></head><body><main>
<form id="entrar" hidden>
  <h1>Administración</h1>
  <label for="usuario">Usuario</label><input id="usuario" autocomplete="username" required>
  <label for="contrasena">Contraseña</label><input id="contrasena" type="password" autocomplete="current-password" required>
  <button>Entrar</button>
  <p class="err" id="error" role="alert" hidden></p>
  <p style="margin:14px 0 0;text-align:center"><a href="/">Volver a Nuberu</a></p>
</form>
<section id="panel" hidden>
  <div class="cab"><h1>Gasto real en IA</h1><span><a href="/">Volver a Nuberu</a> · <button class="salir" id="salir" type="button">Salir</button></span></div>
  <p>Lo que ha costado cada día, sumado llamada a llamada. Importes en dólares (como factura el proveedor) y en euros aproximados.</p>
  <div id="salida"></div>
</section>
</main><script>
const $ = s => document.querySelector(s), salida = $('#salida');
const TAREAS = { filtrar: 'Lista corta', seleccionar: 'Elegir noticias', resumir: 'Resumir', fechas: 'Buscar fechas' }, GAMAS = { ligero: 'Ligera', intermedio: 'Intermedia', potente: 'Potente' };
const eur = (v, c) => { const x = v * c, d = Math.abs(x) >= 1 ? 2 : 4; return x.toLocaleString('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: d, maximumFractionDigits: d }); };
const usd = v => '$' + v.toLocaleString('es-ES', { maximumFractionDigits: 4 });
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const sesion = { get: () => { try { return sessionStorage.getItem('nuberu-admin') || ''; } catch { return ''; } }, set: v => { try { v ? sessionStorage.setItem('nuberu-admin', v) : sessionStorage.removeItem('nuberu-admin'); } catch {} } };
function pedirAcceso(mensaje) {
  sesion.set(''); $('#panel').hidden = true; $('#entrar').hidden = false;
  $('#error').hidden = !mensaje; $('#error').textContent = mensaje || ''; $('#usuario').focus();
}
async function cargar() {
  const r = await fetch('/api/admin/costes', { headers: { authorization: 'Bearer ' + sesion.get() } });
  if (r.status === 401) return pedirAcceso(sesion.get() ? 'La sesión ha caducado. Vuelve a entrar.' : '');
  if (!r.ok) { salida.innerHTML = '<p class="err">No disponible ahora mismo.</p>'; return; }
  $('#entrar').hidden = true; $('#panel').hidden = false;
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
$('#entrar').addEventListener('submit', async e => {
  e.preventDefault();
  const r = await fetch('/api/admin/sesion', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ usuario: $('#usuario').value, contrasena: $('#contrasena').value }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) return pedirAcceso(d.error || 'No se ha podido entrar.');
  $('#contrasena').value = ''; sesion.set(d.token); cargar();
});
$('#salir').addEventListener('click', async () => {
  await fetch('/api/admin/salir', { method: 'POST', headers: { authorization: 'Bearer ' + sesion.get() } }).catch(() => {});
  pedirAcceso('');
});
sesion.get() ? cargar() : pedirAcceso('');
</script></body></html>`;
