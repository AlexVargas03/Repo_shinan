// Vitrina del comprador: que hay disponible para licenciar, y que no.
//
// Hasta ahora una marca que llegaba a SHINAN no tenia donde mirar. Existia el
// registro, y existia el pasaporte de un diseno concreto si ya conocias su
// UUID, pero no una pagina que dijera "esto es lo que hay". Esto es la logica
// de esa pagina, separada del dibujo para poder probarla sin navegador.
//
// La decision que manda sobre todas las demas: un diseno puede estar
// registrado y aun asi no ser licenciable. Un motivo sagrado se registra
// precisamente para que conste que NO esta en venta. Por eso la
// licenciabilidad no se decide en la vista con un ternario: se resuelve aqui,
// en una funcion probada, y la vista solo pregunta. Si manana aparece una
// cuarta clasificacion, el sitio donde hay que pensarlo es este archivo.

// Las ocho tecnicas del catalogo, en el mismo orden que el
// designs_technique_check de ficha.sql. Si alla se amplia la lista, aqui
// tambien: no hay forma de leerla desde el cliente sin consultar la base.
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

// Las tres clasificaciones de acreditacion.sql. El texto es el que lee la
// marca, asi que dice lo que puede hacer, no como se llama la columna.
export const SENSIBILIDADES = {
  publico: {
    clave: "publico",
    etiqueta: "Disponible para licenciar",
    icono: "disponible",
    detalle: "El colectivo admite propuestas de uso comercial para este diseño.",
    licenciable: true,
  },
  restringido: {
    clave: "restringido",
    etiqueta: "Licencia con condiciones",
    icono: "aviso",
    detalle:
      "El colectivo admite propuestas, pero su reglamento fija condiciones de uso que la asamblea revisa caso por caso.",
    licenciable: true,
  },
  no_licenciable: {
    clave: "no_licenciable",
    etiqueta: "No licenciable · registrado para su protección",
    icono: "candado",
    detalle:
      "Este diseño está en SHINAN para que conste que existe y a quién pertenece. No se licencia: no hay nada que solicitar.",
    licenciable: false,
  },
};

// Cuarta clasificacion que no viene de la base: la ausencia de clasificacion.
// Falla cerrado a proposito. Una obra sin clasificar es una obra cuya comunidad
// todavia no dijo que se puede hacer con ella, y ofrecer una licencia sobre eso
// seria exactamente el error que la plataforma dice evitar. No aparece como
// opcion de filtro porque no deberia existir en datos reales.
export const SIN_CLASIFICAR = {
  clave: "sin_clasificar",
  etiqueta: "Sin clasificar · no licenciable todavía",
  icono: "candado",
  detalle:
    "Falta la clasificación de la comunidad. Hasta que exista, el diseño no se puede licenciar.",
  licenciable: false,
};

export const DISPONIBILIDADES = [
  { clave: "licenciable", etiqueta: "Todo lo licenciable" },
  { clave: "publico", etiqueta: "Disponible para licenciar" },
  { clave: "restringido", etiqueta: "Licencia con condiciones" },
  { clave: "no_licenciable", etiqueta: "No licenciable" },
];

export const ORDENES = [
  { clave: "recientes", etiqueta: "Más recientes" },
  { clave: "colectivo", etiqueta: "Colectivo (A–Z)" },
];

export const FILTROS_VACIOS = {
  tecnica: "",
  region: "",
  disponibilidad: "",
  orden: "recientes",
};

// --- Clasificacion -------------------------------------------------------

export function clasificacionDe(obra = {}) {
  return SENSIBILIDADES[obra.sensitivity] || SIN_CLASIFICAR;
}

export const licenciable = (obra) => clasificacionDe(obra).licenciable;

// La accion de una tarjeta, o null si no la tiene. La vista pinta un boton
// solo cuando esto devuelve algo, de modo que "no licenciable sin boton" es
// una propiedad que se puede probar sin montar React.
export function accionDe(obra = {}) {
  if (!licenciable(obra)) return null;
  return {
    clave: "abrir",
    etiqueta:
      clasificacionDe(obra).clave === "restringido"
        ? "Ver ficha y condiciones"
        : "Ver ficha del diseño",
  };
}

// --- Filtrado, orden y recuento ------------------------------------------

