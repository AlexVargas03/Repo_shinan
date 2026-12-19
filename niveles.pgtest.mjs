// Licencias por niveles contra Postgres real (PGlite).
//
// Tres cosas se comprueban aqui y las tres pueden romper sellos ya emitidos:
// que el catalogo de niveles de licencia.js y el de niveles.sql digan lo
// mismo, que la preimagen de los niveles habilitados sea identica en los dos
// lados, y que la hoja publica de una licencia NO haya cambiado ni un byte.
//   npm run test:niveles
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";
const { buildTree, proofFor, verifyProof, leafHash } = await import("./anchor.js");
const { NIVELES, TERRITORIOS, SOPORTES, tiersPreimage, estadoLicencia, precioDeNivel,
  cabeEnNivel, nivelSugerido } = await import("./licencia.js");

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
  "registro.sql","comision.sql","ficha.sql","niveles.sql"];
for (const f of PARTES) await db.exec(readFileSync("./" + f, "utf8"));
console.log("migracion aplicada: " + PARTES.length + " archivos, hasta niveles.sql");

const q = async (s, p) => (await db.query(s, p)).rows;
const como = (u) => db.exec(`set request.jwt.claim.sub = '${u}'`);
let fallos = 0;
const ok = (c, m) => { console.log((c ? "  ok   " : "  FALLA") + "  " + m); if (!c) fallos++; };
const falla = async (fn, m, codigo) => {
  try { await fn(); ok(false, m); }
  catch (e) { ok(!codigo || String(e.message).includes(codigo), m + (codigo ? ` (${codigo})` : "")); }
};
const nuevo = async (c) => (await q("insert into auth.users(email) values($1) returning id",[c]))[0].id;

const autora = await nuevo("autora@demo.pe"), rep = await nuevo("rep@demo.pe");
const marca = await nuevo("marca@example.com"), otra = await nuevo("otra@example.com");
const team = "Comunidad Demo";
await q("insert into public.communities(name,founder,practice) values($1,$2,false)",[team,rep]);
await q("insert into public.delegates(member,collective) values($1,$2),($3,$2)",[rep,team,autora]);
for (const p of [autora, rep])
  await q("insert into public.memberships(community,person,alias,state) values($1,$2,'socia','approved')",[team,p]);

const acta = async (kind, number) => (await q(
  `insert into public.actas(collective,kind,number,held_on,file_hash,certified_by,
    attendees,comuneros,registered_by)
   values($1,$2,$3,current_date-1,extensions.digest($3,'sha256'),'juez_de_paz',40,50,$4)
   returning id`,[team,kind,number,rep]))[0].id;
const actaMarco = await acta("marco","001-2026");
const actaExclusiva = await acta("especifica","002-2026");
const actaRevoca = await acta("revocacion","003-2026");

await como(autora);
const nuevaObra = async (titulo) => (await q(
 `insert into public.designs(id,title,collective,region,technique,price,story,photo,consent,
   voice_permission,status,sensitivity)
  values(gen_random_uuid(),$2,$1,'Ucayali','Tejido',2000,'Pieza de prueba.',
   'data:image/jpeg;base64,${"A".repeat(120)}',true,false,'approved','publico') returning id`,
 [team,titulo]))[0].id;
const obra = await nuevaObra("Cauce de la quebrada");
const obraDos = await nuevaObra("Ronin kene");

// --- 1 --------------------------------------------------------------------
console.log("\n1. El catalogo de SQL y el de licencia.js dicen lo mismo");
const filas = await q("select * from public.license_tiers order by rank");
ok(filas.length === NIVELES.length, `hay ${NIVELES.length} niveles en las dos listas`);
for (const n of NIVELES) {
  const f = filas.find((x) => x.id === n.id);
  ok(
    !!f && f.max_units === n.unidades && f.max_months === n.meses &&
    f.territory === n.territorio && f.derivative === n.derivada &&
    f.exclusive === n.exclusiva && f.base_fee === n.base && f.cap_fee === n.tope &&
    f.supports.join(",") === n.soportes.join(","),
    `'${n.id}' coincide campo por campo (topes, territorio, soportes, derivada, banda)`,
  );
}
ok(filas.filter((f) => f.exclusive).length === 1, "solo un nivel es exclusivo");

