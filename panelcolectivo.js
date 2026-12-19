// Panel del colectivo: lo que una comunidad puede ver de si misma sin tener
// que preguntarselo al administrador.
//
// Por que existe: mientras el estado de los diseños, las autorizaciones vivas
// y el dinero acordado solo los vea quien administra la plataforma, la
// asimetria sigue intacta. Un colectivo que no puede responder "¿cuantas
// autorizaciones tengo vivas y hasta cuando?" no esta usando la plataforma:
// le esta pasando.
//
// Aqui va la logica y nada de dibujo, igual que expediente.js o ruta.js. La
// vista esta en PanelColectivoView.jsx.
//
//
// FRONTERA DE DATOS
// -----------------
// Las olas A y B todavia no existen (no hay catalogo.js, obra.js, marca.js ni
// licencias por niveles), asi que el panel corre contra datos simulados. Para
// que la integracion no obligue a reescribir la vista, TODA la entrada pasa
// por una sola funcion: `cargarPanel(fuente, opciones)`. Cambiar `fuente` es
// lo unico que hay que tocar el dia que haya servidor.
//
// Forma del panel, y que la sustituye de verdad:
//
//   colectivo    text                      designs.collective
//   generado     instante de la lectura    now() del servidor
//   disenos[]    { id, title, status,      designs  +  public.ficha_level(id)
//                  level, anchored }       (anchored = design_record_public(id).anchor != null)
//   licencias[]  { id, design_id, title,   public.community_statement()
//                  company, amount,        (id = requests.simulated_code,
//                  units, months,           amount = requests.agreed_fee,
//                  start, end, anchor }     start/end = accepted_at/expires_at)
//                                          anchor = verify_simulation(code).anchor,
//                                          es decir leaf_anchor('license_public', ...)
//   solicitudes[] { id, design_id, title,  my_work().requests  (public.requests
//                  company, sector,        join designs) + agreed_fee
//                  units, months,
//                  created_at, agreed_fee,
//                  needs_assembly }
//   reglamento   { min_fee, max_months,    public.sector_rules via
//                  valid_until, blocked,   collective_record(team).framework
//                  fee_bps, fee_min,
//                  fee_cap, attribution,
//                  sublicense }
//
// Lo deseable el dia de la integracion es UNA sola funcion en Postgres,
// `panel_colectivo(team)`, que devuelva este mismo jsonb de una vez. Cuatro
// RPC separadas son cuatro viajes sobre una conexion mala; el panel esta
// escrito para una. Mientras tanto, `fuente` puede componerlas.

import { NIVELES } from "./expediente.js";
import { leafHash, checkAnchor } from "./verify.js";
import { esperaTexto } from "./ruta.js";
import { fecha as fechaDia } from "./record.js";

// Clave del cache en IndexedDB. Lleva el nombre del colectivo porque una
// misma persona puede ser delegada de dos, y mezclar sus paneles seria
// mostrarle a una comunidad las autorizaciones de otra.
export const CLAVE_CACHE = "panel:";

// Dias antes del vencimiento en que una autorizacion se avisa como "por
// vencer". Un mes es el plazo con el que una comunidad todavia puede reunirse
// y decidir si renueva; una semana ya no.
export const DIAS_AVISO = 30;

// Plazo de cortesia para responder a una solicitud. No es una regla de la
// base: hoy `requests` no guarda ningun vencimiento, asi que esto es una
// convencion del panel, no una obligacion que el sistema haga cumplir. Se
// dice asi en la interfaz. Cuando `sector_rules` tenga su propio plazo, este
// numero sale de ahi y no de aqui.
export const DIAS_DE_RESPUESTA = 15;

// Meses en una tabla fija en vez de Intl: son doce cadenas, se ven igual en
// todos los navegadores y no dependen de que el telefono traiga el ICU
// completo. En un equipo barato eso no se puede dar por hecho.
export const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

// Niveles de ficha tal como los define expediente.js, mas el cero. El cero no
// esta en NIVELES porque alli un expediente sin empezar no es un nivel, pero
// en un recuento si hace falta: una obra publicada sin ficha tiene que
// aparecer en alguna fila o el total no cuadra.
export const NIVELES_PANEL = [
  { n: 0, nombre: "Sin ficha", ancla: false },
  ...NIVELES,
];

