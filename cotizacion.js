// Cotizacion y negociacion. Logica pura: sin React, sin red, sin Supabase.
//
// Lo que ya existia era una sola ronda. El representante ponia un importe con
// approve_quote y la autoria decia si o no. Si el importe no servia, no habia
// forma de responder: la solicitud se quedaba 'pending' para siempre y el
// comprador no veia nada. Este modulo es el ida y vuelta que faltaba.
//
// Dos decisiones de fondo que conviene leer antes de tocar nada:
//
// 1. Los plazos se cuentan en semanas, no en horas. Una asamblea se reune
//    cuando se reune, y un plazo de 48 horas solo sirve para que todo caduque
//    sin respuesta. El plazo por defecto del colectivo es de cuatro semanas y
//    se le dice al comprador al enviar, no cuando ya esta esperando.
//
// 2. La negociacion no se ancla en cadena. Es deliberado: anclar el ida y
//    vuelta publicaria para siempre hasta donde estuvo dispuesto a ceder el
//    colectivo, y eso lo deja peor parado en la siguiente negociacion. Lo que
//    se ancla es el consentimiento del final, que ya funciona con las hojas
//    'approval' y 'author_reply'. Mas prueba no es siempre mas justicia.

// Los dos lados de la mesa. 'colectivo' cubre al representante; la autoria
// firma despues, en el flujo de consentimiento, no aqui.
export const LADOS = ["comprador", "colectivo"];

// Plazo por defecto para responder, en dias, segun a quien le toque.
// El colectivo tiene mas porque puede necesitar convocar; el comprador menos
// porque responde una persona.
export const PLAZOS = { colectivo: 28, comprador: 14 };

export const ESTADOS = {
  abierta: {
    etiqueta: "Enviada",
    abierta: true,
    turno: "colectivo",
    explica: "La solicitud llegó al colectivo. Todavía no la ha revisado nadie.",
  },
  en_consulta: {
    etiqueta: "En consulta con la comunidad",
    abierta: true,
    turno: "colectivo",
    explica: "El colectivo la recibió y la está consultando. Puede requerir una asamblea.",
  },
  contrapropuesta: {
    etiqueta: "Contrapropuesta sobre la mesa",
    abierta: true,
    turno: null, // lo decide la ultima ronda
    explica: "Hay condiciones propuestas esperando respuesta.",
  },
  aceptada: {
    etiqueta: "Condiciones aceptadas",
    abierta: false,
    turno: null,
    explica: "Las dos partes acordaron las condiciones. Falta la doble firma para emitir la licencia.",
  },
  rechazada: {
    etiqueta: "Rechazada",
    abierta: false,
    turno: null,
    explica: "El colectivo decidió no autorizar este uso.",
  },
  caducada: {
    etiqueta: "Caducada sin respuesta",
    abierta: false,
    turno: null,
    explica: "Venció el plazo sin respuesta. Se puede volver a solicitar.",
  },
};

// Que puede hacer cada lado desde cada estado. La tabla es el unico sitio
// donde vive la regla: la vista la consulta, no la reimplementa.
const TRANSICIONES = [
  ["abierta", "acusar", "colectivo", "en_consulta"],
  ["abierta", "proponer", "colectivo", "contrapropuesta"],
  ["abierta", "rechazar", "colectivo", "rechazada"],
  ["abierta", "retirar", "comprador", "rechazada"],
  ["en_consulta", "proponer", "colectivo", "contrapropuesta"],
  ["en_consulta", "rechazar", "colectivo", "rechazada"],
  ["en_consulta", "retirar", "comprador", "rechazada"],
  ["contrapropuesta", "proponer", "comprador", "contrapropuesta"],
  ["contrapropuesta", "proponer", "colectivo", "contrapropuesta"],
  ["contrapropuesta", "aceptar", "comprador", "aceptada"],
  ["contrapropuesta", "aceptar", "colectivo", "aceptada"],
  ["contrapropuesta", "rechazar", "colectivo", "rechazada"],
  ["contrapropuesta", "retirar", "comprador", "rechazada"],
];

export const ACCIONES = {
  acusar: { etiqueta: "Confirmar recepción", tono: "neutro" },
  proponer: { etiqueta: "Proponer condiciones", tono: "principal" },
  aceptar: { etiqueta: "Aceptar condiciones", tono: "principal" },
  rechazar: { etiqueta: "No autorizar", tono: "grave" },
  retirar: { etiqueta: "Retirar la solicitud", tono: "grave" },
};

// Las condiciones que se negocian. Son datos, no texto libre, para que la
// licencia se emita a partir de ellas sin volver a teclear nada. Los valores
// van en minuscula y sin tildes porque viajan a la base como texto.
// El territorio va del mas chico al mas grande y cada uno contiene al
// anterior. El orden no es cosmetico: niveles.sql compara alcances por rango,
// y cotizacion.pgtest.mjs falla si los dos archivos se separan.
export const TERMINOS = {
  territorio: ["local", "nacional", "andino", "global"],
  soportes: ["prenda", "textil_hogar", "empaque", "editorial", "digital", "publicidad"],
};