// El vocabulario de territorios vive dos veces: TERRITORIOS en licencia.js y
// territory_rank() en SQL. Dos listas escritas a mano se desincronizan en
// silencio, asi que en vez de compararlas contra una tercera lista escrita
// aqui, se le pregunta a la funcion compartida. Patron que trajo el agente
// del encargo 05 para el mismo problema.
for (const [slug, t] of Object.entries(TERRITORIOS)) {
  const r = (await q("select public.territory_rank($1) r",[slug]))[0].r;
  ok(r === t.rango, `territory_rank('${slug}') da ${t.rango}, igual que TERRITORIOS`);
}
ok((await q("select public.territory_rank('Ucayali') r"))[0].r === null,
  "y devuelve NULL para lo que no reconoce, que es lo que obliga a marcar asamblea");
const territoriosSQL = (await q("select distinct territory t from public.license_tiers")).map((x) => x.t);
ok(territoriosSQL.every((t) => t in TERRITORIOS),
  "todo territorio del catalogo esta en TERRITORIOS de licencia.js");
const soportesSQL = [...new Set(filas.flatMap((f) => f.supports))];
ok(soportesSQL.every((x) => x in SOPORTES),
  "todo soporte del catalogo esta en SOPORTES de licencia.js");
ok(Object.keys(SOPORTES).every((x) => soportesSQL.includes(x)),
  "y ningun soporte de licencia.js se quedo sin nivel que lo use");

// --- 2 --------------------------------------------------------------------
console.log("\n2. La asamblea habilita los niveles");
await como(marca);
await falla(() => q("select public.set_tiers($1,$2,ARRAY['piloto'])",[team,actaMarco]),
  "quien no es delegado no habilita niveles", "unauthorized");
await como(rep);
await falla(() => q("select public.set_tiers($1,$2,ARRAY['inventado'])",[team,actaMarco]),
  "un nivel que no esta en el catalogo es rechazado", "tier_unknown");
await falla(() => q("select public.set_tiers($1,$2,ARRAY['piloto'])",[team,actaExclusiva]),
  "un acta especifica no sirve para habilitar niveles", "acta_required");
await q("select public.set_tiers($1,$2,ARRAY['piloto','comercial','exclusiva'],6)",[team,actaMarco]);
const ct = (await q("select * from public.collective_tiers where collective=$1",[team]))[0];
ok(!!ct && ct.version === 1, "queda la fila del colectivo en version 1");
await q("select public.set_tiers($1,$2,ARRAY['piloto','comercial','exclusiva'],6)",[team,actaMarco]);
ok((await q("select version from public.collective_tiers where collective=$1",[team]))[0].version === 2,
  "volver a habilitar sube la version, no duplica la fila");

// --- 3 --------------------------------------------------------------------
console.log("\n3. Paridad de preimagen entre SQL y JavaScript");
const pgPre = async () =>
  (await q("select public.tiers_preimage(t) p from public.collective_tiers t where collective=$1",[team]))[0].p;
const leer = async () =>
  (await q("select enabled,sell_off_months from public.collective_tiers where collective=$1",[team]))[0];
let sql = await pgPre(), js = tiersPreimage(await leer());
ok(sql === js, "la preimagen de Postgres y la de licencia.js coinciden");
ok(sql.includes("piloto:300:12:local:no"), "los topes van dentro de la preimagen, no solo el nombre");
await q("update public.collective_tiers set sell_off_months=null where collective=$1",[team]);
sql = await pgPre(); js = tiersPreimage(await leer());
ok(sql === js, "sin plazo de liquidacion tambien coinciden (concat_ws omite nulos)");
await q("update public.collective_tiers set sell_off_months=6 where collective=$1",[team]);
const hojaReglamento = await q(
  "select count(*) n from public.consent_leaves where kind='reglamento' and subject=$1",[actaMarco]);
