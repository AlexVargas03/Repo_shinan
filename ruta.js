// La ruta que recorre un diseño, de borrador local a licenciable.
//
// El recorrido existia repartido en cuatro pantallas y en ninguna se veia
// como recorrido: la autora no sabia a quien le tocaba actuar, ni cuanto
// llevaba esperando, ni en que momento aparece la prueba en cadena. Esto
// separa esa logica del dibujo para poder probarla sin navegador.
//
// Dos pasos no dependen del diseno sino del colectivo: el marco anclado y la
// licenciabilidad. Se muestran igual, porque una obra publicada cuyo colectivo
// no tiene reglamento anclado no es licenciable y la autora tiene derecho a
// saber por que.

export const PASOS = [
  {
    clave: "borrador",
    titulo: "Borrador",
    actor: "Tú, en este equipo",
    detalle:
      "La obra existe solo en este dispositivo. Nadie más la ve y puedes borrarla sin dejar rastro.",
  },
  {
    clave: "clasificado",
    titulo: "Clasificación cultural",
    actor: "La comunidad",
    detalle:
      "La comunidad decide si el motivo admite uso comercial. Solo lo clasificado como verde continúa; lo rojo no se envía nunca.",
  },
  {
    clave: "revision",
    titulo: "Revisión del colectivo",
    actor: "El representante",
    detalle:
      "Una persona distinta de la autora confirma la procedencia antes de que la obra sea pública.",
  },
  {
    clave: "publicado",
    titulo: "Publicado en el catálogo",
    actor: "SHINAN",
    detalle:
      "La obra es visible y tiene pasaporte con QR. Publicar no autoriza ningún uso comercial.",
  },
  {
    clave: "marco",
    titulo: "Marco del colectivo anclado",
    actor: "La asamblea",
    ancla: true,
    detalle:
      "El acta y el reglamento se publican como una raíz en cadena. Desde aquí existe prueba verificable de qué se acordó y cuándo.",
  },
  {
    clave: "licenciable",
    titulo: "Licenciable por marcas",
    actor: "Las empresas",
    ancla: true,
    detalle:
      "Una marca puede proponer un uso. Cada licencia exige dos firmas de personas distintas y queda anclada.",
  },
];

// 'actual' es donde esta el expediente ahora; nunca significa 'hecho'.
// 'rechazado' reemplaza a 'revision' y bloquea lo que sigue, porque un
// rechazo no es una pausa: la obra no continua salvo que se registre de nuevo.
export function rutaDe(d = {}) {
  const { status, cultural, consent, framework } = d;
  const enviado =
    status === "pending" || status === "approved" || status === "rejected";
  const rechazado = status === "rejected";
  const verde = cultural === "green";

  let indice;
  if (status === "approved") {
    const anclado = !!(framework && framework.anchor);
    indice = anclado && framework.current ? 5 : 4;
  } else if (enviado) indice = 2;
  else if (verde && consent) indice = 2;
  else if (verde) indice = 1;
  else indice = 0;

  // Con el colectivo sin consultar no se puede afirmar ni negar el marco: se
  // marca incierto en vez de dar por pendiente algo que quiza ya esta anclado.
  const incierto = status === "approved" && framework === undefined;

  const pasos = PASOS.map((p, i) => ({
    ...p,
    estado: rechazado
      ? i < 2
        ? "hecho"
        : i === 2
          ? "rechazado"
          : "bloqueado"
      : i < indice
        ? "hecho"
        : i === indice
          ? "actual"
          : "pendiente",
    incierto: incierto && i >= 4,
  }));

  return { indice, rechazado, enviado, pasos };
}

// Que falta para avanzar, en una linea. Es lo primero que la autora busca.
export function siguientePaso(r, d = {}) {
  if (r.rechazado) return "El colectivo no aprobó la publicación.";
  switch (r.pasos[r.indice].clave) {
    case "borrador":
      return "Falta la clasificación de la comunidad.";
    case "clasificado":
      return "Falta confirmar que tienes permiso para enviarla.";
    case "revision":
      return r.enviado
        ? "Esperando al representante del colectivo."
        : "Lista para enviar a revisión.";
    case "marco":
      return d.framework === undefined
        ? "Falta consultar el marco del colectivo."
        : "El colectivo aún no tiene reglamento anclado.";
    case "licenciable":
      return "Las marcas ya pueden proponer un uso.";
    default:
      return "";
  }
}

// Dias transcurridos, para que 'en revision' no sea un limbo sin tiempo.
export const diasDesde = (t) => {
  if (!t) return null;
  const ms = Date.now() - new Date(t).getTime();
  return ms < 0 ? null : Math.floor(ms / 86400000);
};

export const esperaTexto = (dias) =>
  dias == null
    ? ""
    : dias === 0
      ? "hoy"
      : dias === 1
        ? "desde ayer"
        : "hace " + dias + " días";
