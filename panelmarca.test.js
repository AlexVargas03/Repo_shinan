import { test } from "node:test";
import assert from "node:assert/strict";
import {
  UMBRALES,
  ESTADOS,
  estadoDe,
  estaActiva,
  diasHasta,
  avisos,
  resumen,
  alcance,
  licenciaPublicaPreimage,
  enlaceExplorador,
  enlaceVerificacion,
  certificado,
  filtrar,
  ordenar,
  cargarPanel,
  LIMITES,
  NOTA_UE,
} from "./panelmarca.js";
import { checkAnchor } from "./verify.js";

const DIA = 86400000;
const AHORA = Date.parse("2026-12-19T12:00:00Z");
const en = (dias) => new Date(AHORA + dias * DIA).toISOString();

const licencia = (extra = {}) => ({
  codigo: "0b6f4a1e-5c3d-4a7b-9e21-7d8c4f0a91b3",
  design_id: "3f2a9c74-18be-4d55-a0c7-6b51e9d2f480",
  titulo: "Ronin kene",
  colectivo: "Taller del río Ucayali",
  pueblo: "Shipibo-konibo",
  region: "Ucayali",
  empresa: "Atelier Mapacho SAC",
  territorio: "Perú",
  prendas: 500,
  meses: 12,
  uso: "Estampado en camisería.",
  atribucion: true,
  sublicencia: false,
  vetados: [],
  inicio: en(-100),
  fin: en(200),
  marco_hasta: null,
  revocada_en: null,
  simulado: true,
  anchor: null,
  ...extra,
});

// --- Vigencia -------------------------------------------------------------

test("el primer aviso llega con margen para convocar una asamblea", () => {
  // Si este umbral baja de 90 dias el panel deja de cumplir su encargo:
  // avisaria cuando ya no da tiempo a renovar, solo a dejar de usar el diseno.
  assert.ok(UMBRALES.aviso >= 90);
  assert.ok(UMBRALES.urgente < UMBRALES.aviso);
});

test("cada estado trae etiqueta y tono, para que el color no sea la senal unica", () => {
  for (const [clave, e] of Object.entries(ESTADOS)) {
    assert.ok(e.etiqueta.length > 0, clave);
    assert.ok(["verde", "oxido", "rojo", "neutro"].includes(e.tono), clave);
  }
});

test("una licencia con mucho plazo por delante esta vigente", () => {
  assert.equal(estadoDe(licencia(), AHORA).clave, "vigente");
});

test("entre 90 y 30 dias avisa, por debajo de 30 es urgente", () => {
  assert.equal(estadoDe(licencia({ fin: en(80) }), AHORA).clave, "porVencer");
  assert.equal(estadoDe(licencia({ fin: en(29) }), AHORA).clave, "urgente");
});

test("el umbral es inclusivo en los dos extremos", () => {
  assert.equal(estadoDe(licencia({ fin: en(90) }), AHORA).clave, "porVencer");
  assert.equal(estadoDe(licencia({ fin: en(91) }), AHORA).clave, "vigente");
  assert.equal(estadoDe(licencia({ fin: en(30) }), AHORA).clave, "urgente");
});

test("pasado el fin esta vencida y los dias salen negativos", () => {
  const e = estadoDe(licencia({ fin: en(-5) }), AHORA);
  assert.equal(e.clave, "vencida");
  assert.equal(e.dias, -5);
});

test("antes del inicio no esta vigente todavia", () => {
  assert.equal(
    estadoDe(licencia({ inicio: en(10), fin: en(300) }), AHORA).clave,
    "futura",
  );
});

// El error mas caro del panel seria decir "vigente" sobre una licencia
// revocada: la marca seguiria produciendo creyendo que esta cubierta.
test("la revocacion manda sobre el plazo", () => {
  const e = estadoDe(licencia({ revocada_en: en(-3) }), AHORA);
  assert.equal(e.clave, "revocada");
  assert.equal(e.tono, "rojo");
});

