// Expediente de registro contra Postgres real (PGlite).
// Lo decisivo aqui es la paridad: la preimagen que el navegador reconstruye
// desde lo que muestra tiene que ser identica a la que Postgres ancla. Si
// difieren, el sello verde del expediente mentiria.
//   npm run test:ficha
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";
const { buildTree, proofFor, verifyProof, leafHash } = await import("./anchor.js");
const { fichaPreimage, nivelDe, VOCAB, TECNICAS } = await import("./expediente.js");

for (const ev of ["uncaughtException", "unhandledRejection"])
  process.on(ev, (e) => { console.error("ERROR: " + (e?.message ?? e)); process.exit(1); });

const db = await PGlite.create({ extensions: { pgcrypto } });
await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema auth; create schema extensions;
create table auth.users(id uuid primary key default gen_random_uuid(), email text);
create extension if not exists pgcrypto with schema extensions;
create or replace function auth.jwt() returns jsonb language sql stable
 as 'select coalesce(nullif(current_setting(''request.jwt.claims'', true),''''),''{}'')::jsonb';
create or replace function auth.uid() returns uuid language sql stable
 as 'select nullif(current_setting(''request.jwt.claim.sub'', true),'''')::uuid';`);
const PARTES = ["schema.sql","community.sql","anchor.sql","acreditacion.sql",
  "registro.sql","comision.sql","ficha.sql"];
for (const f of PARTES) await db.exec(readFileSync("./" + f, "utf8"));
console.log("migracion aplicada: " + PARTES.length + " archivos, hasta ficha.sql");

const q = async (s, p) => (await db.query(s, p)).rows;
const como = (u) => db.exec(`set request.jwt.claim.sub = '${u}'`);
let fallos = 0;
const ok = (c, m) => { console.log((c ? "  ok   " : "  FALLA") + "  " + m); if (!c) fallos++; };
const falla = async (fn, m) => {
  try { await fn(); ok(false, m); } catch { ok(true, m); }
};
const nuevo = async (c) => (await q("insert into auth.users(email) values($1) returning id",[c]))[0].id;

const autora = await nuevo("autora@demo.pe"), rep = await nuevo("rep@demo.pe");
const ajena = await nuevo("ajena@demo.pe");
const team = "Comunidad Demo";
await q("insert into public.communities(name,founder,practice) values($1,$2,false)",[team,rep]);
await q("insert into public.delegates(member,collective) values($1,$2),($3,$2)",[rep,team,autora]);
for (const p of [autora, rep])
  await q("insert into public.memberships(community,person,alias,state) values($1,$2,'socia','approved')",[team,p]);
await como(autora);

const obra = (await q(
 `insert into public.designs(id,title,collective,region,technique,price,story,photo,consent,voice_permission,status,sensitivity)
  values(gen_random_uuid(),'Cauce de la quebrada',$1,'Ucayali','Tejido',2000,'Pieza de prueba.',
   'data:image/jpeg;base64,${"A".repeat(120)}',true,false,'approved','publico') returning id`,[team]))[0].id;

console.log("\n1. Taxonomia de tecnicas");
for (const t of TECNICAS) {
  const r = await q("select $1 = any(enum_range) ok from (select ARRAY['Bordado','Tejido','Pintura','Telar de cintura','Chaquira','Cestería','Talla','Cerámica'] enum_range) s",[t]);
  ok(r[0].ok, `la lista de expediente.js admite '${t}'`);
}
await falla(() => q("update public.designs set technique='Macrame' where id=$1",[obra]),
  "una tecnica fuera de la taxonomia es rechazada");
await q("update public.designs set technique='Telar de cintura' where id=$1",[obra]);
ok(true, "una cushma en telar de cintura ya entra (antes no cabia)");
await q("update public.designs set technique='Tejido' where id=$1",[obra]);

console.log("\n2. Niveles del expediente");
const nivel = async () => (await q("select public.ficha_level($1) n",[obra]))[0].n;
ok(await nivel() === 0, "sin fotos el nivel es 0 aunque el diseno exista");

await q(`insert into public.design_photos(design_id,slot,image,sha)
 values($1,'completa','data:image/jpeg;base64,${"B".repeat(120)}',extensions.digest('completa','sha256'))`,[obra]);
ok(await nivel() === 1, "con una foto y la clasificacion: nivel 1, ficha basica");

await q(`insert into public.design_record(design_id,native_name,language,people,community,district,
  origin,learned_from,authors,motif,meaning)
 values($1,'Ronin kene','Shipibo-konibo','Shipibo-konibo','Paoyhan','Contamana',
  'tradicional','Mi abuela Rosa Sanchez',
  '[{"name":"Rosa Sanchez","role":"tejedora"},{"name":"Luz Vargas","role":"portadora"}]'::jsonb,
  'Ronin kene','El camino de la anaconda sobre el agua.')`,[obra]);
ok(await nivel() === 2, "con identificacion, autoria y motivo: nivel 2, ficha documentada");

await q(`update public.design_record set elements=ARRAY['meandro','rombo','simetria_cuadrante'],
  support=ARRAY['algodon_nativo'], dyes=ARRAY['huito','caoba'], hours=40,
  tools='Aguja de acero y bastidor', design_forbidden=ARRAY['calzado'],
  ceremonial_note='No usar en prendas de uso funerario.' where design_id=$1`,[obra]);
ok(await nivel() === 2, "con solo una foto sigue en 2 aunque los materiales esten");

for (const s of ["detalle","reverso"])
  await q(`insert into public.design_photos(design_id,slot,image,sha)
   values($1,$2,'data:image/jpeg;base64,${"C".repeat(120)}',extensions.digest($2,'sha256'))`,[obra,s]);
ok(await nivel() === 3, "con tres fotos y materiales: nivel 3, expediente completo");

// Un expediente lleno de contenido de nivel 2 y 3 pero sin ninguna foto: el
// nivel tiene que caer a 0, no quedarse en 2. Va sobre una obra aparte para
// no alterar la que viene usandose.
const sinFoto = (await q(
 `insert into public.designs(id,title,collective,region,technique,price,story,photo,consent,voice_permission,status,sensitivity)
  values(gen_random_uuid(),'Sin foto',$1,'Ucayali','Tejido',2000,'x',
   'data:image/jpeg;base64,${"G".repeat(120)}',true,false,'approved','publico') returning id`,[team]))[0].id;
await q(`insert into public.design_record(design_id,native_name,people,community,origin,
  authors,motif,meaning,elements,support,dyes)
 values($1,'Nombre','Pueblo','Comunidad','tradicional',
  '[{"name":"Rosa","role":"tejedora"}]'::jsonb,'Motivo','Significado',
  ARRAY['rombo'],ARRAY['tocuyo'],ARRAY['huito'])`,[sinFoto]);
ok((await q("select public.ficha_level($1) n",[sinFoto]))[0].n === 0,
  "si falta un requisito del nivel 1 el nivel cae a 0, no a 2");

console.log("\n3. Paridad de preimagen entre SQL y JavaScript");
const leer = async () => {
  const r = (await q("select * from public.design_record where design_id=$1",[obra]))[0];
  const p = await q("select slot, encode(sha,'hex') sha from public.design_photos where design_id=$1",[obra]);
  return { ...r, photos: p };
};
const pgPre = async () =>
  (await q("select public.ficha_preimage(r) p from public.design_record r where design_id=$1",[obra]))[0].p;

let sql = await pgPre(), js = fichaPreimage(await leer());
ok(sql === js, "la preimagen de Postgres y la de expediente.js coinciden");
if (sql !== js) console.log("    SQL: " + sql + "\n    JS : " + js);
ok(sql.split("|").length === 20, "la preimagen tiene los 20 campos esperados");

await q("update public.design_record set district=null where design_id=$1",[obra]);
sql = await pgPre(); js = fichaPreimage(await leer());
ok(sql === js, "con un campo nulo tambien coinciden (concat_ws omite nulos)");

await q("update public.design_record set authors='[{\"name\":\"Rosa Sanchez\",\"role\":\"tejedora\"}]'::jsonb where design_id=$1",[obra]);
sql = await pgPre(); js = fichaPreimage(await leer());
ok(sql === js, "con un solo autor coinciden");
await q(`update public.design_record set district='Contamana',
 authors='[{"name":"Rosa Sanchez","role":"tejedora"},{"name":"Luz Vargas","role":"portadora"}]'::jsonb
 where design_id=$1`,[obra]);

console.log("\n4. Integridad de los datos");
await falla(() => q("update public.design_record set motif='Ronin|kene' where design_id=$1",[obra]),
  "una barra vertical en un campo es rechazada (haria ambigua la preimagen)");
await falla(() => q("update public.design_record set origin='inventado' where design_id=$1",[obra]),
  "un origen fuera del vocabulario es rechazado");
await falla(() => q("update public.design_record set dyes=ARRAY['acrilico'] where design_id=$1",[obra]),
  "un tinte fuera del vocabulario es rechazado");
await falla(() => q(`update public.design_record set authors='[{"name":"Rosa"}]'::jsonb where design_id=$1`,[obra]),
  "un autor sin rol es rechazado (nombre y rol van siempre los dos)");
await falla(() => q(`insert into public.design_photos(design_id,slot,image,sha)
  values($1,'selfie','data:image/jpeg;base64,${"D".repeat(120)}',extensions.digest('x','sha256'))`,[obra]),
  "un slot de foto fuera de la lista es rechazado");

console.log("\n5. Publicacion y anclaje");
await como(ajena);
await falla(() => q("select public.publish_ficha($1)",[obra]),
  "quien no es delegado del colectivo no puede publicar el expediente");
await como(rep);
const pub = (await q("select public.publish_ficha($1) r",[obra]))[0].r;
ok(!!pub.leaf, "el representante publica el expediente y se graba la hoja");
ok(pub.preimage === fichaPreimage(await leer()),
  "la preimagen devuelta es la que el navegador reconstruye");
ok(pub.leaf === leafHash("ficha", pub.design, pub.preimage).toString("hex"),
  "la hoja coincide con la que calcula anchor.js en el navegador");

const hojas = await q("select kind,encode(leaf,'hex') leaf from public.consent_leaves where subject=$1",[obra]);
ok(hojas.length === 1 && hojas[0].kind === "ficha", "queda una sola hoja, de tipo ficha");
await q("select public.publish_ficha($1)",[obra]);
ok((await q("select count(*) n from public.consent_leaves where subject=$1",[obra]))[0].n === 1,
  "publicar dos veces no duplica la hoja (es idempotente)");

console.log("\n6. La prueba de Merkle sube a la raiz");
// buildTree, proofFor y verifyProof trabajan con Buffer de 32 bytes; solo los
// pasos de la prueba viajan en hex. Pasar hex aqui da "hoja invalida".
const todas = (await q("select leaf from public.consent_leaves order by id"))
  .map(r => Buffer.from(r.leaf));
const arbol = buildTree(todas);
const miHoja = Buffer.from(hojas[0].leaf, "hex");
const prueba = proofFor(arbol, miHoja);
ok(verifyProof(miHoja, prueba, arbol.root), "la hoja ficha sube a la raiz publicada");
const falsa = leafHash("ficha", pub.design, pub.preimage + " ");
ok(!verifyProof(falsa, prueba, arbol.root), "una ficha con un caracter mas es rechazada");

console.log("\n7. Guardas de publicacion");
const borrador = (await q(
 `insert into public.designs(id,title,collective,region,technique,price,story,photo,consent,voice_permission,status,sensitivity)
  values(gen_random_uuid(),'Sin revisar',$1,'Ucayali','Tejido',2000,'x',
   'data:image/jpeg;base64,${"E".repeat(120)}',true,false,'pending','publico') returning id`,[team]))[0].id;
await falla(() => q("select public.publish_ficha($1)",[borrador]),
  "un diseno no publicado no se puede anclar");
const incompleto = (await q(
 `insert into public.designs(id,title,collective,region,technique,price,story,photo,consent,voice_permission,status,sensitivity)
  values(gen_random_uuid(),'A medias',$1,'Ucayali','Tejido',2000,'x',
   'data:image/jpeg;base64,${"F".repeat(120)}',true,false,'approved','publico') returning id`,[team]))[0].id;
await falla(() => q("select public.publish_ficha($1)",[incompleto]),
  "un expediente de nivel 1 no se puede anclar");

console.log("\n8. Nada de lo anterior se movio");
ok((await q("select count(*) n from public.consent_leaves where kind<>'ficha'"))[0].n === 0,
  "no se creo ninguna hoja de otro tipo por el camino");
const reg = await q("select public.framework_preimage(s) p from public.sector_rules s limit 1");
ok(reg.length === 0 || typeof reg[0].p === "string",
  "framework_preimage sigue existiendo y devolviendo texto");

console.log("\n9. Paridad de nivel entre SQL y JavaScript");
const d = (await q("select title,region,collective,sensitivity from public.designs where id=$1",[obra]))[0];
const r = await leer();
const fotosJs = (await q("select slot from public.design_photos where design_id=$1",[obra]));
ok(nivelDe(r, d, fotosJs).nivel === await nivel(),
  "nivelDe() de expediente.js da el mismo nivel que ficha_level() de SQL");

console.log(fallos ? `\n${fallos} FALLOS` : "\nTODO OK");
process.exit(fallos ? 1 : 0);