export const ETIQUETAS = {
  local: "Local, en la propia región",
  nacional: "Nacional, todo el Perú",
  andino: "Comunidad Andina",
  global: "Mundial",
  prenda: "Prenda de vestir",
  textil_hogar: "Textil de hogar",
  empaque: "Empaque y etiqueta",
  editorial: "Editorial",
  digital: "Digital y web",
  publicidad: "Publicidad",
};

const esEntero = (n) => Number.isInteger(n) && n > 0;

// Quien debe responder ahora. Nunca puede contestar quien hizo la ultima
// ronda: si no, un lado podria encadenar propuestas y dejar sin turno al otro.
export function turnoDe(estado, ultima) {
  const e = ESTADOS[estado];
  if (!e || !e.abierta) return null;
  if (e.turno) return e.turno;
  if (!ultima) return null;
  return ultima.lado === "comprador" ? "colectivo" : "comprador";
}

export function puede(estado, accion, lado, ultima) {
  if (!ESTADOS[estado] || !ACCIONES[accion] || !LADOS.includes(lado)) return false;
  const hay = TRANSICIONES.some(
    ([e, a, l]) => e === estado && a === accion && l === lado,
  );
  if (!hay) return false;
  // Cerrar no depende del turno. El comprador puede desistir mientras la
  // asamblea delibera, y el colectivo puede decir que no aunque la pelota
  // este en el tejado de la empresa: si la asamblea decidio, decidio. Que
  // quote_move en cotizacion.sql tampoco mire el turno para estas dos no es
  // casualidad; las dos tablas tienen que decir lo mismo.
  if (accion === "rechazar" || accion === "retirar") return true;
  const turno = turnoDe(estado, ultima);
  return turno === null || turno === lado;
}

export function siguiente(estado, accion, lado) {
  const t = TRANSICIONES.find(
    ([e, a, l]) => e === estado && a === accion && l === lado,
  );
  return t ? t[3] : null;
}

export function accionesDe(estado, lado, ultima) {
  return Object.keys(ACCIONES).filter((a) => puede(estado, a, lado, ultima));
}

// --- Plazos ---------------------------------------------------------------

const DIA = 86400000;

export function vencimiento(desde, lado, dias) {
  const base = desde instanceof Date ? desde.getTime() : new Date(desde).getTime();
  const d = esEntero(dias) ? dias : PLAZOS[lado];
  if (!Number.isFinite(base) || !esEntero(d)) return null;
  return new Date(base + d * DIA);
}

// Dias enteros que faltan. Negativo si ya vencio. Se trunca hacia abajo para
// que "queda 1 dia" no se muestre cuando faltan diez minutos.
export function diasRestantes(vence, ahora = new Date()) {
  if (!vence) return null;
  const v = vence instanceof Date ? vence.getTime() : new Date(vence).getTime();
  const a = ahora instanceof Date ? ahora.getTime() : new Date(ahora).getTime();
  if (!Number.isFinite(v) || !Number.isFinite(a)) return null;
  return Math.floor((v - a) / DIA);
}

export function estadoPlazo(vence, ahora = new Date()) {
  const dias = diasRestantes(vence, ahora);
  if (dias === null) return { nivel: "sin_plazo", dias: null, texto: "Sin plazo fijado" };
  if (dias < 0)
    return { nivel: "vencido", dias, texto: `Venció hace ${Math.abs(dias)} día${Math.abs(dias) === 1 ? "" : "s"}` };
  if (dias === 0) return { nivel: "ultimo", dias, texto: "Vence hoy" };
  if (dias <= 7)
    return {
      nivel: "proximo",
      dias,
      texto: dias === 1 ? "Queda 1 día" : `Quedan ${dias} días`,
    };
  const semanas = Math.floor(dias / 7);
  return {
    nivel: "holgado",
    dias,
    texto: semanas === 1 ? "Queda 1 semana" : `Quedan ${semanas} semanas`,
  };
}

export function caducada(ronda, ahora = new Date()) {
  if (!ronda || !ronda.vence) return false;
  if (ronda.resultado && ronda.resultado !== "abierta") return false;
  return diasRestantes(ronda.vence, ahora) < 0;
}

// --- Validacion de una ronda ----------------------------------------------

