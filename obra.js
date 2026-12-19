// Ficha publica de un diseno. Lo que ve una marca antes de pedir una licencia.
//
// La pagina tiene dos trabajos a la vez y por eso la logica esta aqui y no en
// la vista: convencer (la obra, su historia, quien la hizo) y probar (que la
// autorizacion existe y esta publicada). Lo segundo es lo que distingue esto
// de un banco de imagenes, asi que el bloque de prueba no es un pie de pagina
// pequeno: es una columna propia con su propio estado.
//
// Las formas de `obra` y `sello` no se inventan aqui. Son, campo por campo, lo
// que ya devuelven tres funciones que existen en la base:
//   design_record_public(uuid) -> design, level, record, photos, anchor
//   readDesign()               -> title, collective, region, technique, story
//   collective_record().framework -> las condiciones del reglamento
// Se mantienen las claves en ingles del servidor a proposito: asi la pagina
// puede pasar la respuesta casi tal cual, sin una capa de traduccion que seria
// un sitio mas donde un campo se pierde. El castellano va en lo que se ve.

import { VOCAB } from "./expediente.js";
import { fichaPreimage } from "./expediente.js";
import { checkAnchor } from "./verify.js";
import { fecha } from "./record.js";

// --- Redes ----------------------------------------------------------------
// Una tabla y no un if: una red desconocida tiene que devolver null, no un
// enlace roto a un explorador que no existe. Y `prueba` no es decorativo, es
// lo que obliga a la vista a decir que el anclaje no garantiza permanencia.
export const REDES = {
  8453: {
    nombre: "Base",
    prueba: false,
    explorador: "https://basescan.org/tx/",
  },
  84532: {
    nombre: "Base Sepolia",
    prueba: true,
    explorador: "https://sepolia.basescan.org/tx/",
  },
};

export const redDe = (chain) => REDES[chain] || null;

// Se valida el hash ademas de la red: media transaccion en la URL lleva a una
// pagina de error del explorador, y eso se lee como "la prueba no existe".
export function enlaceExplorador(chain, tx) {
  const red = REDES[chain];
  if (!red || typeof tx !== "string" || !/^0x[a-f\d]{64}$/i.test(tx))
    return null;
  return red.explorador + tx;
}

// --- Vocabularios de esta pagina -------------------------------------------
export const SENSIBILIDAD = {
  publico: "Uso comercial permitido con autorización",
  restringido: "Uso restringido · condiciones especiales de la asamblea",
  no_licenciable: "No licenciable · registrado, no está en venta",
};

export const ORIGEN = VOCAB.origen;
export const ROL = VOCAB.rol;
export const RANURA = VOCAB.foto;
// El orden de las ranuras es el del expediente, no el que devuelva el
// servidor: la pieza completa primero porque es la que identifica la obra.
export const RANURAS = ["completa", "detalle", "reverso", "proceso", "autora"];

export const ELEMENTO = VOCAB.elemento;
export const SOPORTE = VOCAB.soporte;
export const TINTE = VOCAB.tinte;

// Lo que el anclaje prueba y lo que no. Va junto al sello, no en una nota
// legal al final: un comprador que lee "ANCLADO EN CADENA" y nada mas se
// lleva una idea falsa de lo que compro.
export const LIMITE =
  "Esto prueba que el expediente existía en esa fecha y que no ha sido " +
  "alterado desde entonces. No prueba quién creó el diseño, no prueba que " +
  "hubo un pago y no impide que alguien copie la imagen.";

export const AVISO_RED_DE_PRUEBAS =
  "Esta es una red de pruebas. Un anclaje en red de pruebas no garantiza " +
  "permanencia: Ropsten, Rinkeby y Goerli se apagaron y lo anclado en ellas " +
  "dejó de poder comprobarse. Para un uso real esto tiene que moverse a Base.";

// --- Estados del sello ------------------------------------------------------
// Cuatro y solo cuatro. 'pendiente' tiene dos motivos distintos porque no es
// lo mismo "el lote del dia aun no se ha publicado" que "todavia no lo has
// comprobado tu", y a la persona le cambia que hacer con cada uno.
export const ESTADOS = ["verificado", "pendiente", "sin_anclar", "invalido"];

