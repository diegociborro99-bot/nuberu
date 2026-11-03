// Página del «¿Te ha servido?» del correo (/voto?t=…&b=…&n=…&v=…). Abrirla no vota: los correos corporativos abren
// todos los enlaces para analizarlos, y eso no debe contar. El voto lo manda el JavaScript de la página, que lee los
// datos de la dirección (el token no se escribe en la página) y la limpia después.
export const paginaVoto = () => `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Nuberu · ¡Gracias!</title>
<style>
:root{--fondo:#EEF5FF;--tarjeta:#fff;--texto:#0A2A5E;--suave:#5E6E87;--acento:#1084FC}
@media (prefers-color-scheme:dark){:root{--fondo:#0e1824;--tarjeta:#16253a;--texto:#e6eef8;--suave:#9db0c6;--acento:#6fb0f2}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:16px;background:var(--fondo);color:var(--texto);font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:420px;width:100%;background:var(--tarjeta);border-radius:20px;padding:28px 24px;text-align:center;box-shadow:0 18px 50px rgba(10,42,94,.12)}
.icono{font-size:46px;line-height:1}h1{font-size:22px;margin:12px 0 6px}p{color:var(--suave);margin:0 0 18px}
a{display:inline-block;padding:11px 18px;border-radius:12px;background:var(--acento);color:#fff;font-weight:600;text-decoration:none}
</style></head><body><main>
<div class="icono" id="icono">⏳</div>
<h1 id="titulo">Un momento…</h1>
<p id="texto">Guardando tu opinión.</p>
<a id="volver" href="/">Ir a Nuberu</a>
</main><script>
(async () => {
  const q = new URLSearchParams(location.search), t = q.get('t'), b = q.get('b'), n = Number(q.get('n')), v = Number(q.get('v'));
  const $ = id => document.getElementById(id);
  const pinta = (icono, titulo, texto) => { $('icono').textContent = icono; $('titulo').textContent = titulo; $('texto').textContent = texto; };
  if (t) { $('volver').href = '/?t=' + encodeURIComponent(t); $('volver').textContent = 'Ver mi boletín'; }
  history.replaceState(null, '', '/voto');   // el token fuera de la barra de direcciones y del historial
  if (!t || !b || !Number.isInteger(n) || (v !== 1 && v !== -1)) return pinta('🤔', 'Enlace incompleto', 'Vota desde los botones del correo de Nuberu.');
  try {
    const r = await fetch('/api/boletines/' + encodeURIComponent(b) + '/voto', { method: 'POST', headers: { 'content-type': 'application/json', 'x-nuberu-token': t }, body: JSON.stringify({ n, v }) });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'No se ha podido guardar.');
    pinta(v === 1 ? '👍' : '👎', '¡Gracias!', v === 1 ? 'Me alegra que te haya servido. Lo tendré en cuenta para las próximas semanas.' : 'Tomo nota: intentaré afinar más las próximas semanas.');
  } catch (e) { pinta('😕', 'No he podido guardarlo', e.message); }
})();
</script></body></html>`;
