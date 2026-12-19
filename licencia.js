// Niveles de licencia. Cuatro escalones, uno de ellos exclusivo.
//
// Hasta aqui una licencia era una sola cosa: un importe, unas unidades y unos
// meses. Eso basta para una demo y no basta para un mercado, porque una MYPE
// que estampa cien panuelos y una marca que saca una coleccion entera no
// piden lo mismo ni pueden pagar lo mismo. Sin escalones el precio no se
// puede defender ante nadie: ni ante la asamblea que lo aprueba ni ante la
// empresa que lo paga.
//
// Cuatro y no tres, que es lo que hace Patternbank (personal, comercial,
// premium exclusiva): el escalon 'piloto' existe para que una MYPE de cien
// piezas entre sin que la comunidad le baje el piso a nadie. Ese es el
// comprador mas probable del piloto peruano, y el que tres escalones dejan
// fuera.
//
// Tres decisiones que conviene entender antes de cambiar nada:
//
// 1. La exclusiva es POR SECTOR, no absoluta. El diseno se retira de la
//    vitrina del rubro licenciado -- hoy 'Moda y textiles' -- y el colectivo
//    puede seguir autorizandolo en turismo o en una edicion. Una exclusiva
//    absoluta quemaria el diseno entero por una sola venta, y el modelo de
//    SHINAN es prestar bajo condiciones, no vender.
//
// 2. Al vencer hay plazo de liquidacion. Lo ya fabricado se puede agotar
//    durante LIQUIDACION_MESES; lo que cesa el dia del vencimiento es
//    fabricar mas. Es la clausula de sell-off estandar en licencias
//    textiles. Cese inmediato dejaria stock muerto y ninguna marca lo firma;
//    dejar lo producido libre para siempre volveria simbolico el plazo,
//    porque bastaria fabricarlo todo el ultimo mes.
//
// 3. La liquidacion NO prolonga la exclusividad. El dia que vence, el diseno
//    vuelve a la vitrina aunque el licenciatario siga agotando stock. Era la
//    pregunta abierta del encargo -- que pasa si vence y nadie renueva -- y
//    se resuelve asi porque la disponibilidad se calcula de las fechas y no
//    de una casilla guardada: nadie tiene que acordarse de devolver nada.

// Alcance territorial, de menor a mayor. Entra en la preimagen, asi que son
// slugs ascii: el orden alfabetico de Postgres y el de JavaScript coinciden
// sobre este alfabeto y no hay acento que dependa del locale.
export const TERRITORIOS = {
  local: { nombre: "Local · una región", rango: 1 },
  nacional: { nombre: "Nacional · Perú", rango: 2 },
  andino: { nombre: "Andino · Perú, Bolivia, Ecuador, Colombia", rango: 3 },
  global: { nombre: "Global", rango: 4 },
};

// Soportes autorizados. El soporte es propiedad del nivel y no del pedido: la
// licencia dice en que puede aparecer el diseno, y ampliarlo es subir de
// nivel, no marcar una casilla mas.
export const SOPORTES = {
  prenda: "Prenda de vestir",
  accesorio: "Accesorio (bolso, pañuelo, calzado)",
  hogar: "Textil de hogar",
  empaque: "Empaque y etiqueta",
  editorial: "Editorial y catálogo",
  digital: "Digital y redes",
  exterior: "Publicidad exterior",
};

export const DERIVADA = {
  no: "No se puede modificar el diseño",
  con_permiso: "Obra derivada con permiso escrito del colectivo",
};

// Las bandas de precio continuan la escalera que ya cotizaba pricing.js:
// piloto es la banda MYPE (800-2000) y comercial la banda Mediana
// (2500-6000). Coleccion la extiende, y exclusiva es el triple de coleccion
// porque lo que se cobra ahi no es el uso: es que el colectivo renuncia a
// licenciar ese diseno a nadie mas en el rubro mientras dure.
export const RECARGO_EXCLUSIVA = 3;

// Plazo para agotar lo ya fabricado despues del vencimiento. Seis meses es lo
// corriente en licencias textiles y da para una temporada comercial.
export const LIQUIDACION_MESES = 6;

