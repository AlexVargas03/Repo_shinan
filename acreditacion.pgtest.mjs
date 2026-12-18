// Prueba del procedimiento de acreditacion contra Postgres real (PGlite).
// Recorre lo que el piloto necesita: acta, reglamento de uso, solicitud que
// excede el marco, tarifa minima, obra no licenciable, poderes vencidos y
// revocacion anclada.
//   npm run test:acreditacion
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";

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
for (const f of ["schema.sql", "community.sql", "anchor.sql", "acreditacion.sql"])
  await db.exec(readFileSync("./" + f, "utf8"));
console.log("migracion aplicada: schema + community + anchor + acreditacion");

const q = async (s, p) => (await db.query(s, p)).rows;
const como = (u) => db.exec(`set request.jwt.claim.sub = '${u}'`);
let fallos = 0;
const ok = (c, m) => { console.log((c ? "  ok   " : "  FALLA") + "  " + m); if (!c) fallos++; };
const falla = async (sql, params, esperado, m) => {
  try { await q(sql, params); ok(false, m + " (no fallo)"); }
  catch (e) { ok(e.message.includes(esperado), m + " -> " + e.message); }
};

const nuevo = async (correo) => (await q("insert into auth.users(email) values($1) returning id", [correo]))[0].id;
const autora = await nuevo("autora@demo.pe"), rep = await nuevo("rep@demo.pe"), buyer = await nuevo("compra@demo.pe");
const team = "Comunidad Demo";

await q("insert into public.communities(name,founder,practice) values($1,$2,false)", [team, rep]);
await q("insert into public.delegates(member,collective) values($1,$2)", [rep, team]);
for (const p of [autora, rep])
  await q("insert into public.memberships(community,person,alias,state) values($1,$2,'socia','approved')", [team, p]);

const obra = async (titulo, sens) => {
  const [{ id }] = await q(`insert into public.designs
   (id,title,collective,region,technique,price,story,photo,consent,voice_permission,status,sensitivity)
   values(gen_random_uuid(),$1,$2,'Ucayali','Bordado',1200,'Relato de prueba',
   'data:image/jpeg;base64,'||repeat('A',200),true,false,'approved',$3) returning id`, [titulo, team, sens]);
  await q("insert into public.ownership(design,creator) values($1,$2) on conflict(design) do update set creator=$2", [id, autora]);
  return id;
};
await como(autora);
const publico = await obra("Cauce de la quebrada", "publico");
const sagrado = await obra("Motivo ceremonial", "no_licenciable");

const pedir = (design, meses) => q(`insert into public.requests
 (id,design_id,company,contact,purpose,buyer,sector,profile,units,months,territory)
 values(gen_random_uuid(),$1,'Marca Textil Demo SAC','demo@marca.pe','Coleccion capsula',$2,
 'Moda y textiles','MYPE',250,$3,'Peru') returning id`, [design, buyer, meses]);

console.log("\n1. Acta de asamblea");
await como(rep);
const h1 = "a".repeat(64);
const [{ register_acta: actaMarco }] = await q(
  "select public.register_acta($1,'marco','007',current_date - 10,$2,'juez_de_paz',48,60)", [team, h1]);
ok(!!actaMarco, "acta marco registrada: " + actaMarco);
ok((await q("select 1 from public.consent_leaves where kind='acta'")).length === 1, "el acta dejo hoja de anclaje");
ok((await q("select public.acta_quorum(a.*) as q from public.actas a"))[0].q === "0.8000", "quorum calculado 48/60");
await como(autora);
await falla("select public.register_acta($1,'marco','008',current_date,$2,'notario',10,60)",
  [team, h1], "unauthorized", "la autora no puede registrar actas del colectivo");

console.log("\n2. Reglamento de uso derivado del acta");
await como(rep);
await falla("select public.set_framework($1,$2,'{}'::text[],2000,12)",
  [team, "00000000-0000-0000-0000-000000000000"], "acta_required", "sin acta no hay marco");
await q("select public.set_framework($1,$2,'{}'::text[],2000,12,array['casino','tabaco'],true,false,null)",
  [team, actaMarco]);
const [regla] = await q("select min_fee,max_months,attribution_required,version from public.sector_rules where collective=$1", [team]);
ok(regla.min_fee === 2000 && regla.max_months === 12 && regla.attribution_required === true,
  "reglamento guardado: tarifa minima 2000, plazo maximo 12, atribucion obligatoria");
ok((await q("select 1 from public.consent_leaves where kind='reglamento'")).length === 1, "el reglamento dejo hoja de anclaje");

