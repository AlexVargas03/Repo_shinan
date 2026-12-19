// Junta las doce migraciones en el orden obligatorio, para pegarlas de una
// sola vez en el SQL Editor de Supabase. El orden no es alfabetico ni
// cronologico: cada archivo asume lo que dejaron los anteriores. niveles.sql
// va antes que cotizacion.sql porque cotizacion.pgtest.mjs comprueba su
// vocabulario de territorio contra public.territory_rank, que define niveles.
// El resultado es derivado: no se
// versiona, se regenera con  npm run sql:bundle
import { readFileSync, writeFileSync } from "node:fs";
const partes = [
  "schema.sql",
  "community.sql",
  "anchor.sql",
  "acreditacion.sql",
  "registro.sql",
  "comision.sql",
  "ficha.sql",
  "marca.sql",
  "niveles.sql",
  "cotizacion.sql",
  "firmas.sql",
  "revision.sql",
];
const salida = "migracion-shinan.sql";
writeFileSync(
  salida,
  [
    "-- SHINAN · migracion completa para base de PRUEBA.",
    "-- Generado por npm run sql:bundle el " + new Date().toISOString().slice(0, 10) + ".",
    "-- Orden obligatorio. No aplicar en produccion.",
    "",
    ...partes.map((f) => `-- ================= ${f} =================\n${readFileSync(f, "utf8")}`),
  ].join("\n"),
);
console.log(salida + " generado desde " + partes.join(" + "));
