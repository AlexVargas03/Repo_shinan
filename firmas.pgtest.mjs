// Las firmas del expediente contra Postgres real (PGlite).
// Lo decisivo: que las firmas salgan Y que los uuid NO salgan. Lo segundo se
// cuela solo -- to_jsonb serializa la fila entera -- y es justo lo que
// ficha.sql queria evitar.
//   npm run test:firmas
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";
const { firmas } = await import("./obra.js");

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
const PARTES = ["schema.sql","community.sql","anchor.sql","acreditacion.sql","registro.sql",
  "comision.sql","ficha.sql","marca.sql","niveles.sql","cotizacion.sql","firmas.sql"];
for (const f of PARTES) await db.exec(readFileSync("./" + f, "utf8"));
console.log("migracion aplicada: " + PARTES.length + " archivos, hasta firmas.sql");

const q = async (s, p) => (await db.query(s, p)).rows;
const como = (u) => db.exec(`set request.jwt.claim.sub = '${u}'`);
let fallos = 0;
const ok = (c, m) => { console.log((c ? "  ok   " : "  FALLA") + "  " + m); if (!c) fallos++; };
const nuevo = async (c) => (await q("insert into auth.users(email) values($1) returning id",[c]))[0].id;

const autora = await nuevo("autora@demo.pe"), rep = await nuevo("rep@demo.pe");
const team = "Comunidad Demo";
await q("insert into public.communities(name,founder,practice) values($1,$2,false)",[team,rep]);
await q("insert into public.delegates(member,collective) values($1,$2)",[rep,team]);
await q("insert into public.memberships(community,person,alias,state) values($1,$2,'Rosa K.','approved')",[team,autora]);
await q("insert into public.memberships(community,person,alias,state) values($1,$2,'Delegado Pablo','approved')",[team,rep]);
await como(autora);
const obra = (await q(
 `insert into public.designs(id,title,collective,region,technique,price,story,photo,consent,voice_permission,status,sensitivity)
  values(gen_random_uuid(),'Cauce de la quebrada',$1,'Ucayali','Tejido',2000,'Pieza de prueba.',
   'data:image/jpeg;base64,${"A".repeat(120)}',true,false,'approved','publico') returning id`,[team]))[0].id;

console.log("\n1. El sello de documentacion");
await q(`insert into public.design_record(design_id,native_name,language,people,community,district,
 origin,learned_from,authors,motif,meaning,elements,support,dyes,hours,tools)
 values($1,'Kitharentsi','ashaninka','Ashaninka','Demo','Satipo','tradicional','Mi abuela',
  '[{"name":"Rosa","role":"tejedora"}]','Rio','El cauce',ARRAY['meandro'],
  ARRAY['algodon_nativo'],ARRAY['huito'],40,'Telar de cintura')`,[obra]);
const r1 = (await q("select documented_by,documented_at from public.design_record where design_id=$1",[obra]))[0];
ok(r1.documented_by === autora, "al insertar, documented_by queda en quien lo escribio");
ok(r1.documented_at !== null, "y queda la fecha");
ok((await q("select published_by p from public.design_record where design_id=$1",[obra]))[0].p === null,
  "published_by sigue nulo: nadie ha publicado todavia");

console.log("\n2. La primera documentacion manda, no la ultima");
await como(rep);
await q("update public.design_record set motif='Quebrada' where design_id=$1",[obra]);
ok((await q("select documented_by d from public.design_record where design_id=$1",[obra]))[0].d === autora,
  "una correccion posterior no roba la autoria del expediente");

console.log("\n3. La publicacion se sella desde la hoja");
await como(autora);
for (const s of ["completa","reverso","detalle"])
  await q(`insert into public.design_photos(design_id,slot,image,sha)
   values($1,$2,'data:image/jpeg;base64,${"B".repeat(120)}',extensions.digest($2,'sha256'))`,[obra,s]);
ok((await q("select public.ficha_level($1) n",[obra]))[0].n === 3, "el expediente llega a nivel 3");
await como(rep);
await q("select public.publish_ficha($1)",[obra]);
const r2 = (await q("select published_by,published_at from public.design_record where design_id=$1",[obra]))[0];
ok(r2.published_by === rep, "published_by queda en el delegado que publico");
ok(r2.published_at !== null, "y queda la fecha de publicacion");

console.log("\n4. Republicar no reescribe la firma");
const antes = r2.published_at;
await como(autora);
await q("insert into public.delegates(member,collective) values($1,$2) on conflict do nothing",[autora,team]);
await q("select public.publish_ficha($1)",[obra]);
ok((await q("select published_by p from public.design_record where design_id=$1",[obra]))[0].p === rep,
  "manda la primera publicacion, no la segunda");
