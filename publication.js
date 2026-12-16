export function canSend(d) {
  return d.cultural === "green" && d.consent === true;
}
export function payload(d) {
  if (!canSend(d)) throw Error("Clasificación pendiente");
  const {
    id,
    title,
    collective,
    region,
    technique,
    story,
    photo,
    voice,
    voice_permission,
  } = d;
  return {
    id,
    title: title.trim(),
    collective: collective.trim(),
    region: region.trim(),
    technique,
    story: story || "",
    photo,
    voice: voice_permission ? voice || null : null,
    voice_permission: !!voice_permission,
    consent: true,
  };
}
export function uploadError(e) {
  if (e?.code === "42501" || e?.code === "PGRST301" || e?.status === 401)
    return "Comprueba tu sesión en Mi cuenta. Vuelve a iniciar sesión para autorizar el envío.";
  if (e?.code === "23514" || e?.code === "23502" || e?.code === "22P02")
    return "El servidor rechazó los datos. Edita el diseño y revisa la foto, el audio y los campos obligatorios.";
  if (e?.code === "23505")
    return "Ya existe un envío con ese identificador. Verifica la cuenta original.";
  if (e?.status === 413)
    return "El archivo es demasiado grande. Prueba una imagen o grabación más pequeña.";
  return "No se pudo confirmar el envío. El anuncio sigue guardado aquí. Vuelve a intentarlo.";
}
