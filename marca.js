// Registro de marcas. Cuatro pasos, un expediente.
//
// Del lado de la comunidad SHINAN ya pide un expediente serio: acta de
// asamblea, vigencia de poderes, codigo BDPI, carta de la federacion. Del
// lado del comprador no pedia nada: cualquiera podia crear una cuenta y
// solicitar una licencia sobre el kene de una comunidad sin decir quien es.
// Este modulo nivela esa asimetria, que estaba en la direccion equivocada.
//
// El limite de lo que se puede prometer esta escrito aqui a proposito, no
// solo en un comentario de SQL: validar el digito verificador de un RUC dice
// que el numero esta bien formado, nada mas. Que la empresa exista, que siga
// activa y que quien firma pueda obligarla lo sostiene el expediente que
// revisa una persona. La interfaz tiene que decir eso mismo.

// --- Identificadores fiscales --------------------------------------------

// Prefijos de RUC que SUNAT asigna: 10 persona natural con negocio, 15 y 17
// casos historicos todavia vigentes, 20 persona juridica. Un prefijo fuera de
// esta lista no es un RUC aunque el digito verificador cuadre.
export const PREFIJOS_RUC = ["10", "15", "17", "20"];

// Pesos del modulo 11 de SUNAT, sobre los diez primeros digitos.
const PESOS_RUC = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

export const TIPOS_ID = {
  ruc: "RUC (Perú)",
  nif: "NIF o CIF (España)",
  ein: "EIN (Estados Unidos)",
  otro: "Otro identificador fiscal",
};

// Digito verificador de los diez primeros digitos de un RUC.
//
// 11 - (suma mod 11) puede dar 10 u 11, que no son digitos: SUNAT los mapea a
// 0 y a 1. Omitir ese mapeo es el error habitual, y hace que dos de cada once
// RUC validos se rechacen.
//
// Comprobado a mano sobre un numero sintetico: para 2 0 1 2 3 4 5 6 7 8 los
// productos son 10 0 3 4 21 24 25 24 21 16, que suman 148; 148 mod 11 = 5 y
// 11 - 5 = 6, asi que 20123456786 es la forma valida de ese tronco.
export function digitoRuc(diez) {
  if (!/^[0-9]{10}$/.test(diez)) return null;
  const suma = PESOS_RUC.reduce((a, w, i) => a + Number(diez[i]) * w, 0);
  const d = 11 - (suma % 11);
  return d === 10 ? 0 : d === 11 ? 1 : d;
}

// Un RUC bien formado: once digitos, prefijo conocido y digito verificador
// correcto. No dice que exista: eso solo lo sabe SUNAT.
export function rucValido(v) {
  if (typeof v !== "string" || !/^[0-9]{11}$/.test(v)) return false;
  if (!PREFIJOS_RUC.includes(v.slice(0, 2))) return false;
  return digitoRuc(v.slice(0, 10)) === Number(v[10]);
}

// Lo que escribe una persona trae espacios, guiones y a veces minusculas. Se
// normaliza antes de validar y antes de guardar, porque la unicidad es
// (pais, identificador) y '20-123456786' no puede colarse como distinto de
// '20123456786'.
export const normalizarTaxId = (v) =>
  (v == null ? "" : String(v)).toUpperCase().replace(/[^A-Z0-9]/g, "");

// Validacion por tipo. Fuera del RUC no hay digito verificador que comprobar,
// asi que solo se exige una forma plausible: inventar una regla para el NIF o
// el EIN y aplicarla mal rechazaria empresas reales, que es peor que admitir
// un numero mal escrito y que lo vea la revision.
export function idFiscalValido(tipo, valor) {
  const v = normalizarTaxId(valor);
  if (tipo === "ruc") return rucValido(v);
  if (tipo === "nif") return /^[A-Z0-9]{8,10}$/.test(v);
  if (tipo === "ein") return /^[0-9]{9}$/.test(v);
  if (tipo === "otro") return /^[A-Z0-9]{4,20}$/.test(v);
  return false;
}

// Lo que la validacion de formato dice y lo que no. Va a la pantalla de
// revision, no se queda en un comentario: una marca no puede creer que
// "verificada" significa que alguien llamo a SUNAT.
export const ALCANCE_VALIDACION = {
  si: [
    "Que el identificador fiscal está bien formado.",
    "En un RUC, que el dígito verificador es correcto.",
    "Que los documentos presentados coinciden con la huella registrada.",
    "Quién revisó el expediente y qué día lo hizo.",
  ],
  no: [
    "Que la empresa exista y esté activa en SUNAT.",
    "Que quien firma tenga poder vigente para obligar a la empresa.",
    "Que los documentos presentados sean auténticos.",
  ],
};

