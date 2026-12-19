import { test } from "node:test";
import assert from "node:assert/strict";
import {
  EJEMPLOS,
  TECNICAS,
  SENSIBILIDADES,
  DISPONIBILIDADES,
  FILTROS_VACIOS,
  clasificacionDe,
  licenciable,
  accionDe,
  filtrar,
  ordenar,
  resumen,
  resumenTexto,
  leerFiltros,
  escribirFiltros,
  hayFiltros,
  regionesDe,
  tecnicasDe,
  paginar,
} from "./catalogo.js";

const ids = (l) => l.map((o) => o.id);

// --- La regla que no se puede romper -------------------------------------

test("Ningun diseno no licenciable tiene accion, mirando uno por uno", () => {
  const protegidos = EJEMPLOS.filter((o) => o.sensitivity === "no_licenciable");
  assert.ok(protegidos.length >= 1, "los ejemplos deben incluir alguno");
  for (const o of protegidos) {
    assert.equal(accionDe(o), null, o.title);
    assert.equal(licenciable(o), false, o.title);
  }
});

test("Ni filtrando, ni ordenando, ni paginando aparece uno con accion", () => {
  // Se recorre toda combinacion de filtros que la interfaz puede producir y
  // se comprueba la invariante sobre cada obra que sale. Una tarjeta con boton
  // sobre un motivo protegido es el unico fallo de este modulo que seria una
  // afirmacion falsa, no una molestia.
  const opciones = ["", ...DISPONIBILIDADES.map((d) => d.clave)];
  for (const disponibilidad of opciones)
    for (const tecnica of ["", ...TECNICAS])
      for (const orden of ["recientes", "colectivo"]) {
        const lista = ordenar(
          filtrar(EJEMPLOS, { tecnica, disponibilidad }),
          orden,
        );
        for (const o of paginar(lista, 2, 4).visibles)
          if (o.sensitivity === "no_licenciable")
            assert.equal(accionDe(o), null, `${o.title} / ${disponibilidad}`);
      }
});

test("Sin clasificacion falla cerrado: no licenciable y sin accion", () => {
  const huerfana = { id: "x", title: "Sin clasificar", technique: "Bordado" };
  assert.equal(licenciable(huerfana), false);
  assert.equal(accionDe(huerfana), null);
  assert.equal(clasificacionDe(huerfana).clave, "sin_clasificar");
  // Y una clasificacion que no existe tampoco abre la puerta.
  assert.equal(licenciable({ sensitivity: "lo_que_sea" }), false);
});

test("Restringido si es licenciable, pero su accion lo advierte", () => {
  const o = EJEMPLOS.find((x) => x.sensitivity === "restringido");
  assert.equal(licenciable(o), true);
  assert.match(accionDe(o).etiqueta, /condiciones/);
  assert.equal(SENSIBILIDADES.restringido.licenciable, true);
});

// --- Filtrado -------------------------------------------------------------

test("Filtra por tecnica", () => {
  const r = filtrar(EJEMPLOS, { tecnica: "Chaquira" });
  assert.ok(r.length > 0);
  assert.ok(r.every((o) => o.technique === "Chaquira"));
  assert.ok(r.length < EJEMPLOS.length);
});

test("Filtra por region", () => {
  const r = filtrar(EJEMPLOS, { region: "Junín" });
  assert.ok(r.length > 0);
  assert.ok(r.every((o) => o.region === "Junín"));
});

test("Filtra por disponibilidad, y 'licenciable' agrupa las dos", () => {
  const publicos = filtrar(EJEMPLOS, { disponibilidad: "publico" });
  const condicion = filtrar(EJEMPLOS, { disponibilidad: "restringido" });
  const todos = filtrar(EJEMPLOS, { disponibilidad: "licenciable" });
  assert.ok(publicos.every((o) => o.sensitivity === "publico"));
  assert.ok(condicion.every((o) => o.sensitivity === "restringido"));
  assert.equal(todos.length, publicos.length + condicion.length);
  assert.ok(todos.every(licenciable));
});

test("Dos filtros a la vez se aplican los dos", () => {
  const r = filtrar(EJEMPLOS, { region: "Ucayali", tecnica: "Bordado" });
  assert.ok(r.length > 0);
  assert.ok(r.every((o) => o.region === "Ucayali" && o.technique === "Bordado"));
  // Y es mas restrictivo que cualquiera de los dos por separado.
  assert.ok(r.length <= filtrar(EJEMPLOS, { region: "Ucayali" }).length);
  assert.ok(r.length <= filtrar(EJEMPLOS, { tecnica: "Bordado" }).length);
});

