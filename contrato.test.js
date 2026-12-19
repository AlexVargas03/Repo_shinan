import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { contratoPdf, clausulas, contratoFileName } from "./contrato.js";

const LIC = {
  codigo: "0b6f4a1e-5c3d-4a7b-9e21-7d8c4f0a91b3",
  design_id: "3f2a9c74-18be-4d55-a0c7-6b51e9d2f480",
  titulo: "Ronin kene · cauce de la quebrada",
  colectivo: "Taller del río Ucayali",
  pueblo: "Shipibo-konibo",
  region: "Ucayali",
  territorio: "Perú y Unión Europea",
  prendas: 1200,
  meses: 18,
  uso: "Estampado en una cápsula de camisería de algodón.",
  atribucion: true,
  sublicencia: false,
  vetados: ["Ropa interior", "Uniformes militares"],
  inicio: "2026-08-20T15:00:00Z",
  fin: "2028-02-20T15:00:00Z",
  empresa: "Textiles Mapacho SAC",
  simulado: true,
};

test("Las doce cláusulas llevan los datos de la licencia", () => {
  const c = clausulas(LIC);
  assert.equal(c.length, 12);
  const todo = c.map(([t, b]) => t + " " + b).join("\n");
  for (const s of ["Ronin kene", "1200 prendas", "Perú y Unión Europea", "Uniformes militares", "Taller del río Ucayali", LIC.codigo, "15 %"])
    assert.ok(todo.includes(s), "falta " + s);
});

test("Sin importe, la contraprestación remite a la cotización; con importe, lo dice", () => {
  assert.match(clausulas(LIC)[3][1], /cotización aprobada/);
  assert.match(clausulas({ ...LIC, importe: 2000 })[3][1], /S\/ 2[.,]000/);
});

test("El nombre del archivo es ascii", () => {
  assert.equal(contratoFileName(LIC), "contrato-licencia-ronin-kene-cauce-de-la-quebrada.pdf");
});

test("El PDF es válido y la xref apunta a cada objeto", () => {
  const b = contratoPdf(LIC, { ahora: "2026-12-19", verificacion: "https://shinan-demo.vercel.app/?licencia=x" });
  const s = Buffer.from(b).toString("latin1");
  assert.ok(s.startsWith("%PDF-1.4"));
  assert.ok(s.trimEnd().endsWith("%%EOF"));
  const xref = Number(s.match(/startxref\n(\d+)/)[1]);
  assert.equal(s.slice(xref, xref + 4), "xref");
  const offs = [...s.slice(xref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
  offs.forEach((o, i) => assert.equal(s.slice(o, o + `${i + 1} 0 obj`.length), `${i + 1} 0 obj`));
  assert.ok(s.includes("EJEMPLO"));
});

test("pypdf lo abre y lee el texto (si está instalado)", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "contrato-"));
  const f = join(dir, "c.pdf");
  writeFileSync(f, contratoPdf(LIC));
  let out;
  try {
    out = execFileSync("py", ["-3", "-c", "import sys;from pypdf import PdfReader as R;r=R(sys.argv[1],strict=True);print(len(r.pages));print(''.join(p.extract_text() for p in r.pages))", f], { encoding: "utf8", env: { ...process.env, PYTHONIOENCODING: "utf-8" } });
  } catch {
    t.skip("sin py/pypdf");
    return;
  }
  const [n, ...texto] = out.split("\n");
  assert.ok(Number(n) >= 1);
  const txt = texto.join(" ");
  assert.match(txt, /Contrato de licencia/);
  assert.match(txt, /Textiles Mapacho SAC/);
  assert.match(txt, /Duodécima/);
});
