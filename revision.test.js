import { test } from "node:test";
import assert from "node:assert/strict";
import {
  estadoDe,
  validarDecision,
  aplicarDecision,
  ESTADO,
  VERBO,
} from "./revision.js";

test("una propuesta pendiente con nota del consejo esta en observacion", () => {
  assert.equal(estadoDe({ status: "pending" }), "pending");
  assert.equal(estadoDe({ status: "pending", review_state: "observed" }), "observed");
  assert.equal(estadoDe({ status: "approved", review_state: "observed" }), "approved");
  assert.equal(estadoDe({ status: "rejected" }), "rejected");
  assert.equal(estadoDe(null), "pending");
  assert.equal(estadoDe({}), "pending");
});

test("observar exige nota; autorizar y rechazar no", () => {
  assert.ok(validarDecision("observed", "   "));
  assert.equal(validarDecision("observed", "Falta la foto del reverso"), "");
  assert.equal(validarDecision("approved", ""), "");
  assert.equal(validarDecision("rejected", ""), "");
  assert.ok(validarDecision("observed", "x".repeat(601)));
  assert.equal(validarDecision("observed", "x".repeat(600)), "");
  assert.ok(validarDecision("published", "nota"));
});

test("aplicar la decision deja la fila como la dejaria la base", () => {
  const d = { id: "1", status: "pending", title: "Kené" };
  const o = aplicarDecision(d, "observed", "  Falta el reverso ", "2026-12-19T12:00:00Z");
  assert.equal(o.status, "pending");
  assert.equal(o.review_state, "observed");
  assert.equal(o.review_note, "Falta el reverso");
  assert.equal(o.reviewed_at, "2026-12-19T12:00:00.000Z");
  assert.equal(o.title, "Kené");
  const a = aplicarDecision(o, "approved", "", "2026-12-20T12:00:00Z");
  assert.equal(a.status, "approved");
  assert.equal(a.review_state, "approved");
  assert.equal(a.review_note, null);
  assert.equal(aplicarDecision(d, "rejected", "No es verde").status, "rejected");
  assert.equal(d.status, "pending", "no muta la fila original");
});

test("cada estado y cada decision tienen texto en pantalla", () => {
  for (const k of ["pending", "observed", "approved", "rejected"]) assert.ok(ESTADO[k]);
  for (const k of ["approved", "observed", "rejected"]) assert.ok(VERBO[k]);
});
