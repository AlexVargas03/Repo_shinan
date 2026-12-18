// Prueba del SQL contra Postgres real (PGlite, sin Docker ni instalacion).
// Simula el andamiaje que aporta Supabase (roles, esquema auth) y recorre el
// circuito entero: doble firma, emision, anclaje y verificacion publica.
//   npm run test:sql
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";
const { buildTree, proofFor } = await import("./anchor.js");
const { checkAnchor } = await import("./verify.js");
const dir = "./";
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
for (const f of ["schema.sql", "community.sql", "anchor.sql"]) await db.exec(readFileSync(dir + f, "utf8"));
const q = async (s, p) => (await db.query(s, p)).rows;
const como = (u) => db.exec(`set request.jwt.claim.sub = '${u}'`);

// Tres cuentas distintas, como exige la regla de doble aprobacion
const [{ id: autora }] = await q("insert into auth.users(email) values('autora@demo.pe') returning id");
const [{ id: rep }] = await q("insert into auth.users(email) values('rep@demo.pe') returning id");
const [{ id: buyer }] = await q("insert into auth.users(email) values('compra@demo.pe') returning id");

await como(autora);
const [{ id: design }] = await q(`insert into public.designs
 (id,title,collective,region,technique,price,story,photo,consent,voice_permission,status)
 values(gen_random_uuid(),'Caminos de arcilla','Comunidad Demo','Ucayali','Bordado',1200,'Relato de prueba',
 'data:image/jpeg;base64,'||repeat('A',200),true,false,'approved') returning id`);
await q("insert into public.ownership(design,creator) values($1,$2) on conflict(design) do update set creator=$2", [design, autora]);
await q("insert into public.delegates(member,collective) values($1,'Comunidad Demo') on conflict do nothing", [rep]);

await como(buyer);
const [{ id: req }] = await q(`insert into public.requests
 (id,design_id,company,contact,purpose,buyer,sector,profile,units,months,territory)
 values(gen_random_uuid(),$1,'Marca Textil Demo SAC','demo@marca.pe','Coleccion capsula',$2,
 'Moda y textiles','MYPE',250,12,'Peru') returning id`, [design, buyer]);

// Las dos autorizaciones, por sus funciones reales: cada una debe dejar hoja
await como(rep);
await q("select public.approve_quote($1,1900)", [req]);
await como(autora);
await q("select public.author_reply($1,true)", [req]);
const previas = await q("select kind from public.consent_leaves order by kind");
console.log("hojas de autorizacion:", previas.map((h) => h.kind).join(", ") || "NINGUNA");

// Emision
await como(buyer);
const [{ simulate_checkout: code }] = await q("select public.simulate_checkout($1,1900,true)", [req]);
console.log("licencia emitida  :", code);
const hojas = await q("select id,kind,encode(leaf,'hex') as leaf from public.consent_leaves order by kind");
console.log("hojas ancladas    :", hojas.map((h) => h.kind).join(", "));
if (hojas.length !== 4) { console.log("FALLA: se esperaban 4 hojas"); process.exit(1); }

// Lo que hara la Edge Function
const tree = buildTree(hojas.map((h) => Buffer.from(h.leaf, "hex")));
const [{ id: aid }] = await q(
  "insert into public.anchors(root,chain_id,tx_hash,mined_at) values(decode($1,'hex'),84532,$2,now()) returning id",
  [tree.root.toString("hex"), "0x" + "3b".repeat(32)]);
for (const h of hojas)
  await q("update public.consent_leaves set anchor_id=$1, proof=$2 where id=$3",
    [aid, JSON.stringify(proofFor(tree, Buffer.from(h.leaf, "hex"))), h.id]);
console.log("raiz publicada    :", tree.root.toString("hex").slice(0, 32) + "…");

// service_role es quien se conecta desde la Edge Function: sin estos
// permisos la funcion falla con permission denied y no con un error claro.
for (const t of ["consent_leaves", "anchors"])
  for (const priv of ["select", "insert", "update", "delete"]) {
    const [r] = await q(
      "select has_table_privilege('service_role','public.'||$1,$2) as ok", [t, priv]);
    if (!r.ok) { console.log(`FALLA: service_role no puede ${priv} en ${t}`); process.exit(1); }
  }
console.log("permisos service_role : ok");

// Verificacion publica, igual que la pagina
const [{ verify_simulation: v }] = await q("select public.verify_simulation($1)", [code]);
const armada = [v.design || "", v.units, v.months, Date.parse(v.start), Date.parse(v.end)].join("|");
console.log("\npreimagen servidor:", v.anchor?.preimage);
console.log("preimagen pantalla:", armada);
console.log("coinciden         :", armada === v.anchor?.preimage);
console.log("checkAnchor       :", await checkAnchor(v.anchor, v.anchor.kind, v.anchor.subject, v.anchor.preimage));
console.log("si alteran prendas:", await checkAnchor(v.anchor, v.anchor.kind, v.anchor.subject, v.anchor.preimage.replace("|250|", "|5000|")));
console.log("importe expuesto  :", "agreed_fee" in v ? "SI (fuga)" : "no");
await db.close();