test("Tres filtros que no coinciden dan la lista vacia, no un error", () => {
  const r = filtrar(EJEMPLOS, {
    region: "Junín",
    tecnica: "Cestería",
    disponibilidad: "no_licenciable",
  });
  assert.deepEqual(r, []);
  assert.equal(resumen(r).total, 0);
});

test("Sin filtros devuelve el catalogo entero", () => {
  assert.equal(filtrar(EJEMPLOS, {}).length, EJEMPLOS.length);
  assert.equal(filtrar(EJEMPLOS, FILTROS_VACIOS).length, EJEMPLOS.length);
  assert.equal(hayFiltros(FILTROS_VACIOS), false);
  assert.equal(hayFiltros({ tecnica: "Tejido" }), true);
  // Cambiar el orden no es filtrar: el boton de limpiar no debe aparecer.
  assert.equal(hayFiltros({ orden: "colectivo" }), false);
});

// --- Orden ----------------------------------------------------------------

test("Ordenar no muta el arreglo que recibe", () => {
  const copia = EJEMPLOS.map((o) => o.id);
  ordenar(EJEMPLOS, "colectivo");
  ordenar(EJEMPLOS, "recientes");
  assert.deepEqual(EJEMPLOS.map((o) => o.id), copia);
});

test("Mas recientes primero", () => {
  const r = ordenar(EJEMPLOS, "recientes");
  for (let i = 1; i < r.length; i++)
    assert.ok(
      new Date(r[i - 1].created_at) >= new Date(r[i].created_at),
      `${r[i - 1].title} antes que ${r[i].title}`,
    );
});

test("Alfabetico por colectivo, con el titulo como desempate", () => {
  const r = ordenar(EJEMPLOS, "colectivo");
  for (let i = 1; i < r.length; i++) {
    const c = r[i - 1].collective.localeCompare(r[i].collective, "es");
    assert.ok(c <= 0, `${r[i - 1].collective} antes que ${r[i].collective}`);
    if (c === 0)
      assert.ok(r[i - 1].title.localeCompare(r[i].title, "es") <= 0);
  }
  assert.equal(r.length, EJEMPLOS.length);
});

test("Un criterio desconocido cae en 'recientes' en vez de romper", () => {
  assert.deepEqual(ids(ordenar(EJEMPLOS, "inventado")), ids(ordenar(EJEMPLOS)));
});

// --- Filtros en la URL ----------------------------------------------------

test("Ida y vuelta de leerFiltros y escribirFiltros", () => {
  const casos = [
    { tecnica: "Bordado", region: "Junín", disponibilidad: "", orden: "recientes" },
    { tecnica: "", region: "Ucayali", disponibilidad: "publico", orden: "colectivo" },
    { tecnica: "Cerámica", region: "", disponibilidad: "licenciable", orden: "recientes" },
    FILTROS_VACIOS,
  ];
  for (const f of casos) {
    const qs = escribirFiltros(f);
    assert.deepEqual(leerFiltros(qs), f, qs);
    // Y es estable: escribir lo leido da la misma cadena.
    assert.equal(escribirFiltros(leerFiltros(qs)), qs);
  }
});

test("El catalogo sin tocar no ensucia la direccion", () => {
  assert.equal(escribirFiltros(FILTROS_VACIOS), "");
  assert.equal(escribirFiltros({ orden: "recientes" }), "");
  assert.equal(escribirFiltros({ orden: "colectivo" }), "?orden=colectivo");
});

test("Un enlace con valores invalidos enseña el catalogo, no una averia", () => {
  const f = leerFiltros("?tecnica=Macrame&disponibilidad=gratis&orden=precio");
  assert.equal(f.tecnica, "");
  assert.equal(f.disponibilidad, "");
  assert.equal(f.orden, "recientes");
  assert.equal(hayFiltros(f), false);
  assert.equal(filtrar(EJEMPLOS, f).length, EJEMPLOS.length);
});

