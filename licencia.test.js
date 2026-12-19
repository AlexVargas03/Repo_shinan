import {
  NIVELES,
  TERRITORIOS,
  SOPORTES,
  CAUSAS_REVOCACION,
  LIQUIDACION_MESES,
  nivelPorId,
  cabeEnNivel,
  nivelSugerido,
  precioDeNivel,
  fechasDeLicencia,
  estadoLicencia,
  tiersPreimage,
  nivelesDe,
  disponible,
} from "./licencia.js";
import { estimate } from "./pricing.js";
import test from "node:test";
import assert from "node:assert/strict";

test("hay cuatro niveles y solo uno es exclusivo", () => {
  assert.equal(NIVELES.length, 4);
  assert.deepEqual(
    NIVELES.filter((n) => n.exclusiva).map((n) => n.id),
    ["exclusiva"],
  );
});

test("los niveles crecen en alcance", () => {
  const rangos = NIVELES.map((n) => n.rango);
  assert.deepEqual(rangos, [...rangos].sort((a, b) => a - b));
  for (let i = 1; i < NIVELES.length; i++)
    assert.ok(
      TERRITORIOS[NIVELES[i].territorio].rango >=
        TERRITORIOS[NIVELES[i - 1].territorio].rango,
      `${NIVELES[i].id} no alcanza menos territorio que el anterior`,
    );
});

// Los identificadores entran en la preimagen anclada. Un acento o una
// mayuscula dependerian del locale al ordenar y la preimagen dejaria de ser
// reproducible.
test("los identificadores son slugs ascii", () => {
  for (const n of NIVELES) assert.match(n.id, /^[a-z_]{3,20}$/);
  for (const k of Object.keys(TERRITORIOS)) assert.match(k, /^[a-z_]+$/);
  for (const k of Object.keys(SOPORTES)) assert.match(k, /^[a-z_]+$/);
  for (const k of Object.keys(CAUSAS_REVOCACION)) assert.match(k, /^[a-z_]+$/);
});

test("cada nivel declara soportes de la lista cerrada", () => {
  for (const n of NIVELES) {
    assert.ok(n.soportes.length > 0);
    for (const s of n.soportes) assert.ok(s in SOPORTES, `${n.id}: ${s}`);
  }
});

test("cabeEnNivel dice que campo se pasa, no solo que no cabe", () => {
  assert.equal(cabeEnNivel("piloto", { units: 100, months: 6 }).ok, true);
  const r = cabeEnNivel("piloto", { units: 900, months: 36 });
  assert.equal(r.ok, false);
  assert.deepEqual(
    r.excesos.map((e) => e.campo),
    ["units", "months"],
  );
  assert.match(r.excesos[0].texto, /300 unidades/);
});

test("el territorio se compara por rango, no por nombre", () => {
  assert.equal(
    cabeEnNivel("piloto", { units: 10, months: 6, territory: "global" }).ok,
    false,
  );
  assert.equal(
    cabeEnNivel("coleccion", { units: 10, months: 6, territory: "nacional" }).ok,
    true,
  );
});

// requests.territory viene de schema.sql como texto libre y las solicitudes
// anteriores lo rellenaron en prosa. Lo que no esta en el vocabulario no se
// puede comparar, y se trata como exceso: va a la asamblea.
test("un territorio en texto libre cuenta como exceso, no como ausencia", () => {
  const r = cabeEnNivel("piloto", { units: 10, months: 6, territory: "Ucayali" });
  assert.equal(r.ok, false);
  assert.equal(r.excesos[0].campo, "territory");
  assert.equal(cabeEnNivel("piloto", { units: 10, months: 6 }).ok, true);
});

test("se sugiere el nivel mas bajo que sirve y nunca el exclusivo", () => {
  assert.equal(nivelSugerido({ units: 100, months: 6 }).id, "piloto");
  assert.equal(nivelSugerido({ units: 900, months: 12 }).id, "comercial");
  assert.equal(nivelSugerido({ units: 15000, months: 24 }).id, "coleccion");
  // Nadie llega a la exclusiva por tamano: la decide una asamblea.
  assert.equal(nivelSugerido({ units: 999999, months: 240 }), null);
});

test("el precio respeta la banda del nivel y el piso del reglamento", () => {
  assert.equal(precioDeNivel({ tier: "piloto", units: 1, months: 1 }), 800);
  assert.equal(precioDeNivel({ tier: "piloto", units: 300, months: 12 }), 2000);
  assert.equal(precioDeNivel({ tier: "piloto", units: 900, months: 6 }), null);
  assert.equal(
    precioDeNivel({ tier: "piloto", units: 10, months: 6, minFee: 5000 }),
    5000,
  );
  assert.equal(nivelPorId("exclusiva").base, nivelPorId("coleccion").base * 3);
});