const TEXTO = {
  verificado: {
    etiqueta: "ANCLADO EN CADENA · COMPROBADO EN ESTE NAVEGADOR",
    texto:
      "Los datos que estás viendo producen exactamente la huella que se " +
      "publicó, y esa huella sube hasta la raíz anclada. La comprobación se " +
      "hizo aquí, en tu navegador, sin preguntarle al servidor.",
    tono: "green",
  },
  pendiente: {
    etiqueta: "HUELLA REGISTRADA · PENDIENTE DE ANCLAJE",
    texto:
      "El expediente ya tiene su huella, pero el lote del día todavía no se " +
      "ha publicado en la cadena. Hasta que se publique, esto no es prueba.",
    tono: "",
  },
  sin_comprobar: {
    etiqueta: "ANCLAJE SIN COMPROBAR",
    texto:
      "Hay un anclaje publicado. Pulsa «Verificar en mi navegador» para " +
      "recalcular la prueba aquí mismo y no tener que creernos.",
    tono: "",
  },
  sin_anclar: {
    etiqueta: "SIN ANCLAR",
    texto:
      "Este expediente todavía no está completo, así que no se ha anclado. " +
      "Solo el expediente completo se publica: anclar una ficha a medias " +
      "sería presentar como inalterable algo que aún va a cambiar.",
    tono: "",
  },
  invalido: {
    etiqueta: "LOS DATOS NO COINCIDEN CON LO ANCLADO",
    texto:
      "Algún dato de esta ficha cambió después de anclarla, o el anclaje " +
      "está incompleto. No tomes esta ficha como prueba: compruébalo con la " +
      "comunidad antes de usar el diseño.",
    tono: "red",
  },
};

const instante = (t) =>
  t
    ? new Date(t).toLocaleString("es-PE", {
        timeZone: "America/Lima",
        dateStyle: "long",
        timeStyle: "short",
      })
    : "";

const hexOk = (s, n) =>
  typeof s === "string" && new RegExp("^[a-f\\d]{" + n + "}$", "i").test(s);

// Convierte un sello crudo —el objeto `anchor` tal como lo devuelve
// leaf_anchor() en registro.sql— en lo que se ensena. `comprobado` es el
// resultado de checkAnchor: null mientras no se haya ejecutado.
//
// El estado sale primero de la forma de los datos y solo despues del
// resultado de la comprobacion. Asi un sello sin raiz nunca puede aparecer
// como verificado porque una comprobacion vieja dijera que si.
export function resumenPrueba(sello, comprobado = null) {
  const red = sello ? redDe(sello.chain) : null;
  const base = {
    hoja: hexOk(sello?.leaf, 64) ? sello.leaf : null,
    raiz: hexOk(sello?.root, 64) ? sello.root : null,
    tx: sello?.tx || null,
    red,
    enlace: sello ? enlaceExplorador(sello.chain, sello.tx) : null,
    pasos: Array.isArray(sello?.proof) ? sello.proof : [],
    ancladoEn: instante(sello?.at),
    firmas: firmas(sello),
    limite: LIMITE,
    aviso: red?.prueba ? AVISO_RED_DE_PRUEBAS : null,
  };

  if (!sello || !base.hoja)
    return { ...base, estado: "sin_anclar", motivo: "sin_hoja", comprobable: false, ...TEXTO.sin_anclar };

  if (!base.raiz || !base.tx || !Array.isArray(sello.proof))
    return { ...base, estado: "pendiente", motivo: "sin_lote", comprobable: false, ...TEXTO.pendiente };

  if (comprobado === "ok")
    return { ...base, estado: "verificado", motivo: "comprobado", comprobable: true, ...TEXTO.verificado };

  if (comprobado === "no-cuadra" || comprobado === "incompleto")
    return { ...base, estado: "invalido", motivo: comprobado, comprobable: true, ...TEXTO.invalido };

  return { ...base, estado: "pendiente", motivo: "sin_comprobar", comprobable: true, ...TEXTO.sin_comprobar };
}

