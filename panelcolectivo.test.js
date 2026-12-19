import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CLAVE_CACHE,
  DIAS_AVISO,
  DIAS_DE_RESPUESTA,
  NIVELES_PANEL,
  COLECTIVO_MUESTRA,
  MUESTRA_REGLAMENTO,
  soles,
  fechaLarga,
  cuandoTexto,
  mesLima,
  mesTexto,
  vigencia,
  vigenciaTexto,
  plazoDe,
  plazoTexto,
  selloTexto,
  comprobarSellos,
  resumen,
  normalizarPanel,
  leerCache,
  cargarPanel,
  fuenteSimulada,
} from "./panelcolectivo.js";

const dia = 86400000;
// Un instante fijo para que las pruebas no dependan del dia en que corran:
// 15 de junio de 2026, 15:00 en Lima.
const AHORA = Date.parse("2026-06-15T20:00:00Z");

// Almacen de mentira con la misma interfaz que el de IndexedDB. Asi la cola
// offline se puede probar sin navegador.
const almacenFalso = () => {
  const m = new Map();
  return {
    m,
    get: async (k) => m.get(k),
    set: async (k, v) => void m.set(k, v),
  };
};

// --- Formato --------------------------------------------------------------

test("los importes se separan con espacio, que no es ambiguo en el Perú", () => {
  assert.equal(soles(900), "S/ 900");
  assert.equal(soles(3200), "S/ 3\u202f200");
  assert.equal(soles(1250000), "S/ 1\u202f250\u202f000");
  assert.equal(soles(0), "S/ 0");
  assert.equal(soles(null), "");
  assert.equal(soles("no es un número"), "");
});

test("la fecha se lee en hora de Lima, no en UTC", () => {
  // 31 de marzo a las 20:00 de Lima son las 01:00 UTC del 1 de abril. Si el
  // panel agrupara por UTC, esa autorizacion se contaria en abril y el
  // colectivo cuadraria mal el mes.
  assert.equal(fechaLarga("2026-04-01T01:00:00Z"), "31 de marzo de 2026");
  assert.equal(mesLima("2026-04-01T01:00:00Z"), "2026-03");
  assert.equal(mesLima("2026-04-01T06:00:00Z"), "2026-04");
  assert.equal(mesTexto("2026-03"), "marzo de 2026");
  assert.equal(fechaLarga(null), "");
  assert.equal(fechaLarga("vaya cosa"), "");
  assert.equal(mesLima("vaya cosa"), null);
});

test("una fecha a secas se interpreta al mediodía, no la víspera", () => {
  assert.match(fechaLarga("2027-06-30"), /30 de junio de 2027/);
});

test("lo guardado se fecha en días contados, y solo después con la fecha", () => {
  assert.equal(cuandoTexto(AHORA, AHORA), "hoy");
  assert.equal(cuandoTexto(AHORA - dia, AHORA), "ayer");
  assert.equal(cuandoTexto(AHORA - 4 * dia, AHORA), "hace 4 días");
  assert.equal(
    cuandoTexto(AHORA - 40 * dia, AHORA),
    "el 6 de mayo de 2026",
  );
  // Acepta tanto los milisegundos del cache como el texto del servidor.
  assert.equal(cuandoTexto(new Date(AHORA).toISOString(), AHORA), "hoy");
  assert.equal(cuandoTexto(null, AHORA), "");
});

// --- Vigencia -------------------------------------------------------------

test("una autorización que vence dentro de un mes se avisa antes, no el día", () => {
  const lic = (dias) => ({
    start: new Date(AHORA - 10 * dia).toISOString(),
    end: new Date(AHORA + dias * dia).toISOString(),
  });
  assert.equal(vigencia(lic(200), AHORA).estado, "vigente");
  assert.equal(vigencia(lic(DIAS_AVISO - 1), AHORA).estado, "por-vencer");
  assert.equal(vigencia(lic(DIAS_AVISO + 5), AHORA).estado, "vigente");
  assert.equal(vigencia(lic(-1), AHORA).estado, "vencida");
  assert.equal(vigencia(lic(-1), AHORA).dias, 0);
});

test("una autorización firmada que aún no empieza no se cuenta como viva", () => {
  const v = vigencia(
    {
      start: new Date(AHORA + 5 * dia).toISOString(),
      end: new Date(AHORA + 400 * dia).toISOString(),
    },
    AHORA,
  );
  assert.equal(v.estado, "por-empezar");
  assert.match(vigenciaTexto(v, {
    start: new Date(AHORA + 5 * dia).toISOString(),
  }), /Empieza el/);
});

