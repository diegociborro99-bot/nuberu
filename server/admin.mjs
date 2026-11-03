// Página del panel de gasto (/admin), a la que lleva el botón «Administrador» del pie de la web. Pide usuario y
// contraseña (NUBERU_ADMIN_USUARIO y NUBERU_ADMIN_CONTRASENA), guarda solo la sesión en esta pestaña y muestra el gasto
// real de la IA con /api/admin/costes. Sin datos de nadie: solo importes y recuentos.
import { LISTS, CATS, solapa } from './datos.mjs';
import { svgIcono } from './iconos.mjs';

// especialidades por profesión y temas por categoría, para los formularios de la demo (sin «<» que cierre el script)
const TODOS_TEMAS = CATS.flatMap(c => c.t);
const solapan = Object.fromEntries(Object.values(LISTS).flat().map(s => [s.n, TODOS_TEMAS.filter(t => solapa(s.n, t))]).filter(([, t]) => t.length));
const DATOS = JSON.stringify({ si: svgIcono('pulgar-arriba'), no: svgIcono('pulgar-abajo'), listas: Object.fromEntries(Object.entries(LISTS).map(([p, l]) => [p, l.map(s => s.n)])), temas: CATS.map(c => ({ n: c.n, t: c.t })), solapan }).replace(/</g, '\\u003c');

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
.t{background:var(--tarjeta);border:1px solid var(--borde);border-radius:14px;padding:14px}.t b{display:block;font-size:22px}.votos svg{width:20px;height:20px;vertical-align:-3px;margin:0 4px 0 2px;color:var(--acento)}.t small{color:var(--suave)}
table{width:100%;border-collapse:collapse;background:var(--tarjeta);border:1px solid var(--borde);border-radius:14px;overflow:hidden;margin-bottom:18px}
th,td{padding:8px 10px;text-align:right;border-bottom:1px solid var(--borde);white-space:nowrap}th:first-child,td:first-child{text-align:left}th{color:var(--suave);font-weight:600;font-size:13px}
.err{color:#c0392b;margin:10px 0 0}.envolver{overflow-x:auto}[hidden]{display:none!important}
.demo{margin:6px 0 22px}.demo h2{font-size:18px;margin:0 0 4px}.dos{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:10px;margin:10px 0}
.caja{background:var(--tarjeta);border:1px solid var(--borde);border-radius:14px;padding:14px}.caja h3{font-size:15px;margin:0 0 6px}
.caja label{margin-top:8px}.caja select,.caja input{width:100%;padding:9px 10px;border:1px solid var(--borde);border-radius:10px;background:var(--fondo);color:var(--texto);font:inherit}
.caja select[multiple]{height:auto}.caja button{margin-top:12px}.estado{margin:10px 0 0;min-height:1.4em;color:var(--suave)}.estado.err{color:#c0392b}
#vMarco{width:100%;height:1100px;border:1px solid var(--borde);border-radius:14px;background:#fff}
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
  <section class="demo">
    <h2>Para la demo</h2>
    <div class="dos">
      <form id="vista" class="caja"><h3>Ver el correo de…</h3>
        <label>Profesión<select id="vProf"><option value="med">Medicina</option><option value="enf">Enfermería</option><option value="otr">Otras</option></select></label>
        <label>Especialidad o unidad<select id="vEsp"></select></label>
        <label>Temas (hasta 5; Ctrl (o Cmd en Mac) para elegir varios)<select id="vTemas" multiple size="7"></select></label>
        <label>Nivel<select id="vNivel"><option value="0">Orbayu</option><option value="1" selected>Chaparrón</option><option value="2">Tormenta</option></select></label>
        <button>Generar vista previa</button><p class="estado" id="vEstado" role="status"></p></form>
      <form id="enviar" class="caja"><h3>Enviar ahora el boletín de la semana a…</h3>
        <label>Correo de la suscripción<input id="eCorreo" type="email" placeholder="nombre@hospitaldejove.com" autocomplete="off" required></label>
        <p class="estado">Tiene que estar dado de alta y con el correo confirmado. Cuenta como el boletín de esta semana (de lunes a domingo): esta semana ya no se le repite.</p>
        <button>Enviar ahora</button><p class="estado" id="eEstado" role="status"></p></form>
    </div>
    <iframe id="vMarco" sandbox="" title="Vista previa del correo" hidden></iframe>
  </section>
  <p>Lo que ha costado cada día, sumado llamada a llamada. Importes en dólares (como factura el proveedor) y en euros aproximados.</p>
  <div id="salida"></div>
</section>
</main><script>
const $ = s => document.querySelector(s), salida = $('#salida');
const DATOS = ${DATOS};
const TAREAS = { filtrar: 'Lista corta', seleccionar: 'Elegir noticias', resumir: 'Resumir', fechas: 'Buscar fechas' }, GAMAS = { ligero: 'Ligera', intermedio: 'Intermedia', potente: 'Potente' };
const eur = (v, c) => { const x = v * c, d = Math.abs(x) >= 1 ? 2 : 4; return x.toLocaleString('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: d, maximumFractionDigits: d }); };
const usd = v => '$' + v.toLocaleString('es-ES', { maximumFractionDigits: 4 });
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const sesion = { get: () => { try { return sessionStorage.getItem('nuberu-admin') || ''; } catch { return ''; } }, set: v => { try { v ? sessionStorage.setItem('nuberu-admin', v) : sessionStorage.removeItem('nuberu-admin'); } catch {} } };
function pedirAcceso(mensaje) {
  sesion.set(''); $('#panel').hidden = true; $('#entrar').hidden = false;
  $('#error').hidden = !mensaje; $('#error').textContent = mensaje || ''; $('#usuario').focus();
}
// «¿Te ha servido?»: lo que opinan de las noticias (últimos 30 días), en total, por nivel y por fuente
function valoraciones(v) {
  if (!v) return '';
  const pc = x => (x.utiles + x.noUtiles ? Math.round(100 * x.utiles / (x.utiles + x.noUtiles)) + ' %' : '—');
  const fila = (nombre, x) => '<tr><td>' + esc(nombre) + '</td><td>' + x.utiles + '</td><td>' + x.noUtiles + '</td><td>' + pc(x) + '</td></tr>';
  return '<h2 style="font-size:18px;margin:26px 0 4px">¿Les ha servido? (30 días)</h2><p>Lo que votan con «Sí» o «No» en cada noticia, desde el correo o la web.</p>'
    + '<div class="tarjetas"><div class="t"><small>Valoraciones</small><b class="votos">' + DATOS.si + v.utiles + ' · ' + DATOS.no + v.noUtiles + '</b><small>' + (v.porcentaje == null ? 'Aún no hay votos' : v.porcentaje + ' % útiles') + '</small></div></div>'
    + '<div class="envolver"><table><tr><th>Por nivel</th><th>Sí</th><th>No</th><th>Útiles</th></tr>' + Object.entries(v.porNivel).map(([n, x]) => fila(n, x)).join('')
    + fila('Especialidad', v.porGrupo.especialidad) + fila('Temas', v.porGrupo.temas) + '</table></div>'
    + (v.porFuente.length ? '<div class="envolver"><table><tr><th>Por fuente</th><th>Sí</th><th>No</th><th>Útiles</th></tr>' + v.porFuente.map(f => fila(f.fuente, f)).join('') + '</table></div>' : '');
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
    + '<p>Cambio aproximado: 1 $ = ' + c.toLocaleString('es-ES') + ' €.</p>' + valoraciones(d.valoraciones);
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
/* ---------- botones de la demo ---------- */
const FASES = { cola: 'En cola…', buscando: 'Buscando en las fuentes…', eligiendo: 'Eligiendo las noticias…', resumiendo: 'Resumiendo…', enviando: 'Enviando el correo…', listo: 'Listo' };
const autorizado = () => ({ 'content-type': 'application/json', authorization: 'Bearer ' + sesion.get() });
function rellenarEspecialidades() { $('#vEsp').innerHTML = DATOS.listas[$('#vProf').value].map(n => '<option>' + esc(n) + '</option>').join(''); marcarIncluidos(); }
// los temas que ya cubre la especialidad no se ofrecen (no cuentan para el límite de 5)
function marcarIncluidos() {
  const ya = DATOS.solapan[$('#vEsp').value] || [];
  for (const o of $('#vTemas').options) {
    const dentro = ya.includes(o.value);
    o.disabled = dentro; if (dentro) o.selected = false;
    o.textContent = o.value + (dentro ? ' · ya incluido' : '');
  }
}
$('#vTemas').innerHTML = DATOS.temas.map(c => '<optgroup label="' + esc(c.n) + '">' + c.t.map(t => '<option value="' + esc(t) + '">' + esc(t) + '</option>').join('') + '</optgroup>').join('');
$('#vProf').addEventListener('change', rellenarEspecialidades);
$('#vEsp').addEventListener('change', marcarIncluidos);
rellenarEspecialidades();
async function trabajo(tipo, cuerpo, estado) {
  const pinta = (txt, mal) => { estado.textContent = txt; estado.classList.toggle('err', !!mal); };
  pinta('Empezando…');
  let r;
  try { r = await fetch('/api/admin/' + tipo, { method: 'POST', headers: autorizado(), body: JSON.stringify(cuerpo) }); }
  catch { return pinta('Sin conexión con Nuberu. Inténtalo de nuevo.', true); }
  if (r.status === 401) return pedirAcceso('La sesión ha caducado. Vuelve a entrar.');
  const d = await r.json().catch(() => ({}));
  if (!r.ok) return pinta(d.error || 'No se ha podido.', true);
  const enMarcha = 'El trabajo puede seguir en marcha y terminar igualmente: no lo repitas sin comprobarlo.';
  for (let fallos = 0; ;) {
    await new Promise(x => setTimeout(x, 1200));
    try { r = await fetch('/api/admin/' + tipo + '/' + d.trabajo, { headers: autorizado() }); fallos = 0; }
    catch { if (++fallos >= 5) return pinta('Se ha perdido la conexión. ' + enMarcha, true); continue; }
    if (r.status === 401) return pedirAcceso('La sesión ha caducado. ' + enMarcha);
    const t = await r.json().catch(() => ({}));
    if (!r.ok) return pinta(t.error || 'No se ha podido.', true);
    if (t.estado === 'error') return pinta(t.error, true);
    if (t.estado === 'listo') return t;
    pinta(FASES[t.fase] || 'Trabajando…');
  }
}
$('#vista').addEventListener('submit', async e => {
  e.preventDefault();
  const temas = [...$('#vTemas').selectedOptions].map(o => o.value);
  if (temas.length > 5) { $('#vEstado').textContent = 'Como mucho 5 temas.'; $('#vEstado').classList.add('err'); return; }
  const b = $('#vista button'); b.disabled = true;
  try {
    const t = await trabajo('vista', { prof: $('#vProf').value, especialidad: $('#vEsp').value, temas, nivel: +$('#vNivel').value }, $('#vEstado'));
    if (t) { $('#vEstado').textContent = 'Así le llegaría el correo:'; $('#vMarco').srcdoc = t.html; $('#vMarco').hidden = false; }
  } finally { b.disabled = false; }
});
$('#enviar').addEventListener('submit', async e => {
  e.preventDefault();
  const b = $('#enviar button'); b.disabled = true;
  try { const t = await trabajo('enviar', { email: $('#eCorreo').value }, $('#eEstado')); if (t) $('#eEstado').textContent = '¡Enviado! Revisa la bandeja de ' + $('#eCorreo').value.trim() + '.'; }
  finally { b.disabled = false; }
});
sesion.get() ? cargar() : pedirAcceso('');
</script></body></html>`;