ok(String((await q("select published_at a from public.design_record where design_id=$1",[obra]))[0].a) === String(antes),
  "la fecha tampoco se mueve");

console.log("\n5. Lo que SI sale");
const pub = (await q("select public.design_record_public($1) j",[obra]))[0].j;
const f = pub.firmas;
ok(Array.isArray(f) && f.length === 2, "design_record_public devuelve las dos firmas");
const porRol = Object.fromEntries(f.map((x) => [x.rol, x]));
ok(porRol.autoria?.nombre === "Rosa K.", "la autoria sale con su alias de la comunidad");
ok(porRol.representante?.nombre === "Delegado Pablo", "el representante tambien");
ok(!!porRol.autoria?.fecha && !!porRol.representante?.fecha, "las dos traen fecha");
ok(porRol.autoria?.cargo === "Documentó el expediente", "y el cargo dice que hizo cada una");
ok(pub.firmas_ancladas === false,
  "se dice que las firmas NO estan en la preimagen anclada, en vez de dejarlo suponer");

console.log("\n6. Lo que NO sale · esto es lo que habia que proteger");
const crudo = JSON.stringify(pub);
for (const [u, quien] of [[autora,"la autora"],[rep,"el representante"]])
  ok(!crudo.includes(u), `el uuid de ${quien} no aparece en ninguna parte de la respuesta`);
for (const c of ["documented_by","published_by","documented_at","published_at"])
  ok(!(c in (pub.record || {})), `'${c}' no se cuela por to_jsonb en 'record'`);
ok(!crudo.includes("autora@demo.pe") && !crudo.includes("rep@demo.pe"),
  "ningun correo sale en la respuesta");

console.log("\n7. signer_alias no es consultable suelta");
const sueltas = await q(
 `select p.proname, has_function_privilege('anon',p.oid,'execute') anon_ok,
   has_function_privilege('authenticated',p.oid,'execute') auth_ok
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname in ('signer_alias','ficha_signatures')`);
for (const s of sueltas)
  ok(!s.anon_ok && !s.auth_ok,
    `${s.proname} no se puede llamar suelta: cruzaria uuid con alias de cualquier comunidad`);
ok((await q(`select has_function_privilege('anon',
  'public.design_record_public(uuid)','execute') ok`))[0].ok,
  "design_record_public si es publica: es la puerta por la que se llega a las firmas");

console.log("\n8. Paridad con obra.js");
// La forma la fija el SQL y la consume firmas() de obra.js. Si se separan, la
// vista diria "Falta esta firma" teniendo el dato delante.
const desdeJs = firmas({ firmas: pub.firmas });
ok(desdeJs.length === 2, "firmas() de obra.js lee la respuesta sin adaptarla");
ok(desdeJs.every((x) => x.firmado === true),
  "las dos salen firmadas, no como 'Falta esta firma'");
ok(desdeJs.find((x) => x.rol === "autoria")?.nombre === "Rosa K.",
  "obra.js encuentra el alias en el rol que espera");
ok(desdeJs.every((x) => x.fecha !== null), "obra.js formatea las dos fechas");

console.log("\n9. Sin firmas, la vista lo dice en vez de inventarlas");
await como(autora);
const otra = (await q(
 `insert into public.designs(id,title,collective,region,technique,price,story,photo,consent,voice_permission,status,sensitivity)
  values(gen_random_uuid(),'Sin expediente',$1,'Ucayali','Tejido',2000,'Otra.',
   'data:image/jpeg;base64,${"C".repeat(120)}',true,false,'approved','publico') returning id`,[team]))[0].id;
const vacia = (await q("select public.design_record_public($1) j",[otra]))[0].j;
ok(Array.isArray(vacia.firmas) && vacia.firmas.length === 0,
  "una obra sin expediente devuelve firmas vacias, no null");
const js2 = firmas({ firmas: vacia.firmas });
ok(js2.length === 2 && js2.every((x) => x.firmado === false),
  "obra.js pinta las dos como pendientes");

console.log("\n10. La preimagen anclada no se movio");
// Es la comprobacion que decide si esta migracion es segura: agregar columnas
// a design_record no puede cambiar lo que ya se anclo.
const pre = (await q("select public.ficha_preimage(r) p from public.design_record r where r.design_id=$1",[obra]))[0].p;
ok(!pre.includes(autora) && !pre.includes(rep),
  "las columnas de firma no entraron en ficha_preimage");
const campos = pre.split("|").length;
ok(campos === 20, `la preimagen sigue teniendo 20 campos; tiene ${campos}`);
ok((await q("select count(*)::int c from public.consent_leaves where kind='ficha' and subject=$1",[obra]))[0].c === 1,
  "y sigue habiendo una sola hoja 'ficha' para la obra");

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLAS`);
process.exit(fallos === 0 ? 0 : 1);