// Las dos firmas del expediente: quien lo documento y quien lo publico en
// nombre del colectivo. No vienen de design_record_public —ver el informe—,
// las arma quien monta la pagina. Si faltan, el bloque dice que faltan en vez
// de inventar una.
export function firmas(sello) {
  const lista = Array.isArray(sello?.firmas) ? sello.firmas : [];
  return ["autoria", "representante"].map((rol) => {
    const f = lista.find((x) => x?.rol === rol);
    return {
      rol,
      titulo: rol === "autoria" ? "Autoría" : "Representante del colectivo",
      nombre: f?.nombre || null,
      cargo: f?.cargo || null,
      fecha: f?.fecha ? fecha(f.fecha) : null,
      firmado: !!f?.nombre,
    };
  });
}

// --- Que se muestra y en que orden -----------------------------------------
// La vista no decide: si tuviera los condicionales repartidos, el caso
// 'restringido' —que mueve las condiciones arriba— se olvidaria en el movil.
export const relatoVisible = (obra = {}) =>
  typeof obra.story === "string" &&
  obra.story.trim() !== "" &&
  obra.story_permission !== false;

export function secciones(obra = {}) {
  const r = obra.record || {};
  const fotos = Array.isArray(obra.photos) ? obra.photos : [];
  const autores = Array.isArray(r.authors) ? r.authors : [];
  const restringido = obra.sensitivity === "restringido";
  const bloques = [];
  const add = (id, titulo, mostrar, destacada = false) => {
    if (mostrar) bloques.push({ id, titulo, destacada });
  };

  add("cabecera", "Identificación", true);
  // Si la asamblea puso condiciones especiales, van antes que las fotos. Una
  // restriccion que aparece despues de que la marca ya se enamoro del diseno
  // llega tarde.
  add("condiciones", "Condiciones de uso", restringido, true);
  add("imagenes", "Imágenes", fotos.length > 0);
  add("relato", "El relato", relatoVisible(obra));
  add("autoria", "Quién lo hizo", autores.length > 0);
  add("motivo", "El motivo", !!(r.motif || r.meaning));
  add(
    "tecnica",
    "Técnica y materiales",
    !!(r.support?.length || r.dyes?.length || r.hours || r.tools),
  );
  add("condiciones", "Condiciones de uso", !restringido);
  add("prueba", "La prueba", true);
  add("accion", "Solicitar licencia", puedeSolicitar(obra));
  return bloques;
}

// Lista blanca y no lista negra: una sensibilidad que no reconocemos no
// habilita el boton. framework_guard() ya rechaza 'no_licenciable' en la
// base con design_not_licensable; esto evita ademas ofrecer un boton que
// terminaria en un error del servidor.
export const puedeSolicitar = (obra = {}) =>
  obra.sensitivity === "publico" || obra.sensitivity === "restringido";

// --- Imagenes ---------------------------------------------------------------
// Por ranura y con su etiqueta: el reverso o el detalle de la puntada dicen
// cosas que la foto completa no dice, y una marca que va a reproducir el
// diseno las necesita.
export function fotos(obra = {}) {
  const lista = Array.isArray(obra.photos) ? obra.photos : [];
  return lista
    .filter((p) => p && RANURAS.includes(p.slot) && p.image)
    .sort((a, b) => RANURAS.indexOf(a.slot) - RANURAS.indexOf(b.slot))
    .map((p) => ({
      ...p,
      etiqueta: RANURA[p.slot] || p.slot,
      alt: (RANURA[p.slot] || "Imagen") + " · " + (obra.title || "diseño"),
    }));
}

// La marca de agua lleva el identificador para que una captura que circule
// sea rastreable hasta esta ficha. Frena poco; ver el informe.
export const marcaDeAgua = (obra = {}) =>
  "SHINAN · " + String(obra.design || "").slice(0, 8);

