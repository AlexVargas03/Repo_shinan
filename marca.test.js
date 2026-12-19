import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PASOS,
  ESTADOS,
  REQUISITOS,
  TIPOS_ID,
  DOCUMENTOS,
  DOCUMENTOS_EXIGIDOS,
  CAMPOS_PUBLICOS,
  ALCANCE_VALIDACION,
  digitoRuc,
  rucValido,
  idFiscalValido,
  normalizarTaxId,
  correoValido,
  faltantes,
  avance,
  pendientesDe,
  puedeSolicitar,
  constanciaPreimage,
} from "./marca.js";

// Troncos inventados con el digito calculado por el algoritmo. Ninguno
// pertenece a una empresa real.
const identidad = {
  legal_name: "Textiles Sintéticos SAC",
  country: "PE",
  tax_id: "20123456786",
  tax_id_kind: "ruc",
  sector: "Moda y textiles",
  size: "pequena",
};
const reps = [
  {
    full_name: "Ana Quispe",
    position: "Gerente general",
    email: "ana@demo.pe",
    powers_accredited: true,
  },
];
const docs = [{ kind: "ficha_ruc" }, { kind: "poder_representacion" }];

test("son cuatro pasos y el ultimo es el de la plataforma", () => {
  assert.equal(PASOS.length, 4);
  assert.deepEqual(
    PASOS.map((p) => p.id),
    ["identidad", "representante", "documentos", "revision"],
  );
  assert.equal(PASOS.at(-1).actor, "La plataforma");
});

// El digito verificador es el unico calculo real de este modulo, asi que se
// comprueba contra el valor obtenido a mano, no contra la propia funcion.
test("el digito verificador sale del modulo 11 con los pesos de SUNAT", () => {
  // 2 0 1 2 3 4 5 6 7 8 por 5 4 3 2 7 6 5 4 3 2 suman 148; 148 mod 11 = 5 y
  // 11 - 5 = 6.
  assert.equal(digitoRuc("2012345678"), 6);
  // 187 mod 11 = 0 y 11 - 0 = 11, que SUNAT mapea a 1.
  assert.equal(digitoRuc("1098765432"), 1);
  // 12 mod 11 = 1 y 11 - 1 = 10, que SUNAT mapea a 0.
  assert.equal(digitoRuc("2000000001"), 0);
  assert.equal(digitoRuc("123"), null);
  assert.equal(digitoRuc("20123456 8"), null);
});

test("un RUC valido se acepta y uno con un digito cambiado no", () => {
  for (const v of ["20123456786", "10987654321", "20000000010"])
    assert.ok(rucValido(v), v);
  // Cambiar un digito del tronco invalida el numero: es justo lo que el
  // digito verificador existe para detectar.
  assert.equal(rucValido("20123456785"), false);
  assert.equal(rucValido("20133456786"), false);
});

test("el prefijo tambien importa, no solo el digito", () => {
  // Mismo tronco y mismo digito, prefijo que SUNAT no asigna.
  assert.equal(rucValido("30123456786"), false);
  assert.equal(rucValido("20123456786"), true);
});

test("rucValido no revienta con basura", () => {
  for (const v of [null, undefined, "", "abc", 20123456786, "2012345678A"])
    assert.equal(rucValido(v), false, String(v));
});

test("el identificador se normaliza antes de compararse", () => {
  // La unicidad en la base es (pais, identificador): si '20-123456786'
  // entrara tal cual, seria una fila distinta del mismo RUC.
  assert.equal(normalizarTaxId("20-123456786"), "20123456786");
  assert.equal(normalizarTaxId(" 20 123 456 786 "), "20123456786");
  assert.equal(normalizarTaxId("b12345678"), "B12345678");
  assert.equal(normalizarTaxId(null), "");
  assert.ok(idFiscalValido("ruc", "20-123456786"));
});

