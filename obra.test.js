// Pruebas de la ficha publica. Dos cosas se prueban aqui que no son
// decorativas: que 'no_licenciable' no pueda pedir licencia pase lo que pase,
// y que el sello solo diga verde cuando la prueba de Merkle sube de verdad
// hasta la raiz anclada.
//
// El arbol se construye con anchor.js (node:crypto) y se comprueba con lo que
// usa el navegador (verify.js, Web Crypto) a traves de comprobar(). Que las
// dos implementaciones coincidan sobre el mismo lote es justamente lo que
// hace creible el boton de verificar.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { leafHash, buildTree, proofFor, verifyProof, hex } from "./anchor.js";
import {
  EJEMPLO,
  EJEMPLO_SIN_ANCLAR,
  EJEMPLO_NO_LICENCIABLE,
  EJEMPLOS,
  ESTADOS,
  REDES,
  LIMITE,
  AVISO_RED_DE_PRUEBAS,
  comprobar,
  enlaceExplorador,
  fichaRecord,
  firmas,
  fotos,
  marcaDeAgua,
  preimagenMostrada,
  puedeSolicitar,
  redDe,
  relatoVisible,
  resumenPrueba,
  secciones,
} from "./obra.js";

const copia = (o) => structuredClone(o);
const TX = "0x" + "ab".repeat(32);
const sello = (extra = {}) => ({
  kind: "ficha",
  subject: EJEMPLO.design,
  leaf: "a".repeat(64),
  proof: [],
  root: "b".repeat(64),
  tx: TX,
  chain: 84532,
  at: "2026-12-18T20:40:00-05:00",
  ...extra,
});

// --- El boton de solicitar -------------------------------------------------

test("no_licenciable no puede solicitar licencia pase lo que pase", () => {
  assert.equal(puedeSolicitar(EJEMPLO_NO_LICENCIABLE), false);
  // Con expediente completo, sello verificado y condiciones: sigue siendo no.
  const forzado = {
    ...copia(EJEMPLO),
    sensitivity: "no_licenciable",
    level: 3,
  };
  assert.equal(puedeSolicitar(forzado), false);
  assert.equal(
    secciones(forzado).some((s) => s.id === "accion"),
    false,
  );
});

test("publico y restringido si pueden solicitar", () => {
  assert.equal(puedeSolicitar(EJEMPLO), true);
  assert.equal(puedeSolicitar(EJEMPLO_SIN_ANCLAR), true);
});

test("una sensibilidad desconocida o ausente no habilita el boton", () => {
  // Lista blanca: si manana aparece una clasificacion nueva, el boton no se
  // enciende solo.
  assert.equal(puedeSolicitar({}), false);
  assert.equal(puedeSolicitar({ sensitivity: "sagrado" }), false);
  assert.equal(puedeSolicitar(), false);
});

// --- Los cuatro estados del sello ------------------------------------------

test("sin hoja, el estado es sin_anclar", () => {
  assert.equal(resumenPrueba(null).estado, "sin_anclar");
  assert.equal(resumenPrueba(undefined).estado, "sin_anclar");
  assert.equal(resumenPrueba(sello({ leaf: "" })).estado, "sin_anclar");
  assert.equal(resumenPrueba(sello({ leaf: "no es un hash" })).estado, "sin_anclar");
});

test("con hoja pero sin lote publicado, el estado es pendiente", () => {
  const r = resumenPrueba(sello({ root: "", tx: null }));
  assert.equal(r.estado, "pendiente");
  assert.equal(r.motivo, "sin_lote");
  assert.equal(r.comprobable, false);
});

test("con anclaje completo y sin comprobar, pendiente y comprobable", () => {
  const r = resumenPrueba(sello());
  assert.equal(r.estado, "pendiente");
  assert.equal(r.motivo, "sin_comprobar");
  assert.equal(r.comprobable, true);
});

test("solo 'ok' da verificado", () => {
  const r = resumenPrueba(sello(), "ok");
  assert.equal(r.estado, "verificado");
  assert.equal(r.tono, "green");
  assert.match(r.etiqueta, /ANCLADO EN CADENA/);
});

test("no-cuadra e incompleto dan invalido", () => {
  assert.equal(resumenPrueba(sello(), "no-cuadra").estado, "invalido");
  assert.equal(resumenPrueba(sello(), "incompleto").estado, "invalido");
  assert.equal(resumenPrueba(sello(), "no-cuadra").tono, "red");
});

test("una comprobacion vieja no puede ascender a un sello sin raiz", () => {
  // La forma de los datos manda sobre el resultado de la comprobacion.
  const r = resumenPrueba(sello({ root: "", tx: null }), "ok");
  assert.equal(r.estado, "pendiente");
});

