// Panel de la marca. Lo que una empresa licenciataria necesita para cumplir y
// para demostrar que cumple: que licencias tiene, que permite cada una, cuando
// vencen, y un certificado que pueda ensenar a su cliente o a una auditoria.
//
// Por que la logica vive aqui y no en la vista: el calculo de vigencia y de
// avisos es lo unico que puede equivocarse de forma cara (una marca que se
// entera de un vencimiento tarde queda usando un diseno sin permiso), asi que
// tiene que poder probarse sin navegador.
//
// ------------------------------------------------------------------------
// FRONTERA DE DATOS
// ------------------------------------------------------------------------
// `cargarPanel()` es la UNICA funcion que produce datos. Hoy devuelve una
// cartera simulada porque los modulos de catalogo y de licencias por niveles
// (encargos 02 a 04) todavia no existen en el repo. La integracion con
// Supabase se hace cambiando solo esta funcion: la vista no sabe de donde
// vienen las filas.
//
// Forma de una fila (contrato que la consulta real debe respetar):
//
//   {
//     codigo:      uuid,    // requests.simulated_code · es el /?licencia=<uuid>
//     design_id:   uuid,    // designs.id
//     titulo:      text,    // designs.title
//     colectivo:   text,    // designs.collective
//     pueblo:      text,    // fichas.people  (encargo de ficha; opcional)
//     region:      text,    // designs.region
//     empresa:     text,    // requests.company
//     territorio:  text,    // requests.territory
//     prendas:     int,     // requests.units
//     meses:       int,     // requests.months
//     uso:         text,    // requests.purpose
//     atribucion:  bool,    // sector_rules.attribution_required
//     sublicencia: bool,    // sector_rules.sublicense_allowed
//     vetados:     text[],  // sector_rules.forbidden_uses
//     inicio:      ISO,     // requests.accepted_at
//     fin:         ISO,     // requests.expires_at
//     marco_hasta: date,    // sector_rules.valid_until  (puede ser null)
//     revocada_en: ISO|null,// revocations.at
//     simulado:    bool,    // true mientras no haya base detras
//     anchor: null | {      // igual que lo devuelve public.verify_simulation
//       kind, subject, preimage, leaf, root, tx, chain, proof[]
//     }
//   }
//
// Sustituto real: una funcion `public.brand_portfolio()` (SECURITY DEFINER,
// stable) que una `requests` con `designs`, `sector_rules`, `revocations`,
// `consent_leaves` y `anchors`, filtrando por `requests.buyer = auth.uid()`,
// y que devuelva el bloque `anchor` con el mismo jsonb que ya arma
// `public.verify_simulation(code)` en anchor.sql. Es decir:
//
//   cargarPanel({ client }) -> client.rpc('brand_portfolio')
//
// No se eligio `select` sobre las tablas porque el bloque `anchor` exige un
// join con `consent_leaves`, que no es legible por `authenticated`: tiene que
// salir de una funcion SECURITY DEFINER, como ya ocurre con la verificacion
// publica.

import { passportPath, validId } from "./passport.js";
import { leafHash } from "./verify.js";

// --- Avisos de vencimiento -----------------------------------------------
// 90 y 30 dias, no 30 y 7. Renovar no es apretar un boton: exige acuerdo del
// colectivo y, si el uso excede el reglamento, una asamblea. Una asamblea
// comunal no se convoca en una semana, asi que un aviso a 30 dias llega tarde
// para renovar y solo sirve para anunciar el corte. El primer aviso a 90 dias
// deja margen para convocar; el de 30 ya es urgencia.
export const UMBRALES = { aviso: 90, urgente: 30 };

const DIA = 86400000;