const hex = (b) => [...b].map((n) => n.toString(16).padStart(2, "0")).join("");

const numero = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const instante = (v) => {
  if (v == null || v === "") return NaN;
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : NaN;
};

// --- Formato --------------------------------------------------------------

// Separador de miles con espacio y no con coma ni punto. En el Peru conviven
// las dos notaciones y "S/ 1.250" se lee como mil doscientos cincuenta en un
// sitio y como uno con veinticinco en otro. El espacio no es ambiguo en
// ninguno de los dos, y aqui se habla de dinero de otra gente.
// Un importe ausente devuelve cadena vacia y no "S/ 0": que un colectivo no
// tenga el dato y que su autorizacion fuera gratuita son cosas distintas, y
// Number(null) vale cero, asi que el nulo hay que apartarlo a mano.
export const soles = (v) => {
  if (v == null || v === "") return "";
  const n = Number(v);
  if (!Number.isFinite(n)) return "";
  const signo = n < 0 ? "−" : "";
  return (
    signo +
    "S/ " +
    String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f")
  );
};

// Fecha larga en castellano. Acepta tanto '2026-03-03' (una fecha a secas,
// como valid_until) como un instante completo (accepted_at). El primer caso se
// delega en record.js, que ya resuelve el detalle de interpretarla al mediodia
// de Lima para que el huso no la muestre un dia antes.
export const fechaLarga = (v) => {
  if (!v) return "";
  const s = String(v);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return fechaDia(s);
  const t = instante(s);
  if (!Number.isFinite(t)) return "";
  // Lima es UTC-5 todo el año: no hay horario de verano, asi que restar cinco
  // horas y leer la fecha en UTC da el dia local exacto, sin depender de que
  // el navegador traiga la base de husos.
  const d = new Date(t - 5 * 3600000);
  return `${d.getUTCDate()} de ${MESES[d.getUTCMonth()]} de ${d.getUTCFullYear()}`;
};

// Cuando se leyeron unos datos, dicho como lo diria una persona. Lo que una
// comunidad necesita saber de su panel guardado no es la fecha exacta sino si
// sirve para decidir algo hoy, asi que los primeros dias se cuentan y solo
// despues se pasa a la fecha. Acepta milisegundos o texto, porque el cache
// guarda lo primero y el servidor manda lo segundo.
export const cuandoTexto = (v, ahora = Date.now()) => {
  const t = typeof v === "number" && Number.isFinite(v) ? v : instante(v);
  if (!Number.isFinite(t)) return "";
  const diaLima = (ms) => Math.floor((ms - 5 * 3600000) / 86400000);
  const d = diaLima(ahora) - diaLima(t);
  if (d <= 0) return "hoy";
  if (d === 1) return "ayer";
  if (d < 7) return `hace ${d} días`;
  return "el " + fechaLarga(new Date(t).toISOString());
};

// Mes al que pertenece un instante, en hora de Lima. Agrupar por el mes UTC
// mandaria una autorizacion cerrada a las 20:00 del 31 de marzo al mes de
// abril, y el colectivo cuadraria mal sus cuentas.
export const mesLima = (v) => {
  const t = instante(v);
  if (!Number.isFinite(t)) return null;
  return new Date(t - 5 * 3600000).toISOString().slice(0, 7);
};

export const mesTexto = (clave) => {
  if (typeof clave !== "string" || !/^\d{4}-\d{2}$/.test(clave)) return "";
  const [a, m] = clave.split("-");
  return `${MESES[Number(m) - 1]} de ${a}`;
};

// --- Vigencia de una autorizacion ----------------------------------------

// Cuatro estados y no dos. "Por vencer" existe porque una comunidad que se
// entera el dia del vencimiento ya no tiene tiempo de convocar asamblea, y
// "por empezar" porque una autorizacion firmada que aun no corre no es lo
// mismo que una viva: no se puede exigir atribucion de algo que no empezo.
export function vigencia(lic = {}, ahora = Date.now()) {
  const fin = instante(lic.end);
  const ini = instante(lic.start);
  if (!Number.isFinite(fin)) return { estado: "sin-plazo", dias: null };
  const dias = Math.ceil((fin - ahora) / 86400000);
  if (Number.isFinite(ini) && ahora < ini)
    return { estado: "por-empezar", dias };
  if (dias <= 0) return { estado: "vencida", dias: 0 };
  if (dias <= DIAS_AVISO) return { estado: "por-vencer", dias };
  return { estado: "vigente", dias };
}

