// Prueba de la comision contra Postgres real (PGlite).
//
// Lo que de verdad se comprueba aqui es una regresion, no una funcion nueva:
// comision.sql toca framework_preimage, que ya esta anclada en cadena. Por eso
// la prueba aplica primero las cinco migraciones, ancla un reglamento, y recien
// entonces aplica comision.sql encima. Si la preimagen cambiara aunque sea un
// byte, el sello verde del reglamento publicado pasaria a mentir y esta prueba
// tiene que fallar.
//   npm run test:comision
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";
const { frameworkPreimage, split } = await import("./record.js");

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
for (const f of ["schema.sql", "community.sql", "anchor.sql", "acreditacion.sql", "registro.sql"])
  await db.exec(readFileSync("./" + f, "utf8"));
console.log("migracion aplicada SIN comision.sql (estado de produccion actual)");

const q = async (s, p) => (await db.query(s, p)).rows;
const como = (u) => db.exec(`set request.jwt.claim.sub = '${u}'`);
let fallos = 0;
const ok = (c, m) => { console.log((c ? "  ok   " : "  FALLA") + "  " + m); if (!c) fallos++; };
const nuevo = async (c) => (await q("insert into auth.users(email) values($1) returning id", [c]))[0].id;

const autora = await nuevo("autora@demo.pe"), rep = await nuevo("rep@demo.pe");
const team = "Comunidad Demo";
await q("insert into public.communities(name,founder,practice) values($1,$2,false)", [team, rep]);
await q("insert into public.delegates(member,collective) values($1,$2)", [rep, team]);
for (const p of [autora, rep])
  await q("insert into public.memberships(community,person,alias,state) values($1,$2,'socia','approved')", [team, p]);
await como(autora);
await q(`insert into public.designs
 (id,title,collective,region,technique,price,story,photo,consent,voice_permission,status)
 values(gen_random_uuid(),'Cauce de la quebrada',$1,'Ucayali','Bordado',1200,'Relato de prueba',
 'data:image/jpeg;base64,'||repeat('A',200),true,false,'approved')`, [team]);

console.log("\n1. Reglamento anclado ANTES de la migracion");
await como(rep);
const [{ register_acta: acta }] = await q(
  "select public.register_acta($1,'marco','007',current_date - 10,$2,'juez_de_paz',48,60)",
  [team, "a1".repeat(32)]);
await q("select public.set_framework($1,$2,array['Armas y tabaco'],2000,12,array['casino'],true,false,null)",
  [team, acta]);
const [{ pre: preAntes }] = await q(
  "select public.framework_preimage(s) as pre from public.sector_rules s where s.collective=$1", [team]);
const [{ leaf: hojaAntes }] = await q(
  "select encode(leaf,'hex') as leaf from public.consent_leaves where kind='reglamento'");
ok(!!preAntes, "preimagen antes: " + preAntes);
// Se simula el anclaje: a partir de aqui esa hoja es prueba publicada y su
// preimagen ya no se puede tocar.
await q(`insert into public.anchors(id,root,chain_id,tx_hash,mined_at)
 values(1,decode($1,'hex'),84532,$2,now())`, ["ff".repeat(32), "0x" + "7c".repeat(32)]);
await q("update public.consent_leaves set anchor_id=1, proof='[]'::jsonb where kind='reglamento'");
ok(true, "hoja del reglamento anclada: " + hojaAntes.slice(0, 24) + "…");

console.log("\n2. Se aplica comision.sql encima");
await db.exec(readFileSync("./comision.sql", "utf8"));
const [{ pre: preDespues }] = await q(
  "select public.framework_preimage(s) as pre from public.sector_rules s where s.collective=$1", [team]);
ok(preDespues === preAntes, "la preimagen NO cambio para un reglamento sin comision");
const [{ igual }] = await q(
  "select encode(public.leaf_hash('reglamento',$1,$2),'hex')=$3 as igual", [acta, preDespues, hojaAntes]);
ok(igual === true, "la hoja ya anclada sigue cuadrando: el sello publicado no miente");

console.log("\n3. Calculo del reparto, con el valor por defecto de la plataforma");
const fee = async (m) => (await q("select public.platform_fee($1,$2) as j", [team, m]))[0].j;
const f2000 = await fee(2000);
ok(f2000.bps === 1500, "15 % por defecto (1500 bps)");
ok(Number(f2000.community) === 2000, "la comunidad recibe integro: " + f2000.community);
ok(Number(f2000.commission) === 300, "comision sobre S/ 2000: " + f2000.commission);
ok(Number(f2000.buyer_total) === 2300, "la empresa paga: " + f2000.buyer_total);
ok(f2000.from_reglamento === false, "marcada como valor por defecto, no del reglamento");
const f800 = await fee(800);
ok(Number(f800.commission) === 150 && f800.floored === true,
  "piso aplicado en S/ 800 (bruto 120 -> 150)");