// --- Comprobacion en el navegador -------------------------------------------
// La preimagen no se toma del servidor: se reconstruye con lo que la pagina
// esta mostrando y se compara con la anclada, igual que hace record.js con el
// acta. Si el servidor cambiara un dato al vuelo, la preimagen reconstruida
// seria otra y el sello pasaria a 'invalido' en vez de seguir diciendo
// "anclado".
export const fichaRecord = (obra = {}) => ({
  ...(obra.record || {}),
  design_id: obra.design,
  photos: Array.isArray(obra.photos) ? obra.photos : [],
});

export const preimagenMostrada = (obra) => fichaPreimage(fichaRecord(obra));

// Devuelve 'ok' | 'no-cuadra' | 'incompleto'. Nunca lanza: un sello
// malformado no debe dejar la pagina en blanco.
export async function comprobar(obra = {}) {
  const sello = obra.anchor;
  if (!sello) return "incompleto";
  let pre;
  try {
    pre = preimagenMostrada(obra);
  } catch {
    return "incompleto";
  }
  // Primero lo mostrado contra lo anclado, y solo despues el camino hasta la
  // raiz: si no coinciden, el arbol da igual.
  if (typeof sello.preimage === "string" && sello.preimage !== pre)
    return "no-cuadra";
  return checkAnchor(sello, "ficha", obra.design, pre);
}

// --- Datos de ejemplo --------------------------------------------------------
// Este modulo no habla con Supabase. Las tres variantes de abajo son lo que
// usa la vista mientras no exista el cableado, y lo que usan las pruebas.
//
// El sello del primer ejemplo es real en el sentido que importa: la raiz y la
// prueba de Merkle se calcularon con anchor.js sobre la preimagen que produce
// fichaPreimage() con estos mismos datos, asi que el boton de verificar da
// verde de verdad. Lo unico inventado es el hash de la transaccion, que se
// deja visiblemente falso (deadbeef) para no hacer pasar por real un anclaje
// que nadie pago.
const SHA = {
  completa: "1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f809",
  detalle: "2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091a",
  reverso: "3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091a2b",
  proceso: "4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c",
};

const TX_DE_EJEMPLO = "0x" + "deadbeef".repeat(8);