// --- Vocabularios ---------------------------------------------------------

// Lista corta y abierta: el pais se guarda como ISO 3166-1 alfa-2, asi que
// cualquier codigo de dos letras entra en la base. Esta lista es la del
// desplegable, no la de lo permitido.
export const PAISES = {
  PE: "Perú",
  BO: "Bolivia",
  BR: "Brasil",
  CO: "Colombia",
  EC: "Ecuador",
  CL: "Chile",
  AR: "Argentina",
  MX: "México",
  ES: "España",
  US: "Estados Unidos",
  FR: "Francia",
  IT: "Italia",
  DE: "Alemania",
  GB: "Reino Unido",
  JP: "Japón",
};

export const TAMANOS = {
  micro: "Microempresa (hasta 10 personas)",
  pequena: "Pequeña empresa (11 a 50)",
  mediana: "Mediana empresa (51 a 250)",
  grande: "Gran empresa (más de 250)",
};

// Cargo del representante. Lista de apoyo, no cerrada: el cargo se guarda como
// texto libre porque los nombres reales varian, y forzar una casilla haria que
// la gente eligiera el que mas se parece en vez del que figura en el poder.
export const CARGOS = [
  "Gerente general",
  "Representante legal",
  "Apoderado",
  "Director",
  "Socio fundador",
  "Jefe de producto",
];

export const DOCUMENTOS = {
  ficha_ruc: "Ficha RUC o certificado de inscripción fiscal",
  poder_representacion: "Poder de representación vigente",
  estatutos: "Estatutos o escritura de constitución",
  otro: "Otro documento",
};

// Los dos que la revision exige. Sin ellos no se puede verificar: una marca
// verificada sin el poder en el expediente seria una casilla marcada, que es
// justo lo que este modulo existe para evitar.
export const DOCUMENTOS_EXIGIDOS = ["ficha_ruc", "poder_representacion"];

// Estados. `solicita` es lo que importa fuera de aqui: el encargo 04 no
// pregunta por el estado, pregunta por brand_can_request().
export const ESTADOS = {
  borrador: {
    nombre: "Borrador",
    tono: "gris",
    solicita: false,
    dice: "Todavía no se ha presentado a revisión.",
  },
  en_revision: {
    nombre: "En revisión",
    tono: "ambar",
    solicita: false,
    dice: "Presentada. Una persona de la plataforma está revisando el expediente.",
  },
  verificada: {
    nombre: "Verificada",
    tono: "verde",
    solicita: true,
    dice: "Se revisaron los documentos presentados y quedó constancia de quién lo hizo y cuándo.",
  },
  rechazada: {
    nombre: "Rechazada",
    tono: "rojo",
    solicita: false,
    dice: "La revisión encontró un problema. Se puede corregir y volver a presentar.",
  },
  suspendida: {
    nombre: "Suspendida",
    tono: "rojo",
    solicita: false,
    dice: "La verificación quedó sin efecto.",
  },
};

// Lo unico publico de una marca. Ni el correo del representante, ni su
// telefono, ni la direccion, ni los documentos: un registro publico no es
// sitio para los datos de contacto de una persona concreta.
export const CAMPOS_PUBLICOS = ["legal_name", "country", "sector", "status"];

// --- Los cuatro pasos -----------------------------------------------------

export const PASOS = [
  {
    id: "identidad",
    letra: "1",
    titulo: "La empresa",
    actor: "Quien administra la cuenta",
    ayuda: "Razón social, país e identificador fiscal.",
  },
  {
    id: "representante",
    letra: "2",
    titulo: "Quién firma",
    actor: "Quien administra la cuenta",
    ayuda: "La persona que firmará las licencias en nombre de la marca.",
  },
  {
    id: "documentos",
    letra: "3",
    titulo: "Documentos",
    actor: "Quien administra la cuenta",
    ayuda: "Ficha RUC y poder de representación.",
  },
  {
    id: "revision",
    letra: "4",
    titulo: "Revisión",
    actor: "La plataforma",
    ayuda: "Qué se verifica, qué no, y quién lo firma.",
  },
];

// Correo: comprobacion deliberadamente laxa. Una expresion regular estricta
// rechaza direcciones validas y no detecta la unica falla que importa, que es
// que nadie lea ese buzon.
export const correoValido = (v) =>
  typeof v === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

const lleno = (v) => typeof v === "string" && v.trim() !== "";

