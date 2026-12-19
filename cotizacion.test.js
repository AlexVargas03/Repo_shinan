// Pruebas de la logica de cotizacion. Lo que importa aqui es el turno y los
// plazos: el resto de la vista se apoya en que estas dos cosas no mientan.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ESTADOS, ACCIONES, LADOS, PLAZOS, TERMINOS,
  turnoDe, puede, siguiente, accionesDe,
  vencimiento, diasRestantes, estadoPlazo, caducada,
  validarRonda, exigeAsamblea, diferencias, hilo, ultimaRonda, resumen,
} from "./cotizacion.js";

const ronda = (x = {}) => ({
  numero: 1, lado: "colectivo", fee: 2200, units: 500, months: 12,
  territorio: "nacional", soportes: ["prenda"], derivada: false,
  vence: new Date("2026-02-01T00:00:00Z"), resultado: "abierta",
  creada: new Date("2026-01-04T00:00:00Z"), ...x,
});

test("los estados abiertos y cerrados estan bien marcados", () => {
  const abiertos = Object.keys(ESTADOS).filter((k) => ESTADOS[k].abierta);
  assert.deepEqual(abiertos.sort(), ["abierta", "contrapropuesta", "en_consulta"]);
  for (const k of ["aceptada", "rechazada", "caducada"])
    assert.equal(ESTADOS[k].abierta, false, k + " tiene que estar cerrado");
});

test("el turno alterna y nadie contesta su propia ronda", () => {
  assert.equal(turnoDe("abierta", null), "colectivo");
  assert.equal(turnoDe("contrapropuesta", ronda({ lado: "colectivo" })), "comprador");
  assert.equal(turnoDe("contrapropuesta", ronda({ lado: "comprador" })), "colectivo");
  assert.equal(turnoDe("aceptada", ronda()), null, "cerrada no tiene turno");
});

test("quien hizo la ultima ronda no puede encadenar otra", () => {
  const suya = ronda({ lado: "colectivo" });
  assert.equal(puede("contrapropuesta", "proponer", "colectivo", suya), false);
  assert.equal(puede("contrapropuesta", "proponer", "comprador", suya), true);
});

test("nadie acepta su propia ronda", () => {
  const suya = ronda({ lado: "comprador" });
  assert.equal(puede("contrapropuesta", "aceptar", "comprador", suya), false);
  assert.equal(puede("contrapropuesta", "aceptar", "colectivo", suya), true);
});

test("retirar no depende del turno: el comprador puede desistir siempre", () => {
  // Es del comprador y la pelota esta en su tejado: aun asi puede retirar.
  const suya = ronda({ lado: "comprador" });
  assert.equal(puede("contrapropuesta", "retirar", "comprador", suya), true);
  assert.equal(puede("en_consulta", "retirar", "comprador", null), true);
  assert.equal(puede("en_consulta", "retirar", "colectivo", null), false);
});

test("el comprador no rechaza en nombre del colectivo", () => {
  assert.equal(puede("en_consulta", "rechazar", "comprador", null), false);
  assert.equal(puede("en_consulta", "rechazar", "colectivo", null), true);
});

test("desde un estado cerrado no se puede nada", () => {
  for (const e of ["aceptada", "rechazada", "caducada"])
    for (const l of LADOS)
      assert.deepEqual(accionesDe(e, l, ronda()), [], `${e}/${l} deberia estar cerrado`);
});

test("las transiciones llevan donde dicen", () => {
  assert.equal(siguiente("abierta", "acusar", "colectivo"), "en_consulta");
  assert.equal(siguiente("contrapropuesta", "aceptar", "colectivo"), "aceptada");
  assert.equal(siguiente("abierta", "aceptar", "colectivo"), null);
});

test("el plazo del colectivo se cuenta en semanas", () => {
  assert.ok(PLAZOS.colectivo >= 21, "menos de tres semanas no alcanza para una asamblea");
  assert.ok(PLAZOS.comprador < PLAZOS.colectivo);
});

test("vencimiento suma los dias del lado que responde", () => {
  const d = vencimiento(new Date("2026-01-01T00:00:00Z"), "colectivo");
  assert.equal(d.toISOString().slice(0, 10), "2026-01-29");
  const c = vencimiento(new Date("2026-01-01T00:00:00Z"), "comprador");
  assert.equal(c.toISOString().slice(0, 10), "2026-01-15");
  assert.equal(vencimiento("no es fecha", "colectivo"), null);
});

test("los dias restantes se truncan hacia abajo", () => {
  const vence = new Date("2026-01-10T00:00:00Z");
  // Faltan 23 horas y media: es "vence hoy", no "queda 1 dia".
  assert.equal(diasRestantes(vence, new Date("2026-01-09T00:30:00Z")), 0);
  assert.equal(diasRestantes(vence, new Date("2026-01-03T00:00:00Z")), 7);
  assert.equal(diasRestantes(vence, new Date("2026-01-12T00:00:00Z")), -2);
});

test("estadoPlazo distingue los cuatro niveles", () => {
  const v = new Date("2026-03-01T00:00:00Z");
  assert.equal(estadoPlazo(v, new Date("2026-01-01T00:00:00Z")).nivel, "holgado");
  assert.equal(estadoPlazo(v, new Date("2026-02-25T00:00:00Z")).nivel, "proximo");
  assert.equal(estadoPlazo(v, new Date("2026-03-01T00:00:00Z")).nivel, "ultimo");
  assert.equal(estadoPlazo(v, new Date("2026-03-05T00:00:00Z")).nivel, "vencido");
  assert.equal(estadoPlazo(null).nivel, "sin_plazo");
});

