import { test } from "node:test";
import assert from "node:assert/strict";
import { PASOS, rutaDe, siguientePaso, diasDesde, esperaTexto } from "./ruta.js";

const claves = (r) => r.pasos.map((p) => p.estado);

test("Un borrador sin clasificar esta en el primer paso", () => {
  const r = rutaDe({});
  assert.equal(r.indice, 0);
  assert.equal(r.enviado, false);
  assert.deepEqual(claves(r), [
    "actual",
    "pendiente",
    "pendiente",
    "pendiente",
    "pendiente",
    "pendiente",
  ]);
});

test("Clasificar en verde avanza, pero sin permiso no se envia", () => {
  const r = rutaDe({ cultural: "green" });
  assert.equal(r.indice, 1);
  assert.match(siguientePaso(r), /permiso/);
});

test("Verde con permiso queda lista para enviar, no enviada", () => {
  const r = rutaDe({ cultural: "green", consent: true });
  assert.equal(r.indice, 2);
  assert.equal(r.enviado, false);
  assert.equal(siguientePaso(r), "Lista para enviar a revisión.");
});

test("Lo rojo nunca avanza del primer paso", () => {
  for (const cultural of ["red", "yellow"])
    assert.equal(rutaDe({ cultural, consent: true }).indice, 0);
});

test("Enviada, el texto cambia de dueno: ahora espera al representante", () => {
  const r = rutaDe({ status: "pending" });
  assert.equal(r.indice, 2);
  assert.equal(r.enviado, true);
  assert.equal(siguientePaso(r), "Esperando al representante del colectivo.");
});

test("Un rechazo bloquea lo que sigue, no lo deja pendiente", () => {
  const r = rutaDe({ status: "rejected" });
  assert.equal(r.rechazado, true);
  assert.deepEqual(claves(r), [
    "hecho",
    "hecho",
    "rechazado",
    "bloqueado",
    "bloqueado",
    "bloqueado",
  ]);
  assert.match(siguientePaso(r), /no aprobó/);
});

test("Publicada sin marco anclado no es licenciable, y se dice por que", () => {
  const r = rutaDe({ status: "approved", framework: null });
  assert.equal(r.indice, 4);
  assert.equal(r.pasos[3].estado, "hecho");
  assert.equal(r.pasos[5].estado, "pendiente");
  assert.match(siguientePaso(r, { framework: null }), /no tiene reglamento/);
});

test("Con el marco anclado y vigente llega al final", () => {
  const r = rutaDe({
    status: "approved",
    framework: { anchor: { tx: "0x" + "ab".repeat(32) }, current: true },
  });
  assert.equal(r.indice, 5);
  assert.deepEqual(claves(r).slice(0, 5), Array(5).fill("hecho"));
  assert.match(siguientePaso(r), /ya pueden proponer/);
});

test("Un reglamento caducado retrocede la licenciabilidad", () => {
  const r = rutaDe({
    status: "approved",
    framework: { anchor: { tx: "0x1" }, current: false },
  });
  assert.equal(r.indice, 4);
});

test("Sin consultar el colectivo se marca incierto, no pendiente", () => {
  const r = rutaDe({ status: "approved" });
  assert.equal(r.pasos[4].incierto, true);
  assert.equal(r.pasos[5].incierto, true);
  assert.equal(r.pasos[3].incierto, false);
  assert.match(siguientePaso(r, {}), /consultar el marco/);
});

test("Solo los dos ultimos pasos anclan algo en cadena", () => {
  assert.deepEqual(
    PASOS.map((p) => !!p.ancla),
    [false, false, false, false, true, true],
  );
});

test("Cada paso dice quien actua", () => {
  for (const p of PASOS) assert.ok(p.actor && p.detalle && p.titulo);
});

test("La espera se cuenta en dias y nunca en negativo", () => {
  const dia = 86400000;
  assert.equal(diasDesde(null), null);
  assert.equal(diasDesde(new Date(Date.now() + dia)), null);
  assert.equal(diasDesde(new Date(Date.now() - 3 * dia + 1000)), 2);
  assert.equal(esperaTexto(0), "hoy");
  assert.equal(esperaTexto(1), "desde ayer");
  assert.equal(esperaTexto(5), "hace 5 días");
  assert.equal(esperaTexto(null), "");
});