ok(Number(hojaReglamento[0].n) >= 1, "habilitar niveles deja su hoja 'reglamento' anclada");

// --- 4 --------------------------------------------------------------------
console.log("\n4. Coherencia del nivel en la solicitud");
// El territorio va en requests.territory, que ya existia: no hay una
// columna aparte para el vocabulario cerrado.
const pide = async (d, tier, { units = 100, months = 6, scope = "local", buyer = marca } = {}) =>
  (await q(
   `insert into public.requests(id,design_id,buyer,company,contact,purpose,sector,profile,
     units,months,territory,tier,status)
    values(gen_random_uuid(),$1,$2,'Marca Ejemplo','marca@example.com','Colección de prueba.',
     'Moda y textiles','MYPE',$3,$4,$6,$5,'pending') returning id`,
   [d,buyer,units,months,tier,scope]))[0].id;
await falla(() => pide(obra, "inventado"), "un nivel inexistente no entra en una solicitud");
const rPiloto = await pide(obra, "piloto");
ok((await q("select needs_assembly from public.requests where id=$1",[rPiloto]))[0].needs_assembly === false,
  "un pedido que cabe en el piloto no necesita asamblea");
const rGrande = await pide(obraDos, "piloto", { units: 900 });
ok((await q("select needs_assembly,within_framework from public.requests where id=$1",[rGrande]))[0].needs_assembly === true,
  "pedir 900 unidades en el piloto se marca para asamblea, no se rechaza");
ok((await q("select within_framework from public.requests where id=$1",[rGrande]))[0].within_framework === false,
  "y queda fuera del marco: coherencia_nivel corre antes que framework_guard");
const rTerritorio = await pide(obraDos, "piloto", { units: 10, scope: "global" });
ok((await q("select needs_assembly from public.requests where id=$1",[rTerritorio]))[0].needs_assembly === true,
  "pedir alcance global en un nivel local se marca para asamblea");
// territory es texto libre desde schema.sql y las solicitudes anteriores lo
// rellenaron en prosa. territory_rank devuelve NULL para eso, y NULL>NULL es
// NULL: sin cerrarlo por arriba el if no entraria y el exceso pasaria sin
// marcar.
const rProsa = await pide(obraDos, "piloto", { units: 10, scope: "Ucayali" });
ok((await q("select needs_assembly from public.requests where id=$1",[rProsa]))[0].needs_assembly === true,
  "un territorio en texto libre, que no se puede comparar, tambien va a la asamblea");
const rExclusiva = await pide(obra, "exclusiva", { units: 10, months: 6, scope: "global" });
ok((await q("select needs_assembly from public.requests where id=$1",[rExclusiva]))[0].needs_assembly === true,
  "la exclusiva exige asamblea siempre, quepa o no en los topes");
await q("update public.collective_tiers set enabled=ARRAY['piloto'] where collective=$1",[team]);
await falla(() => pide(obra, "exclusiva"), "un nivel que el colectivo no habilito es rechazado", "tier_not_enabled");
await q("delete from public.collective_tiers where collective=$1",[team]);
await falla(() => pide(obra, "exclusiva"), "sin fila del colectivo la exclusiva no se puede pedir", "tier_not_enabled");
const rSinFila = await pide(obraDos, "comercial", { units: 10 });
ok(!!rSinFila, "sin fila del colectivo los niveles no exclusivos si se pueden pedir");
await q("select public.set_tiers($1,$2,ARRAY['piloto','comercial','exclusiva'],6)",[team,actaMarco]);