export const VIVAS = ["vigente", "por-vencer"];

export function vigenciaTexto(v, lic = {}) {
  const hasta = fechaLarga(lic.end);
  switch (v.estado) {
    case "vigente":
      return `Vigente hasta el ${hasta}`;
    case "por-vencer":
      return `Vence el ${hasta} · quedan ${v.dias} ${v.dias === 1 ? "día" : "días"}`;
    case "vencida":
      return `Venció el ${hasta}`;
    case "por-empezar":
      return `Empieza el ${fechaLarga(lic.start)}`;
    default:
      return "Sin plazo registrado";
  }
}

// --- Espera de una solicitud ---------------------------------------------

// El reloj entra por parametro en vez de leerse dentro, al reves que
// diasDesde() de ruta.js, para que la prueba pueda fijar un dia concreto. El
// texto si se reusa de ahi: "hace 5 días" se dice igual en las dos pantallas.
export function plazoDe(sol = {}, ahora = Date.now()) {
  const desde = instante(sol.created_at);
  if (!Number.isFinite(desde) || desde > ahora)
    return { dias: null, restan: null, vencido: false, texto: "" };
  const dias = Math.floor((ahora - desde) / 86400000);
  const restan = DIAS_DE_RESPUESTA - dias;
  return { dias, restan, vencido: restan < 0, texto: esperaTexto(dias) };
}

export function plazoTexto(p) {
  if (p.dias == null) return "Sin fecha de entrada";
  if (p.vencido)
    return `Esperando ${p.texto} · pasó el plazo de ${DIAS_DE_RESPUESTA} días que nos damos para responder`;
  if (p.restan === 0) return `Esperando ${p.texto} · hoy se cumple el plazo`;
  return `Esperando ${p.texto} · quedan ${p.restan} ${p.restan === 1 ? "día" : "días"} del plazo`;
}

// --- Sellos ---------------------------------------------------------------
//
// Lenguaje llano, por decision del encargo: en el panel de la comunidad no se
// dice "preimagen", ni "hoja", ni "raiz de Merkle". Lo que se dice es
// "autorización publicada el 3 de marzo, comprobada". Los cuatro estados
// llevan icono y texto propios, nunca solo color.
export const SELLO = {
  comprobada: { tono: "verde", icono: "ok" },
  pendiente: { tono: "espera", icono: "reloj" },
  "no-cuadra": { tono: "rojo", icono: "alerta" },
  "sin-sello": { tono: "neutro", icono: "vacio" },
  comprobando: { tono: "neutro", icono: "reloj" },
};

// `comprobacion` es lo que devuelve checkAnchor: 'ok' | 'no-cuadra' |
// 'incompleto', o undefined mientras todavia se esta comprobando. Importa que
// 'incompleto' no se presente como verificado: una autorizacion registrada
// que aun no se publico es verdad a medias, y decirla entera es el punto.
export function selloTexto(anchor, comprobacion) {
  const cuando = anchor && anchor.at ? fechaLarga(anchor.at) : "";
  if (!anchor || !anchor.leaf)
    return {
      estado: "sin-sello",
      ...SELLO["sin-sello"],
      titulo: "Todavía sin constancia publicada",
      detalle:
        "Esta autorización existe en la plataforma, pero aún no se ha publicado una constancia que cualquiera pueda comprobar.",
    };
  if (comprobacion === undefined)
    return {
      estado: "comprobando",
      ...SELLO.comprobando,
      titulo: "Comprobando…",
      detalle: "Se está recalculando la constancia en este teléfono.",
    };
  if (comprobacion === "ok")
    return {
      estado: "comprobada",
      ...SELLO.comprobada,
      titulo: cuando
        ? `Autorización publicada el ${cuando}, comprobada`
        : "Autorización publicada y comprobada",
      detalle:
        "Cualquiera puede comprobar que esta autorización existió y que no se cambió después. No hace falta pedírnoslo a nosotros.",
    };
  if (comprobacion === "no-cuadra")
    return {
      estado: "no-cuadra",
      ...SELLO["no-cuadra"],
      titulo: cuando
        ? `Lo que se ve aquí no coincide con lo que se publicó el ${cuando}`
        : "Lo que se ve aquí no coincide con lo publicado",
      detalle:
        "Algún dato de esta autorización cambió después de publicarse la constancia. Avisa al representante del colectivo antes de usarla como prueba.",
    };
  return {
    estado: "pendiente",
    ...SELLO.pendiente,
    titulo: cuando
      ? `Autorización registrada el ${cuando}, aún sin publicar`
      : "Autorización registrada, aún sin publicar",
    detalle:
      "La constancia se publica junto con las del día. Hasta entonces la autorización vale, pero todavía no se puede comprobar desde fuera.",
  };
}

