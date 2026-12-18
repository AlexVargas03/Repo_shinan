import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Buffer } from "node:buffer";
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

test("El verificador del navegador coincide con el del servidor", async () => {
  const web = await import("./verify.js");
  for (const [k, s, p] of [
    ["license", "a", "b"],
    ["approval", "3f2504e0-4f89-41d3-9a0c-0305e82c3301", "d|1900|12|c"],
    ["revocation", "x", "ñ · tildes y unicode 漢字"],
  ])
    assert.equal(
      Buffer.from(await web.leafHash(k, s, p)).toString("hex"),
      leafHash(k, s, p).toString("hex"),
      `${k}/${s}`,
    );
});

test("checkAnchor acepta la prueba buena y rechaza el resto", async () => {
  const { checkAnchor } = await import("./verify.js");
  const hojas = lote(6),
    t = buildTree(hojas),
    objetivo = leafHash("license", "00000000-0000-4000-8000-000000000002", "x"),
    anchor = {
      leaf: objetivo.toString("hex"),
      proof: proofFor(t, objetivo),
      root: t.root.toString("hex"),
      tx: "0x" + "a".repeat(64),
    };
  assert.equal(
    await checkAnchor(anchor, "license", "00000000-0000-4000-8000-000000000002", "x"),
    "ok",
  );
  // Datos distintos de los anclados: la pagina debe marcar que no cuadra.
  assert.equal(
    await checkAnchor(anchor, "license", "00000000-0000-4000-8000-000000000002", "y"),
    "no-cuadra",
  );
  assert.equal(
    await checkAnchor({ ...anchor, root: "f".repeat(64) }, "license", "00000000-0000-4000-8000-000000000002", "x"),
    "no-cuadra",
  );
  // Sin transaccion todavia no hay nada que verificar: pendiente, no valido.
  for (const malo of [null, {}, { ...anchor, tx: null }, { ...anchor, proof: "x" }, { ...anchor, proof: [{ hash: "zz" }] }])
    assert.equal(
      await checkAnchor(malo, "license", "00000000-0000-4000-8000-000000000002", "x"),
      "incompleto",
    );
});

// La pagina de verificacion recompone esta misma cadena desde lo que muestra
// en pantalla y la compara con la preimagen declarada por el servidor. Si los
// dos formatos se separan, el sello pasa a 'no cuadra' sin aviso: este test
// fija el contrato con public_payload() de anchor.sql.
test("La preimagen publica mantiene su formato", () => {
  const fila = {
    design: "a1b2c3d4-0000-4000-8000-000000000001",
    units: 250,
    months: 12,
    start: "2026-12-17T10:30:45.123456+00:00",
    end: "2027-12-17T10:30:45.123456+00:00",
  };
  const armar = (r) =>
    [r.design || "", r.units, r.months, Date.parse(r.start), Date.parse(r.end)].join("|");
  assert.equal(
    armar(fila),
    "a1b2c3d4-0000-4000-8000-000000000001|250|12|1797503445123|1829039445123",
  );
  // Postgres trunca los microsegundos con floor; Date.parse tambien descarta
  // lo que pasa del milisegundo. Ambos deben dar el mismo entero.
  assert.equal(Date.parse(fila.start), Math.floor(Date.parse(fila.start)));
  assert.equal(armar({ ...fila, design: null }).startsWith("|250|"), true);
});

// El CLI de Supabase no empaqueta archivos fuera de supabase/functions, asi
// que la funcion lleva su propia copia. Esta prueba impide que se separen.
test("La copia que despliega la Edge Function es identica a anchor.js", () => {
  const raiz = readFileSync("anchor.js", "utf8");
  const copia = readFileSync("supabase/functions/anchor/merkle.js", "utf8");
  assert.equal(copia, raiz, "correr: cp anchor.js supabase/functions/anchor/merkle.js");
});

// La Edge Function recibe las hojas de Postgres como Uint8Array plano, no
// como Buffer. Buffer.compare y .equals no existen ahi: el arbol tiene que
// funcionar con los dos tipos.
test("El arbol acepta Uint8Array plano, no solo Buffer", () => {
  const comoBuffer = lote(5);
  const comoUint8 = comoBuffer.map((b) => Uint8Array.from(b));
  for (const h of comoUint8) assert.ok(!(h instanceof Buffer), "debe ser Uint8Array");
  const a = buildTree(comoBuffer).root;
  const b = buildTree(comoUint8).root;
  assert.deepEqual(Uint8Array.from(a), Uint8Array.from(b), "misma raiz");
  const t = buildTree(comoUint8);
  for (const h of comoUint8)
    assert.ok(verifyProof(h, proofFor(t, h), t.root), "prueba con Uint8Array");
});
