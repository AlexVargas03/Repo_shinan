import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  ANCHOS,
  cp1252,
  dossierBlobUrl,
  dossierFileName,
  dossierPdf,
  envolver,
  fechaLarga,
  jpegInfo,
  medir,
} from "./dossier.js";

// JPEG baseline real de 8x8 RGB (SOF0 = FF C0, 642 bytes), generado con
// System.Drawing. Sirve para comprobar el XObject sin depender de archivos.
const JPG_B64 =
  "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAAIAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwCG1sunFFFFeXOpK4YarL2aP//Z";
const JPG = Buffer.from(JPG_B64, "base64");

const relato600 = (
  "Este kené nace de la crecida del río en los meses de lluvia. " +
  "Las líneas gruesas son el cauce principal y las delgadas, los brazos que se abren cuando el agua sube y cubre los bajiales.\n" +
  "Mi abuela lo pintaba sobre tocuyo con huito; yo lo paso al telar y agrego el rombo del centro, que es la laguna que queda cuando el agua baja.\n" +
  "Pido al consejo que lo revise porque quiero que se use en telas para la venta, no en objetos sagrados. La ganancia se reparte según el reglamento de la comunidad y una parte va al fondo de las mayores. Lo tejí en tres semanas, entre la chacra y el río, con hilo teñido en casa."
).slice(0, 600);

const base = {
  id: "7d2f3a1e-5b4c-4d8e-9f0a-1b2c3d4e5f60",
  title: "Kené de agua alta · Ñandú",
  collective: "Taller del río Ucayali",
  region: "Ucayali",
  technique: "Tejido en telar de cintura",
  story: relato600,
  photo: "data:image/jpeg;base64," + JPG_B64,
  voice: "data:audio/webm;base64,AAAA",
  created_at: "2026-12-10T15:00:00",
  price: 180,
};
const opts = { autora: "Rosa S.", ahora: "2026-12-19T12:00:00" };

// Un byte por caracter: los indices de la cadena son offsets del archivo.
const latin1 = (bytes) => Buffer.from(bytes).toString("latin1");
const paginasDe = (s) => (s.match(/\/Type \/Page /g) || []).length;
const cuenta = (s) => Number(/\/Count (\d+)/.exec(s)[1]);
const lineasTj = (s) => (s.match(/ Tj ET\n/g) || []).length;
// Lineas de texto entre el titulo del relato y el de la seccion siguiente.
const lineasRelato = (s) => {
  const cab = "(Relato de la autora) Tj ET\n";
  const a = s.indexOf(cab) + cab.length;
  return lineasTj(s.slice(a, s.indexOf("(Qu\xE9 decide el consejo) Tj", a)));
};

// Flujos del archivo: donde empiezan los datos y que /Length declaran.
function flujos(s) {
  const out = [];
  let i = -1;
  while ((i = s.indexOf("stream\n", i + 1)) >= 0) {
    if (s.slice(i - 3, i) !== ">>\n") continue;
    const dict = s.slice(s.lastIndexOf(" 0 obj\n", i), i);
    out.push({ dict, inicio: i + 7, largo: Number(/\/Length (\d+)/.exec(dict)[1]) });
  }
  return out;
}

function verificarEstructura(bytes) {
  const s = latin1(bytes);
  assert.ok(s.startsWith("%PDF-1.4\n"));
  assert.deepEqual([...bytes.slice(9, 14)], [0x25, 0xe2, 0xe3, 0xcf, 0xd3]);
  assert.ok(s.endsWith("%%EOF\n"));
  const fin = /startxref\n(\d+)\n%%EOF\n$/.exec(s);
  assert.ok(fin, "startxref al final");
  const xref = Number(fin[1]);
  assert.equal(s.slice(xref, xref + 4), "xref");
  const cab = /^xref\n0 (\d+)\n/.exec(s.slice(xref));
  const n = Number(cab[1]);
  const p = xref + cab[0].length;
  assert.equal(s.slice(p, p + 20), "0000000000 65535 f \n");
  for (let i = 1; i < n; i++) {
    const e = s.slice(p + i * 20, p + (i + 1) * 20);
    assert.match(e, /^\d{10} 00000 n \n$/);
    assert.ok(s.startsWith(`${i} 0 obj\n`, Number(e.slice(0, 10))), `objeto ${i}`);
  }
  assert.ok(s.includes(`trailer\n<< /Size ${n} /Root 1 0 R >>\nstartxref`));
  assert.equal(n - 1, (s.match(/ 0 obj\n/g) || []).length);
  assert.equal(cuenta(s), paginasDe(s));
  return s;
}

test("el archivo arranca en %PDF-1.4, termina en %%EOF y la xref apunta en bytes", () => {
  const s = verificarEstructura(dossierPdf(base, opts));
  assert.ok(s.includes("/BaseFont /Helvetica /Encoding /WinAnsiEncoding"));
  assert.ok(s.includes("/BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding"));
  assert.ok(s.includes("/MediaBox [0 0 595.28 841.89]"));
});

