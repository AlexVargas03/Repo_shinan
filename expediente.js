// Expediente de registro de un diseno. Seis secciones, tres niveles.
//
// Por que niveles y no todo obligatorio: una ficha vacia no prueba nada. Un
// formulario largo que una tejedora abandona a la mitad documenta menos que
// uno corto completado. Asi que lo minimo para existir es la seccion A mas
// una foto, y la profundidad se acumula despues, con o sin ayuda de un
// promotor. El nivel alcanzado se ve en el pasaporte: le da al colectivo una
// razon para profundizar y al comprador una senal, sin expulsar a nadie.
//
// Solo el nivel 3 se ancla. Anclar una ficha a medias seria publicar como
// inalterable algo que todavia va a cambiar.

// Vocabularios cerrados. Entran en la preimagen, asi que son slugs ascii en
// minuscula: el orden alfabetico de Postgres y el de JavaScript coinciden
// sobre este alfabeto, y no hay acento ni mayuscula que dependa del locale.
export const VOCAB = {
  origen: {
    tradicional: "Motivo tradicional del pueblo",
    variante: "Variante propia de un motivo tradicional",
    nueva: "Creación nueva de la autora",
  },
  rol: {
    tejedora: "Tejedora",
    bordadora: "Bordadora",
    pintora: "Pintora",
    disenadora: "Diseñadora",
    portadora: "Portadora del conocimiento",
    aprendiz: "Aprendiz",
  },
  elemento: {
    meandro: "Meandro o laberinto",
    rombo: "Rombo",
    zigzag: "Zigzag escalonado",
    espiral: "Espiral",
    cruz: "Cruz o aspa",
    banda: "Banda o franja",
    greca: "Greca",
    punto: "Punto o mota",
    simetria_bilateral: "Simetría bilateral",
    simetria_cuadrante: "Simetría por cuadrantes",
  },
  soporte: {
    algodon_nativo: "Algodón nativo",
    tocuyo: "Tocuyo",
    llanchama: "Llanchama (corteza)",
    lana: "Lana",
    chambira: "Fibra de chambira",
    chaquira: "Chaquira (semillas o mostacilla)",
    madera: "Madera",
    ceramica: "Cerámica",
  },
  tinte: {
    huito: "Huito",
    achiote: "Achiote",
    mishquipanga: "Mishquipanga",
    caoba: "Corteza de caoba",
    barro: "Barro",
    corteza: "Otra corteza",
    industrial: "Tinte industrial",
    sin_tinte: "Sin tinte",
  },
  foto: {
    completa: "Pieza completa",
    detalle: "Detalle del motivo",
    reverso: "Reverso",
    proceso: "Proceso de elaboración",
    autora: "La autora (con su permiso)",
  },
};

// Taxonomia de tecnicas ampliada. Las tres primeras son las que ya existian:
// el catalogo estaba modelado sobre el kene shipibo y dejaba fuera el telar
// de cintura ashaninka, la chaquira y la cesteria, que no son casos raros.
export const TECNICAS = [
  "Bordado",
  "Tejido",
  "Pintura",
  "Telar de cintura",
  "Chaquira",
  "Cestería",
  "Talla",
  "Cerámica",
];

// Lenguas con obra en la plataforma o previstas en el piloto. Es una lista
// abierta: 'otra' deja escribir la que falte en vez de forzar una casilla.
export const LENGUAS = [
  "Asháninka",
  "Shipibo-konibo",
  "Yine",
  "Awajún",
  "Wampis",
  "Kakataibo",
  "Shawi",
  "Quechua",
  "Otra",
];

// El caracter | separa los campos de la preimagen. Permitirlo dentro de un
// campo haria que dos fichas distintas pudieran producir la misma cadena, y
// una preimagen ambigua no sirve como prueba. Es un caracter que no aparece
// en prosa en castellano, asi que rechazarlo no le cuesta nada a nadie.
export const SIN_BARRA = /^[^|]*$/;

export const SECCIONES = [
  {
    id: "identificacion",
    letra: "A",
    titulo: "Identificación",
    actor: "La autora",
    ayuda: "Cómo se llama la obra y de dónde viene.",
    nivel: 1,
  },
  {
    id: "autoria",
    letra: "B",
    titulo: "Autoría y transmisión",
    actor: "La autora",
    ayuda: "Quién la hizo y de quién aprendió el diseño.",
    nivel: 2,
  },
  {
    id: "motivo",
    letra: "C",
    titulo: "El motivo",
    actor: "La autora",
    ayuda: "Qué representa y de qué elementos está compuesto.",
    nivel: 2,
  },
  {
    id: "tecnica",
    letra: "D",
    titulo: "Técnica y materiales",
    actor: "La autora",
    ayuda: "Con qué está hecho y cuánto tiempo tomó.",
    nivel: 3,
  },
  {
    id: "consentimiento",
    letra: "E",
    titulo: "Clasificación y consentimiento",
    actor: "El representante",
    ayuda: "Si admite uso comercial y qué usos quedan vetados.",
    nivel: 1,
  },
  {
    id: "documentacion",
    letra: "F",
    titulo: "Documentación visual",
    actor: "La autora",
    ayuda: "Fotos de la pieza y la voz de quien la hizo.",
    nivel: 3,
  },
];