export const NIVELES = [
  {
    id: "piloto",
    rango: 1,
    nombre: "Piloto",
    resumen: "Tirada corta para probar el mercado.",
    unidades: 300,
    meses: 12,
    territorio: "local",
    soportes: ["prenda", "accesorio"],
    derivada: "no",
    exclusiva: false,
    base: 800,
    tope: 2000,
  },
  {
    id: "comercial",
    rango: 2,
    nombre: "Comercial",
    resumen: "Producción regular, no exclusiva.",
    unidades: 2000,
    meses: 12,
    territorio: "nacional",
    soportes: ["prenda", "accesorio", "hogar", "empaque"],
    derivada: "no",
    exclusiva: false,
    base: 2500,
    tope: 6000,
  },
  {
    id: "coleccion",
    rango: 3,
    nombre: "Colección",
    resumen: "Tirada grande y campaña, con obra derivada autorizada.",
    unidades: 20000,
    meses: 24,
    territorio: "andino",
    soportes: [
      "prenda",
      "accesorio",
      "hogar",
      "empaque",
      "editorial",
      "digital",
    ],
    derivada: "con_permiso",
    exclusiva: false,
    base: 7000,
    tope: 20000,
  },
  {
    id: "exclusiva",
    rango: 4,
    nombre: "Exclusiva",
    resumen:
      "Retira el diseño del rubro mientras dure. Exige acta de asamblea.",
    unidades: 20000,
    meses: 24,
    territorio: "global",
    soportes: Object.keys(SOPORTES),
    derivada: "con_permiso",
    exclusiva: true,
    base: 7000 * RECARGO_EXCLUSIVA,
    tope: 20000 * RECARGO_EXCLUSIVA,
  },
];

// Causas tasadas de revocacion. Cerrada a proposito: una revocacion libre
// deja la licencia indefendible ante una marca -- nadie invierte en una
// coleccion revocable sin motivo -- y una sin causa no se puede juzgar
// despues. La causa se guarda; lo que se ancla sigue siendo el instante y el
// hash del motivo, que es la preimagen que ya verifica el navegador.
export const CAUSAS_REVOCACION = {
  sin_atribucion: "No reconoció la autoría como exige el reglamento",
  uso_prohibido: "Dio al diseño un uso vetado por el reglamento",
  excede_alcance: "Excedió las unidades, el territorio o el soporte",
  dato_falso: "Declaró datos falsos en la solicitud",
};

export const nivelPorId = (id) => NIVELES.find((n) => n.id === id) || null;

const entero = (v) => Number.isInteger(Number(v)) && Number(v) > 0;

// Que le falta a un pedido para caber en un nivel. Devuelve la lista de
// excesos en vez de un booleano porque la pantalla tiene que poder decir
// 'son 400 piezas y el piloto llega a 300', no 'no cabe'.
export function cabeEnNivel(id, pedido = {}) {
  const n = nivelPorId(id);
  if (!n) return { ok: false, excesos: [{ campo: "nivel", texto: "Nivel desconocido" }] };
  const excesos = [];
  const u = Number(pedido.units),
    m = Number(pedido.months);
  if (!entero(u) || u > n.unidades)
    excesos.push({
      campo: "units",
      texto: `${n.nombre} llega a ${n.unidades} unidades`,
    });
  if (!entero(m) || m > n.meses)
    excesos.push({
      campo: "months",
      texto: `${n.nombre} llega a ${n.meses} meses`,
    });
  // El campo es 'territory', el que requests ya tenia desde schema.sql. Se
  // penso en una columna aparte con el vocabulario cerrado y habria dejado
  // dos territorios sobre la misma fila: el viejo en texto libre y el nuevo
  // en slugs, sin que nada avisara de cual manda.
  //
  // Por eso un valor que no esta en el vocabulario -- 'Ucayali', 'Perú', lo
  // que escribieron las solicitudes anteriores -- cuenta como exceso y no
  // como ausencia. Lo que no se puede comparar va a la asamblea; darlo por
  // bueno dejaria pasar sin marcar justo lo que hay que mirar.
  const t = pedido.territory;
  if (
    t &&
    (!TERRITORIOS[t] ||
      TERRITORIOS[t].rango > TERRITORIOS[n.territorio].rango)
  )
    excesos.push({
      campo: "territory",
      texto: `${n.nombre} alcanza hasta ${TERRITORIOS[n.territorio].nombre}`,
    });
  return { ok: excesos.length === 0, excesos };
}

// El nivel mas bajo en el que cabe el pedido. Mas bajo y no mas caro: quien
// pide cien piezas no tiene por que pagar una coleccion.
export const nivelSugerido = (pedido = {}) =>
  NIVELES.find((n) => !n.exclusiva && cabeEnNivel(n.id, pedido).ok) || null;