test("cada /Length es el numero exacto de bytes entre stream y endstream", () => {
  for (const d of [base, { ...base, photo: null }, { ...base, review_state: "observed", review_note: relato600 }]) {
    const s = latin1(dossierPdf(d, opts));
    const fs = flujos(s);
    assert.ok(fs.length >= paginasDe(s));
    for (const f of fs) {
      assert.equal(s.slice(f.inicio + f.largo, f.inicio + f.largo + 10), "\nendstream");
      assert.equal(s.indexOf("\nendstream", f.inicio), f.inicio + f.largo);
    }
  }
});

test("una foto JPEG se incrusta como XObject DCTDecode con sus medidas", () => {
  assert.deepEqual(jpegInfo(JPG), { ancho: 8, alto: 8, comps: 3 });
  const s = verificarEstructura(dossierPdf(base, opts));
  assert.ok(s.includes("/Type /XObject /Subtype /Image /Width 8 /Height 8 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode"));
  assert.ok(s.includes(`/Length ${JPG.length} >>\nstream\n${JPG.toString("latin1")}\nendstream`));
  assert.ok(s.includes("/XObject << /Im1 5 0 R >>"));
  // 8x8 escalada a la caja de 300 pt de alto, pegada al margen izquierdo.
  assert.match(s, /q 300 0 0 300 56 [\d.]+ cm \/Im1 Do Q/);
  assert.ok(!s.includes("Fotograf\xEDa disponible"));
});

test("sin JPEG no hay imagen y se avisa que la foto esta en la plataforma", () => {
  for (const photo of ["/t1.webp", undefined, null, "data:image/png;base64,iVBORw0KGgo=", "data:image/jpeg;base64,AAAA"]) {
    const s = verificarEstructura(dossierPdf({ ...base, photo }, opts));
    assert.ok(!s.includes("/Subtype /Image"));
    assert.ok(!s.includes("/XObject"));
    assert.ok(s.includes("(Fotograf\xEDa disponible en la plataforma) Tj"));
  }
});

test("los acentos y la enie salen en cp1252, no como interrogaciones", () => {
  const s = latin1(dossierPdf(base, opts));
  assert.ok(s.includes("(Ken\xE9 de agua alta \xB7 \xD1and\xFA) Tj"));
  assert.ok(!/Ken\?|\?and/.test(s));
  assert.ok(s.includes("(SHINAN \xB7 PROPUESTA DE DISE\xD1O PARA EL CONSEJO) Tj"));
  assert.ok(s.includes("(Generado el 19 de diciembre de 2026) Tj"));
  assert.ok(s.includes("(T\xC9CNICA) Tj"));
});

test("cp1252: tabla alta, controles, NFD y lo imposible", () => {
  assert.equal(cp1252("–—…€•\u2018\u2019\u201C\u201D«»¿¡°"), "\x96\x97\x85\x80\x95\x91\x92\x93\x94\xAB\xBB\xBF\xA1\xB0");
  assert.equal(cp1252("e\u0301"), "\xE9");
  assert.equal(cp1252("a\tb\nc\rd"), "a b c d");
  assert.equal(cp1252("中文 ok"), "?? ok");
  const s = latin1(dossierPdf({ title: "Agua (alta) \\ río" }));
  assert.ok(s.includes("(Agua \\(alta\\) \\\\ r\xEDo) Tj"));
});

test("el nombre de archivo es un slug ascii", () => {
  assert.equal(dossierFileName({ title: "Kené de agua alta" }), "propuesta-kene-de-agua-alta.pdf");
  assert.equal(dossierFileName({ title: "  ¡Ñandú 2026!  " }), "propuesta-nandu-2026.pdf");
  assert.equal(dossierFileName({}), "propuesta-sin-titulo.pdf");
  assert.equal(dossierFileName({ title: "···" }), "propuesta-sin-titulo.pdf");
  assert.equal(dossierFileName(null), "propuesta-sin-titulo.pdf");
});

test("un relato de 600 caracteres se parte en varias lineas y hay salto de pagina cuando no cabe", () => {
  assert.equal(relato600.length, 600);
  const con = latin1(dossierPdf({ ...base, photo: null }, opts));
  const sin = latin1(dossierPdf({ ...base, photo: null, story: "" }, opts));
  assert.ok(lineasRelato(con) > 6, `${lineasRelato(con)} lineas`);
  assert.equal(lineasRelato(sin), 1);
  assert.ok(sin.includes("(La autora no a\xF1adi\xF3 relato escrito.) Tj"));
  assert.equal(paginasDe(con), 1);
  assert.equal(cuenta(con), 1);

  // Foto de 300 pt mas relato y nota del consejo de 600 caracteres: dos paginas.
  const largo = verificarEstructura(
    dossierPdf({ ...base, review_state: "observed", review_note: relato600, reviewed_at: "2026-12-18T12:00:00" }, opts),
  );
  assert.ok(paginasDe(largo) >= 2);
  assert.equal(cuenta(largo), paginasDe(largo));
  assert.ok(largo.includes("(Estado de la revisi\xF3n: En observaci\xF3n \xB7 18 de diciembre de 2026) Tj"));
  for (let i = 1; i <= paginasDe(largo); i++)
    assert.ok(largo.includes(`(id ${base.id} \xB7 p\xE1gina ${i} de ${paginasDe(largo)}) Tj`), `pie ${i}`);

  // Mucho mas texto: siguen saliendo paginas validas con /Count correcto.
  const enorme = verificarEstructura(dossierPdf({ ...base, story: relato600, review_state: "rejected", review_note: (relato600 + "\n").repeat(12) }, opts));
  assert.ok(paginasDe(enorme) >= 3, `${paginasDe(enorme)} paginas`);
});

