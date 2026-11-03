// Página del «¿Te ha servido?» del correo (/voto?t=…&b=…&n=…&v=…). Ni abrirla ni ejecutar su JavaScript vota: los
// correos corporativos abren (y a veces ejecutan) todos los enlaces para analizarlos, y eso no debe contar. La página
// enseña el «Sí / No» con lo elegido en el correo ya marcado y el voto sale al tocarlo (como la baja). Lee los datos
// de la dirección (el token no se escribe en la página) y la limpia nada más cargar.
import { svgIcono } from './iconos.mjs';

// iconos propios (SVG en línea), no emojis; el JavaScript de la página elige cuál pintar
const ICONOS = JSON.stringify({ duda: svgIcono('pregunta'), si: svgIcono('pulgar-arriba'), no: svgIcono('pulgar-abajo'), error: svgIcono('aviso') }).replace(/</g, '\\u003c');

export const paginaVoto = () => `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Nuberu · ¿Te ha servido?</title>
<style>
:root{--fondo:#EEF5FF;--tarjeta:#fff;--texto:#0A2A5E;--suave:#5E6E87;--acento:#0B63C9;--borde:#C9DCF6}
@media (prefers-color-scheme:dark){:root{--fondo:#0e1824;--tarjeta:#16253a;--texto:#e6eef8;--suave:#9db0c6;--acento:#0B63C9;--borde:#2c4566}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:16px;background:var(--fondo);color:var(--texto);font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:420px;width:100%;background:var(--tarjeta);border-radius:20px;padding:28px 24px;text-align:center;box-shadow:0 18px 50px rgba(10,42,94,.12)}
.icono{display:inline-grid;place-items:center;width:64px;height:64px;border-radius:50%;background:var(--fondo);color:var(--texto)}.icono svg{width:34px;height:34px}
h1{font-size:22px;margin:12px 0 6px}p{color:var(--suave);margin:0 0 18px}
.botones{display:flex;gap:10px;justify-content:center;margin:0 0 16px}.botones[hidden]{display:none}
button{display:inline-flex;align-items:center;gap:8px;min-height:46px;padding:10px 20px;border-radius:12px;border:1.5px solid var(--borde);background:var(--tarjeta);color:var(--texto);font:600 16px system-ui,-apple-system,"Segoe UI",sans-serif;cursor:pointer}
button svg{width:20px;height:20px}button.elegido{background:var(--acento);border-color:var(--acento);color:#fff}button:disabled{opacity:.6;cursor:default}
a{display:inline-block;padding:11px 18px;border-radius:12px;background:var(--acento);color:#fff;font-weight:600;text-decoration:none}
</style></head><body><main>
<div class="icono" id="icono">${svgIcono('pregunta')}</div>
<h1 id="titulo">¿Te ha servido esta noticia?</h1>
<p id="texto">Confírmalo con un toque.</p>
<div class="botones" id="botones" hidden><button type="button" data-v="1">${svgIcono('pulgar-arriba')}Sí</button><button type="button" data-v="-1">${svgIcono('pulgar-abajo')}No</button></div>
<a id="volver" href="/">Ir a Nuberu</a>
</main><script>
(() => {
  const q = new URLSearchParams(location.search), t = q.get('t'), b = q.get('b'), n = Number(q.get('n')), v = Number(q.get('v'));
  const $ = id => document.getElementById(id), ICONOS = ${ICONOS};
  const pinta = (icono, titulo, texto) => { $('icono').innerHTML = ICONOS[icono]; $('titulo').textContent = titulo; $('texto').textContent = texto; };
  if (t) { $('volver').href = '/?t=' + encodeURIComponent(t); $('volver').textContent = 'Ver mi boletín'; }
  history.replaceState(null, '', '/voto');   // el token fuera de la barra de direcciones y del historial
  if (!t || !b || !Number.isInteger(n) || n < 0 || (v !== 1 && v !== -1)) return pinta('duda', 'Enlace incompleto', 'Vota desde los botones del correo de Nuberu.');
  pinta(v === 1 ? 'si' : 'no', '¿Te ha servido esta noticia?', 'Confírmalo con un toque: así sé que lo has votado tú.');
  const botones = [...document.querySelectorAll('#botones button')];
  botones.forEach(x => x.classList.toggle('elegido', Number(x.dataset.v) === v));
  $('botones').hidden = false;
  botones.forEach(x => x.addEventListener('click', async () => {
    const voto = Number(x.dataset.v);
    botones.forEach(y => { y.disabled = true; });
    try {
      const r = await fetch('/api/boletines/' + encodeURIComponent(b) + '/voto', { method: 'POST', headers: { 'content-type': 'application/json', 'x-nuberu-token': t }, body: JSON.stringify({ n, v: voto }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'No se ha podido guardar.');
      $('botones').hidden = true;
      pinta(voto === 1 ? 'si' : 'no', '¡Gracias!', voto === 1 ? 'Me alegra que te haya servido. Lo tendré en cuenta para las próximas semanas.' : 'Tomo nota: intentaré afinar más las próximas semanas.');
    } catch (e) {
      botones.forEach(y => { y.disabled = false; });
      pinta('error', 'No he podido guardarlo', e instanceof TypeError ? 'Sin conexión. Inténtalo de nuevo en un momento.' : e.message);
    }
  }));
})();
</script></body></html>`;