// Precio dentro de la banda del nivel. Interpola por unidades y meses a la
// vez, como ya hacia estimate() para MYPE, y nunca baja del piso que el
// reglamento del colectivo fijo: ese piso lo aprobo una asamblea y esta
// anclado, asi que manda sobre la escalera de la plataforma.
export function precioDeNivel({ tier, units, months, minFee } = {}) {
  const n = nivelPorId(tier);
  if (!n || !entero(units) || !entero(months)) return null;
  const u = Number(units),
    m = Number(months);
  if (u > n.unidades || m > n.meses) return null;
  const porUnidad = n.unidades > 1 ? (u - 1) / (n.unidades - 1) : 0;
  const porMes = n.meses > 1 ? (m - 1) / (n.meses - 1) : 0;
  const banda = Math.round(n.base + ((n.tope - n.base) * (porUnidad + porMes)) / 2);
  return Math.max(banda, entero(minFee) ? Number(minFee) : 0);
}

const mesesDespues = (iso, meses) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const f = new Date(d);
  f.setMonth(f.getMonth() + Number(meses));
  return f.toISOString();
};

// Las dos fechas que cuentan: el dia que cesa fabricar y el dia que cesa
// vender. La exclusividad termina en la primera, no en la segunda.
export function fechasDeLicencia(desde, meses, liquidacion = LIQUIDACION_MESES) {
  if (!desde || !entero(meses)) return null;
  const fin = mesesDespues(desde, meses);
  if (!fin) return null;
  return {
    inicio: new Date(desde).toISOString(),
    fin,
    liquidacion_hasta: mesesDespues(fin, liquidacion),
  };
}

// Estado de una licencia. 'liquidacion' es un estado propio y no un matiz de
// 'vencida' porque la diferencia es verificable y le importa a un inspector:
// vender stock dentro del plazo es legitimo y fabricar ya no lo es.
export function estadoLicencia(lic = {}, ahora = Date.now()) {
  const t = typeof ahora === "number" ? ahora : Date.parse(ahora);
  if (lic.revoked_at) return "revocada";
  const inicio = Date.parse(lic.accepted_at),
    fin = Date.parse(lic.expires_at);
  if (Number.isNaN(inicio) || Number.isNaN(fin)) return "sin_emitir";
  if (t < inicio) return "sin_emitir";
  if (t < fin) return "vigente";
  const hasta = Date.parse(lic.sell_off_until);
  if (!Number.isNaN(hasta) && t < hasta) return "liquidacion";
  return "vencida";
}

export const ESTADO = {
  sin_emitir: ["Sin emitir", ""],
  vigente: ["Licencia vigente", "green"],
  liquidacion: ["Vencida · plazo para agotar lo fabricado", ""],
  vencida: ["Licencia vencida", ""],
  revocada: ["Licencia revocada", "red"],
};

// Preimagen de los niveles que el colectivo habilito. Debe reproducir byte a
// byte public.tiers_preimage de niveles.sql; niveles.pgtest.mjs compara las
// dos implementaciones sobre datos reales.
//
// Los topes de cada nivel entran en la preimagen, no solo los nombres. Si
// manana la plataforma subiera el tope del piloto de 300 a 500 unidades, la
// preimagen recalculada dejaria de cuadrar con la anclada y el sello se
// pondria rojo. Es deliberado: la asamblea aprobo esas condiciones, no la
// palabra 'piloto'. Cambiarlas exige volver a asamblea, que es justo lo que
// este proyecto afirma que hace.
export const tiersPreimage = (t = {}) => {
  const activos = (t.enabled || [])
    .map(nivelPorId)
    .filter(Boolean)
    .sort((a, b) => a.rango - b.rango)
    .map((n) =>
      [n.id, n.unidades, n.meses, n.territorio, n.derivada].join(":"),
    )
    .join(";");
  // El plazo ausente se escribe como campo vacio, no se omite: la preimagen
  // tiene siempre los dos campos. Es lo que hace coalesce(...,'') en
  // tiers_preimage, y lo mismo que frameworkPreimage de record.js con los
  // suyos. Omitirlo habria dejado dos formas distintas de la misma cadena.
  const meses = t.sell_off_months == null ? "" : String(t.sell_off_months);
  return [activos, meses].join("|");
};

// Que niveles puede ofrecer un colectivo. Sin fila en collective_tiers solo
// los no exclusivos: la exclusiva compromete al colectivo entero y eso no
// puede venir activado por omision.
export const nivelesDe = (t) =>
  NIVELES.filter((n) =>
    t && Array.isArray(t.enabled) ? t.enabled.includes(n.id) : !n.exclusiva,
  );

// Si un diseno admite una licencia mas en ese rubro. Espeja
// public.design_available de niveles.sql, que es la fuente de verdad; esta
// copia existe para que la vitrina pueda pintar el estado sin una consulta
// por tarjeta.
export function disponible(licencias = [], ahora = Date.now()) {
  const viva = licencias.find(
    (l) => l.exclusive && estadoLicencia(l, ahora) === "vigente",
  );
  return viva ? { libre: false, hasta: viva.expires_at } : { libre: true, hasta: null };
}