test("leerFiltros aguanta basura y acepta con o sin interrogacion", () => {
  for (const malo of ["", "?", undefined, null, 42, {}])
    assert.deepEqual(leerFiltros(malo), FILTROS_VACIOS);
  assert.equal(leerFiltros("tecnica=Tejido").tecnica, "Tejido");
  assert.equal(leerFiltros("?tecnica=Tejido").tecnica, "Tejido");
  // La region es texto libre en la base: se recorta al limite del CHECK.
  assert.equal(leerFiltros("?region=" + "a".repeat(80)).region.length, 50);
});

// --- Recuento -------------------------------------------------------------

test("El recuento separa licenciables de protegidos y suma", () => {
  const r = resumen(EJEMPLOS);
  assert.equal(r.total, EJEMPLOS.length);
  assert.equal(r.disponibles + r.protegidos, r.total);
  assert.equal(
    r.protegidos,
    EJEMPLOS.filter((o) => !licenciable(o)).length,
  );
  assert.ok(r.condiciones > 0 && r.condiciones <= r.disponibles);
});

test("El texto del recuento dice las tres cifras, tambien en singular", () => {
  assert.match(resumenTexto(EJEMPLOS), /^\d+ diseños · \d+ disponibles · \d+ no licenciables$/);
  const uno = EJEMPLOS.filter((o) => o.sensitivity === "no_licenciable").slice(0, 1);
  assert.equal(resumenTexto(uno), "1 diseño · 0 disponibles · 1 no licenciable");
  // La cifra de protegidos aparece aunque sea cero: es parte del mensaje.
  assert.match(resumenTexto(filtrar(EJEMPLOS, { disponibilidad: "publico" })), /0 no licenciables$/);
  assert.equal(resumenTexto([]), "0 diseños · 0 disponibles · 0 no licenciables");
});

// --- Opciones y paginado --------------------------------------------------

test("Las opciones de filtro salen de los datos, sin huecos", () => {
  const regiones = regionesDe(EJEMPLOS);
  assert.deepEqual(regiones, [...new Set(regiones)]);
  assert.ok(regiones.every((r) => EJEMPLOS.some((o) => o.region === r)));
  const tecnicas = tecnicasDe(EJEMPLOS);
  assert.ok(tecnicas.every((t) => EJEMPLOS.some((o) => o.technique === t)));
  // En el orden de la taxonomia, no alfabetico.
  assert.deepEqual(tecnicas, TECNICAS.filter((t) => tecnicas.includes(t)));
  // Una obra sin region no inventa una opcion vacia en el desplegable.
  assert.deepEqual(regionesDe([{ region: "" }, { region: "Loreto" }]), ["Loreto"]);
});

test("Paginar acumula y avisa de cuantas quedan", () => {
  const p1 = paginar(EJEMPLOS, 1, 6);
  assert.equal(p1.visibles.length, 6);
  assert.equal(p1.restantes, EJEMPLOS.length - 6);
  const p2 = paginar(EJEMPLOS, 2, 6);
  assert.equal(p2.visibles.length, 12);
  assert.deepEqual(ids(p1.visibles), ids(p2.visibles).slice(0, 6));
  const fin = paginar(EJEMPLOS, 99, 6);
  assert.equal(fin.visibles.length, EJEMPLOS.length);
  assert.equal(fin.restantes, 0);
  assert.deepEqual(paginar([], 1, 6).visibles, []);
});

// --- Los datos de ejemplo cumplen lo que el encargo pide -------------------

test("Los ejemplos cubren el abanico que la vitrina tiene que aguantar", () => {
  assert.ok(EJEMPLOS.length >= 12 && EJEMPLOS.length <= 18);
  const sens = new Set(EJEMPLOS.map((o) => o.sensitivity));
  assert.deepEqual(
    [...sens].sort(),
    ["no_licenciable", "publico", "restringido"],
  );
  assert.ok(new Set(EJEMPLOS.map((o) => o.technique)).size >= 5);
  assert.ok(new Set(EJEMPLOS.map((o) => o.region)).size >= 3);
  assert.ok(EJEMPLOS.some((o) => !o.photo), "hace falta una obra sin foto");
  assert.equal(new Set(EJEMPLOS.map((o) => o.id)).size, EJEMPLOS.length);
  // Toda tecnica usada existe en el CHECK de ficha.sql, o la base la rechazaria.
  assert.ok(EJEMPLOS.every((o) => TECNICAS.includes(o.technique)));
});