export const EJEMPLO = {
  design: "8c9f2f4e-2a1b-4c3d-9e5f-6a7b8c9d0e1f",
  title: "Camino de la anaconda",
  collective: "Taller de tejedoras de Paoyhan",
  region: "Ucayali",
  technique: "Bordado",
  sensitivity: "publico",
  level: 3,
  demo: true,
  story:
    "Este diseño lo aprendí mirando a mi abuela bordar al borde del río.\n" +
    "Ella decía que el camino de la anaconda no se inventa: se recuerda.\n" +
    "Lo bordé entero en las tardes de la creciente, cuando no se puede pescar.",
  story_by: "Rosa Sánchez Mori",
  story_permission: true,
  record: {
    native_name: "Ronin kené",
    language: "Shipibo-konibo",
    people: "Shipibo-konibo",
    community: "Paoyhan",
    district: "Iparía",
    bdpi_code: "SHP-0042",
    origin: "tradicional",
    learned_from: "Elena Rengifo Vásquez, abuela de la autora",
    authors: [
      { name: "Rosa Sánchez Mori", role: "tejedora" },
      { name: "Elena Rengifo Vásquez", role: "portadora" },
    ],
    motif: "Ronin kené",
    meaning:
      "El recorrido de la anaconda por el río y la forma en que el agua " +
      "vuelve sobre sí misma. Se borda de afuera hacia adentro.",
    elements: ["meandro", "rombo", "simetria_bilateral"],
    support: ["algodon_nativo", "tocuyo"],
    dyes: ["huito", "mishquipanga"],
    hours: 38,
    tools: "Aguja de acero y bastidor de pona",
    design_forbidden: ["calzado", "bebidas alcohólicas"],
    ceremonial_note: "",
  },
  photos: [
    { slot: "completa", image: "/shipibo-1.webp", sha: SHA.completa },
    { slot: "detalle", image: "/ronin-kene.png", sha: SHA.detalle },
    { slot: "reverso", image: "/shipibo-2.webp", sha: SHA.reverso },
  ],
  conditions: {
    min_fee: 450,
    max_months: 24,
    attribution: true,
    sublicense: false,
    forbidden: ["tabaco", "apuestas"],
    blocked: ["armas"],
    valid_until: "2027-06-30",
    current: true,
    fee_bps: 1500,
    fee_min: 150,
    fee_cap: 900,
  },
  anchor: {
    kind: "ficha",
    subject: "8c9f2f4e-2a1b-4c3d-9e5f-6a7b8c9d0e1f",
    leaf: "176e0a300dd0fc708f2733116dbd41afe8306fa6804d6ff97659208d31b4c72a",
    proof: [
      { hash: "1ee4b4f29326b4e5d19b0484cb0b8931451745eaa139b3321cd7f9ce00b81231", right: true },
      { hash: "9f15a42b330ba4ba75cedfaf60a6e53a21d386c9f9916e4279fe9f043d80be4a", right: true },
    ],
    root: "08b34873042efe8c18fc7762a1ae885737fa616ee931bf12d710a811589c7004",
    tx: TX_DE_EJEMPLO,
    chain: 84532,
    at: "2026-12-18T20:40:00-05:00",
    preimage:
      "8c9f2f4e-2a1b-4c3d-9e5f-6a7b8c9d0e1f|Ronin kené|Shipibo-konibo|Shipibo-konibo|Paoyhan|Iparía|SHP-0042|tradicional|Elena Rengifo Vásquez, abuela de la autora|Rosa Sánchez Mori:tejedora;Elena Rengifo Vásquez:portadora|Ronin kené|El recorrido de la anaconda por el río y la forma en que el agua vuelve sobre sí misma. Se borda de afuera hacia adentro.|meandro,rombo,simetria_bilateral|algodon_nativo,tocuyo|huito,mishquipanga|38|Aguja de acero y bastidor de pona|calzado,bebidas alcohólicas||completa:1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f809;detalle:2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091a;reverso:3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091a2b",
    firmas: [
      {
        rol: "autoria",
        nombre: "Rosa Sánchez Mori",
        cargo: "Tejedora",
        fecha: "2026-12-16",
      },
      {
        rol: "representante",
        nombre: "Luis Ramírez Soria",
        cargo: "Presidente de la junta directiva",
        fecha: "2026-12-18",
      },
    ],
  },
};

// Variante 2: expediente en nivel 2, sin anclar todavia, y ademas
// 'restringido', que es el caso que mueve las condiciones arriba del todo.
export const EJEMPLO_SIN_ANCLAR = {
  design: "b71e4a90-5c62-4f18-8d3a-2e9f1c7b4a66",
  title: "Rombos de la creciente",
  collective: "Asociación de artesanas de Santa Rosa",
  region: "Loreto",
  technique: "Telar de cintura",
  sensitivity: "restringido",
  level: 2,
  demo: true,
  story:
    "La creciente marca el año. Cuando el agua sube, el telar se guarda.",
  story_by: "Marina Ahuanari",
  story_permission: true,
  record: {
    native_name: "Kitharentsi",
    language: "Asháninka",
    people: "Asháninka",
    community: "Santa Rosa de Pangoa",
    district: "Río Tambo",
    bdpi_code: "ASH-0117",
    origin: "variante",
    learned_from: "su madre, Teresa Ahuanari",
    authors: [{ name: "Marina Ahuanari", role: "tejedora" }],
    motif: "Kitharentsi",
    meaning: "Los rombos cuentan las crecientes que ha visto quien teje.",
    elements: ["rombo"],
    support: ["algodon_nativo"],
    dyes: [],
    hours: null,
    tools: "",
    design_forbidden: [],
    ceremonial_note:
      "La asamblea pidió que este motivo no se use en prendas de fiesta " +
      "ajenas a la comunidad.",
  },
  photos: [{ slot: "completa", image: "/t3.webp", sha: SHA.proceso }],
  conditions: {
    min_fee: 600,
    max_months: 12,
    attribution: true,
    sublicense: false,
    forbidden: ["ropa de fiesta"],
    blocked: [],
    valid_until: "2027-03-31",
    current: true,
  },
  anchor: null,
};