test("una revocacion con fecha futura todavia no revoca", () => {
  assert.equal(
    estadoDe(licencia({ revocada_en: en(5) }), AHORA).clave,
    "vigente",
  );
});

test("una fecha ilegible se trata como vencida, nunca como vigente", () => {
  assert.equal(estadoDe(licencia({ fin: "no es fecha" }), AHORA).clave, "vencida");
});

test("diasHasta redondea hacia arriba para no comerse el ultimo dia", () => {
  assert.equal(diasHasta(new Date(AHORA + DIA * 0.4).toISOString(), AHORA), 1);
  assert.equal(diasHasta(new Date(AHORA).toISOString(), AHORA), 0);
});

test("estaActiva cubre los tres estados en los que el uso esta permitido", () => {
  assert.deepEqual(
    ["vigente", "porVencer", "urgente", "futura", "vencida", "revocada"].map(
      estaActiva,
    ),
    [true, true, true, false, false, false],
  );
});

// --- Avisos ---------------------------------------------------------------

test("una cartera sana no genera avisos", () => {
  assert.deepEqual(avisos([licencia()], AHORA), []);
});

test("lo roto va antes que lo que va a romperse, y dentro de cada grupo lo mas proximo", () => {
  const lista = avisos(
    [
      licencia({ codigo: "a", fin: en(80) }),
      licencia({ codigo: "b", fin: en(-10) }),
      licencia({ codigo: "c", fin: en(15) }),
      licencia({ codigo: "d", revocada_en: en(-1) }),
    ],
    AHORA,
  );
  assert.deepEqual(
    lista.map((a) => a.clave),
    ["revocada", "vencida", "urgente", "porVencer"],
  );
});

test("cada aviso dice que hacer, no solo que pasa", () => {
  for (const a of avisos([licencia({ fin: en(15) })], AHORA)) {
    assert.ok(a.detalle.length > 20);
    assert.ok(a.titulo.includes("Ronin kene") || a.titulo.includes("Taller"));
  }
});

// Este es el aviso que no se puede deducir mirando solo la licencia: el
// reglamento de la asamblea puede caducar antes que el plazo concedido.
test("avisa si el reglamento del colectivo caduca antes que la licencia", () => {
  const hasta = new Date(AHORA + 40 * DIA).toISOString().slice(0, 10);
  const lista = avisos(
    [licencia({ fin: en(300), marco_hasta: hasta })],
    AHORA,
  );
  const marco = lista.find((a) => a.clave === "marco");
  assert.ok(marco);
  assert.match(marco.titulo, /reglamento/i);
});

test("no avisa del reglamento si caduca despues que la licencia", () => {
  const hasta = new Date(AHORA + 400 * DIA).toISOString().slice(0, 10);
  assert.deepEqual(
    avisos([licencia({ fin: en(300), marco_hasta: hasta })], AHORA),
    [],
  );
});

test("no avisa del reglamento de una licencia ya vencida", () => {
  const hasta = new Date(AHORA + 10 * DIA).toISOString().slice(0, 10);
  const lista = avisos([licencia({ fin: en(-20), marco_hasta: hasta })], AHORA);
  assert.equal(lista.filter((a) => a.clave === "marco").length, 0);
});

// --- Resumen y filtros ----------------------------------------------------

test("el resumen reparte cada licencia en una sola casilla", () => {
  const filas = [
    licencia({ codigo: "a" }),
    licencia({ codigo: "b", fin: en(40) }),
    licencia({ codigo: "c", fin: en(-1) }),
    licencia({ codigo: "d", revocada_en: en(-1) }),
    licencia({ codigo: "e", inicio: en(5), fin: en(400) }),
  ];
  const r = resumen(filas, AHORA);
  assert.deepEqual(r, {
    total: 5,
    vigentes: 2,
    porVencer: 1,
    vencidas: 1,
    revocadas: 1,
  });
  assert.equal(r.vigentes + r.porVencer + r.vencidas + r.revocadas, r.total);
});