export function filtrar(obras = [], filtros = {}) {
  const f = { ...FILTROS_VACIOS, ...filtros };
  return obras.filter((o) => {
    if (f.tecnica && o.technique !== f.tecnica) return false;
    if (f.region && o.region !== f.region) return false;
    if (!f.disponibilidad) return true;
    const c = clasificacionDe(o);
    // 'licenciable' agrupa publico y restringido: es la pregunta que la marca
    // hace de verdad al llegar, y no coincide con ninguna sensibilidad sola.
    if (f.disponibilidad === "licenciable") return c.licenciable;
    return c.clave === f.disponibilidad;
  });
}

const comparar = (a, b) =>
  String(a ?? "").localeCompare(String(b ?? ""), "es", { sensitivity: "base" });

const fechaDe = (o) => {
  const t = new Date(o?.created_at ?? 0).getTime();
  return Number.isNaN(t) ? 0 : t;
};

// Copia antes de ordenar: 'obras' llega por props y sort muta en sitio, asi
// que ordenar aqui le cambiaria el arreglo a quien nos lo presto.
export function ordenar(obras = [], criterio = "recientes") {
  const copia = [...obras];
  if (criterio === "colectivo")
    return copia.sort(
      (a, b) => comparar(a.collective, b.collective) || comparar(a.title, b.title),
    );
  return copia.sort((a, b) => fechaDe(b) - fechaDe(a) || comparar(a.title, b.title));
}

export function resumen(obras = []) {
  let disponibles = 0;
  let condiciones = 0;
  let protegidos = 0;
  for (const o of obras) {
    const c = clasificacionDe(o);
    if (!c.licenciable) protegidos++;
    else if (c.clave === "restringido") {
      condiciones++;
      disponibles++;
    } else disponibles++;
  }
  return { total: obras.length, disponibles, condiciones, protegidos };
}

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// La ultima cifra va siempre, tambien cuando es cero. Que una parte del
// catalogo este registrada para no venderse es parte de lo que la plataforma
// dice de si misma; esconderla cuando no hay ninguna la convertiria en una
// nota al pie en vez de una regla.
export function resumenTexto(obras = []) {
  const r = resumen(obras);
  return [
    plural(r.total, "diseño", "diseños"),
    plural(r.disponibles, "disponible", "disponibles"),
    plural(r.protegidos, "no licenciable", "no licenciables"),
  ].join(" · ");
}

// --- Filtros en la URL ----------------------------------------------------
//
// Van en la query string para que un enlace filtrado se pueda pegar en un
// correo. La app no tiene router: la navegacion ya es por query string sobre
// la raiz, asi que esto sigue la convencion que ya existe.

const dentroDe = (valor, validos) => (validos.includes(valor) ? valor : "");

// Un valor desconocido se descarta en vez de conservarse. Un enlace viejo con
// una tecnica que ya no existe deberia enseñar el catalogo entero, no una
// rejilla vacia que parece una averia.
export function leerFiltros(search = "") {
  const texto = typeof search === "string" ? search.replace(/^\?/, "") : "";
  const p = new URLSearchParams(texto);
  const limpio = (k) => (p.get(k) || "").trim();
  return {
    tecnica: dentroDe(limpio("tecnica"), TECNICAS),
    // region es texto libre en la base, asi que no hay lista contra la que
    // validar. Se recorta a los 50 caracteres del CHECK de schema.sql.
    region: limpio("region").slice(0, 50),
    disponibilidad: dentroDe(
      limpio("disponibilidad"),
      DISPONIBILIDADES.map((d) => d.clave),
    ),
    orden: dentroDe(limpio("orden"), ORDENES.map((o) => o.clave)) || "recientes",
  };
}

export function escribirFiltros(filtros = {}) {
  const f = { ...FILTROS_VACIOS, ...filtros };
  const p = new URLSearchParams();
  if (f.tecnica) p.set("tecnica", f.tecnica);
  if (f.region) p.set("region", f.region);
  if (f.disponibilidad) p.set("disponibilidad", f.disponibilidad);
  // El orden por omision no se escribe: asi el enlace de un catalogo sin tocar
  // es la raiz limpia y no '?orden=recientes'.
  if (f.orden && f.orden !== "recientes") p.set("orden", f.orden);
  const s = p.toString();
  return s ? "?" + s : "";
}