test("fuera del RUC solo se exige una forma plausible", () => {
  // Inventar una regla para el NIF o el EIN y aplicarla mal rechazaria
  // empresas reales, que es peor que dejarlo para la revision humana.
  assert.ok(idFiscalValido("nif", "B12345678"));
  assert.ok(idFiscalValido("ein", "123456789"));
  assert.equal(idFiscalValido("ein", "12345678"), false);
  assert.equal(idFiscalValido("otro", "AB"), false);
  assert.equal(idFiscalValido("inventado", "123456789"), false);
  for (const k of Object.keys(TIPOS_ID))
    assert.equal(typeof idFiscalValido(k, ""), "boolean", k);
});

test("un expediente vacio lo tiene todo pendiente", () => {
  const a = avance({}, [], []);
  assert.equal(a.completo, false);
  assert.equal(a.hechos, 0);
  assert.equal(a.falta.length, REQUISITOS.length);
  assert.equal(a.estado, "borrador");
});

test("el expediente completo son identidad, representante y dos documentos", () => {
  const a = avance(identidad, reps, docs);
  assert.equal(a.completo, true);
  assert.equal(a.fraccion, 1);
  assert.deepEqual(a.falta, []);
});

test("un RUC mal escrito deja el expediente incompleto aunque el campo este lleno", () => {
  const a = avance({ ...identidad, tax_id: "20123456785" }, reps, docs);
  assert.equal(a.completo, false);
  assert.equal(a.falta.length, 1);
  assert.equal(a.falta[0].texto, "un identificador fiscal válido");
  assert.equal(a.falta[0].paso, "identidad");
});

test("cada requisito apunta a un paso que existe y el aviso lleva alli", () => {
  const ids = PASOS.map((p) => p.id);
  for (const [paso] of REQUISITOS) assert.ok(ids.includes(paso), paso);
  const falta = faltantes({}, [], []);
  assert.equal(pendientesDe("documentos", falta), 2);
  // El cuarto paso no tiene requisitos propios: es lo que la plataforma hace,
  // no lo que la marca llena.
  assert.equal(pendientesDe("revision", falta), 0);
  assert.equal(
    pendientesDe("identidad", falta) + pendientesDe("representante", falta) + 2,
    REQUISITOS.length,
  );
});

test("faltan los dos documentos que la revision exige, por su nombre", () => {
  const textos = faltantes(identidad, reps, []).map((x) => x.texto);
  assert.deepEqual(textos, ["la ficha RUC", "el poder de representación"]);
  for (const k of DOCUMENTOS_EXIGIDOS) assert.ok(k in DOCUMENTOS, k);
});

test("declarar el poder no basta: hay que haber subido el poder", () => {
  const soloFicha = avance(identidad, reps, [{ kind: "ficha_ruc" }]);
  assert.equal(soloFicha.completo, false);
  assert.equal(soloFicha.falta[0].texto, "el poder de representación");
});

test("el correo se comprueba con laxitud, no con una regla estricta", () => {
  assert.ok(correoValido("ana@demo.pe"));
  assert.ok(correoValido("a.b+c@sub.dominio.com"));
  assert.equal(correoValido("ana@demo"), false);
  assert.equal(correoValido("ana demo@pe.com"), false);
  assert.equal(correoValido(null), false);
});

// puedeSolicitar es el gemelo de brand_can_request. Lo que fija esta prueba es
// que solo 'verificada' habilita: presentarse no habilita, y haber estado
// verificada y luego suspendida tampoco.
test("solo una marca verificada con poder vigente puede solicitar", () => {
  const conPoder = [{ powers_accredited: true }];
  assert.equal(puedeSolicitar({ status: "verificada" }, conPoder), true);
  for (const status of ["borrador", "en_revision", "rechazada", "suspendida"])
    assert.equal(puedeSolicitar({ status }, conPoder), false, status);
  assert.equal(puedeSolicitar({ status: "verificada" }, []), false);
  assert.equal(
    puedeSolicitar({ status: "verificada" }, [{ powers_accredited: false }]),
    false,
  );
});