test("los cuatro estados son los declarados y ninguno se repite", () => {
  const vistos = new Set([
    resumenPrueba(null).estado,
    resumenPrueba(sello({ root: "", tx: null })).estado,
    resumenPrueba(sello(), "ok").estado,
    resumenPrueba(sello(), "no-cuadra").estado,
  ]);
  assert.equal(vistos.size, 4);
  for (const e of vistos) assert.ok(ESTADOS.includes(e), e);
});

test("el limite de lo que prueba el anclaje viaja con el sello", () => {
  const r = resumenPrueba(sello(), "ok");
  assert.equal(r.limite, LIMITE);
  assert.match(r.limite, /No prueba quién creó el diseño/);
  assert.match(r.limite, /no impide que alguien copie/);
});

// --- El explorador de bloques ----------------------------------------------

test("enlaceExplorador acierta en Base Sepolia y en Base", () => {
  assert.equal(
    enlaceExplorador(84532, TX),
    "https://sepolia.basescan.org/tx/" + TX,
  );
  assert.equal(enlaceExplorador(8453, TX), "https://basescan.org/tx/" + TX);
  // La clave puede llegar como texto desde JSON.
  assert.equal(enlaceExplorador("8453", TX), "https://basescan.org/tx/" + TX);
});

test("una red desconocida devuelve null y no revienta", () => {
  assert.equal(enlaceExplorador(1, TX), null);
  assert.equal(enlaceExplorador(0, TX), null);
  assert.equal(enlaceExplorador(null, TX), null);
  assert.equal(enlaceExplorador(undefined, undefined), null);
  assert.equal(enlaceExplorador(84532, "0xcorto"), null);
  assert.equal(enlaceExplorador(84532, null), null);
  assert.equal(redDe(999), null);
});

test("la red de pruebas se avisa y la principal no", () => {
  assert.equal(REDES[84532].prueba, true);
  assert.equal(REDES[8453].prueba, false);
  assert.equal(resumenPrueba(sello(), "ok").aviso, AVISO_RED_DE_PRUEBAS);
  assert.match(resumenPrueba(sello(), "ok").aviso, /no garantiza\s+permanencia/);
  assert.equal(resumenPrueba(sello({ chain: 8453 }), "ok").aviso, null);
});

// --- La prueba de Merkle ---------------------------------------------------

test("una prueba de Merkle valida verifica y una con un byte cambiado no", () => {
  // buildTree y proofFor reciben Buffers de 32 bytes; solo los pasos de la
  // prueba van en hex. Confundirlo ya costo dos veces en este repo.
  const hojas = [0, 1, 2, 3, 4].map((n) =>
    leafHash("ficha", EJEMPLO.design, "payload " + n),
  );
  const arbol = buildTree(hojas);
  const objetivo = hojas[2];
  const prueba = proofFor(arbol, objetivo);
  assert.ok(verifyProof(objetivo, prueba, arbol.root));

  const tocada = Buffer.from(objetivo);
  tocada[7] ^= 0x01;
  assert.ok(!verifyProof(tocada, prueba, arbol.root));

  const raizTocada = Buffer.from(arbol.root);
  raizTocada[0] ^= 0x01;
  assert.ok(!verifyProof(objetivo, prueba, raizTocada));

  const pasoTocado = prueba.map((p, i) =>
    i ? p : { ...p, hash: hex(Buffer.alloc(32)) },
  );
  assert.ok(!verifyProof(objetivo, pasoTocado, arbol.root));
});

test("el ejemplo anclado sube hasta su raiz en el verificador del navegador", async () => {
  // Si esto falla, el sello verde de la demo seria mentira.
  assert.equal(await comprobar(EJEMPLO), "ok");
  assert.equal(await comprobar(EJEMPLO_NO_LICENCIABLE), "ok");
});

test("cambiar un dato de la ficha rompe el sello", async () => {
  for (const cambio of [
    (o) => (o.record.motif = "Otro motivo"),
    (o) => (o.record.authors[0].name = "Otra persona"),
    (o) => (o.record.hours = 39),
    (o) => o.photos.pop(),
    (o) => (o.photos[0].sha = "0".repeat(64)),
  ]) {
    const o = copia(EJEMPLO);
    cambio(o);
    assert.equal(await comprobar(o), "no-cuadra");
  }
});

test("un sello tocado deja de verificar", async () => {
  const sinRaiz = copia(EJEMPLO);
  sinRaiz.anchor.root = "0".repeat(64);
  assert.equal(await comprobar(sinRaiz), "no-cuadra");

  const sinPrueba = copia(EJEMPLO);
  sinPrueba.anchor.proof = [];
  assert.equal(await comprobar(sinPrueba), "no-cuadra");

  const roto = copia(EJEMPLO);
  roto.anchor.proof = [{ hash: "no es hex", right: true }];
  assert.equal(await comprobar(roto), "incompleto");

  assert.equal(await comprobar(EJEMPLO_SIN_ANCLAR), "incompleto");
  assert.equal(await comprobar({}), "incompleto");
});