test("sin fecha de fin se dice que no hay plazo, no se inventa uno", () => {
  const v = vigencia({}, AHORA);
  assert.equal(v.estado, "sin-plazo");
  assert.equal(v.dias, null);
  assert.equal(vigenciaTexto(v, {}), "Sin plazo registrado");
});

// --- Plazo de las solicitudes --------------------------------------------

test("el plazo de respuesta se cuenta desde que entró la solicitud", () => {
  const sol = (d) => ({ created_at: new Date(AHORA - d * dia).toISOString() });
  assert.deepEqual(plazoDe(sol(0), AHORA).dias, 0);
  assert.equal(plazoDe(sol(3), AHORA).restan, DIAS_DE_RESPUESTA - 3);
  assert.equal(plazoDe(sol(DIAS_DE_RESPUESTA), AHORA).vencido, false);
  assert.equal(plazoDe(sol(DIAS_DE_RESPUESTA + 1), AHORA).vencido, true);
  assert.match(plazoTexto(plazoDe(sol(21), AHORA)), /pasó el plazo/);
  assert.match(plazoTexto(plazoDe(sol(2), AHORA)), /quedan 13 días/);
});

test("una solicitud sin fecha no finge un plazo", () => {
  const p = plazoDe({}, AHORA);
  assert.equal(p.dias, null);
  assert.equal(p.vencido, false);
  assert.equal(plazoTexto(p), "Sin fecha de entrada");
});

// --- Sellos ---------------------------------------------------------------

test("el sello se dice en llano: nada de preimagen, hoja ni Merkle", () => {
  const anchor = { leaf: "ab".repeat(32), at: "2026-03-03T15:00:00Z" };
  const textos = [
    selloTexto(anchor, "ok"),
    selloTexto(anchor, "incompleto"),
    selloTexto(anchor, "no-cuadra"),
    selloTexto(null, "ok"),
    selloTexto(anchor, undefined),
  ];
  for (const t of textos) {
    const todo = (t.titulo + " " + t.detalle).toLowerCase();
    for (const prohibida of ["preimagen", "merkle", "hoja", "raíz", "hash"])
      assert.ok(!todo.includes(prohibida), `${prohibida} en «${todo}»`);
  }
});

test("una autorización publicada se nombra con su fecha y como comprobada", () => {
  const s = selloTexto(
    { leaf: "ab".repeat(32), at: "2026-03-03T15:00:00Z" },
    "ok",
  );
  assert.equal(s.estado, "comprobada");
  assert.equal(s.titulo, "Autorización publicada el 3 de marzo de 2026, comprobada");
});

test("registrada y sin publicar no se presenta nunca como comprobada", () => {
  const s = selloTexto({ leaf: "ab".repeat(32), at: "2026-03-03T15:00:00Z" }, "incompleto");
  assert.equal(s.estado, "pendiente");
  assert.ok(!s.titulo.includes("comprobada"));
  assert.match(s.titulo, /aún sin publicar/);
});

test("cada estado del sello lleva icono propio, no solo color", () => {
  const anchor = { leaf: "ab".repeat(32), at: "2026-03-03T15:00:00Z" };
  const estados = [
    selloTexto(anchor, "ok"),
    selloTexto(anchor, "incompleto"),
    selloTexto(anchor, "no-cuadra"),
    selloTexto(null, undefined),
  ];
  const iconos = new Set(estados.map((e) => e.icono));
  assert.equal(iconos.size, estados.length);
  for (const e of estados) assert.ok(e.tono && e.icono && e.titulo && e.detalle);
});

// --- Las constancias de la muestra cuadran de verdad ----------------------

test("las constancias de la muestra se comprueban con el verificador real", async () => {
  const panel = normalizarPanel(await fuenteSimulada("", AHORA));
  const sellos = await comprobarSellos(panel);
  const estados = panel.licencias.map((l) => selloTexto(l.anchor, sellos[l.id]).estado);
  // Tres publicadas y comprobadas, una registrada todavia sin publicar.
  assert.deepEqual(estados.filter((e) => e === "comprobada").length, 3);
  assert.deepEqual(estados.filter((e) => e === "pendiente").length, 1);
  // Y ninguna roja: una muestra no debe fabricar prueba de un dato alterado.
  assert.equal(estados.includes("no-cuadra"), false);
});

