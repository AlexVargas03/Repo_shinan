// revision.js · Vocabulario de la revision de propuestas por el consejo.
//
// La base guarda dos cosas distintas: designs.status (pending/approved/
// rejected, lo que decide si la obra esta en el catalogo) y review_state
// (observed/approved/rejected, la ultima decision registrada con su nota).
// "En observacion" no es un status nuevo: es una propuesta que sigue pendiente
// pero que ya tiene una nota del consejo esperando respuesta de la autora.
export const ESTADO = {
  pending: "Pendiente de revisión",
  observed: "En observación",
  approved: "Autorizada",
  rejected: "Rechazada",
};

export const VERBO = {
  approved: "Autorizar",
  observed: "Dejar en observación",
  rejected: "Rechazar",
};

export function estadoDe(d) {
  if (!d) return "pending";
  if ((d.status || "pending") === "pending")
    return d.review_state === "observed" ? "observed" : "pending";
  return d.status;
}

// Que exige cada decision antes de mandarla a la base. La nota es
// obligatoria solo para observar: sin nota la autora no sabria que corregir.
export function validarDecision(verdict, nota = "") {
  const n = (nota || "").trim();
  if (!(verdict in VERBO)) return "Decisión desconocida.";
  if (verdict === "observed" && !n)
    return "Para dejar la propuesta en observación, escribe qué debe corregir la autora.";
  if (n.length > 600) return "La nota no puede pasar de 600 caracteres.";
  return "";
}

// Como queda la propuesta en pantalla tras una decision, sin esperar a que la
// base devuelva la fila (my_work solo lista las pendientes, asi que la
// autorizada o rechazada desapareceria de la lista en la siguiente carga).
export function aplicarDecision(d, verdict, nota = "", ahora = new Date()) {
  const n = (nota || "").trim() || null;
  return {
    ...d,
    status: verdict === "observed" ? "pending" : verdict,
    review_state: verdict,
    review_note: n,
    reviewed_at: new Date(ahora).toISOString(),
  };
}

export const MENSAJE_DECISION = {
  approved: "Propuesta autorizada: la obra ya forma parte del catálogo de la comunidad.",
  observed: "Propuesta en observación: la autora verá tu nota en su taller.",
  rejected: "Propuesta rechazada. La autora verá el motivo en su taller.",
};

export const ERROR_DECISION = {
  note_required: "Escribe la nota para la autora antes de dejarla en observación.",
  note_too_long: "La nota no puede pasar de 600 caracteres.",
  unavailable:
    "Esta propuesta ya fue decidida o no pertenece a tu comunidad. Actualiza el panel.",
  unauthorized: "Inicia sesión con la cuenta del consejo para decidir.",
};

export function fechaLarga(iso) {
  if (!iso) return "sin fecha";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "sin fecha";
  return d.toLocaleDateString("es-PE", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
