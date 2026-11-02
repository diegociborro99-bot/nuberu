// Revisión de maquetación compartida por las pruebas: en el paso visible no debe haber scroll, elementos
// fuera de pantalla o recortados, solapes con la nube, el bocadillo o el botón día/noche, ni botones pequeños.
/** Devuelve la lista de problemas de maquetación del paso visible. */
export function revisar(page, paso) {
  return page.evaluate(paso => {
    const out = [], W = innerWidth, H = innerHeight;
    const se = document.scrollingElement;
    if (se.scrollHeight > H + 1 || se.scrollWidth > W + 1) out.push(`${paso}: scroll de página ${se.scrollWidth}x${se.scrollHeight}`);
    const act = document.querySelector('.panel.active');
    if (!act) return [`${paso}: sin panel activo`];
    const alto = Math.max(0, ...[...act.children].filter(c => c.offsetParent === act).map(c => c.offsetTop + c.offsetHeight));
    if (alto > act.clientHeight + 2) out.push(`${paso}: el panel desborda (${alto} > ${act.clientHeight})`);
    const vis = el => { const cs = getComputedStyle(el); return !el.closest('[hidden]') && cs.visibility !== 'hidden' && cs.display !== 'none'; };
    const txt = el => `«${el.textContent.trim().replace(/\s+/g, ' ').slice(0, 28)}»`;
    act.querySelectorAll('*').forEach(el => {
      if (!vis(el) || el.closest('svg') || el.closest('.phone')) return;
      const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return;
      if (r.bottom > H - 1 || r.top < -1 || r.left < -1 || r.right > W + 1) out.push(`${paso}: fuera de pantalla <${el.tagName.toLowerCase()} class="${el.className}"> ${txt(el)}`);
    });
    act.querySelectorAll('.gridvp').forEach(vp => {
      const R = vp.getBoundingClientRect();
      vp.querySelectorAll('.chip:not([hidden])').forEach(c => { if (c.getBoundingClientRect().bottom > R.bottom + 1) out.push(`${paso}: chip recortado ${txt(c)}`); });
    });
    const pie = document.querySelector('#foot').getBoundingClientRect();
    act.querySelectorAll('.btn,.link,.actions,.hint,.consent').forEach(el => {
      if (!vis(el)) return; const r = el.getBoundingClientRect();
      if (r.height && r.bottom > pie.top + 2) out.push(`${paso}: ${txt(el)} pisa el pie`);
    });
    const corta = (a, b) => !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
    const bub = document.querySelector('#bubble'), br = bub.getBoundingClientRect();
    const bubOn = bub.classList.contains('on') && getComputedStyle(bub).visibility !== 'hidden';
    if (bubOn && (br.left < -1 || br.right > W + 1 || br.top < -1 || br.bottom > H + 1)) out.push(`${paso}: bocadillo fuera de pantalla`);
    const nube = document.querySelector('#cloud').getBoundingClientRect();
    const nubeVisible = getComputedStyle(document.querySelector('#mascot')).opacity !== '0';
    const modo = document.querySelector('#mode').getBoundingClientRect();
    act.querySelectorAll('h2,.field,.consent,.controls,.meter,.tabs,.levels,.prefs,.summary,.preview-box .phone,.reasons,.actions,.done-actions').forEach(el => {
      if (!vis(el)) return; const r = el.getBoundingClientRect(); if (!r.width) return;
      const quien = el.className || el.tagName;
      if (bubOn && corta(br, r)) out.push(`${paso}: el bocadillo solapa ${quien}`);
      if (nubeVisible && corta(nube, r)) out.push(`${paso}: la nube solapa ${quien}`);
      if (corta(modo, r)) out.push(`${paso}: el botón día/noche solapa ${quien}`);
    });
    if (bubOn && corta(br, modo)) out.push(`${paso}: el bocadillo solapa el botón día/noche`);
    act.querySelectorAll('button,.chip,input[type=email]').forEach(el => {
      if (!vis(el) || el.closest('.phone') || el.classList.contains('link')) return;
      const r = el.getBoundingClientRect();
      if (r.width && r.height < 30) out.push(`${paso}: objetivo táctil pequeño (${Math.round(r.height)} px) ${txt(el)}`);
    });
    return out;
  }, paso);
}