test("si un dato cambia después de publicarse, el sello deja de cuadrar", async () => {
  const panel = normalizarPanel(await fuenteSimulada("", AHORA));
  const lic = panel.licencias[0];
  // Se altera la preimagen que la pagina muestra sin tocar la constancia
  // guardada: es exactamente lo que pasaria si alguien editara el dato en
  // origen despues de publicar.
  lic.anchor.preimage = lic.anchor.preimage + "9";
  const sellos = await comprobarSellos(panel);
  assert.equal(sellos[lic.id], "no-cuadra");
  assert.equal(selloTexto(lic.anchor, sellos[lic.id]).estado, "no-cuadra");
});

// --- Resumen --------------------------------------------------------------

test("los niveles del panel son los de expediente.js más el cero", () => {
  assert.deepEqual(NIVELES_PANEL.map((n) => n.n), [0, 1, 2, 3]);
  assert.deepEqual(NIVELES_PANEL.filter((n) => n.ancla).map((n) => n.n), [3]);
});

test("el recuento por nivel suma siempre el total de diseños", async () => {
  const panel = normalizarPanel(await fuenteSimulada("", AHORA));
  const r = resumen(panel, AHORA);
  assert.equal(
    r.disenos.porNivel.reduce((s, x) => s + x.cuantos, 0),
    r.disenos.total,
  );
  assert.equal(r.disenos.completos, 2);
  assert.equal(r.disenos.anclados, 2);
});

test("las autorizaciones se reparten en vivas, por vencer y vencidas", async () => {
  const panel = normalizarPanel(await fuenteSimulada("", AHORA));
  const r = resumen(panel, AHORA);
  assert.equal(r.licencias.total, 4);
  assert.equal(r.licencias.vencidas, 1);
  assert.equal(r.licencias.porVencer, 1);
  assert.equal(r.licencias.vivas, 3);
  assert.equal(r.licencias.sinPublicar, 1);
});

test("el dinero se llama acordado y no cobrado, porque el pago no se registra", async () => {
  const panel = normalizarPanel(await fuenteSimulada("", AHORA));
  const r = resumen(panel, AHORA);
  assert.equal(r.dinero.acordado, 3200 + 1800 + 900 + 2400);
  // La vencida no cuenta como viva.
  assert.equal(r.dinero.acordadoVivo, 3200 + 1800 + 2400);
  // Lo cotizado y aun sin cerrar va aparte: todavia no es de nadie.
  assert.equal(r.dinero.cotizado, 2600);
});

test("los meses sin autorizaciones también aparecen, en cero", async () => {
  const panel = normalizarPanel(await fuenteSimulada("", AHORA));
  const r = resumen(panel, AHORA, 6);
  assert.equal(r.dinero.porMes.length, 6);
  assert.deepEqual(
    r.dinero.porMes.map((m) => m.clave),
    ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06"],
  );
  assert.ok(r.dinero.porMes.some((m) => m.total === 0));
  // La suma de los meses nunca puede pasar del total acordado.
  assert.ok(
    r.dinero.porMes.reduce((s, m) => s + m.total, 0) <= r.dinero.acordado,
  );
});

test("las solicitudes separan las que esperan respuesta de las ya cotizadas", async () => {
  const panel = normalizarPanel(await fuenteSimulada("", AHORA));
  const r = resumen(panel, AHORA);
  assert.equal(r.solicitudes.total, 4);
  assert.equal(r.solicitudes.esperando, 3);
  assert.equal(r.solicitudes.cotizadas, 1);
  assert.equal(r.solicitudes.vencidas, 1);
  assert.equal(r.solicitudes.asamblea, 1);
});

test("un panel vacío no revienta el resumen", () => {
  const r = resumen(null, AHORA);
  assert.equal(r.disenos.total, 0);
  assert.equal(r.licencias.total, 0);
  assert.equal(r.dinero.acordado, 0);
  assert.equal(r.solicitudes.total, 0);
  assert.equal(r.dinero.porMes.length, 6);
});

// --- Normalizacion --------------------------------------------------------

test("jsonb_agg devuelve null cuando no agrega nada, y eso no puede romper nada", () => {
  const p = normalizarPanel({
    colectivo: "Taller del río",
    disenos: null,
    licencias: null,
    solicitudes: null,
  });
  assert.deepEqual(p.disenos, []);
  assert.deepEqual(p.licencias, []);
  assert.deepEqual(p.solicitudes, []);
  assert.equal(p.reglamento, null);
  assert.equal(normalizarPanel(undefined).colectivo, "");
});