// Variante 3: registrado y no en venta. El boton no existe; en su lugar la
// pagina explica por que. Su expediente si esta anclado: que no se licencie
// no significa que no se documente.
export const EJEMPLO_NO_LICENCIABLE = {
  design: "c4d2f017-8ab3-4e55-9f21-7d6c5b4a3e20",
  title: "Diseño de la curación",
  collective: "Taller de tejedoras de Paoyhan",
  region: "Ucayali",
  technique: "Pintura",
  sensitivity: "no_licenciable",
  level: 3,
  demo: true,
  story: "",
  story_by: "",
  story_permission: false,
  record: {
    native_name: "Nishi kené",
    language: "Shipibo-konibo",
    people: "Shipibo-konibo",
    community: "Paoyhan",
    district: "Iparía",
    bdpi_code: "SHP-0043",
    origin: "tradicional",
    learned_from: "Transmisión familiar",
    authors: [{ name: "Elena Rengifo Vásquez", role: "portadora" }],
    motif: "Nishi kené",
    meaning:
      "Acompaña a la curación. La asamblea decidió registrarlo para dejar " +
      "constancia de que es del pueblo, y no autorizar ningún uso comercial.",
    elements: ["meandro", "simetria_cuadrante"],
    support: ["llanchama"],
    dyes: ["huito"],
    hours: 12,
    tools: "Pincel de chambira",
    design_forbidden: ["cualquier uso comercial"],
    ceremonial_note:
      "Motivo de uso ceremonial. Se publica para dejar constancia, no para " +
      "licenciarlo.",
  },
  photos: [{ slot: "completa", image: "/vero-yoxin.png", sha: SHA.reverso }],
  conditions: null,
  anchor: {
    kind: "ficha",
    subject: "c4d2f017-8ab3-4e55-9f21-7d6c5b4a3e20",
    leaf: "724e936dc6c46fffece68ddc36c26799620fe7ee0530b9a7bd3306de8ff78f99",
    proof: [
      { hash: "29fd4c65f0d01748562ea4f82defd196bae2aea204a52116dafaf25434e406f9", right: false },
      { hash: "f22fe435824091cf1ee0d556a028c7556f5daf0c315275d17362a3185f5e209e", right: false },
    ],
    root: "08b34873042efe8c18fc7762a1ae885737fa616ee931bf12d710a811589c7004",
    tx: TX_DE_EJEMPLO,
    chain: 84532,
    at: "2026-12-18T20:40:00-05:00",
    preimage:
      "c4d2f017-8ab3-4e55-9f21-7d6c5b4a3e20|Nishi kené|Shipibo-konibo|Shipibo-konibo|Paoyhan|Iparía|SHP-0043|tradicional|Transmisión familiar|Elena Rengifo Vásquez:portadora|Nishi kené|Acompaña a la curación. La asamblea decidió registrarlo para dejar constancia de que es del pueblo, y no autorizar ningún uso comercial.|meandro,simetria_cuadrante|llanchama|huito|12|Pincel de chambira|cualquier uso comercial|Motivo de uso ceremonial. Se publica para dejar constancia, no para licenciarlo.|completa:3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091a2b",
    firmas: [
      {
        rol: "autoria",
        nombre: "Elena Rengifo Vásquez",
        cargo: "Portadora del conocimiento",
        fecha: "2026-12-17",
      },
      {
        rol: "representante",
        nombre: "Luis Ramírez Soria",
        cargo: "Presidente de la junta directiva",
        fecha: "2026-12-18",
      },
    ],
  },
};

export const EJEMPLOS = [EJEMPLO, EJEMPLO_SIN_ANCLAR, EJEMPLO_NO_LICENCIABLE];