// Cada estado lleva etiqueta y tono. El tono es una pista visual, nunca la
// senal unica: la vista pinta ademas icono y texto, porque hay quien no
// distingue el oxido del verde.
export const ESTADOS = {
  futura: { etiqueta: "Aún no empieza", tono: "neutro" },
  vigente: { etiqueta: "Vigente", tono: "verde" },
  porVencer: { etiqueta: "Por vencer", tono: "oxido" },
  urgente: { etiqueta: "Vence muy pronto", tono: "oxido" },
  vencida: { etiqueta: "Vencida", tono: "rojo" },
  revocada: { etiqueta: "Revocada por el colectivo", tono: "rojo" },
};

// Dias enteros que faltan. Se redondea hacia arriba para que "faltan 0 dias"
// signifique vencida y no "vence en algun momento de hoy": el redondeo a la
// baja haria desaparecer el ultimo dia de uso legitimo.
export const diasHasta = (fin, ahora = Date.now()) =>
  Math.ceil((Date.parse(fin) - ahora) / DIA);

export function estadoDe(lic, ahora = Date.now()) {
  const inicio = Date.parse(lic.inicio),
    fin = Date.parse(lic.fin);
  // La revocacion manda sobre el plazo: una licencia revocada no es vigente
  // aunque le queden meses, y decir "vigente" ahi seria el error mas caro.
  const clave =
    lic.revocada_en && Date.parse(lic.revocada_en) <= ahora
      ? "revocada"
      : !Number.isFinite(inicio) || !Number.isFinite(fin)
        ? "vencida"
        : ahora < inicio
          ? "futura"
          : ahora >= fin
            ? "vencida"
            : diasHasta(lic.fin, ahora) <= UMBRALES.urgente
              ? "urgente"
              : diasHasta(lic.fin, ahora) <= UMBRALES.aviso
                ? "porVencer"
                : "vigente";
  return { clave, ...ESTADOS[clave], dias: diasHasta(lic.fin, ahora), inicio, fin };
}

export const estaActiva = (clave) =>
  clave === "vigente" || clave === "porVencer" || clave === "urgente";

// Orden de los avisos: primero lo que ya rompe el uso, despues lo que lo va a
// romper. Dentro de cada grupo, lo que vence antes.
const PESO = { revocada: 0, vencida: 1, urgente: 2, marco: 3, porVencer: 4 };

// Avisos accionables, no un recuento. Cada uno dice que licencia, que pasa y
// que queda por hacer.
export function avisos(licencias = [], ahora = Date.now()) {
  const salida = [];
  for (const lic of licencias) {
    const e = estadoDe(lic, ahora);
    if (e.clave === "revocada")
      salida.push({
        clave: "revocada",
        tono: "rojo",
        codigo: lic.codigo,
        titulo: `«${lic.titulo}» fue revocada por ${lic.colectivo}`,
        detalle:
          "Cesa la autorización. Retira el estampado de la producción en curso y habla con el colectivo.",
        dias: e.dias,
      });
    else if (e.clave === "vencida")
      salida.push({
        clave: "vencida",
        tono: "rojo",
        codigo: lic.codigo,
        titulo: `«${lic.titulo}» venció hace ${Math.abs(e.dias)} días`,
        detalle:
          "El plazo terminó. Usar el diseño a partir de aquí ya no está autorizado.",
        dias: e.dias,
      });
    else if (e.clave === "urgente" || e.clave === "porVencer")
      salida.push({
        clave: e.clave,
        tono: "oxido",
        codigo: lic.codigo,
        titulo: `«${lic.titulo}» vence en ${e.dias} días`,
        detalle:
          e.clave === "urgente"
            ? "Quedan menos de un mes. Si la renovación necesita asamblea, ya no da tiempo: pídela hoy."
            : "Buen momento para pedir la renovación: el colectivo puede necesitar convocar asamblea.",
        dias: e.dias,
      });

    // Aviso propio, y el menos evidente: el reglamento del colectivo puede
    // caducar antes que la licencia. Cuando eso pasa la licencia sigue en
    // plazo pero el marco que la respalda ya no esta vigente, y una auditoria
    // lo va a mirar. No se puede deducir del estado de la licencia sola.
    const marco = lic.marco_hasta ? Date.parse(lic.marco_hasta + "T12:00:00-05:00") : NaN;
    if (
      estaActiva(e.clave) &&
      Number.isFinite(marco) &&
      marco < e.fin &&
      marco - ahora <= UMBRALES.aviso * DIA
    )
      salida.push({
        clave: "marco",
        tono: "oxido",
        codigo: lic.codigo,
        titulo: `El reglamento de ${lic.colectivo} caduca antes que esta licencia`,
        detalle:
          "La licencia sigue en plazo, pero el marco aprobado por la asamblea vence antes. Conviene confirmar con el colectivo que lo renovará.",
        dias: Math.ceil((marco - ahora) / DIA),
      });
  }
  return salida.sort(
    (a, b) => PESO[a.clave] - PESO[b.clave] || a.dias - b.dias,
  );
}