test("la escalera anterior no se movio", () => {
  for (const [profile, units, months, value] of [
    ["MYPE", 1, 6, 800],
    ["MYPE", 300, 12, 2000],
    ["Mediana", 301, 12, 2500],
    ["Mediana", 2000, 12, 6000],
    ["Retail", 2001, 12, null],
  ])
    assert.equal(estimate({ profile, units, months }), value);
});

test("con nivel, estimate enruta al nivel y no a la escalera", () => {
  // Mismo pedido, dos resultados: sin nivel cae en la banda MYPE y con nivel
  // sale de la banda del piloto. No es una incoherencia, es el punto.
  assert.equal(estimate({ profile: "MYPE", units: 1, months: 6 }), 800);
  assert.equal(estimate({ tier: "comercial", units: 1, months: 1 }), 2500);
  assert.equal(estimate({ tier: "inventado", units: 1, months: 1 }), null);
});

test("el plazo de liquidacion va despues del vencimiento", () => {
  const f = fechasDeLicencia("2026-01-15T12:00:00.000Z", 12);
  assert.equal(f.fin.slice(0, 7), "2027-01");
  assert.equal(f.liquidacion_hasta.slice(0, 7), "2027-07");
  assert.equal(LIQUIDACION_MESES, 6);
  assert.equal(fechasDeLicencia(null, 12), null);
});

test("estadoLicencia distingue liquidacion de vencida", () => {
  const lic = {
    accepted_at: "2026-01-01T00:00:00.000Z",
    expires_at: "2027-01-01T00:00:00.000Z",
    sell_off_until: "2027-07-01T00:00:00.000Z",
  };
  const en = (iso) => estadoLicencia(lic, Date.parse(iso));
  assert.equal(en("2025-12-31T00:00:00Z"), "sin_emitir");
  assert.equal(en("2026-06-01T00:00:00Z"), "vigente");
  assert.equal(en("2027-03-01T00:00:00Z"), "liquidacion");
  assert.equal(en("2027-08-01T00:00:00Z"), "vencida");
  assert.equal(
    estadoLicencia({ ...lic, revoked_at: "2026-06-01T00:00:00.000Z" }, Date.parse("2026-07-01T00:00:00Z")),
    "revocada",
  );
});

// La preimagen es la prueba. Si cambia su forma, los sellos ya emitidos
// dejan de verificar.
test("la preimagen de los niveles lleva los topes y tiene dos campos", () => {
  const p = tiersPreimage({ enabled: ["comercial", "piloto"], sell_off_months: 6 });
  assert.equal(p, "piloto:300:12:local:no;comercial:2000:12:nacional:no|6");
  assert.equal(p.split("|").length, 2);
});

test("un plazo ausente deja el campo vacio, no lo omite", () => {
  const sin = tiersPreimage({ enabled: ["piloto"] });
  assert.equal(sin, "piloto:300:12:local:no|");
  assert.equal(sin.split("|").length, 2);
  assert.equal(tiersPreimage({ enabled: ["piloto"], sell_off_months: 0 }), "piloto:300:12:local:no|0");
});

test("la preimagen no depende del orden en que se habilitaron", () => {
  assert.equal(
    tiersPreimage({ enabled: ["exclusiva", "piloto"], sell_off_months: 6 }),
    tiersPreimage({ enabled: ["piloto", "exclusiva"], sell_off_months: 6 }),
  );
});

test("sin fila del colectivo solo se ofrecen los niveles no exclusivos", () => {
  assert.deepEqual(
    nivelesDe(null).map((n) => n.id),
    ["piloto", "comercial", "coleccion"],
  );
  assert.deepEqual(
    nivelesDe({ enabled: ["piloto", "exclusiva"] }).map((n) => n.id),
    ["piloto", "exclusiva"],
  );
});

test("una exclusiva viva retira el diseno y al vencer lo devuelve", () => {
  const lic = {
    exclusive: true,
    accepted_at: "2026-01-01T00:00:00.000Z",
    expires_at: "2027-01-01T00:00:00.000Z",
    sell_off_until: "2027-07-01T00:00:00.000Z",
  };
  assert.deepEqual(disponible([lic], Date.parse("2026-06-01T00:00:00Z")), {
    libre: false,
    hasta: lic.expires_at,
  });
  // Durante la liquidacion ya esta libre: agotar stock no prolonga la
  // exclusividad.
  assert.equal(disponible([lic], Date.parse("2027-03-01T00:00:00Z")).libre, true);
  assert.equal(disponible([{ ...lic, exclusive: false }], Date.parse("2026-06-01T00:00:00Z")).libre, true);
  assert.equal(disponible([], Date.parse("2026-06-01T00:00:00Z")).libre, true);
});