// Una sola tabla de requisitos: el paso al que lleva el aviso, el texto que ve
// la persona y la prueba. El avance y los faltantes salen los dos de aqui, asi
// que no pueden discrepar.
export const REQUISITOS = [
  ["identidad", "la razón social", (m) => lleno(m.legal_name)],
  ["identidad", "el país", (m) => /^[A-Z]{2}$/.test(m.country || "")],
  ["identidad", "el tipo de identificador fiscal", (m) => lleno(m.tax_id_kind)],
  [
    "identidad",
    "un identificador fiscal válido",
    (m) => idFiscalValido(m.tax_id_kind, m.tax_id),
  ],
  ["identidad", "el sector", (m) => lleno(m.sector)],
  ["identidad", "el tamaño de la empresa", (m) => lleno(m.size)],

  [
    "representante",
    "el nombre de quien firma",
    (m, reps) => reps.some((r) => lleno(r.full_name)),
  ],
  [
    "representante",
    "su cargo",
    (m, reps) => reps.some((r) => lleno(r.full_name) && lleno(r.position)),
  ],
  [
    "representante",
    "un correo de contacto",
    (m, reps) => reps.some((r) => lleno(r.full_name) && correoValido(r.email)),
  ],
  [
    "representante",
    "declarar que tiene poder de representación",
    (m, reps) => reps.some((r) => r.powers_accredited),
  ],

  [
    "documentos",
    "la ficha RUC",
    (m, reps, docs) => docs.some((d) => d.kind === "ficha_ruc"),
  ],
  [
    "documentos",
    "el poder de representación",
    (m, reps, docs) => docs.some((d) => d.kind === "poder_representacion"),
  ],
];

export function faltantes(marca = {}, reps = [], docs = []) {
  return REQUISITOS.filter(([, , ok]) => !ok(marca, reps, docs)).map(
    ([paso, texto]) => ({ paso, texto }),
  );
}

// Avance del expediente. No hay niveles como en la ficha de un diseno: una
// marca a medias no da ninguna garantia parcial util, asi que el expediente
// esta completo o no lo esta, y lo unico que se gradua es cuanto falta.
export function avance(marca = {}, reps = [], docs = []) {
  const falta = faltantes(marca, reps, docs);
  const total = REQUISITOS.length;
  return {
    falta,
    hechos: total - falta.length,
    total,
    fraccion: (total - falta.length) / total,
    completo: falta.length === 0,
    estado: marca.status || "borrador",
  };
}

export const pendientesDe = (paso, falta = []) =>
  falta.filter((x) => x.paso === paso).length;

const hoy = () => new Date().toISOString().slice(0, 10);

// Gemelo de public.brand_can_request(uuid). La de SQL es la que manda; esta
// existe para que la interfaz pueda explicar por que un boton esta apagado
// sin ir a la red.
//
// Devuelve false y no undefined cuando no hay marca: sin expediente la
// respuesta es "no puede", no "no se sabe". La version de SQL tiene el mismo
// cuidado y por el mismo motivo, que alli es mas afilado: `not (subconsulta
// vacia)` es NULL, y un case con NULL se cae al else.
export function puedeSolicitar(marca, reps = []) {
  if (!marca || marca.status !== "verificada") return false;
  return reps.some(
    (r) =>
      r.powers_accredited === true &&
      (r.powers_until == null || String(r.powers_until) >= hoy()),
  );
}

// --- La constancia de revision -------------------------------------------

// Preimagen de la constancia. Debe reproducir byte a byte
// public.constancia_preimage de marca.sql; marca.pgtest.mjs compara las dos
// implementaciones sobre los mismos datos.
//
// Por que una preimagen y no solo una fila: la constancia dice "esta persona
// revisó estos documentos este día". Si manana se sustituye un documento del
// expediente, la fila seguiria ahi diciendo lo mismo. Con la huella de cada
// documento dentro de la cadena revisada, un documento cambiado deja de
// cuadrar y se nota.
//
// NO se ancla en la cadena. El anclaje es para el consentimiento de las
// comunidades; meter aqui una hoja nueva mezclaria dos cosas distintas y
// convertiria un registro interno de la plataforma en prueba publica.
const txt = (v) => (v == null ? "" : String(v));

export const constanciaPreimage = (c = {}) =>
  [
    txt(c.brand),
    txt(c.decision),
    txt(c.reviewer),
    txt(c.decided_at_ms),
    // Ordenado por tipo y luego por huella, ya unidos. Los dos son ascii en
    // minuscula, de modo que el orden de Postgres y el de JavaScript coinciden
    // sin depender del locale.
    (Array.isArray(c.docs) ? [...c.docs] : [])
      .map((d) => `${txt(d.kind)}:${txt(d.sha)}`)
      .sort()
      .join(";"),
  ].join("|");