console.log("\n3. Obra no licenciable");
await como(buyer);
await falla(`insert into public.requests
 (id,design_id,company,contact,purpose,buyer,sector,profile,units,months,territory)
 values(gen_random_uuid(),$1,'Marca Textil Demo SAC','demo@marca.pe','Coleccion capsula',$2,
 'Moda y textiles','MYPE',250,6,'Peru')`, [sagrado, buyer],
  "design_not_licensable", "un motivo ceremonial no puede solicitarse");

console.log("\n4. Solicitud que excede el marco");
const [{ id: largo }] = await pedir(publico, 24);
const [est] = await q("select within_framework,needs_assembly from public.requests where id=$1", [largo]);
ok(est.needs_assembly === true && est.within_framework === false,
  "24 meses sobre un maximo de 12: marcada para asamblea, no rechazada");
await como(rep);
await falla("select public.approve_quote($1,3000)", [largo], "assembly_required",
  "el representante no puede fijar tarifa sin acuerdo de asamblea");
const [{ register_acta: actaEsp }] = await q(
  "select public.register_acta($1,'especifica','012',current_date,$2,'juez_de_paz',52,60)", [team, "b".repeat(64)]);
await q("select public.approve_quote($1,3000,$2)", [largo, actaEsp]);
const [firma] = await q("select acta_id,rep_mode from public.signatures where request_id=$1", [largo]);
ok(firma.acta_id === actaEsp, "la firma quedo amarrada al acta especifica");

console.log("\n5. Tarifa por debajo del minimo");
await como(buyer);
const [{ id: corto }] = await pedir(publico, 6);
await como(rep);
await falla("select public.approve_quote($1,1000)", [corto], "fee_below_minimum",
  "1000 esta bajo la tarifa minima de 2000");
await q("select public.approve_quote($1,2500)", [corto]);
ok((await q("select agreed_fee from public.requests where id=$1", [corto]))[0].agreed_fee === 2500,
  "2500 pasa y la solicitud queda cotizada");

console.log("\n6. Acreditacion exigida y poderes vencidos");
await db.exec("update public.platform_flags set enabled=true where flag='require_accreditation'");
await como(buyer);
await falla(`insert into public.requests
 (id,design_id,company,contact,purpose,buyer,sector,profile,units,months,territory)
 values(gen_random_uuid(),$1,'Otra Marca SAC','otra@marca.pe','Linea nueva',$2,
 'Moda y textiles','MYPE',100,6,'Peru')`, [publico, buyer],
  "collective_not_accredited", "sin expediente aprobado el colectivo no recibe solicitudes");
await q("select public.accredit($1,'comunidad_nativa','11007722',current_date + 365,'ORAU','0416')", [team]);
const [{ id: valido }] = await pedir(publico, 6);
ok(!!valido, "acreditado, el colectivo vuelve a recibir solicitudes");
await db.exec(`update public.communities set powers_until=current_date - 1 where name='${team}'`);
await falla(`insert into public.requests
 (id,design_id,company,contact,purpose,buyer,sector,profile,units,months,territory)
 values(gen_random_uuid(),$1,'Otra Marca SAC','otra@marca.pe','Linea nueva',$2,
 'Moda y textiles','MYPE',100,6,'Peru')`, [publico, buyer],
  "powers_expired", "con la junta vencida no se puede firmar nada");
await db.exec(`update public.communities set powers_until=current_date + 365 where name='${team}'`);

console.log("\n7. Licencia emitida y revocada");
await como(rep);
await q("select public.approve_quote($1,2500)", [valido]);
await como(autora);
await q("select public.author_reply($1,true)", [valido]);
await como(buyer);
const [{ simulate_checkout: code }] = await q("select public.simulate_checkout($1,2500,true)", [valido]);
ok(!!code, "licencia emitida: " + code);
await como(autora);
await falla("select public.revoke_license($1,'uso fuera de lo pactado')", [code],
  "unauthorized", "la autora sola no revoca: la revocacion es acto del colectivo");
await como(rep);
await q("select public.revoke_license($1,'uso fuera de lo pactado',$2)", [code, actaEsp]);
ok((await q("select 1 from public.consent_leaves where kind='revocation'")).length === 1,
  "la revocacion tambien dejo hoja de anclaje");

// El ciclo de anchor.sql debe seguir completo: la acreditacion agrega hojas,
// no reemplaza las que ya existian.
for (const k of ["approval", "author_reply", "license", "license_public"])
  ok((await q("select 1 from public.consent_leaves where kind=$1", [k])).length > 0,
    "la hoja '" + k + "' de anchor.sql sigue emitiendose");

const tipos = await q("select kind,count(*)::int as n from public.consent_leaves group by kind order by kind");
console.log("\nhojas en el arbol:", tipos.map((t) => t.kind + " x" + t.n).join(", "));
console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLAS`);
process.exit(fallos === 0 ? 0 : 1);