// marco son las reglas del colectivo (sector_rules): min_fee y max_months.
// Nulos significan "sin limite", no cero.
export function validarRonda(ronda = {}, marco = {}) {
  const p = [];
  if (!esEntero(ronda.fee) || ronda.fee > 10000000)
    p.push({ campo: "fee", texto: "El importe debe ser un número entero de soles mayor que cero." });
  else if (esEntero(marco.min_fee) && ronda.fee < marco.min_fee)
    p.push({
      campo: "fee",
      texto: `El reglamento del colectivo fija una tarifa mínima de S/ ${marco.min_fee}.`,
      marco: true,
    });
  if (!esEntero(ronda.units) || ronda.units > 10000000)
    p.push({ campo: "units", texto: "Indica cuántas unidades se van a producir." });
  if (!esEntero(ronda.months) || ronda.months > 120)
    p.push({ campo: "months", texto: "Indica la duración en meses, entre 1 y 120." });
  else if (esEntero(marco.max_months) && ronda.months > marco.max_months)
    p.push({
      campo: "months",
      texto: `El reglamento del colectivo no permite licencias de más de ${marco.max_months} meses.`,
      marco: true,
    });
  if (!TERMINOS.territorio.includes(ronda.territorio))
    p.push({ campo: "territorio", texto: "Elige el territorio donde se va a usar." });
  const s = Array.isArray(ronda.soportes) ? ronda.soportes : [];
  if (!s.length) p.push({ campo: "soportes", texto: "Elige al menos un soporte." });
  else if (s.some((x) => !TERMINOS.soportes.includes(x)))
    p.push({ campo: "soportes", texto: "Hay un soporte que no está en la lista." });
  if (typeof ronda.derivada !== "boolean")
    p.push({ campo: "derivada", texto: "Di si se permite obra derivada." });
  // La barra separa campos en las preimagenes que se anclan. Un texto con
  // barra desplazaria los campos y dejaria sin verificar la hoja.
  if (typeof ronda.nota === "string" && ronda.nota.includes("|"))
    p.push({ campo: "nota", texto: "La nota no puede contener el carácter |." });
  return p;
}

// Un problema marcado con marco:true no lo arregla negociando: hace falta un
// acta de asamblea. La vista lo distingue porque el camino es otro.
export function exigeAsamblea(problemas = []) {
  return problemas.some((x) => x.marco === true);
}

// --- Lo que mueve una contrapropuesta -------------------------------------

const CAMPOS = ["fee", "units", "months", "territorio", "soportes", "derivada"];

const iguales = (a, b) =>
  Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && [...a].sort().every((x, i) => x === [...b].sort()[i])
    : a === b;

// Que cambio entre dos rondas. Es lo primero que mira quien recibe una
// contrapropuesta: no quiere releer siete campos, quiere saber cual se movio.
export function diferencias(previa, nueva) {
  if (!previa || !nueva) return [];
  return CAMPOS.filter((c) => !iguales(previa[c], nueva[c])).map((c) => ({
    campo: c,
    antes: previa[c],
    ahora: nueva[c],
    direccion:
      typeof previa[c] === "number" && typeof nueva[c] === "number"
        ? nueva[c] > previa[c]
          ? "sube"
          : nueva[c] < previa[c]
            ? "baja"
            : "igual"
        : "cambia",
  }));
}

// --- El hilo --------------------------------------------------------------

// Rondas y mensajes mezclados en orden. Devuelve copias: ordenar el arreglo
// que recibe seria mutar el estado de React.
export function hilo(rondas = [], mensajes = []) {
  const ms = (x) => new Date(x).getTime() || 0;
  return [
    ...rondas.map((r) => ({ tipo: "ronda", en: r.creada, lado: r.lado, dato: r })),
    ...mensajes.map((m) => ({ tipo: "mensaje", en: m.creado, lado: m.lado, dato: m })),
  ].sort((a, b) => ms(a.en) - ms(b.en) || (a.tipo === "ronda" ? -1 : 1));
}

export function ultimaRonda(rondas = []) {
  if (!rondas.length) return null;
  return rondas.reduce((a, b) => ((b.numero ?? 0) > (a.numero ?? 0) ? b : a));
}

// Resumen de una solicitud para un lado concreto: estado, de quien es el
// turno, que puede hacer y cuanto plazo queda. Un solo sitio del que la vista
// cuelga todo.
export function resumen(solicitud = {}, rondas = [], lado = "comprador", ahora = new Date()) {
  const ultima = ultimaRonda(rondas);
  let estado = solicitud.negociacion || "abierta";
  if (ESTADOS[estado]?.abierta && caducada(ultima, ahora)) estado = "caducada";
  const e = ESTADOS[estado] || ESTADOS.abierta;
  const turno = turnoDe(estado, ultima);
  return {
    estado,
    etiqueta: e.etiqueta,
    explica: e.explica,
    abierta: e.abierta,
    turno,
    meToca: turno === lado,
    plazo: e.abierta && ultima ? estadoPlazo(ultima.vence, ahora) : null,
    acciones: accionesDe(estado, lado, ultima),
    rondas: rondas.length,
    ultima,
  };
}