export function resumen(licencias = [], ahora = Date.now()) {
  const cuenta = {
    total: licencias.length,
    vigentes: 0,
    porVencer: 0,
    vencidas: 0,
    revocadas: 0,
  };
  // Las cuatro casillas suman el total: cada licencia cae en una sola. Las que
  // todavia no empiezan cuentan como vigentes porque el permiso ya esta
  // concedido y lo que la marca necesita saber es que no le falta ninguno; en
  // la tarjeta el estado si se distingue ("Aun no empieza").
  for (const lic of licencias) {
    const { clave } = estadoDe(lic, ahora);
    if (clave === "vigente" || clave === "futura") cuenta.vigentes++;
    else if (clave === "porVencer" || clave === "urgente") cuenta.porVencer++;
    else if (clave === "revocada") cuenta.revocadas++;
    else cuenta.vencidas++;
  }
  return cuenta;
}

// --- Alcance --------------------------------------------------------------
// Que autoriza exactamente, en frases cerradas. Las prohibiciones van en la
// misma lista que los permisos: una marca que lee solo la mitad de su licencia
// es justo la que termina sublicenciando sin saber que no podia.
export function alcance(lic = {}) {
  const puntos = [
    { permite: true, texto: `Uso en ${lic.territorio || "territorio no indicado"}` },
    {
      permite: true,
      texto: `Hasta ${lic.prendas} prendas durante ${lic.meses} meses`,
    },
    { permite: true, texto: lic.uso || "Uso no detallado en la solicitud" },
    {
      permite: !!lic.atribucion,
      texto: lic.atribucion
        ? `Atribución obligatoria a ${lic.colectivo}`
        : "La atribución no es exigida por el reglamento",
    },
    {
      permite: !!lic.sublicencia,
      texto: lic.sublicencia
        ? "Se permite sublicenciar"
        : "No se permite sublicenciar ni ceder la licencia",
    },
    { permite: false, texto: "No se autoriza modificar el diseño" },
    {
      permite: false,
      texto: "No se transfiere la titularidad: el colectivo la conserva",
    },
  ];
  for (const uso of lic.vetados || [])
    puntos.push({ permite: false, texto: `Uso vetado por la asamblea: ${uso}` });
  return puntos;
}

// --- Prueba ---------------------------------------------------------------
// Gemela en JavaScript de public.public_payload (anchor.sql). Se reconstruye
// aqui a partir de lo que el certificado muestra y se compara con la preimagen
// anclada: asi un servidor que cambiara un dato al vuelo no podria
// presentarlo como anclado. Mismo criterio que record.js.
//
// Reproduce concat_ws, que omite los nulos; design_id lleva coalesce a cadena
// vacia en SQL, asi que aqui nunca se omite. Los instantes van en milisegundos
// epoch porque asi los graba el servidor: en texto ISO, un cambio de formato
// romperia pruebas ya emitidas.
const ms = (t) => {
  const n = Date.parse(t);
  return Number.isFinite(n) ? String(Math.floor(n)) : null;
};