// --- 5 --------------------------------------------------------------------
console.log("\n5. Emision: el nivel se ancla sin tocar la hoja publica");
const firmar = async (id, fee, actaId = null) => {
  await como(rep);
  await q("select public.approve_quote($1,$2,$3)",[id,fee,actaId]);
  await como(autora);
  await q("select public.author_reply($1,true)",[id]);
};
await q("insert into public.ownership(design,creator) values($1,$2),($3,$2) on conflict(design) do update set creator=excluded.creator",[obra,autora,obraDos]);
await firmar(rPiloto, 1200);
await como(marca);
const codigo = (await q("select public.simulate_checkout($1,$2,true) c",[rPiloto,1200]))[0].c;
ok(!!codigo, "la licencia se emite con su codigo");
const fila = (await q("select * from public.requests where id=$1",[rPiloto]))[0];
const publica = (await q("select public.public_payload(r) p from public.requests r where id=$1",[rPiloto]))[0].p;
ok(publica.split("|").length === 5,
  "la preimagen publica sigue teniendo cinco campos: no cambio ni un byte");
ok(publica === [fila.design_id, fila.units, fila.months,
   Math.floor(new Date(fila.accepted_at).getTime()), Math.floor(new Date(fila.expires_at).getTime())].join("|"),
  "y sigue siendo diseno|unidades|meses|inicio|fin, como fija anchor.test.js");
const privada = (await q(
  "select kind,subject,encode(leaf,'hex') leaf from public.consent_leaves where kind='license' and subject=$1",[rPiloto]))[0];
const esperada = [fila.design_id,1200,fila.months,codigo,"piloto",fila.units,"local",
  Math.floor(new Date(fila.sell_off_until).getTime())].join("|");
ok(privada.leaf === leafHash("license", rPiloto, esperada).toString("hex"),
  "la hoja privada lleva nivel, unidades, territorio y fin de liquidacion");
ok((await q("select count(*) n from public.consent_leaves where kind='license_public' and subject=$1",[codigo]))[0].n === 1,
  "y la hoja publica se graba igual que siempre");

// --- 6 --------------------------------------------------------------------
console.log("\n6. Una licencia sin nivel ancla la preimagen de antes");
const rSinNivel = (await q(
 `insert into public.requests(id,design_id,buyer,company,contact,purpose,sector,profile,
   units,months,territory,status)
  values(gen_random_uuid(),$1,$2,'Marca Vieja','otra@example.com','Pedido sin nivel.',
   'Moda y textiles','MYPE',50,6,'Perú','pending') returning id`,[obraDos,otra]))[0].id;
await firmar(rSinNivel, 900);
await como(otra);
const codigoViejo = (await q("select public.simulate_checkout($1,$2,true) c",[rSinNivel,900]))[0].c;
const filaVieja = (await q("select * from public.requests where id=$1",[rSinNivel]))[0];
const vieja = (await q(
  "select encode(leaf,'hex') leaf from public.consent_leaves where kind='license' and subject=$1",[rSinNivel]))[0];
ok(vieja.leaf === leafHash("license", rSinNivel,
   [filaVieja.design_id,900,filaVieja.months,codigoViejo].join("|")).toString("hex"),
  "sin nivel la hoja privada tiene los cuatro campos de siempre");
ok(filaVieja.sell_off_until === null,
  "y no se le inventa plazo de liquidacion a una licencia sin nivel");

// --- 7 --------------------------------------------------------------------
console.log("\n7. Exclusividad por sector");
ok((await q("select public.design_available($1,'Moda y textiles') a",[obra]))[0].a === true,
  "con una licencia piloto viva el diseno sigue disponible");
const rExc = rExclusiva;
await firmar(rExc, 25000, actaExclusiva);
await como(marca);
await falla(() => q("select public.simulate_checkout($1,$2,true)",[rExc,25000]),
  "no se vende exclusiva sobre un diseno con licencia viva en el rubro", "exclusive_blocked");
