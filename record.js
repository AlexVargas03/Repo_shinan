// Ficha publica del colectivo: acta de asamblea y reglamento de uso, con la
// prueba de que estan anclados. Las preimagenes de abajo deben reproducir
// byte a byte las que graban register_acta() y set_framework() en
// acreditacion.sql; registro.pgtest.mjs compara las dos implementaciones.
//
// La preimagen no se toma del servidor para verificar: se reconstruye aqui a
// partir de lo que la pagina muestra, y se compara. Asi un servidor que
// cambiara un dato al vuelo no podria presentarlo como anclado.

export const actaPreimage = (a) =>
  [a.kind, a.number, a.held_on, a.file_hash, a.certified_by].join("|");

export const frameworkPreimage = (f) =>
  [
    (f.blocked || []).join(","),
    f.min_fee == null ? "" : String(f.min_fee),
    f.max_months == null ? "" : String(f.max_months),
    (f.forbidden || []).join(","),
    String(f.attribution === true),
    String(f.sublicense === true),
    f.valid_until || "",
  ].join("|");

// De la revocacion solo se publica el instante: el motivo entra en la
// preimagen como hash, y ese hash viene del servidor sin que el navegador
// pueda recalcularlo. Lo que si se comprueba es que la fecha mostrada sea la
// que quedo anclada.
export const revocationShown = (rev) =>
  !!rev?.at &&
  rev.anchor?.preimage?.split("|")[0] === String(Date.parse(rev.at));

export async function readRecord(collective, endpoint, headers, signal) {
  if (typeof collective !== "string" || !collective.trim()) return null;
  const response = await fetch(
    new URL("/rest/v1/rpc/collective_record", endpoint),
    {
      method: "POST",
      headers,
      body: JSON.stringify({ team: collective }),
      signal,
      cache: "no-store",
    },
  );
  if (!response.ok) throw Error("No disponible");
  const body = await response.text();
  const record = body ? JSON.parse(body) : null;
  return record && record.collective ? record : null;
}

export const ENTIDAD = {
  comunidad_nativa: "Comunidad nativa",
  comunidad_campesina: "Comunidad campesina",
  asociacion: "Asociación",
  cooperativa: "Cooperativa",
};

export const CERTIFICA = {
  juez_de_paz: "Juez de paz",
  notario: "Notario",
  fedatario: "Fedatario",
  federacion: "Federación",
};

export const ACTA = {
  acreditacion: "Acta de acreditación",
  marco: "Acta de consentimiento marco",
  especifica: "Acta de autorización específica",
  revocacion: "Acta de revocación",
};

// El estado 'demo' se dice tal cual: un colectivo sin expediente revisado no
// debe parecer acreditado por omision.
export const ESTADO = {
  accredited: ["Colectivo acreditado", "green"],
  review: ["Expediente de acreditación en revisión", ""],
  demo: ["Sin acreditación · registro de prueba", ""],
  suspended: ["Colectivo suspendido", "red"],
};

// Las fechas llegan como 2026-12-10. Interpretarlas al mediodia de Lima
// evita que el cambio de huso las muestre un dia antes.
export const fecha = (d) =>
  d
    ? new Date(d + "T12:00:00-05:00").toLocaleDateString("es-PE", {
        timeZone: "America/Lima",
        dateStyle: "long",
      })
    : "";