export const licenciaPublicaPreimage = (lic = {}) =>
  [
    lic.design_id == null ? "" : String(lic.design_id),
    lic.prendas == null ? null : String(lic.prendas),
    lic.meses == null ? null : String(lic.meses),
    ms(lic.inicio),
    ms(lic.fin),
  ]
    .filter((v) => v !== null)
    .join("|");

// El explorador se duplica aqui porque PassportView.jsx no exporta su tabla y
// no es un archivo que este encargo pueda tocar. Si alguna vez se unifican,
// este es el sitio que sobra.
export const EXPLORADOR = {
  8453: "https://basescan.org/tx/",
  84532: "https://sepolia.basescan.org/tx/",
};

export const enlaceExplorador = (chain, tx) =>
  EXPLORADOR[chain] && /^0x[a-f\d]{64}$/i.test(tx || "")
    ? EXPLORADOR[chain] + tx
    : null;

export const RED = { 8453: "Base", 84532: "Base Sepolia" };

export const enlaceVerificacion = (codigo, origen) => {
  if (!validId(codigo)) return null;
  const ruta = passportPath(codigo, true);
  return origen ? new URL(ruta, origen).href : ruta;
};

// --- Certificado ----------------------------------------------------------
// Lo que el certificado NO acredita. Va impreso dentro del propio certificado,
// no en una nota al pie de la aplicacion: el papel viaja solo, y un documento
// que afirma de mas es peor que ninguno. Sale de ANCLAJE.md, seccion Limites.
export const LIMITES = [
  "Prueba que estos datos existían en la fecha indicada y que no se alteraron después. Nada más.",
  "No prueba que el consentimiento fuera informado: prueba que alguien firmó, no que entendió.",
  "No prueba que quien autorizó tuviera mandato del colectivo. Eso lo sostiene el expediente de acreditación, no la cadena.",
  "No prueba que el pago ocurriera.",
  "No impide la copia por parte de terceros.",
  "No acredita la atribución efectiva en el producto final, que es responsabilidad de la empresa.",
];

// El pasaporte digital de producto de la UE llega por acto delegado hacia
// finales de 2027. Mientras no este publicado, cualquier frase que suene a
// "cumple el DPP" es una promesa que no se puede sostener. Se dice lo que el
// documento es, y se deja al lector sacar la consecuencia.
export const NOTA_UE =
  "El reglamento europeo de pasaporte digital de producto para textiles aún no tiene acto delegado publicado. Este certificado documenta el origen autorizado del diseño; no constituye ni acredita cumplimiento de esa norma.";

// Arma el certificado de uso autorizado. Deliberadamente no incluye el importe
// acordado: la hoja anclada que lo respalda es `license_public`, que lo omite,
// y el certificado se ensena a terceros. Un certificado con el precio dentro
// obligaria a la marca a elegir entre probar su origen y guardar su contrato.
export function certificado(lic, { ahora = Date.now(), origen } = {}) {
  if (!lic) return null;
  const estado = estadoDe(lic, ahora);
  const preimagen = licenciaPublicaPreimage(lic);
  return {
    codigo: lic.codigo,
    diseno: { id: lic.design_id, titulo: lic.titulo, region: lic.region },
    comunidad: { colectivo: lic.colectivo, pueblo: lic.pueblo },
    empresa: lic.empresa,
    autoriza: alcance(lic),
    desde: lic.inicio,
    hasta: lic.fin,
    estado,
    verificacion: enlaceVerificacion(lic.codigo, origen),
    prueba: lic.anchor
      ? {
          hoja: lic.anchor.leaf,
          raiz: lic.anchor.root,
          tx: lic.anchor.tx,
          chain: lic.anchor.chain,
          red: RED[lic.anchor.chain] || "Red desconocida",
          explorador: enlaceExplorador(lic.anchor.chain, lic.anchor.tx),
          preimagen,
          // Que la preimagen reconstruida coincida es condicion necesaria para
          // el sello verde; la suficiente la pone checkAnchor en la vista.
          coincide: lic.anchor.preimage === preimagen,
          pasos: Array.isArray(lic.anchor.proof) ? lic.anchor.proof.length : 0,
        }
      : null,
    simulado: !!lic.simulado,
    limites: LIMITES,
    notaUE: NOTA_UE,
  };
}