// Se adelanta el fin de la piloto para dejar el rubro libre.
await q("update public.requests set expires_at=now()-interval '1 day' where id=$1",[rPiloto]);
const codigoExc = (await q("select public.simulate_checkout($1,$2,true) c",[rExc,25000]))[0].c;
ok(!!codigoExc, "con el rubro libre la exclusiva si se emite");
ok((await q("select public.design_available($1,'Moda y textiles') a",[obra]))[0].a === false,
  "la exclusiva retira el diseno de la vitrina del rubro");
ok((await q("select public.design_available($1,'Artesanía y decoración') a",[obra]))[0].a === true,
  "y lo deja disponible en otro rubro: la exclusiva es por sector, no absoluta");
const rTardio = await pide(obra, "piloto", { units: 10, buyer: otra });
await firmar(rTardio, 1000);
await como(otra);
await falla(() => q("select public.simulate_checkout($1,$2,true)",[rTardio,1000]),
  "mientras dure la exclusiva no se emite otra licencia en el rubro", "exclusive_active");
await q("update public.requests set expires_at=now()-interval '1 day' where id=$1",[rExc]);
ok((await q("select public.design_available($1,'Moda y textiles') a",[obra]))[0].a === true,
  "vencida la exclusiva el diseno vuelve a la vitrina solo, sin renovar nada");
ok(!!(await q("select public.simulate_checkout($1,$2,true) c",[rTardio,1000]))[0].c,
  "y la licencia que estaba bloqueada ya se puede emitir");

// --- 8 --------------------------------------------------------------------
console.log("\n8. Plazo de liquidacion");
const exc = (await q("select * from public.requests where id=$1",[rExc]))[0];
// Se mide sobre rTardio, que es la unica licencia cuyas fechas no se
// adelantaron a mano para probar el vencimiento.
const tardio = (await q("select * from public.requests where id=$1",[rTardio]))[0];
const enMeses = (d) => d.getFullYear() * 12 + d.getMonth();
ok(enMeses(new Date(tardio.sell_off_until)) - enMeses(new Date(tardio.expires_at)) === 6,
  "el plazo para agotar lo fabricado son seis meses despues del vencimiento");
const alcance = (await q("select public.license_scope($1) s",[codigoExc]))[0].s;
ok(alcance.state === "liquidacion",
  "vencida pero dentro del plazo, el estado publico es 'liquidacion' y no 'vencida'");
ok(alcance.exclusive === true && alcance.tier === "exclusiva",
  "el alcance publico dice el nivel y si es exclusivo");
ok(!("fee" in alcance) && !("agreed_fee" in alcance),
  "y no expone el importe acordado");
ok(estadoLicencia({ accepted_at: exc.accepted_at, expires_at: exc.expires_at,
   sell_off_until: exc.sell_off_until }) === alcance.state,
  "estadoLicencia() de licencia.js da el mismo estado que license_scope() de SQL");

// --- 9 --------------------------------------------------------------------
console.log("\n9. Revocacion con causa y con acta");
await como(rep);
await falla(() => q("select public.revoke_license($1,'Usó el diseño en calzado',$2,null)",[codigoExc,actaRevoca]),
  "revocar sin causa tasada es rechazado", "cause_required");
await falla(() => q("select public.revoke_license($1,'Usó el diseño en calzado',null,'uso_prohibido')",[codigoExc]),
  "revocar sin acta de asamblea es rechazado", "acta_required");
await falla(() => q("select public.revoke_license($1,'Usó el diseño en calzado',$2,'uso_prohibido')",[codigoExc,actaMarco]),
  "un acta de marco no sirve para revocar: tiene que ser de revocacion", "acta_required");