export const hayFiltros = (filtros = {}) => {
  const f = { ...FILTROS_VACIOS, ...filtros };
  return !!(f.tecnica || f.region || f.disponibilidad);
};

// --- Opciones y paginado --------------------------------------------------

const unicos = (obras, campo) =>
  [...new Set(obras.map((o) => o?.[campo]).filter(Boolean))].sort((a, b) =>
    comparar(a, b),
  );

export const regionesDe = (obras = []) => unicos(obras, "region");

// Las tecnicas se ofrecen en el orden de la taxonomia, no alfabetico, y solo
// las que tienen alguna obra: un desplegable con seis opciones que no dan
// resultado es peor que uno corto.
export const tecnicasDe = (obras = []) =>
  TECNICAS.filter((t) => obras.some((o) => o?.technique === t));

// Acumula en vez de pasar pagina. En un telefono con mala señal, volver atras
// despues de abrir una ficha pierde la pagina en la que estabas; una lista que
// crece conserva la posicion del scroll.
export function paginar(obras = [], pagina = 1, porPagina = 12) {
  const n = Math.max(1, Math.floor(porPagina) || 12);
  const p = Math.max(1, Math.floor(pagina) || 1);
  const hasta = Math.min(obras.length, p * n);
  return {
    visibles: obras.slice(0, hasta),
    restantes: obras.length - hasta,
    paginas: Math.max(1, Math.ceil(obras.length / n)),
  };
}

// --- Datos de ejemplo -----------------------------------------------------
//
// La vitrina no se conecta a Supabase: recibe 'obras' por props y usa esto de
// valor por omision, para que la integracion solo tenga que pasarle datos
// reales sin tocar el componente.
//
// Los colectivos y los titulos son inventados. No se usan nombres de
// comunidades existentes: una comunidad que aparece en una demo como si ya
// fuera cliente no dio permiso para eso, y este proyecto trata justamente de
// no hacer eso.
//
// Los relatos son texto de relleno declarado, no descripciones culturales.
// Inventar el significado de un motivo para rellenar una maqueta es la misma
// apropiacion que el sistema intenta documentar; el relato real lo escribe
// quien tiene derecho a escribirlo.
//
// Las fotos reutilizan solo las seis muestras generadas (t0 a t5). Las demas
// imagenes de public/ son de la presentacion del proyecto y no se reparten
// entre colectivos ficticios. Dos obras van sin foto: el caso existe en datos
// reales y la rejilla tiene que aguantarlo.
const texto =
  "Texto de muestra. La descripción real la redacta el colectivo cuando completa el expediente.";