// --- Filtros --------------------------------------------------------------
export const FILTROS = [
  ["todas", "Todas"],
  ["activas", "Vigentes"],
  ["avisos", "Con aviso"],
  ["cerradas", "Vencidas o revocadas"],
];

export function filtrar(licencias = [], filtro = "todas", ahora = Date.now()) {
  if (filtro === "todas") return licencias;
  return licencias.filter((lic) => {
    const { clave } = estadoDe(lic, ahora);
    if (filtro === "activas") return estaActiva(clave) || clave === "futura";
    if (filtro === "avisos") return clave === "urgente" || clave === "porVencer";
    return clave === "vencida" || clave === "revocada";
  });
}

// Lo que vence antes, arriba. Lo roto, primero del todo: una marca entra al
// panel a ver si tiene un problema, no a leer su historial.
export const ordenar = (licencias = [], ahora = Date.now()) =>
  [...licencias].sort((a, b) => {
    const ea = estadoDe(a, ahora),
      eb = estadoDe(b, ahora);
    const rotas = (e) => (e.clave === "revocada" || e.clave === "vencida" ? 0 : 1);
    return rotas(ea) - rotas(eb) || ea.fin - eb.fin;
  });

// --- Datos simulados ------------------------------------------------------
// Las fechas son relativas a `ahora` a proposito: una cartera con fechas fijas
// se ve entera vencida a los pocos meses y el panel deja de demostrar sus
// propios estados. Asi siempre hay una vigente, una por vencer, una urgente,
// una vencida y una revocada.
const CARTERA = [
  {
    codigo: "0b6f4a1e-5c3d-4a7b-9e21-7d8c4f0a91b3",
    design_id: "3f2a9c74-18be-4d55-a0c7-6b51e9d2f480",
    titulo: "Ronin kene · cauce de la quebrada",
    colectivo: "Taller del río Ucayali",
    pueblo: "Shipibo-konibo",
    region: "Ucayali",
    territorio: "Perú y Unión Europea",
    prendas: 1200,
    meses: 18,
    uso: "Estampado en una cápsula de camisería de algodón, temporada otoño.",
    atribucion: true,
    sublicencia: false,
    vetados: ["Ropa interior", "Uniformes militares"],
    desdeDias: -120,
    hastaDias: 420,
    marcoDias: 900,
  },
  {
    codigo: "6c1d8e30-24af-4b19-8f52-c3a7b60d1e94",
    design_id: "9d4c7b21-6e0a-4f38-b5d9-21ca3e87f065",
    titulo: "Cushma · bandas del Perené",
    colectivo: "Asociación de mujeres artesanas asháninkas",
    pueblo: "Asháninka",
    region: "Junín",
    territorio: "Perú",
    prendas: 400,
    meses: 12,
    uso: "Banda decorativa en bolsos de lona para una colección de verano.",
    atribucion: true,
    sublicencia: false,
    vetados: [],
    desdeDias: -305,
    hastaDias: 60,
    // El marco caduca antes que la licencia: dispara el aviso de reglamento.
    marcoDias: 40,
  },
  {
    codigo: "a27e5f09-7b41-4c86-93d2-0e5a8c1b7d36",
    design_id: "5e8b2a17-3c90-4d61-8a74-b2f6c04e9d18",
    titulo: "Meandro doble · memoria del agua",
    colectivo: "Taller del río Ucayali",
    pueblo: "Shipibo-konibo",
    region: "Ucayali",
    territorio: "Perú",
    prendas: 250,
    meses: 6,
    uso: "Forro interior de chaquetas, edición numerada.",
    atribucion: true,
    sublicencia: false,
    vetados: ["Publicidad de bebidas alcohólicas"],
    desdeDias: -160,
    hastaDias: 20,
    marcoDias: 700,
  },
  {
    codigo: "e40b9c62-1d57-4a83-b6e0-8f24a7c35d91",
    design_id: "7a1f6d48-9b25-4e03-85c6-1d93b7e206af",
    titulo: "Greca escalonada · arena del río",
    colectivo: "Colectivo Shawi de Balsapuerto",
    pueblo: "Shawi",
    region: "Loreto",
    territorio: "Perú",
    prendas: 300,
    meses: 9,
    uso: "Estampado en pañuelos de seda para una tienda de museo.",
    atribucion: true,
    sublicencia: false,
    vetados: [],
    desdeDias: -400,
    hastaDias: -35,
    marcoDias: 500,
  },
  {
    codigo: "b85c2d71-6f39-4e04-9a1b-3c7d05e8f92a",
    design_id: "2c9e4b83-5a16-4d72-b8f0-9e13a6c5407d",
    titulo: "Rombo ceremonial · noche azul",
    colectivo: "Comunidad nativa de Paoyhan",
    pueblo: "Shipibo-konibo",
    region: "Ucayali",
    territorio: "Perú",
    prendas: 150,
    meses: 12,
    uso: "Estampado en una línea de mantas tejidas a máquina.",
    atribucion: true,
    sublicencia: false,
    vetados: ["Souvenirs de uso ritual"],
    desdeDias: -200,
    hastaDias: 165,
    marcoDias: 600,
    revocadaDias: -12,
  },
];