// Comprueba todos los sellos del panel. Es calculo local: no sale ni una
// peticion a la red, asi que corre igual con el telefono sin señal. Por eso
// tambien se hace aqui y no en el servidor: un servidor que dijera "esta
// comprobado" no probaria nada.
//
// Lo que se comprueba hoy es que la constancia guardada sube hasta la raiz
// publicada. Recalcular la preimagen de la licencia desde los datos vivos,
// como hace record.js con el acta, pide un gemelo en JavaScript de
// public_payload() que todavia no existe: queda anotado, no fingido.
export async function comprobarSellos(panel, comprobar = checkAnchor) {
  const out = {};
  for (const lic of panel?.licencias || []) {
    if (!lic.anchor) continue;
    out[lic.id] = await comprobar(
      lic.anchor,
      lic.anchor.kind,
      lic.anchor.subject,
      lic.anchor.preimage,
    );
  }
  return out;
}

// --- Resumen --------------------------------------------------------------

// Todo el recuento en una sola pasada y en un solo sitio: si el titular y el
// detalle salieran de calculos distintos podrian discrepar, y un panel que se
// contradice a si mismo no sirve para discutir con nadie.
export function resumen(panel, ahora = Date.now(), meses = 6) {
  const p = panel || vacio();

  const porNivel = NIVELES_PANEL.map((nv) => {
    const dentro = p.disenos.filter((d) => numero(d.level) === nv.n);
    return {
      n: nv.n,
      nombre: nv.nombre,
      ancla: nv.ancla,
      cuantos: dentro.length,
      anclados: dentro.filter((d) => d.anchored).length,
    };
  });

  const licencias = p.licencias.map((l) => ({ ...l, vig: vigencia(l, ahora) }));
  const vivas = licencias.filter((l) => VIVAS.includes(l.vig.estado));

  // Ingresos por mes. Se recorren los ultimos `meses` aunque esten en cero:
  // un mes sin autorizaciones es informacion, y saltarselo haria creer que el
  // de al lado fue el siguiente.
  const ahoraLima = new Date(ahora - 5 * 3600000);
  const claves = [];
  for (let i = meses - 1; i >= 0; i--) {
    const d = new Date(
      Date.UTC(ahoraLima.getUTCFullYear(), ahoraLima.getUTCMonth() - i, 1),
    );
    claves.push(d.toISOString().slice(0, 7));
  }
  const porMes = claves.map((clave) => {
    const dentro = licencias.filter((l) => mesLima(l.start) === clave);
    return {
      clave,
      nombre: mesTexto(clave),
      total: dentro.reduce((s, l) => s + numero(l.amount), 0),
      cuantas: dentro.length,
    };
  });

  const solicitudes = p.solicitudes.map((s) => ({
    ...s,
    plazo: plazoDe(s, ahora),
  }));
  const sinCotizar = solicitudes.filter((s) => s.agreed_fee == null);
  const cotizadas = solicitudes.filter((s) => s.agreed_fee != null);

  return {
    colectivo: p.colectivo,
    disenos: {
      total: p.disenos.length,
      porNivel,
      anclados: p.disenos.filter((d) => d.anchored).length,
      completos: p.disenos.filter((d) => numero(d.level) >= 3).length,
    },
    licencias: {
      lista: licencias,
      total: licencias.length,
      vivas: vivas.length,
      porVencer: licencias.filter((l) => l.vig.estado === "por-vencer").length,
      vencidas: licencias.filter((l) => l.vig.estado === "vencida").length,
      sinPublicar: licencias.filter((l) => !l.anchor || !l.anchor.tx).length,
    },
    dinero: {
      // SHINAN no registra el pago: registra lo acordado. Llamar "cobrado" a
      // esto seria decirle a una comunidad que tiene un dinero que quiza no
      // ha llegado. Se dice "acordado", y el panel lo aclara en una linea.
      acordado: licencias.reduce((s, l) => s + numero(l.amount), 0),
      acordadoVivo: vivas.reduce((s, l) => s + numero(l.amount), 0),
      cotizado: cotizadas.reduce((s, l) => s + numero(l.agreed_fee), 0),
      porMes,
    },
    solicitudes: {
      lista: solicitudes,
      total: solicitudes.length,
      esperando: sinCotizar.length,
      cotizadas: cotizadas.length,
      vencidas: solicitudes.filter((s) => s.plazo.vencido).length,
      asamblea: solicitudes.filter((s) => s.needs_assembly).length,
    },
    reglamento: p.reglamento,
  };
}