export const NIVELES = [
  { n: 1, nombre: "Ficha básica", ancla: false },
  { n: 2, nombre: "Ficha documentada", ancla: false },
  { n: 3, nombre: "Expediente completo", ancla: true },
];

const lleno = (v) => typeof v === "string" && v.trim() !== "";
const algo = (a) => Array.isArray(a) && a.length > 0;

// Una sola tabla de requisitos: nivel, seccion a la que lleva el aviso, el
// texto que ve la persona y la prueba. Nivel y faltantes salen los dos de
// aqui, asi que no pueden discrepar.
export const REQUISITOS = [
  [1, "identificacion", "el nombre del diseño", (f, d) => lleno(d.title)],
  [1, "identificacion", "la localidad o región", (f, d) => lleno(d.region)],
  [1, "identificacion", "el artista o colectivo", (f, d) => lleno(d.collective)],
  [1, "consentimiento", "la clasificación de la comunidad", (f, d) => lleno(d.cultural) || lleno(d.sensitivity)],
  // En el borrador local la clasificacion es `cultural` (verde/amarillo/rojo)
  // y en el servidor es `sensitivity`. Vale cualquiera de las dos: es el
  // mismo hecho visto antes y despues de enviar.
  [1, "documentacion", "al menos una foto", (f, d, p) => p.length >= 1],

  [2, "identificacion", "el nombre en lengua originaria", (f) => lleno(f.native_name)],
  [2, "identificacion", "el pueblo", (f) => lleno(f.people)],
  [2, "identificacion", "la comunidad", (f) => lleno(f.community)],
  [2, "autoria", "si el motivo es tradicional, variante o nuevo", (f) => lleno(f.origin)],
  [2, "autoria", "al menos una autora o autor", (f) => algo(f.authors)],
  [2, "motivo", "el nombre del motivo", (f) => lleno(f.motif)],
  [2, "motivo", "qué representa el motivo", (f) => lleno(f.meaning)],

  [3, "motivo", "los elementos de la composición", (f) => algo(f.elements)],
  [3, "tecnica", "el soporte o material", (f) => algo(f.support)],
  [3, "tecnica", "los tintes empleados", (f) => algo(f.dyes)],
  [3, "documentacion", "tres fotos (pieza, detalle y una más)", (f, d, p) => p.length >= 3],
];

// Todo lo que falta, en orden de nivel. La pantalla usa `seccion` para poder
// llevar a la persona al campo exacto en vez de decir "expediente incompleto".
export function faltantes(f = {}, d = {}, fotos = []) {
  return REQUISITOS.filter(([, , , ok]) => !ok(f, d, fotos)).map(
    ([nivel, seccion, texto]) => ({ nivel, seccion, texto }),
  );
}

// El nivel es el mayor cuyos requisitos, y los de todos los anteriores, estan
// cubiertos. Si falta algo del nivel 1 el nivel es 0 aunque el 2 este lleno:
// un expediente no puede estar documentado sin estar identificado.
export function nivelDe(f = {}, d = {}, fotos = []) {
  const falta = faltantes(f, d, fotos);
  const corte = falta.length ? Math.min(...falta.map((x) => x.nivel)) : 4;
  const nivel = corte - 1;
  const meta = NIVELES.find((x) => x.n === nivel) || {
    n: 0,
    nombre: "Sin empezar",
    ancla: false,
  };
  return {
    nivel,
    nombre: meta.nombre,
    ancla: meta.ancla,
    falta,
    siguiente: falta.filter((x) => x.nivel === corte),
  };
}

// Preimagen de la ficha. Debe reproducir byte a byte public.ficha_preimage de
// ficha.sql; ficha.pgtest.mjs compara las dos implementaciones sobre datos
// reales. Reproduce concat_ws, que omite los nulos: por eso cada campo se
// normaliza antes a cadena vacia y nunca se deja pasar un null.
const txt = (v) => (v == null ? "" : String(v));
const lista = (a) => (Array.isArray(a) ? a.join(",") : "");

export const fichaPreimage = (r = {}) =>
  [
    txt(r.design_id),
    txt(r.native_name),
    txt(r.language),
    txt(r.people),
    txt(r.community),
    txt(r.district),
    txt(r.bdpi_code),
    txt(r.origin),
    txt(r.learned_from),
    // nombre y rol van siempre los dos, para que 'Rosa:' y 'Rosa' no puedan
    // ser la misma cadena. El rol tiene valor por defecto en el formulario.
    (Array.isArray(r.authors) ? r.authors : [])
      .map((a) => `${txt(a.name)}:${txt(a.role)}`)
      .join(";"),
    txt(r.motif),
    txt(r.meaning),
    lista(r.elements),
    lista(r.support),
    lista(r.dyes),
    txt(r.hours),
    txt(r.tools),
    lista(r.design_forbidden),
    txt(r.ceremonial_note),
    // Las fotos entran por su huella, no por sus bytes: la preimagen debe
    // caber en una linea y poder recalcularse sin descargar las imagenes.
    (Array.isArray(r.photos) ? [...r.photos] : [])
      .sort((a, b) => (a.slot < b.slot ? -1 : a.slot > b.slot ? 1 : 0))
      .map((p) => `${txt(p.slot)}:${txt(p.sha)}`)
      .join(";"),
  ].join("|");