test("el texto del plazo concuerda en singular y plural", () => {
  const v = new Date("2026-03-02T00:00:00Z");
  assert.equal(estadoPlazo(v, new Date("2026-03-01T00:00:00Z")).texto, "Queda 1 día");
  assert.equal(estadoPlazo(v, new Date("2026-02-28T00:00:00Z")).texto, "Quedan 2 días");
  assert.equal(estadoPlazo(v, new Date("2026-03-03T00:00:00Z")).texto, "Venció hace 1 día");
});

test("una ronda ya resuelta no caduca aunque pase el plazo", () => {
  const tarde = new Date("2026-05-01T00:00:00Z");
  assert.equal(caducada(ronda(), tarde), true);
  assert.equal(caducada(ronda({ resultado: "aceptada" }), tarde), false);
  assert.equal(caducada(null, tarde), false);
});

test("validarRonda acepta una ronda completa y rechaza lo incompleto", () => {
  assert.deepEqual(validarRonda(ronda()), []);
  const p = validarRonda({});
  for (const c of ["fee", "units", "months", "territorio", "soportes", "derivada"])
    assert.ok(p.some((x) => x.campo === c), "deberia faltar " + c);
});

test("validarRonda rechaza el vocabulario inventado y la barra", () => {
  assert.ok(validarRonda(ronda({ territorio: "galaxia" })).some((x) => x.campo === "territorio"));
  assert.ok(validarRonda(ronda({ soportes: ["tatuaje"] })).some((x) => x.campo === "soportes"));
  assert.ok(validarRonda(ronda({ soportes: [] })).some((x) => x.campo === "soportes"));
  assert.ok(validarRonda(ronda({ nota: "con | barra" })).some((x) => x.campo === "nota"));
});

test("el choque con el reglamento se distingue de un dato mal puesto", () => {
  const bajo = validarRonda(ronda({ fee: 1500 }), { min_fee: 2000 });
  assert.ok(exigeAsamblea(bajo), "por debajo de la tarifa minima hace falta acta");
  const vacio = validarRonda({}, { min_fee: 2000 });
  assert.equal(exigeAsamblea(vacio), false, "un campo vacio no se arregla con un acta");
});

test("un marco sin limites no bloquea nada", () => {
  assert.deepEqual(validarRonda(ronda({ fee: 1, months: 120 }), {}), []);
  assert.deepEqual(validarRonda(ronda(), { min_fee: null, max_months: null }), []);
});

test("diferencias dice que se movio y hacia donde", () => {
  const d = diferencias(ronda(), ronda({ fee: 1900, months: 12, soportes: ["prenda", "digital"] }));
  const fee = d.find((x) => x.campo === "fee");
  assert.equal(fee.direccion, "baja");
  assert.equal(fee.antes, 2200);
  assert.ok(d.some((x) => x.campo === "soportes"));
  assert.ok(!d.some((x) => x.campo === "months"), "months no cambio");
});

test("diferencias no se confunde por el orden de los soportes", () => {
  const a = ronda({ soportes: ["prenda", "digital"] });
  const b = ronda({ soportes: ["digital", "prenda"] });
  assert.deepEqual(diferencias(a, b), [], "el mismo conjunto en otro orden no es un cambio");
});

test("hilo ordena y no muta lo que recibe", () => {
  const rondas = [ronda({ numero: 2, creada: new Date("2026-01-10T00:00:00Z") }), ronda({ numero: 1 })];
  const copia = [...rondas];
  const h = hilo(rondas, [{ lado: "comprador", cuerpo: "hola", creado: new Date("2026-01-06T00:00:00Z") }]);
  assert.equal(h.length, 3);
  assert.equal(h[0].dato.numero, 1);
  assert.equal(h[1].tipo, "mensaje");
  assert.deepEqual(rondas, copia, "hilo no debe reordenar el arreglo original");
});

test("ultimaRonda elige por numero, no por posicion", () => {
  assert.equal(ultimaRonda([ronda({ numero: 3 }), ronda({ numero: 1 })]).numero, 3);
  assert.equal(ultimaRonda([]), null);
});

test("resumen cambia a caducada cuando el plazo paso, aunque la base diga otra cosa", () => {
  const r = resumen({ negociacion: "contrapropuesta" }, [ronda()], "comprador",
    new Date("2026-05-01T00:00:00Z"));
  assert.equal(r.estado, "caducada");
  assert.equal(r.abierta, false);
  assert.deepEqual(r.acciones, []);
});

test("resumen dice a quien le toca desde cada lado", () => {
  const rondas = [ronda({ lado: "colectivo" })];
  const ahora = new Date("2026-01-10T00:00:00Z");
  const comprador = resumen({ negociacion: "contrapropuesta" }, rondas, "comprador", ahora);
  assert.equal(comprador.meToca, true);
  assert.ok(comprador.acciones.includes("aceptar"));
  const colectivo = resumen({ negociacion: "contrapropuesta" }, rondas, "colectivo", ahora);
  assert.equal(colectivo.meToca, false);
  assert.equal(colectivo.acciones.includes("aceptar"), false);
  assert.ok(colectivo.acciones.includes("rechazar"), "rechazar no depende del turno");
});

test("cada estado y cada accion tienen texto para la persona", () => {
  for (const [k, v] of Object.entries(ESTADOS)) {
    assert.ok(v.etiqueta?.length > 2, k + " necesita etiqueta");
    assert.ok(v.explica?.length > 10, k + " necesita explicacion en lenguaje llano");
  }
  for (const [k, v] of Object.entries(ACCIONES))
    assert.ok(v.etiqueta?.length > 2, k + " necesita etiqueta");
});

test("el vocabulario no tiene tildes ni mayusculas: viaja a la base", () => {
  for (const lista of Object.values(TERMINOS))
    for (const v of lista)
      assert.match(v, /^[a-z_]+$/, v + " tiene que ser ascii en minuscula");
});