// --- Normalizacion --------------------------------------------------------

const vacio = () => ({
  colectivo: "",
  generado: null,
  disenos: [],
  licencias: [],
  solicitudes: [],
  reglamento: null,
});

// jsonb_agg devuelve NULL, no '[]', cuando no agrega nada: my_work() ya lo
// hace con 'requests' y 'designs'. Si eso llegara crudo a la vista, el panel
// de un colectivo recien llegado reventaria en vez de decir "todavia no hay
// nada". Tambien se descarta toda fila sin id: sin id no se puede enlazar a
// su ficha publica ni cruzarla con su sello.
export function normalizarPanel(crudo) {
  const c = crudo || {};
  const filas = (a) =>
    (Array.isArray(a) ? a : []).filter((x) => x && x.id != null);
  return {
    colectivo: typeof c.colectivo === "string" ? c.colectivo : "",
    generado: c.generado || null,
    disenos: filas(c.disenos).map((d) => ({
      ...d,
      level: numero(d.level),
      anchored: !!d.anchored,
    })),
    licencias: filas(c.licencias).map((l) => ({
      ...l,
      amount: l.amount == null ? null : numero(l.amount),
      anchor: l.anchor || null,
    })),
    solicitudes: filas(c.solicitudes).map((s) => ({
      ...s,
      agreed_fee: s.agreed_fee == null ? null : numero(s.agreed_fee),
      needs_assembly: !!s.needs_assembly,
    })),
    reglamento: c.reglamento || null,
  };
}

// --- Cache en IndexedDB ---------------------------------------------------
//
// El panel se guarda entero y se pinta desde el cache antes de pedir nada. En
// un telefono con mala señal, ver el panel de ayer al instante vale mas que
// ver una rueda girando hasta que la conexion decida. Lo que no se hace es
// disimularlo: la vista dice de cuando son los datos.
//
// Se usa idb-keyval directamente, como store.js, y no store.js, porque alli
// save() escribe por id suelto y local() filtra por `state`: meter el panel
// en ese mismo almacen lo haria aparecer entre los borradores. El almacen
// entra por parametro para que las pruebas puedan pasar un Map.
export const almacenIDB = {
  async get(clave) {
    const { get } = await import("idb-keyval");
    return get(clave);
  },
  async set(clave, valor) {
    const { set } = await import("idb-keyval");
    return set(clave, valor);
  },
};

const claveDe = (colectivo) => CLAVE_CACHE + (colectivo || "");

// IndexedDB falla en navegacion privada y en algunos WebView. Un panel sin
// cache sigue sirviendo; uno que revienta al abrirse, no.
export async function leerCache({ colectivo, almacen = almacenIDB } = {}) {
  try {
    const guardado = await almacen.get(claveDe(colectivo));
    if (!guardado || !guardado.panel) return null;
    return {
      panel: normalizarPanel(guardado.panel),
      guardadoEn: guardado.guardadoEn || null,
    };
  } catch {
    return null;
  }
}

