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

// El grupo de la comision va al final y solo aparece si el reglamento la fijo.
// Reproduce concat_ws de Postgres, que omite los nulos: un reglamento sin
// comision tiene que dar exactamente la misma cadena que antes de existir
// estos campos, o se caerian los sellos ya publicados. El grupo es todo o nada
// para que '1500|900' no pueda significar dos cosas distintas.
export const frameworkPreimage = (f) => {
  const base = [
    (f.blocked || []).join(","),
    f.min_fee == null ? "" : String(f.min_fee),
    f.max_months == null ? "" : String(f.max_months),
    (f.forbidden || []).join(","),
    String(f.attribution === true),
    String(f.sublicense === true),
    f.valid_until || "",
  ];
  if (f.fee_bps == null) return base.join("|");
  return base
    .concat([
      String(f.fee_bps),
      f.fee_min == null ? "" : String(f.fee_min),
      f.fee_cap == null ? "" : String(f.fee_cap),
    ])
    .join("|");
};

// Reparto que ve el comprador. La comunidad recibe integro lo acordado y la
// comision se suma encima: por eso 'community' es el importe tal cual y no una
// fraccion de el. Espeja public.platform_fee, que es la fuente de verdad.
export const split = (fee, f) => {
  const amount = Number(fee);
  if (!(amount > 0)) return null;
  const set = f && f.fee_bps != null;
  const bps = set ? f.fee_bps : 1500,
    floor = set ? f.fee_min : 150,
    cap = set ? f.fee_cap : 900;
  const gross = Math.round(amount * bps) / 10000,
    commission =
      Math.round(Math.max(floor ?? 0, Math.min(cap ?? gross, gross)) * 100) /
      100;
  return {
    bps,
    community: amount,
    commission,
    buyerTotal: amount + commission,
    floored: floor != null && gross < floor,
    capped: cap != null && gross > cap,
    fromReglamento: !!set,
  };
};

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

// Lee una obra entera para la ficha publica. Junta tres fuentes porque
// ninguna sola tiene todo: design_record_public trae el expediente, las fotos,
// las firmas y el ancla; la tabla designs trae titulo, colectivo y relato; y
// collective_record trae el reglamento del colectivo, que es lo que fija las
// condiciones de uso.
//
// Las tres van en paralelo a proposito. En secuencia serian tres viajes de ida
// y vuelta encadenados, y esta pagina se abre desde un telefono con mala
// senal. Si falla el reglamento la ficha igual se muestra: es lo accesorio.
// Si falla el expediente, no hay ficha.
//
// IMPORTANTE, y es el unico reacomodo que hace esta funcion: 'firmas' llega
// al primer nivel desde el servidor y la vista las lee dentro de 'anchor',
// porque resumenPrueba(sello) llama a firmas(sello). El servidor las deja
// fuera a proposito -- no forman parte de la preimagen anclada -- y es aqui,
// al montar la pagina, donde se meten donde la vista mira. Por eso
// 'firmas_ancladas' se queda arriba: la vista lo usa para decir que el sello
// no las cubre.
export async function readObra(design, endpoint, headers, signal) {
  if (typeof design !== "string" || !design.trim()) return null;
  const rpc = (nombre, body) =>
    fetch(new URL("/rest/v1/rpc/" + nombre, endpoint), {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal,
      cache: "no-store",
    });

  const [fichaR, obraR] = await Promise.all([
    rpc("design_record_public", { d: design }),
    fetch(
      new URL(
        "/rest/v1/designs?select=id,title,collective,region,technique,story,sensitivity" +
          "&id=eq." + encodeURIComponent(design),
        endpoint,
      ),
      { headers, signal, cache: "no-store" },
    ),
  ]);
  if (!fichaR.ok || !obraR.ok) throw Error("No disponible");

  const cuerpo = await fichaR.text();
  const ficha = cuerpo ? JSON.parse(cuerpo) : null;
  const fila = (await obraR.json())[0];
  // design_record_public ya filtra por status='approved'. Sin fila de designs
  // tampoco hay nada que enseñar: la obra no esta publicada.
  if (!ficha || !fila) return null;

  let marco = null;
  try {
    marco = await readRecord(fila.collective, endpoint, headers, signal);
  } catch {
    // El reglamento es accesorio para esta pagina. Que no cargue no justifica
    // negarle la ficha a quien la pidio.
  }

  const autores = Array.isArray(ficha.record?.authors) ? ficha.record.authors : [];
  return {
    design,
    title: fila.title,
    collective: fila.collective,
    region: fila.region,
    technique: fila.technique,
    sensitivity: fila.sensitivity,
    story: fila.story,
    // No hay columna story_by: la autoria del relato se toma de la primera
    // persona del expediente, que es quien lo documento.
    story_by: autores[0]?.name || null,
    // Tampoco hay story_permission. Se trata como publicable, que es lo que
    // significa hoy que el relato este en una obra ya aprobada.
    story_permission: true,
    level: ficha.level,
    record: ficha.record,
    photos: ficha.photos || [],
    conditions: marco?.framework || null,
    firmas_ancladas: ficha.firmas_ancladas,
    anchor: ficha.anchor
      ? { ...ficha.anchor, firmas: ficha.firmas || [] }
      : null,
  };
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