// "Con aviso" no es un cuarto grupo estanco sino un subconjunto de las
// vigentes: una licencia que vence en 40 dias sigue autorizando el uso y tiene
// que aparecer en "Vigentes". Lo que si debe cumplirse es que entre vigentes y
// cerradas no se pierda ninguna fila.
test("vigentes y cerradas cubren la cartera entera, y los avisos son un subconjunto", () => {
  const filas = [
    licencia({ codigo: "a" }),
    licencia({ codigo: "b", fin: en(40) }),
    licencia({ codigo: "c", fin: en(-1) }),
    licencia({ codigo: "d", revocada_en: en(-1) }),
  ];
  assert.equal(filtrar(filas, "todas", AHORA).length, 4);
  const particion = ["activas", "cerradas"].flatMap((f) =>
    filtrar(filas, f, AHORA).map((l) => l.codigo),
  );
  assert.deepEqual(particion.sort(), ["a", "b", "c", "d"]);
  const conAviso = filtrar(filas, "avisos", AHORA).map((l) => l.codigo);
  assert.deepEqual(conAviso, ["b"]);
  const activas = filtrar(filas, "activas", AHORA).map((l) => l.codigo);
  assert.ok(conAviso.every((c) => activas.includes(c)));
});

test("ordenar pone lo roto primero y luego lo que vence antes", () => {
  const filas = [
    licencia({ codigo: "a", fin: en(300) }),
    licencia({ codigo: "b", fin: en(20) }),
    licencia({ codigo: "c", fin: en(-40) }),
  ];
  assert.deepEqual(
    ordenar(filas, AHORA).map((l) => l.codigo),
    ["c", "b", "a"],
  );
});

// --- Alcance --------------------------------------------------------------

test("el alcance dice tanto lo permitido como lo prohibido", () => {
  const puntos = alcance(licencia({ vetados: ["Ropa interior"] }));
  assert.ok(puntos.some((p) => p.permite));
  assert.ok(puntos.some((p) => !p.permite));
  assert.ok(puntos.some((p) => p.texto.includes("Ropa interior")));
  assert.ok(puntos.some((p) => /sublicenciar/.test(p.texto)));
  assert.ok(puntos.some((p) => /titularidad/.test(p.texto)));
});

test("sin sublicencia permitida el punto se muestra como prohibicion", () => {
  const no = alcance(licencia({ sublicencia: false })).find((p) =>
    /sublicenciar/.test(p.texto),
  );
  assert.equal(no.permite, false);
  const si = alcance(licencia({ sublicencia: true })).find((p) =>
    /sublicenciar/.test(p.texto),
  );
  assert.equal(si.permite, true);
});

// --- Preimagen ------------------------------------------------------------
// Gemela de public.public_payload en anchor.sql. Si cambia su forma, los
// sellos ya emitidos dejan de cuadrar.

test("la preimagen publica tiene cinco campos y usa milisegundos epoch", () => {
  const p = licenciaPublicaPreimage(licencia());
  const partes = p.split("|");
  assert.equal(partes.length, 5);
  assert.equal(partes[0], "3f2a9c74-18be-4d55-a0c7-6b51e9d2f480");
  assert.equal(partes[1], "500");
  assert.equal(partes[2], "12");
  assert.equal(partes[3], String(Date.parse(licencia().inicio)));
  assert.equal(partes[4], String(Date.parse(licencia().fin)));
});

test("design_id ausente da cadena vacia, como el coalesce de SQL", () => {
  const p = licenciaPublicaPreimage(licencia({ design_id: null }));
  assert.equal(p.split("|").length, 5);
  assert.ok(p.startsWith("|"));
});

// concat_ws omite los nulos: un campo ausente desaparece, no se vuelve ''.
test("un campo nulo se omite, igual que hace concat_ws", () => {
  assert.equal(licenciaPublicaPreimage(licencia({ meses: null })).split("|").length, 4);
});