const f6000 = await fee(6000);
ok(Number(f6000.commission) === 900 && f6000.capped === false,
  "S/ 6000 da exactamente el tope sin recortar: " + f6000.commission);
const f10000 = await fee(10000);
ok(Number(f10000.commission) === 900 && f10000.capped === true,
  "tope aplicado sobre S/ 10000 (bruto 1500 -> 900)");
ok((await fee(0)) === null, "importe cero no produce reparto");

console.log("\n4. Paridad del reparto SQL / navegador");
for (const m of [800, 2000, 2500, 4800, 6000, 10000]) {
  const s = await fee(m), j = split(m, null);
  ok(Number(s.commission) === j.commission && Number(s.buyer_total) === j.buyerTotal,
    "S/ " + m + " -> comision " + j.commission + ", total " + j.buyerTotal);
}

console.log("\n5. El reglamento fija su propia comision");
await q(`select public.set_framework($1,$2,array['Armas y tabaco'],2000,12,
 array['casino'],true,false,null,1000,null,null)`, [team, acta]);
const [{ v, pre: preConFee }] = await q(
  "select s.version as v, public.framework_preimage(s) as pre from public.sector_rules s where s.collective=$1",
  [team]);
ok(v === 2, "version del reglamento subio a " + v);
ok(preConFee.endsWith("|1000||"), "la comision entra en la preimagen: …" + preConFee.slice(-12));
const fProp = await fee(2000);
ok(fProp.bps === 1000 && Number(fProp.commission) === 200 && fProp.from_reglamento === true,
  "manda el reglamento: 10 % sin piso ni tope -> " + fProp.commission);
const hojas = await q("select count(*)::int as n from public.consent_leaves where kind='reglamento'");
ok(hojas[0].n === 2, "se grabo una hoja nueva y la anterior quedo intacta");
const [{ sigue }] = await q(
  "select encode(public.leaf_hash('reglamento',$1,$2),'hex')=$3 as sigue", [acta, preAntes, hojaAntes]);
ok(sigue === true, "la hoja v1 anclada sigue cuadrando despues del cambio");

console.log("\n6. Paridad de preimagen con comision puesta");
const [{ collective_record: ficha }] = await q("select public.collective_record($1)", [team]);
ok(ficha.framework.fee_bps === 1000, "la ficha publica expone fee_bps " + ficha.framework.fee_bps);
ok(frameworkPreimage(ficha.framework) === preConFee,
  "el navegador reconstruye la misma preimagen que Postgres");
ok(split(2000, ficha.framework).commission === 200,
  "y el mismo reparto que platform_fee");

console.log("\n7. El grupo es todo o nada, para que no haya ambiguedad");
const preimagen = async (bps, min, cap) => {
  await q(`select public.set_framework($1,$2,array['Armas y tabaco'],2000,12,
   array['casino'],true,false,null,$3,$4,$5)`, [team, acta, bps, min, cap]);
  return (await q("select public.framework_preimage(s) as pre from public.sector_rules s where s.collective=$1",
    [team]))[0].pre;
};
const sinPiso = await preimagen(1500, null, 900), sinTope = await preimagen(1500, 900, null);
ok(sinPiso !== sinTope,
  "1500 sin piso con tope 900 difiere de 1500 con piso 900 sin tope");
ok(sinPiso.endsWith("|1500||900") && sinTope.endsWith("|1500|900|"),
  "cada campo conserva su posicion: " + sinPiso.slice(-10) + "  vs  " + sinTope.slice(-10));

console.log("\n8. Guardas");
let rechazo = false;
try { await preimagen(1500, 900, 150); } catch { rechazo = true; }
ok(rechazo, "un tope por debajo del piso se rechaza");
let fuera = false;
try { await preimagen(9000, null, null); } catch { fuera = true; }
ok(fuera, "una comision de 90 % se rechaza (maximo 30 %)");
ok(!JSON.stringify(ficha).includes("registered_by"), "la ficha no expone quien registro el acta");

console.log(fallos ? "\n" + fallos + " FALLAS" : "\nTODO OK");
process.exit(fallos ? 1 : 0);
