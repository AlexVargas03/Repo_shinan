import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SECCIONES,
  NIVELES,
  VOCAB,
  TECNICAS,
  REQUISITOS,
  faltantes,
  nivelDe,
  fichaPreimage,
} from "./expediente.js";

const base = {
  title: "Cauce de la quebrada",
  region: "Ucayali",
  collective: "Taller del río",
  cultural: "green",
};
const n2 = {
  native_name: "Ronin kene",
  people: "Shipibo-konibo",
  community: "Paoyhan",
  origin: "tradicional",
  authors: [{ name: "Rosa Sánchez", role: "tejedora" }],
  motif: "Ronin kene",
  meaning: "El camino de la anaconda.",
};
const n3 = {
  ...n2,
  elements: ["meandro"],
  support: ["algodon_nativo"],
  dyes: ["huito"],
};

test("hay seis secciones y tres niveles", () => {
  assert.equal(SECCIONES.length, 6);
  assert.equal(NIVELES.length, 3);
  assert.deepEqual(
    SECCIONES.map((s) => s.letra),
    ["A", "B", "C", "D", "E", "F"],
  );
});

test("solo el nivel 3 se ancla", () => {
  assert.deepEqual(
    NIVELES.filter((n) => n.ancla).map((n) => n.n),
    [3],
  );
});

test("cada requisito apunta a una seccion que existe", () => {
  const ids = SECCIONES.map((s) => s.id);
  for (const [, seccion] of REQUISITOS) assert.ok(ids.includes(seccion));
});

test("un expediente vacio esta en nivel 0", () => {
  const r = nivelDe({}, {}, []);
  assert.equal(r.nivel, 0);
  assert.equal(r.ancla, false);
  assert.ok(r.falta.length > 0);
});

test("con lo basico y una foto llega a nivel 1", () => {
  assert.equal(nivelDe({}, base, ["completa"]).nivel, 1);
});

test("con identificacion, autoria y motivo llega a nivel 2", () => {
  assert.equal(nivelDe(n2, base, ["completa"]).nivel, 2);
});

test("el nivel 3 exige materiales y tres fotos", () => {
  assert.equal(nivelDe(n3, base, ["completa"]).nivel, 2);
  const r = nivelDe(n3, base, ["completa", "detalle", "reverso"]);
  assert.equal(r.nivel, 3);
  assert.equal(r.ancla, true);
  assert.equal(r.falta.length, 0);
});

// Un hueco en el nivel 1 no puede quedar tapado por contenido de nivel 3: un
// expediente no esta documentado si no esta identificado.
test("un hueco del nivel 1 hunde el nivel a 0 aunque el 3 este lleno", () => {
  const r = nivelDe(n3, { ...base, cultural: "" }, [
    "completa",
    "detalle",
    "reverso",
  ]);
  assert.equal(r.nivel, 0);
});

test("la clasificacion vale desde el borrador o desde el servidor", () => {
  const sinSemaforo = { ...base, cultural: "" };
  assert.equal(nivelDe({}, sinSemaforo, ["completa"]).nivel, 0);
  assert.equal(
    nivelDe({}, { ...sinSemaforo, sensitivity: "publico" }, ["completa"]).nivel,
    1,
  );
});

test("siguiente solo lista lo del nivel inmediato, no todo lo que falta", () => {
  const r = nivelDe({}, base, ["completa"]);
  assert.equal(r.nivel, 1);
  assert.ok(r.siguiente.every((x) => x.nivel === 2));
  assert.ok(r.falta.some((x) => x.nivel === 3));
});

test("faltantes dice en que seccion esta cada hueco", () => {
  const f = faltantes({}, {}, []);
  const foto = f.find((x) => x.texto.includes("foto"));
  assert.equal(foto.seccion, "documentacion");
  const nombre = faltantes({}, base, ["completa"]).find(
    (x) => x.texto === "el nombre del motivo",
  );
  assert.equal(nombre.seccion, "motivo");
  // "motivo" aparece tambien en el requisito de origen, que es de autoria:
  // el aviso tiene que llevar a la seccion correcta, no a la que suena igual.
  const origen = faltantes({}, base, ["completa"]).find((x) =>
    x.texto.startsWith("si el motivo"),
  );
  assert.equal(origen.seccion, "autoria");
});

// La preimagen es la prueba: si cambia su forma, los sellos ya emitidos dejan
// de cuadrar. Estas tres fijan el contrato con ficha.sql.
test("la preimagen tiene siempre veinte campos", () => {
  assert.equal(fichaPreimage({}).split("|").length, 20);
  assert.equal(
    fichaPreimage({ design_id: "abc", motif: "Ronin" }).split("|").length,
    20,
  );
});

test("un campo ausente y uno vacio dan la misma preimagen", () => {
  assert.equal(fichaPreimage({ motif: "x" }), fichaPreimage({ motif: "x", tools: null }));
});

test("las fotos entran por su huella y ordenadas por slot", () => {
  const a = fichaPreimage({
    photos: [
      { slot: "reverso", sha: "bb" },
      { slot: "completa", sha: "aa" },
    ],
  });
  const b = fichaPreimage({
    photos: [
      { slot: "completa", sha: "aa" },
      { slot: "reverso", sha: "bb" },
    ],
  });
  assert.equal(a, b);
  assert.ok(a.endsWith("completa:aa;reverso:bb"));
});

test("nombre y rol van siempre los dos, para que no sean ambiguos", () => {
  const uno = fichaPreimage({ authors: [{ name: "Rosa", role: "tejedora" }] });
  const dos = fichaPreimage({ authors: [{ name: "Rosa:tejedora", role: "" }] });
  assert.notEqual(uno, dos);
});

test("la taxonomia conserva las tres tecnicas originales y suma las nuevas", () => {
  for (const t of ["Bordado", "Tejido", "Pintura"]) assert.ok(TECNICAS.includes(t));
  assert.ok(TECNICAS.includes("Telar de cintura"));
  assert.ok(TECNICAS.length > 3);
});

test("los vocabularios son slugs ascii, para que SQL y JS ordenen igual", () => {
  for (const grupo of ["origen", "rol", "elemento", "soporte", "tinte", "foto"])
    for (const k of Object.keys(VOCAB[grupo]))
      assert.match(k, /^[a-z_]+$/, `${grupo}.${k}`);
});