const iso = (ahora, dias) => new Date(ahora + dias * DIA).toISOString();
const fechaSola = (ahora, dias) => iso(ahora, dias).slice(0, 10);
const hex = (b) => [...b].map((n) => n.toString(16).padStart(2, "0")).join("");

// `cargarPanel` es la unica puerta de datos. Acepta `cargar` para que la
// integracion (o una prueba) la sustituya sin tocar la vista:
//   <PanelMarca cargar={() => client.rpc('brand_portfolio')} />
export async function cargarPanel({
  empresa = "Atelier Mapacho SAC",
  ahora = Date.now(),
  cargar,
} = {}) {
  if (typeof cargar === "function") return cargar({ empresa, ahora });
  const filas = [];
  for (const base of CARTERA) {
    const lic = {
      codigo: base.codigo,
      design_id: base.design_id,
      titulo: base.titulo,
      colectivo: base.colectivo,
      pueblo: base.pueblo,
      region: base.region,
      empresa,
      territorio: base.territorio,
      prendas: base.prendas,
      meses: base.meses,
      uso: base.uso,
      atribucion: base.atribucion,
      sublicencia: base.sublicencia,
      vetados: base.vetados,
      inicio: iso(ahora, base.desdeDias),
      fin: iso(ahora, base.hastaDias),
      marco_hasta: fechaSola(ahora, base.marcoDias),
      revocada_en:
        base.revocadaDias == null ? null : iso(ahora, base.revocadaDias),
      simulado: true,
      anchor: null,
    };
    // El anclaje simulado es un arbol de una sola hoja: la raiz ES la hoja y
    // la prueba esta vacia, asi que checkAnchor() recorre el mismo camino que
    // con una licencia real y el panel ejerce de verdad la verificacion. La
    // transaccion es inventada, y por eso cada fila va marcada `simulado`: la
    // vista nunca dice "anclado en cadena" sobre estos datos ni ofrece el
    // enlace al explorador como enlace. Anclar de mentira y presentarlo como
    // prueba seria exactamente lo que este proyecto existe para no hacer.
    const preimagen = licenciaPublicaPreimage(lic);
    const hoja = hex(await leafHash("license_public", lic.codigo, preimagen));
    lic.anchor = {
      kind: "license_public",
      subject: lic.codigo,
      preimage: preimagen,
      leaf: hoja,
      root: hoja,
      proof: [],
      tx: "0x" + hoja,
      chain: 84532,
      at: iso(ahora, base.desdeDias),
    };
    filas.push(lic);
  }
  return filas;
}

export { CARTERA as CARTERA_SIMULADA };