test("la preimagen no contiene el importe acordado", () => {
  const p = licenciaPublicaPreimage(licencia({ agreed_fee: 4200 }));
  assert.ok(!p.includes("4200"));
});

// --- Enlaces --------------------------------------------------------------

test("el explorador cambia con la red y rechaza una transaccion malformada", () => {
  const tx = "0x" + "d9".repeat(32);
  assert.equal(enlaceExplorador(84532, tx), "https://sepolia.basescan.org/tx/" + tx);
  assert.equal(enlaceExplorador(8453, tx), "https://basescan.org/tx/" + tx);
  assert.equal(enlaceExplorador(1, tx), null);
  assert.equal(enlaceExplorador(84532, "0xabc"), null);
  assert.equal(enlaceExplorador(84532, null), null);
});

test("el enlace de verificacion es el publico de la licencia", () => {
  const c = "0b6f4a1e-5c3d-4a7b-9e21-7d8c4f0a91b3";
  assert.equal(enlaceVerificacion(c), "/?licencia=" + c);
  assert.equal(
    enlaceVerificacion(c, "https://shinan.pe"),
    "https://shinan.pe/?licencia=" + c,
  );
  assert.equal(enlaceVerificacion("no-es-uuid"), null);
});

// --- Certificado ----------------------------------------------------------

test("el certificado contesta las cinco preguntas del encargo", () => {
  const c = certificado(
    licencia({
      anchor: {
        kind: "license_public",
        subject: "0b6f4a1e-5c3d-4a7b-9e21-7d8c4f0a91b3",
        preimage: licenciaPublicaPreimage(licencia()),
        leaf: "aa".repeat(32),
        root: "bb".repeat(32),
        tx: "0x" + "cc".repeat(32),
        chain: 84532,
        proof: [{ hash: "dd".repeat(32), right: true }],
      },
    }),
    { ahora: AHORA, origen: "https://shinan.pe" },
  );
  assert.equal(c.diseno.titulo, "Ronin kene");
  assert.equal(c.comunidad.colectivo, "Taller del río Ucayali");
  assert.ok(c.autoriza.length > 3);
  assert.equal(c.hasta, licencia().fin);
  assert.equal(c.verificacion, "https://shinan.pe/?licencia=" + licencia().codigo);
  assert.equal(c.prueba.hoja.length, 64);
  assert.equal(c.prueba.raiz.length, 64);
  assert.equal(c.prueba.red, "Base Sepolia");
  assert.equal(c.prueba.coincide, true);
  assert.equal(c.prueba.pasos, 1);
});

test("si la preimagen anclada no es la que se muestra, el certificado lo dice", () => {
  const c = certificado(
    licencia({
      anchor: { leaf: "aa".repeat(32), root: "bb".repeat(32), preimage: "otra cosa", chain: 84532 },
    }),
    { ahora: AHORA },
  );
  assert.equal(c.prueba.coincide, false);
});

test("sin anclaje el certificado no inventa una prueba", () => {
  assert.equal(certificado(licencia(), { ahora: AHORA }).prueba, null);
});

// El certificado se ensena a terceros. La hoja que lo respalda es
// license_public, que omite el importe a proposito; meterlo aqui obligaria a
// la marca a elegir entre probar el origen y guardar su contrato.
test("el certificado nunca expone el importe pagado", () => {
  const c = certificado(licencia({ agreed_fee: 4200, importe: 4200 }), {
    ahora: AHORA,
  });
  assert.ok(!JSON.stringify(c).includes("4200"));
});

test("el certificado lleva impresos sus propios limites", () => {
  const c = certificado(licencia(), { ahora: AHORA });
  assert.equal(c.limites, LIMITES);
  assert.ok(LIMITES.length >= 5);
  assert.ok(LIMITES.some((l) => /consentimiento/i.test(l)));
  assert.ok(LIMITES.some((l) => /mandato/i.test(l)));
  assert.ok(LIMITES.some((l) => /pago/i.test(l)));
});

