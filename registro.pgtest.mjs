// Prueba de la ficha publica del colectivo contra Postgres real (PGlite).
// Lo que de verdad se comprueba aqui es la paridad: la preimagen que el
// navegador reconstruye con lo que muestra en pantalla tiene que ser la
// misma que grabo Postgres al anclar. Si difieren, el sello verde mentiria.
//   npm run test:registro
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";
const { buildTree, proofFor } = await import("./anchor.js");
const { checkAnchor } = await import("./verify.js");
const { actaPreimage, frameworkPreimage, revocationShown } = await import("./record.js");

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
console.log("migracion aplicada: schema + community + anchor + acreditacion + registro");

const q = async (s, p) => (await db.query(s, p)).rows;
const como = (u) => db.exec(`set request.jwt.claim.sub = '${u}'`);
let fallos = 0;
const ok = (c, m) => { console.log((c ? "  ok   " : "  FALLA") + "  " + m); if (!c) fallos++; };

const nuevo = async (c) => (await q("insert into auth.users(email) values($1) returning id", [c]))[0].id;
const autora = await nuevo("autora@demo.pe"), rep = await nuevo("rep@demo.pe"), buyer = await nuevo("compra@demo.pe");
const team = "Comunidad Demo", otro = "Comunidad Sin Obra";

const ajena = await nuevo("ajena@demo.pe");
await q("insert into public.communities(name,founder,practice) values($1,$2,false)", [team, rep]);
await q("insert into public.communities(name,founder,practice) values($1,$2,false)", [otro, ajena]);
await q("insert into public.delegates(member,collective) values($1,$2)", [rep, team]);
await q("insert into public.delegates(member,collective) values($1,$2)", [ajena, otro]);
for (const p of [autora, rep])
  await q("insert into public.memberships(community,person,alias,state) values($1,$2,'socia','approved')", [team, p]);

await como(autora);
const [{ id: obra }] = await q(`insert into public.designs
 (id,title,collective,region,technique,price,story,photo,consent,voice_permission,status)
 values(gen_random_uuid(),'Cauce de la quebrada',$1,'Ucayali','Bordado',1200,'Relato de prueba',
 'data:image/jpeg;base64,'||repeat('A',200),true,false,'approved') returning id`, [team]);
await q("insert into public.ownership(design,creator) values($1,$2) on conflict(design) do update set creator=$2", [obra, autora]);

console.log("\n1. Expediente del colectivo");
await como(rep);
const hash1 = "a1".repeat(32), hash2 = "b2".repeat(32);
const [{ register_acta: actaMarco }] = await q(
  "select public.register_acta($1,'marco','007',current_date - 10,$2,'juez_de_paz',48,60)", [team, hash1]);
const [{ register_acta: actaEsp }] = await q(
  "select public.register_acta($1,'especifica','008',current_date - 2,$2,'notario',52,60)", [team, hash2]);
await q("select public.set_framework($1,$2,array['Armas y tabaco'],2000,12,array['casino'],true,false,null)",
  [team, actaMarco]);
await q(`update public.communities set status='accredited',entity='comunidad_nativa',
 sunarp_partida='11001234',powers_until=current_date + 200,federation='FECONAU',accredited_at=now()
 where name=$1`, [team]);
ok(true, "acta marco, acta especifica y reglamento registrados");

console.log("\n2. Una licencia completa, con sus dos firmas");
await como(buyer);
const [{ id: solicitud }] = await q(`insert into public.requests
 (id,design_id,company,contact,purpose,buyer,sector,profile,units,months,territory)
 values(gen_random_uuid(),$1,'Marca Textil Demo SAC','demo@marca.pe','Coleccion capsula',$2,
 'Moda y textiles','MYPE',250,6,'Peru') returning id`, [obra, buyer]);
await como(rep);
await q("select public.approve_quote($1,3000,$2)", [solicitud, actaEsp]);
await como(autora);
await q("select public.author_reply($1,true)", [solicitud]);
await como(buyer);
const [{ simulate_checkout: codigo }] = await q("select public.simulate_checkout($1,3000,true)", [solicitud]);
ok(!!codigo, "licencia emitida: " + codigo);

console.log("\n3. Anclaje (lo que hace la Edge Function)");
const hojas = await q("select id, encode(leaf,'hex') as leaf, kind from public.consent_leaves where anchor_id is null order by id");
const tipos = [...new Set(hojas.map((h) => h.kind))].sort().join(", ");
ok(hojas.length === 7, "hojas pendientes: " + hojas.length + " (" + tipos + ")");
const tree = buildTree(hojas.map((h) => Buffer.from(h.leaf, "hex")));
const [{ id: anchorId }] = await q(
  "insert into public.anchors(root,chain_id,tx_hash,mined_at) values(decode($1,'hex'),84532,$2,now()) returning id",
  [tree.root.toString("hex"), "0x" + "7c".repeat(32)]);
for (const h of hojas)
  await q("update public.consent_leaves set anchor_id=$1, proof=$2 where id=$3",
    [anchorId, JSON.stringify(proofFor(tree, Buffer.from(h.leaf, "hex"))), h.id]);