const hayRed = () =>
  typeof navigator === "undefined" || navigator.onLine !== false;

// La unica puerta de entrada de datos del panel.
//
// Devuelve siempre un panel que la vista puede pintar, mas de donde salio:
//   'red'    recien leido del servidor y ya guardado en el telefono
//   'cache'  lo guardado la ultima vez, porque no hay red o fallo la lectura
//   'vacio'  no hay ni lo uno ni lo otro
//
// Nunca lanza. Una pantalla que se cae porque la conexion se corto a la mitad
// es justo lo que no puede pasar aqui.
export async function cargarPanel(fuente = fuenteSimulada, opciones = {}) {
  const {
    colectivo = "",
    almacen = almacenIDB,
    ahora = Date.now(),
    enLinea = hayRed(),
  } = opciones;
  const guardado = await leerCache({ colectivo, almacen });

  if (!enLinea)
    return {
      panel: guardado ? guardado.panel : vacio(),
      origen: guardado ? "cache" : "vacio",
      guardadoEn: guardado ? guardado.guardadoEn : null,
      error: "",
    };

  try {
    const panel = normalizarPanel(await fuente(colectivo, ahora));
    try {
      await almacen.set(claveDe(colectivo), { panel, guardadoEn: ahora });
    } catch {
      // Guardar es un lujo; mostrar no. Si el almacen no deja escribir, el
      // panel se enseña igual y la proxima visita volvera a pedirlo.
    }
    return { panel, origen: "red", guardadoEn: ahora, error: "" };
  } catch {
    return {
      panel: guardado ? guardado.panel : vacio(),
      origen: guardado ? "cache" : "vacio",
      guardadoEn: guardado ? guardado.guardadoEn : null,
      error:
        "No se pudo actualizar el panel. Lo que ves es lo último que se guardó en este teléfono.",
    };
  }
}

// --- Fuente simulada ------------------------------------------------------
//
// Datos de muestra de un colectivo con algo de recorrido, para poder construir
// y probar el panel antes de que existan las olas A y B. Las fechas se
// fabrican alrededor de `ahora` para que las cuatro situaciones (vigente, por
// vencer, vencida, sin publicar) se vean siempre, en vez de caducar solas en
// unos meses.
//
// Las constancias se calculan con leafHash() de verify.js, la misma funcion
// que usa la verificacion: asi el sello verde del panel es verde porque
// cuadra de verdad, no porque este pintado. Un lote de una sola constancia
// tiene la raiz igual a la hoja y el camino vacio, que es lo que ocurre
// tambien en la base cuando el dia trae un solo hecho que probar.
//
// NO hay ninguna muestra con el sello rojo a proposito. En este sistema el
// rojo solo aparece si alguien cambio un dato en origen despues de publicar:
// fabricarlo seria producir prueba de algo que no ocurrio, justo lo que el
// proyecto se niega a hacer con las muestras demo0-demo5. selloTexto() y las
// pruebas si cubren el caso rojo; la muestra no lo finge.

const dia = 86400000;

const MUESTRA_DISENOS = [
  ["7c2f1a84-3b5e-4d61-9a07-2e8f4b0c1d93", "Cauce de la quebrada", 3, true],
  ["1b9e4c70-82a3-4f15-b6d8-5c0a7e39f412", "Ojo del yacumama", 3, true],
  ["a3d05e61-47c9-4b82-8e13-6f2b9d04a785", "Camino de la anaconda", 2, false],
  ["5e81b2c9-0d64-4a37-91fb-8c5e2a74d063", "Rombos del alto Ucayali", 2, false],
  ["9f47a308-6e21-4c5d-b094-3a7d1f62e8b5", "Trama de chambira", 1, false],
  ["6d3c8b50-91f7-4a26-8d05-2b7e4c91a638", "Hoja de bijao", 0, false],
];