export const EJEMPLOS = [
  {
    id: "3f6a1c20-8e14-4a7b-9d02-5c1b7e4a9f31",
    title: "Kené de agua alta",
    collective: "Colectivo Bena Kené",
    region: "Ucayali",
    technique: "Bordado",
    story: texto,
    photo: "/t0.webp",
    status: "approved",
    sensitivity: "publico",
    created_at: "2026-12-14T10:20:00Z",
  },
  {
    id: "a1d93b74-2f55-4c18-8b6e-0d7429ac5e62",
    title: "Trama de la quebrada",
    collective: "Colectivo Bena Kené",
    region: "Ucayali",
    technique: "Tejido",
    story: texto,
    photo: "/t1.webp",
    status: "approved",
    sensitivity: "publico",
    created_at: "2026-12-11T15:05:00Z",
  },
  {
    id: "7c2e5f08-4b91-4d6a-a317-9e80b2c4d5a7",
    title: "Cenefa de camino largo",
    collective: "Taller Rao Nii",
    region: "Ucayali",
    technique: "Pintura",
    story: texto,
    photo: "/t2.webp",
    status: "approved",
    sensitivity: "restringido",
    created_at: "2026-12-09T09:40:00Z",
  },
  {
    id: "e480a6d1-7c33-4e52-b09f-61d8a3f27b4c",
    title: "Faja de cintura ancha",
    collective: "Asociación Antami",
    region: "Junín",
    technique: "Telar de cintura",
    story: texto,
    photo: "/t3.webp",
    status: "approved",
    sensitivity: "publico",
    created_at: "2026-12-06T18:12:00Z",
  },
  {
    id: "5b17d9c3-0a68-4f74-8c21-3e95b6f0a8d9",
    title: "Cushma de banda doble",
    collective: "Asociación Antami",
    region: "Junín",
    technique: "Telar de cintura",
    story: texto,
    photo: "/t4.webp",
    status: "approved",
    sensitivity: "restringido",
    created_at: "2026-12-04T11:55:00Z",
  },
  {
    id: "c9f3e21a-6d47-4b80-9e5c-72a1f84d0b36",
    title: "Collar de semilla menuda",
    collective: "Taller Kirika Ani",
    region: "Loreto",
    technique: "Chaquira",
    story: texto,
    photo: "/t5.webp",
    status: "approved",
    sensitivity: "publico",
    created_at: "2026-12-02T08:30:00Z",
  },
  {
    id: "2a84b5e7-9c01-4d36-8f72-4b6e3a09c1d8",
    title: "Pulsera de tres vueltas",
    collective: "Taller Kirika Ani",
    region: "Loreto",
    technique: "Chaquira",
    story: texto,
    photo: null,
    status: "approved",
    sensitivity: "publico",
    created_at: "2026-11-29T14:00:00Z",
  },
  {
    id: "8d51c7f2-3e96-4a08-b24d-0f7c91b5e6a4",
    title: "Canasta de boca abierta",
    collective: "Colectivo Nueva Chachibai",
    region: "Madre de Dios",
    technique: "Cestería",
    story: texto,
    photo: "/t0.webp",
    status: "approved",
    sensitivity: "publico",
    created_at: "2026-11-26T16:45:00Z",
  },
  {
    id: "4e7920ab-5f84-4c13-9d60-8a2b7e35c0f1",
    title: "Tinaja de cuello corto",
    collective: "Colectivo Nueva Chachibai",
    region: "Madre de Dios",
    technique: "Cerámica",
    story: texto,
    photo: "/t1.webp",
    status: "approved",
    sensitivity: "restringido",
    created_at: "2026-11-23T10:10:00Z",
  },
  {
    id: "b63f8e45-1a27-4d9c-8e05-56c7a1f2b0d3",
    title: "Motivo de ceremonia",
    collective: "Taller Rao Nii",
    region: "Ucayali",
    technique: "Pintura",
    story: texto,
    photo: "/t2.webp",
    status: "approved",
    sensitivity: "no_licenciable",
    created_at: "2026-11-20T12:00:00Z",
  },
  {
    id: "f02c9d61-8b35-4e74-a19d-37e5b0c8a2f6",
    title: "Diseño de iniciación",
    collective: "Colectivo Bena Kené",
    region: "Ucayali",
    technique: "Bordado",
    story: texto,
    photo: "/t3.webp",
    status: "approved",
    sensitivity: "no_licenciable",
    created_at: "2026-11-17T09:25:00Z",
  },
  {
    id: "6a1b4c93-7d28-4f50-8c36-91e2a7b5d0f4",
    title: "Canto pintado de la abuela",
    collective: "Asociación Antami",
    region: "Junín",
    technique: "Pintura",
    story: texto,
    photo: null,
    status: "approved",
    sensitivity: "no_licenciable",
    created_at: "2026-11-14T17:30:00Z",
  },
  {
    id: "9e5d0f82-4a16-4b73-8d29-05c3b7e1a6f2",
    title: "Remo tallado de proa",
    collective: "Taller Kirika Ani",
    region: "Loreto",
    technique: "Talla",
    story: texto,
    photo: "/t4.webp",
    status: "approved",
    sensitivity: "publico",
    created_at: "2026-11-11T13:15:00Z",
  },
  {
    id: "1c8a7b36-2e40-4d95-b61f-8a05c2d7e3b9",
    title: "Manta de dos aguas",
    collective: "Colectivo Nueva Chachibai",
    region: "Madre de Dios",
    technique: "Tejido",
    story: texto,
    photo: "/t5.webp",
    status: "approved",
    sensitivity: "publico",
    created_at: "2026-11-08T11:05:00Z",
  },
  {
    id: "d7403e95-6c81-4a2b-9f58-13b6a0e4c7d2",
    title: "Cenefa de río bajo",
    collective: "Taller Rao Nii",
    region: "Ucayali",
    technique: "Bordado",
    story: texto,
    photo: "/t0.webp",
    status: "approved",
    sensitivity: "restringido",
    created_at: "2026-11-05T08:50:00Z",
  },
];