ok(true, "raiz publicada: " + tree.root.toString("hex").slice(0, 24) + "…");

console.log("\n4. Ficha publica: paridad de preimagenes SQL / navegador");
await como(buyer);
const [{ collective_record: ficha }] = await q("select public.collective_record($1)", [team]);
ok(ficha?.collective === team, "la ficha responde para " + team);
ok(ficha.status === "accredited" && ficha.partida === "11001234", "estado acreditado con partida SUNARP");
ok(ficha.powers_valid === true, "vigencia de poderes al dia");
ok(Array.isArray(ficha.actas) && ficha.actas.length === 2, "devuelve las 2 actas");
ok(ficha.actas[0].number === "008", "ordenadas de la mas reciente a la mas antigua");

for (const a of ficha.actas) {
  const armada = actaPreimage(a);
  ok(armada === a.anchor?.preimage, "acta " + a.number + ": la preimagen del navegador coincide con la de Postgres");
  ok((await checkAnchor(a.anchor, a.anchor.kind, a.anchor.subject, armada)) === "ok",
    "acta " + a.number + ": prueba de Merkle valida contra la raiz publicada");
}

const marco = ficha.framework;
ok(frameworkPreimage(marco) === marco.anchor?.preimage, "reglamento: la preimagen del navegador coincide con la de Postgres");
ok((await checkAnchor(marco.anchor, marco.anchor.kind, marco.anchor.subject, frameworkPreimage(marco))) === "ok",
  "reglamento: prueba de Merkle valida");
ok(marco.min_fee === 2000 && marco.max_months === 12, "el reglamento publica el piso de tarifa y el plazo maximo");

console.log("\n5. Un dato alterado deja de verificar");
const falsa = { ...ficha.actas[0], number: "009" };
ok(actaPreimage(falsa) !== ficha.actas[0].anchor.preimage, "cambiar el numero del acta rompe la preimagen");
ok((await checkAnchor(ficha.actas[0].anchor, "acta", ficha.actas[0].anchor.subject, actaPreimage(falsa))) !== "ok",
  "checkAnchor rechaza el acta alterada");
const marcoFalso = { ...marco, min_fee: 1 };
ok((await checkAnchor(marco.anchor, "reglamento", marco.anchor.subject, frameworkPreimage(marcoFalso))) !== "ok",
  "checkAnchor rechaza un piso de tarifa alterado");

console.log("\n6. Lo que la ficha no debe publicar");
const texto = JSON.stringify(ficha);
ok(!texto.includes("registered_by"), "no expone quien registro cada acta");
ok(!texto.includes(rep) && !texto.includes(autora), "no expone el uuid de ninguna persona");
ok(!texto.includes("3000"), "no expone el importe acordado de la licencia");
const [{ collective_record: vacia }] = await q("select public.collective_record($1)", [otro]);
ok(vacia === null, "un colectivo sin obra publicada no tiene ficha");

console.log("\n7. Revocacion visible en la verificacion");
const [{ verify_simulation: antes }] = await q("select public.verify_simulation($1)", [codigo]);
ok(antes.active === true && antes.revoked === null, "antes de revocar: vigente y sin retiro");
await como(rep);
await q("select public.revoke_license($1,'Uso fuera del marco acordado',$2)", [codigo, actaEsp]);
const [pend] = await q("select id, encode(leaf,'hex') as leaf from public.consent_leaves where anchor_id is null");
const arbol2 = buildTree([Buffer.from(pend.leaf, "hex")]);
const [{ id: anchor2 }] = await q(
  "insert into public.anchors(root,chain_id,tx_hash,mined_at) values(decode($1,'hex'),84532,$2,now()) returning id",
  [arbol2.root.toString("hex"), "0x" + "9d".repeat(32)]);
await q("update public.consent_leaves set anchor_id=$1, proof=$2 where id=$3",
  [anchor2, JSON.stringify(proofFor(arbol2, Buffer.from(pend.leaf, "hex"))), pend.id]);
await como(buyer);
const [{ verify_simulation: despues }] = await q("select public.verify_simulation($1)", [codigo]);
ok(despues.active === false, "una licencia revocada ya no se declara vigente");
ok(!!despues.revoked?.at, "la verificacion informa la fecha del retiro");
ok(!JSON.stringify(despues.revoked).includes("Uso fuera del marco"),
  "el motivo escrito no se publica, solo su huella");
ok(revocationShown(despues.revoked), "la fecha mostrada es la que quedo anclada");
ok((await checkAnchor(despues.revoked.anchor, "revocation", despues.revoked.anchor.subject,
  despues.revoked.anchor.preimage)) === "ok", "la revocacion verifica contra su raiz");
ok(despues.anchor !== null, "la licencia original sigue anclada y verificable");

await db.close();
console.log(fallos ? "\n" + fallos + " FALLAS" : "\nTODO OK");
process.exit(fallos ? 1 : 0);