test("los datos reflejan lo que trae el diseno", () => {
  const s = latin1(dossierPdf(base, opts));
  assert.ok(s.includes("(S/ 180) Tj"));
  assert.ok(s.includes("(Incluido) Tj"));
  assert.ok(s.includes("(10 de diciembre de 2026) Tj"));
  assert.ok(s.includes(`(${base.id}) Tj`));
  assert.ok(s.includes("(Comunidad: Taller del r\xEDo Ucayali \xB7 Autora: Rosa S.) Tj"));
  const vacio = latin1(dossierPdf({}, { ahora: "2026-12-19T12:00:00" }));
  assert.ok(vacio.includes("(Propuesta sin t\xEDtulo) Tj"));
  assert.ok(!vacio.includes("PRECIO"));
  assert.ok(vacio.includes("(No incluido) Tj"));
  assert.ok(vacio.includes("(Sin fecha) Tj"));
  assert.ok(vacio.includes("(Comunidad: no indicada \xB7 Autora: Autora de la comunidad) Tj"));
  assert.ok(vacio.includes("\xB7 p\xE1gina 1 de 1) Tj"));
  assert.ok(!vacio.includes("Estado de la revisi\xF3n"));
});

test("medidas AFM y partido de lineas", () => {
  assert.equal(ANCHOS.F1.length, 95);
  assert.equal(ANCHOS.F2.length, 95);
  assert.equal(medir("Hola", "F1", 10), 20.56);
  assert.equal(medir("é", "F1", 10), medir("e", "F1", 10));
  assert.deepEqual(envolver("uno dos tres cuatro", "F1", 10, 40), ["uno dos", "tres", "cuatro"]);
  const partes = envolver("a".repeat(200), "F1", 10, 100);
  assert.ok(partes.length > 1);
  assert.equal(partes.join(""), "a".repeat(200));
  assert.deepEqual(envolver("   ", "F1", 10, 100), []);
  assert.equal(fechaLarga("2026-03-05T10:00:00"), "5 de marzo de 2026");
  assert.equal(fechaLarga("no es fecha"), null);
  assert.equal(fechaLarga(null), null);
});

test("dossierBlobUrl devuelve una URL blob", { skip: typeof URL.createObjectURL !== "function" }, () => {
  const url = dossierBlobUrl(base, opts);
  assert.match(url, /^blob:/);
  URL.revokeObjectURL(url);
});

// Lectura con pypdf si hay un Python con el paquete; si no, se omite.
// "-X utf8" fuerza la salida en UTF-8: en Windows una tuberia sale en cp1252.
function pythonConPypdf() {
  for (const cmd of [["py", "-3"], ["python3"], ["python"]]) {
    const r = spawnSync(cmd[0], [...cmd.slice(1), "-X", "utf8", "-c", "import pypdf"], { stdio: "ignore" });
    if (!r.error && r.status === 0) return [...cmd, "-X", "utf8"];
  }
  return null;
}
const python = pythonConPypdf();

test("pypdf abre el archivo, cuenta las paginas y lee el titulo", { skip: python ? false : "no hay py -3 con pypdf" }, () => {
  const d = { ...base, review_state: "approved", review_note: "Aprobada en asamblea.", reviewed_at: "2026-12-18T12:00:00" };
  const bytes = dossierPdf(d, opts);
  const ruta = join(mkdtempSync(join(tmpdir(), "shinan-dossier-")), dossierFileName(d));
  writeFileSync(ruta, bytes);
  const codigo = [
    "import sys, pypdf",
    "r = pypdf.PdfReader(sys.argv[1], strict=True)",
    "print(len(r.pages))",
    "print(len(r.pages[0].images))",
    "print(r.pages[0].extract_text())",
  ].join("\n");
  const r = spawnSync(python[0], [...python.slice(1), "-c", codigo, ruta], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const [paginas, imagenes, ...resto] = r.stdout.split(/\r?\n/);
  assert.equal(Number(paginas), paginasDe(latin1(bytes)));
  assert.equal(Number(imagenes), 1);
  const texto = resto.join("\n");
  assert.match(texto, /PROPUESTA DE DISEÑO/);
  assert.ok(texto.includes("Kené de agua alta · Ñandú"));
  assert.ok(texto.includes("Relato de la autora"));
});
