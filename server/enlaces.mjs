// Enlaces de cada correo (botones, preferencias, baja, confirmación y la imagen de apertura), a partir de la dirección
// pública y el token de la suscripción. Los usan el servidor (altas y boletines a petición) y el envío de los lunes.
export const enlaces = (base, t, boletinId) => {
  const web = `${base}/?t=${t}`;
  return { base, web, masComplejo: `${web}&accion=mas-complejo`, masSencillo: `${web}&accion=mas-sencillo`, anadirTema: `${web}&accion=anadir-tema`,
    preferencias: `${web}&accion=preferencias`, baja: `${web}&accion=baja`, pregunta: `${web}&accion=pregunta&b=${boletinId}`, bajaUnClic: `${base}/api/baja-un-clic?t=${t}`,
    confirmar: `${web}&accion=confirmar`, apertura: `${base}/e/${t}/${boletinId}.gif`,
    // «¿Te ha servido?»: la página anota el voto con JavaScript (abrir el enlace no vota)
    voto: (n, v) => `${base}/voto?t=${t}&b=${boletinId}&n=${n}&v=${v}` };
};