// El acto delegado del pasaporte digital de producto no esta publicado: el
// certificado describe lo que documenta y niega expresamente acreditar la
// norma. Si alguien cambia esa frase por una promesa, esta prueba cae.
test("no se promete cumplimiento del pasaporte digital de producto de la UE", () => {
  assert.match(NOTA_UE, /no constituye ni acredita cumplimiento/i);
  assert.ok(!/cumple|conforme a la norma/i.test(NOTA_UE));
});

// --- Frontera de datos ----------------------------------------------------

test("cargarPanel se deja sustituir sin tocar nada mas", async () => {
  const falsa = [licencia({ codigo: "x" })];
  const filas = await cargarPanel({ cargar: () => falsa });
  assert.equal(filas, falsa);
});

test("la cartera simulada va marcada como simulada, fila por fila", async () => {
  const filas = await cargarPanel({ ahora: AHORA });
  assert.ok(filas.length >= 5);
  for (const f of filas) assert.equal(f.simulado, true);
});

test("la cartera simulada ejerce los estados que el panel tiene que mostrar", async () => {
  const filas = await cargarPanel({ ahora: AHORA });
  const claves = new Set(filas.map((f) => estadoDe(f, AHORA).clave));
  for (const esperada of ["vigente", "porVencer", "urgente", "vencida", "revocada"])
    assert.ok(claves.has(esperada), "falta " + esperada);
  assert.ok(avisos(filas, AHORA).some((a) => a.clave === "marco"));
});

test("cada fila simulada respeta el contrato de datos", async () => {
  for (const f of await cargarPanel({ ahora: AHORA })) {
    for (const campo of [
      "codigo",
      "design_id",
      "titulo",
      "colectivo",
      "empresa",
      "territorio",
      "prendas",
      "meses",
      "uso",
      "inicio",
      "fin",
    ])
      assert.ok(f[campo] != null, campo + " en " + f.codigo);
    assert.match(f.codigo, /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/);
    assert.match(f.design_id, /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/);
    assert.ok(Array.isArray(f.vetados));
    assert.equal(typeof f.atribucion, "boolean");
    assert.equal(typeof f.sublicencia, "boolean");
  }
});

// El anclaje simulado es un arbol de una sola hoja, asi que la verificacion
// recorre el mismo camino que con una licencia real: si checkAnchor dejara de
// cuadrar sobre estos datos, el panel estaria mintiendo en pantalla.
test("el anclaje simulado verifica de verdad contra verify.js", async () => {
  for (const f of await cargarPanel({ ahora: AHORA })) {
    assert.equal(f.anchor.kind, "license_public");
    assert.equal(f.anchor.preimage, licenciaPublicaPreimage(f));
    assert.equal(f.anchor.chain, 84532);
    const r = await checkAnchor(
      f.anchor,
      f.anchor.kind,
      f.anchor.subject,
      f.anchor.preimage,
    );
    assert.equal(r, "ok", f.codigo);
  }
});

test("alterar un dato de la fila rompe la verificacion", async () => {
  const [f] = await cargarPanel({ ahora: AHORA });
  const r = await checkAnchor(
    f.anchor,
    f.anchor.kind,
    f.anchor.subject,
    licenciaPublicaPreimage({ ...f, prendas: f.prendas + 1 }),
  );
  assert.equal(r, "no-cuadra");
});

test("las fechas simuladas son relativas al reloj que se le pasa", async () => {
  const a = await cargarPanel({ ahora: AHORA });
  const b = await cargarPanel({ ahora: AHORA + 30 * DIA });
  assert.notEqual(a[0].fin, b[0].fin);
  assert.equal(
    Math.round((Date.parse(b[0].fin) - Date.parse(a[0].fin)) / DIA),
    30,
  );
});