test("la preimagen mostrada es la que produce el expediente", () => {
  // fichaRecord vuelve a juntar lo que la pagina tiene separado: el id y las
  // fotos viven fuera de `record` porque asi lo devuelve design_record_public.
  const r = fichaRecord(EJEMPLO);
  assert.equal(r.design_id, EJEMPLO.design);
  assert.equal(r.photos.length, 3);
  assert.equal(preimagenMostrada(EJEMPLO), EJEMPLO.anchor.preimage);
  assert.ok(preimagenMostrada(EJEMPLO).startsWith(EJEMPLO.design + "|"));
});

// --- Que se muestra y en que orden -----------------------------------------

test("si es restringido, las condiciones van antes que las imagenes", () => {
  const ids = secciones(EJEMPLO_SIN_ANCLAR).map((s) => s.id);
  assert.ok(ids.indexOf("condiciones") < ids.indexOf("imagenes"));
  assert.equal(ids.filter((x) => x === "condiciones").length, 1);
  assert.equal(
    secciones(EJEMPLO_SIN_ANCLAR).find((s) => s.id === "condiciones").destacada,
    true,
  );
});

test("si es publico, las condiciones van despues del motivo", () => {
  const ids = secciones(EJEMPLO).map((s) => s.id);
  assert.ok(ids.indexOf("condiciones") > ids.indexOf("imagenes"));
  assert.ok(ids.indexOf("prueba") > ids.indexOf("condiciones"));
  assert.equal(
    secciones(EJEMPLO).find((s) => s.id === "condiciones").destacada,
    false,
  );
});

test("el relato no se muestra sin permiso del colectivo", () => {
  assert.equal(relatoVisible(EJEMPLO), true);
  assert.equal(relatoVisible(EJEMPLO_NO_LICENCIABLE), false);
  assert.equal(relatoVisible({ story: "algo", story_permission: false }), false);
  assert.equal(relatoVisible({ story: "   " }), false);
  assert.equal(relatoVisible({}), false);
  assert.equal(
    secciones({ ...copia(EJEMPLO), story_permission: false }).some(
      (s) => s.id === "relato",
    ),
    false,
  );
});

test("la prueba y la cabecera salen siempre, incluso sin datos", () => {
  const ids = secciones({}).map((s) => s.id);
  assert.deepEqual(ids, ["cabecera", "condiciones", "prueba"]);
});

test("las tres variantes cubren los casos que pide el encargo", () => {
  assert.equal(EJEMPLOS.length, 3);
  const estado = (o) =>
    resumenPrueba(o.anchor, o.anchor && o.anchor.root ? "ok" : null).estado;
  assert.equal(estado(EJEMPLO), "verificado");
  assert.equal(estado(EJEMPLO_SIN_ANCLAR), "sin_anclar");
  assert.equal(EJEMPLO_NO_LICENCIABLE.sensitivity, "no_licenciable");
  for (const o of EJEMPLOS) assert.equal(o.demo, true);
});

// --- Imagenes y firmas ------------------------------------------------------

test("las fotos salen por ranura, en orden y con su etiqueta", () => {
  const lista = fotos({
    title: "Camino",
    photos: [
      { slot: "reverso", image: "/b.webp" },
      { slot: "completa", image: "/a.webp" },
      { slot: "inventada", image: "/x.webp" },
      { slot: "detalle" },
    ],
  });
  assert.deepEqual(
    lista.map((f) => f.slot),
    ["completa", "reverso"],
  );
  assert.equal(lista[0].etiqueta, "Pieza completa");
  assert.equal(lista[1].etiqueta, "Reverso");
  assert.match(lista[0].alt, /Camino/);
  assert.deepEqual(fotos({}), []);
});

test("la marca de agua lleva el identificador del diseno", () => {
  assert.equal(marcaDeAgua(EJEMPLO), "SHINAN · 8c9f2f4e");
  assert.equal(marcaDeAgua({}), "SHINAN · ");
});

test("siempre hay dos firmas y la que falta se ve como que falta", () => {
  const dos = firmas(EJEMPLO.anchor);
  assert.equal(dos.length, 2);
  assert.deepEqual(
    dos.map((f) => f.rol),
    ["autoria", "representante"],
  );
  assert.equal(dos[0].nombre, "Rosa Sánchez Mori");
  assert.ok(dos[0].fecha.includes("2026"));

  const vacias = firmas(null);
  assert.equal(vacias.length, 2);
  assert.equal(vacias[0].firmado, false);
  assert.equal(vacias[0].nombre, null);
});