await q("select public.revoke_license($1,'Usó el diseño en calzado',$2,'uso_prohibido')",[codigoExc,actaRevoca]);
const rev = (await q("select * from public.revocations where license=$1",[codigoExc]))[0];
ok(rev.cause === "uso_prohibido", "la causa queda guardada en la revocacion");
const verif = (await q("select public.verify_simulation($1) v",[codigoExc]))[0].v;
ok(verif.revoked && verif.revoked.at, "verify_simulation sigue mostrando la revocacion");
ok((await q(
  `select count(*) n from public.consent_leaves c
   where c.kind='revocation' and c.subject=$1
    and c.leaf=public.leaf_hash('revocation',$1,
     concat_ws('|',floor(extract(epoch from (select revoked_at from public.revocations where license=$1))*1000)::bigint::text,
      encode(extensions.digest('Usó el diseño en calzado','sha256'),'hex')))`,[codigoExc]))[0].n === 1,
  "la preimagen de la revocacion no cambio: sigue siendo instante|hash del motivo");
ok((await q("select public.license_scope($1) s",[codigoExc]))[0].s.state === "revocada",
  "y el alcance publico pasa a 'revocada'");

// --- 10 -------------------------------------------------------------------
console.log("\n10. El nivel se congela al emitir");
await falla(() => q("update public.requests set tier='comercial' where id=$1",[rPiloto]),
  "cambiar el nivel de una licencia ya emitida es rechazado", "license_tier_frozen");
await falla(() => q("update public.requests set sell_off_until=now() where id=$1",[rExc]),
  "mover el plazo de liquidacion de una licencia emitida es rechazado", "license_tier_frozen");
ok(!!(await q("update public.requests set tier='comercial' where id=$1 returning id",[rSinFila]))[0],
  "en una solicitud sin emitir el nivel si se puede corregir");

// --- 11 -------------------------------------------------------------------
console.log("\n11. Nada de lo anterior se movio");
ok(typeof (await q("select public.framework_preimage(s) p from public.sector_rules s limit 1"))[0]?.p !== "object",
  "framework_preimage sigue existiendo y devolviendo texto o ninguna fila");
ok((await q("select count(*) n from public.consent_leaves where kind not in ('license','license_public','reglamento','revocation','approval','author_reply')"))[0].n === 0,
  "no se creo ningun tipo de hoja nuevo");
const hojas = (await q("select leaf from public.consent_leaves order by id")).map((r) => Buffer.from(r.leaf));
const arbol = buildTree(hojas);
const mia = Buffer.from(privada.leaf, "hex");
ok(verifyProof(mia, proofFor(arbol, mia), arbol.root), "la hoja de la licencia con nivel sube a la raiz");
const falsa = leafHash("license", rPiloto, esperada + " ");
ok(!verifyProof(falsa, proofFor(arbol, mia), arbol.root),
  "la misma hoja con un caracter mas es rechazada");

// --- 12 -------------------------------------------------------------------
console.log("\n12. Precio y encaje, los dos lados");
ok(precioDeNivel({ tier: "piloto", units: 1, months: 1 }) === 800,
  "el piso del piloto es el mismo 800 que ya cotizaba la escalera");
ok(precioDeNivel({ tier: "piloto", units: 300, months: 12 }) === 2000,
  "y su techo el mismo 2000");
ok(precioDeNivel({ tier: "piloto", units: 10, months: 6, minFee: 5000 }) === 5000,
  "el piso del reglamento manda sobre la escalera de la plataforma");
ok(precioDeNivel({ tier: "piloto", units: 900, months: 6 }) === null,
  "un pedido que no cabe en el nivel no tiene precio en ese nivel");
ok(nivelSugerido({ units: 900, months: 12 }).id === "comercial",
  "900 piezas en doce meses se sugieren como comercial, no como coleccion");
ok(cabeEnNivel("piloto", { units: 900, months: 6 }).excesos[0].campo === "units",
  "y cabeEnNivel dice cual es el campo que se pasa, no solo que no cabe");

console.log(fallos ? `\n${fallos} FALLOS` : "\nTODO OK");
process.exit(fallos ? 1 : 0);
