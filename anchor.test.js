import { test } from "node:test";
import assert from "node:assert/strict";
import {
  leafHash,
  nodeHash,
  buildTree,
  proofFor,
  verifyProof,
} from "./anchor.js";

const hoja = (n) => leafHash("license", "00000000-0000-4000-8000-" + String(n).padStart(12, "0"), "x");
const lote = (n) => Array.from({ length: n }, (_, i) => hoja(i));

test("La hoja es determinista y rechaza campos que rompen el formato", () => {
  assert.deepEqual(hoja(1), hoja(1));
  assert.notDeepEqual(hoja(1), hoja(2));
  assert.equal(hoja(1).length, 32);
  // El separador no puede venir dentro de un campo: evita que
  // ('a','b|c') y ('a|b','c') produzcan la misma preimagen.
  assert.throws(() => leafHash("licen|se", "s", "p"));
  assert.throws(() => leafHash("license", "sep|arado", "p"));
  assert.throws(() => leafHash("license", "", "p"));
  // El payload va ultimo y si admite el separador: lo necesita para ser
  // compuesto (diseno|monto|meses|codigo) sin ambiguedad posible.
  const compuesto = leafHash("license", "s", "d|1900|12|c");
  assert.equal(compuesto.length, 32);
  assert.notDeepEqual(compuesto, leafHash("license", "s", "d|1900|12|x"));
});

test("Un arbol de una sola hoja tiene esa hoja por raiz", () => {
  const t = buildTree([hoja(0)]);
  assert.deepEqual(t.root, hoja(0));
  assert.deepEqual(proofFor(t, hoja(0)), []);
  assert.ok(verifyProof(hoja(0), [], t.root));
});

test("Toda hoja verifica, con cantidad par e impar", () => {
  for (const n of [2, 3, 4, 5, 7, 8, 9, 16, 33]) {
    const hojas = lote(n),
      t = buildTree(hojas);
    for (const h of hojas)
      assert.ok(verifyProof(h, proofFor(t, h), t.root), `n=${n}`);
  }
});

test("La raiz depende del conjunto y no del orden de entrada", () => {
  const hojas = lote(6);
  const a = buildTree(hojas).root;
  const b = buildTree([...hojas].reverse()).root;
  assert.deepEqual(a, b);
});

test("Una prueba alterada no verifica", () => {
  const hojas = lote(5),
    t = buildTree(hojas),
    p = proofFor(t, hojas[2]);
  assert.ok(verifyProof(hojas[2], p, t.root));
  assert.ok(!verifyProof(hoja(99), p, t.root), "hoja ajena");
  const volteado = p.map((s, i) => (i ? s : { ...s, right: !s.right }));
  assert.ok(!verifyProof(hojas[2], volteado, t.root), "lado invertido");
  const sucio = p.map((s, i) => (i ? s : { ...s, hash: "0".repeat(64) }));
  assert.ok(!verifyProof(hojas[2], sucio, t.root), "hermano alterado");
  assert.ok(!verifyProof(hojas[2], p.slice(1), t.root), "paso faltante");
});

test("Un nodo interno no puede hacerse pasar por hoja", () => {
  // Segunda preimagen: sin separacion de dominio, sha256(a||b) de un nodo
  // interno seria un valor valido de hoja y permitiria falsificar inclusion.
  const hojas = lote(4),
    t = buildTree(hojas),
    interno = nodeHash(t.levels[0][0], t.levels[0][1]);
  assert.ok(!verifyProof(interno, proofFor(t, hojas[0]), t.root));
  assert.notDeepEqual(interno, leafHash("license", "x", "y"));
});

test("Entradas invalidas se rechazan sin falsos positivos", () => {
  assert.throws(() => buildTree([]));
  assert.throws(() => buildTree([Buffer.alloc(31)]));
  assert.throws(() => buildTree([hoja(0), hoja(0)]), /duplicada/);
  const t = buildTree(lote(3));
  assert.throws(() => proofFor(t, hoja(99)));
  assert.ok(!verifyProof(hoja(0), [{ hash: "zz", right: true }], t.root));
  assert.ok(!verifyProof(hoja(0), [{ hash: "ab", right: true }], t.root));
});