// id de la licencia, diseño, empresa, importe, dias hasta el inicio (negativo
// = ya empezo), meses de vigencia, y si su constancia ya se publico.
const MUESTRA_LICENCIAS = [
  [
    "c41d8f2a-70b6-4e39-85c1-9d0a3f7b2e64",
    0, "Hilo Andino S.A.C.", 3200, -95, 12, 600, true,
  ],
  [
    "2a6b9d14-5c83-4f70-a1e6-7b4d0c29f835",
    1, "Kené Studio E.I.R.L.", 1800, -348, 12, 1200, true,
  ],
  [
    "8e05f371-2d49-4b68-93ac-1f7b0e65d824",
    0, "Telar del Norte S.R.L.", 900, -500, 6, 300, true,
  ],
  [
    "4f72a9c6-83d1-4e05-b72f-6a90c3e17b45",
    2, "Bordados Pucallpa S.A.C.", 2400, -2, 18, 800, false,
  ],
];

const MUESTRA_SOLICITUDES = [
  [
    "b7e3d920-5a16-4c84-91d7-0e62f8a35c91",
    0, "Telares del Sur S.A.C.", "Moda y textiles", 400, 12, 3, null, false,
  ],
  [
    "3c90e458-7b21-4d6f-a053-8e1c42b70d96",
    1, "Marca Río Verde", "Moda y textiles", 150, 6, 21, null, false,
  ],
  [
    "e2148a73-6c05-49b1-8f3d-07a9b541e268",
    2, "Andes Textil S.A.", "Moda y textiles", 900, 12, 6, 2600, false,
  ],
  [
    "d5061f82-39c7-4a50-b8e1-24f7c096a3b7",
    0, "Casa Amazonia S.A.C.", "Moda y textiles", 5000, 36, 9, null, true,
  ],
];

export const MUESTRA_REGLAMENTO = {
  min_fee: 800,
  max_months: 12,
  valid_until: "2027-06-30",
  blocked: ["Minería", "Actividad política"],
  forbidden: ["Uso ceremonial fuera de la comunidad"],
  attribution: true,
  sublicense: false,
  fee_bps: 1500,
  fee_min: 150,
  fee_cap: 900,
};

export const COLECTIVO_MUESTRA = "Taller del río";

export async function fuenteSimulada(colectivo = "", ahora = Date.now()) {
  const nombre = colectivo || COLECTIVO_MUESTRA;
  const disenos = MUESTRA_DISENOS.map(([id, title, level, anchored]) => ({
    id,
    title,
    status: "approved",
    level,
    anchored,
  }));

  const licencias = [];
  for (const [
    id, iObra, company, amount, desdeDias, meses, units, publicada,
  ] of MUESTRA_LICENCIAS) {
    const start = ahora + desdeDias * dia;
    const end = start + meses * 30 * dia;
    const obra = disenos[iObra];
    // Misma forma que public_payload(): diseño, unidades, meses y los dos
    // instantes en milisegundos. Los milisegundos y no el texto ISO, porque
    // asi lo fija anchor.sql y un cambio de formato invalidaria constancias
    // ya emitidas.
    const preimage = [obra.id, units, meses, start, end].join("|");
    const leaf = hex(await leafHash("license_public", id, preimage));
    licencias.push({
      id,
      design_id: obra.id,
      title: obra.title,
      company,
      amount,
      units,
      months: meses,
      start: new Date(start).toISOString(),
      end: new Date(end).toISOString(),
      anchor: {
        leaf,
        proof: [],
        root: leaf,
        tx: publicada ? "0x" + "7a".repeat(32) : null,
        chain: 84532,
        at: new Date(start).toISOString(),
        kind: "license_public",
        subject: id,
        preimage,
      },
    });
  }

  const solicitudes = MUESTRA_SOLICITUDES.map(
    ([id, iObra, company, sector, units, months, haceDias, fee, asamblea]) => ({
      id,
      design_id: disenos[iObra].id,
      title: disenos[iObra].title,
      company,
      sector,
      units,
      months,
      created_at: new Date(ahora - haceDias * dia).toISOString(),
      agreed_fee: fee,
      needs_assembly: asamblea,
    }),
  );

  return {
    colectivo: nombre,
    generado: new Date(ahora).toISOString(),
    disenos,
    licencias,
    solicitudes,
    reglamento: MUESTRA_REGLAMENTO,
  };
}