test("una fila sin id se descarta: no se puede enlazar ni cruzar con su sello", () => {
  const p = normalizarPanel({
    disenos: [{ title: "sin id" }, { id: "x", title: "con id", level: "2" }],
    licencias: [{ id: "y", amount: "1800" }, null],
    solicitudes: [{ id: "z", agreed_fee: "900" }],
  });
  assert.equal(p.disenos.length, 1);
  assert.equal(p.disenos[0].level, 2);
  assert.equal(p.licencias.length, 1);
  assert.equal(p.licencias[0].amount, 1800);
  assert.equal(p.solicitudes[0].agreed_fee, 900);
});

// --- Carga y cache --------------------------------------------------------

test("el panel se guarda en el almacén con el nombre del colectivo en la clave", async () => {
  const almacen = almacenFalso();
  const r = await cargarPanel(fuenteSimulada, {
    colectivo: COLECTIVO_MUESTRA,
    almacen,
    ahora: AHORA,
    enLinea: true,
  });
  assert.equal(r.origen, "red");
  assert.equal(r.error, "");
  assert.equal(r.panel.colectivo, COLECTIVO_MUESTRA);
  assert.ok(almacen.m.has(CLAVE_CACHE + COLECTIVO_MUESTRA));
  const guardado = await leerCache({ colectivo: COLECTIVO_MUESTRA, almacen });
  assert.equal(guardado.panel.licencias.length, 4);
  assert.equal(guardado.guardadoEn, AHORA);
});

test("sin señal se pinta lo guardado, y se dice que es lo guardado", async () => {
  const almacen = almacenFalso();
  await cargarPanel(fuenteSimulada, {
    colectivo: "a",
    almacen,
    ahora: AHORA,
    enLinea: true,
  });
  let pedidas = 0;
  const r = await cargarPanel(
    async (...a) => {
      pedidas++;
      return fuenteSimulada(...a);
    },
    { colectivo: "a", almacen, ahora: AHORA, enLinea: false },
  );
  assert.equal(pedidas, 0, "sin red no se pide nada");
  assert.equal(r.origen, "cache");
  assert.equal(r.guardadoEn, AHORA);
  assert.equal(r.panel.licencias.length, 4);
});

test("si la lectura falla se cae al cache y se avisa, sin lanzar", async () => {
  const almacen = almacenFalso();
  await cargarPanel(fuenteSimulada, {
    colectivo: "a",
    almacen,
    ahora: AHORA,
    enLinea: true,
  });
  const r = await cargarPanel(
    async () => {
      throw Error("se cortó");
    },
    { colectivo: "a", almacen, ahora: AHORA, enLinea: true },
  );
  assert.equal(r.origen, "cache");
  assert.equal(r.panel.licencias.length, 4);
  assert.match(r.error, /último que se guardó/);
});

test("sin red y sin cache se devuelve un panel vacío pintable, no un error", async () => {
  const r = await cargarPanel(fuenteSimulada, {
    colectivo: "nuevo",
    almacen: almacenFalso(),
    ahora: AHORA,
    enLinea: false,
  });
  assert.equal(r.origen, "vacio");
  assert.deepEqual(r.panel.licencias, []);
  assert.equal(r.error, "");
  assert.doesNotThrow(() => resumen(r.panel, AHORA));
});

test("un almacén que no deja escribir no impide ver el panel", async () => {
  const roto = {
    get: async () => {
      throw Error("modo privado");
    },
    set: async () => {
      throw Error("modo privado");
    },
  };
  const r = await cargarPanel(fuenteSimulada, {
    colectivo: "a",
    almacen: roto,
    ahora: AHORA,
    enLinea: true,
  });
  assert.equal(r.origen, "red");
  assert.equal(r.panel.licencias.length, 4);
});

test("una sola petición por carga: el panel entra por una única puerta", async () => {
  let llamadas = 0;
  await cargarPanel(
    async (...a) => {
      llamadas++;
      return fuenteSimulada(...a);
    },
    { colectivo: "a", almacen: almacenFalso(), ahora: AHORA, enLinea: true },
  );
  assert.equal(llamadas, 1);
});

// --- Muestra --------------------------------------------------------------

test("la muestra trae reglamento con la comisión del 15 % de comision.sql", () => {
  assert.equal(MUESTRA_REGLAMENTO.fee_bps, 1500);
  assert.equal(MUESTRA_REGLAMENTO.fee_min, 150);
  assert.equal(MUESTRA_REGLAMENTO.fee_cap, 900);
});

test("la muestra usa identificadores válidos, para poder enlazar su ficha", async () => {
  const panel = normalizarPanel(await fuenteSimulada("", AHORA));
  const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
  for (const d of panel.disenos) assert.match(d.id, uuid);
  for (const l of panel.licencias) {
    assert.match(l.id, uuid);
    assert.match(l.design_id, uuid);
  }
});