test("sin marca la respuesta es 'no puede', no 'no se sabe'", () => {
  // El gemelo de SQL envuelve la subconsulta en coalesce(..., false) por lo
  // mismo: un NULL ahi haria que `if not ...` no fuera verdadero y la
  // solicitud pasara.
  assert.equal(puedeSolicitar(null, []), false);
  assert.equal(puedeSolicitar(undefined), false);
  assert.equal(puedeSolicitar({}, []), false);
});

test("un poder vencido deja de habilitar, uno sin fecha no caduca", () => {
  const ayer = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const manana = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const con = (powers_until) =>
    puedeSolicitar({ status: "verificada" }, [
      { powers_accredited: true, powers_until },
    ]);
  assert.equal(con(ayer), false);
  assert.equal(con(manana), true);
  assert.equal(con(null), true);
});

test("cada estado dice que significa y si habilita a solicitar", () => {
  for (const [k, v] of Object.entries(ESTADOS)) {
    assert.equal(typeof v.nombre, "string", k);
    assert.ok(v.dice.length > 10, k);
    assert.equal(typeof v.solicita, "boolean", k);
  }
  // Un solo estado habilita. Si manana se anade otro que tambien lo haga,
  // esta prueba obliga a decidirlo a proposito.
  assert.deepEqual(
    Object.entries(ESTADOS)
      .filter(([, v]) => v.solicita)
      .map(([k]) => k),
    ["verificada"],
  );
});

// La preimagen es el contrato con marca.sql: si cambia su forma, las
// constancias ya emitidas dejan de cuadrar con su propia huella.
test("la preimagen de la constancia tiene siempre cinco campos", () => {
  assert.equal(constanciaPreimage({}).split("|").length, 5);
  assert.equal(
    constanciaPreimage({ brand: "abc", decision: "verificada" }).split("|").length,
    5,
  );
});

test("un campo ausente y uno nulo dan la misma constancia", () => {
  assert.equal(
    constanciaPreimage({ brand: "abc" }),
    constanciaPreimage({ brand: "abc", reviewer: null, docs: null }),
  );
});

test("los documentos entran por su huella y ordenados", () => {
  // El orden de llegada no puede cambiar la preimagen: si lo hiciera, la misma
  // revision daria dos huellas distintas segun como se leyeran las filas.
  const a = constanciaPreimage({
    docs: [
      { kind: "poder_representacion", sha: "bb" },
      { kind: "ficha_ruc", sha: "aa" },
    ],
  });
  const b = constanciaPreimage({
    docs: [
      { kind: "ficha_ruc", sha: "aa" },
      { kind: "poder_representacion", sha: "bb" },
    ],
  });
  assert.equal(a, b);
  assert.ok(a.endsWith("ficha_ruc:aa;poder_representacion:bb"));
});

test("sustituir un documento cambia la constancia", () => {
  const base = { brand: "abc", decision: "verificada", reviewer: "rev", decided_at_ms: 1 };
  const antes = constanciaPreimage({ ...base, docs: [{ kind: "ficha_ruc", sha: "aa" }] });
  const despues = constanciaPreimage({ ...base, docs: [{ kind: "ficha_ruc", sha: "ab" }] });
  assert.notEqual(antes, despues);
});

// Lo que el modulo promete y lo que no tiene que estar en la interfaz, no solo
// en un comentario: el encargo lo pide asi y esta prueba lo mantiene.
test("el alcance de la validacion dice lo que no se comprueba", () => {
  assert.ok(ALCANCE_VALIDACION.si.length >= 2);
  assert.ok(ALCANCE_VALIDACION.no.length >= 2);
  assert.ok(ALCANCE_VALIDACION.no.some((x) => /SUNAT/.test(x)));
  assert.ok(ALCANCE_VALIDACION.no.some((x) => /poder/i.test(x)));
});

test("lo publico de una marca son cuatro campos y ninguno es de contacto", () => {
  assert.deepEqual(CAMPOS_PUBLICOS, ["legal_name", "country", "sector", "status"]);
  for (const prohibido of ["email", "phone", "address", "tax_id", "website"])
    assert.ok(!CAMPOS_PUBLICOS.includes(prohibido), prohibido);
});
