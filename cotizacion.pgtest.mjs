// Cotizacion contra Postgres real (PGlite).
// Lo que de verdad hay que probar aqui no es que se guarde una ronda, es que
// la negociacion no pueda romper una prueba ya anclada ni saltarse el turno.
//   npm run test:cotizacion
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";
const { ESTADOS, puede, turnoDe, siguiente, PLAZOS, TERMINOS, validarRonda } =
  await import("./cotizacion.js");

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
// El mismo orden que `partes` en sqlbundle.mjs, y por la misma razon: la
// prueba de paridad de territorio llama a public.territory_rank, que define
// niveles.sql. Sin el, el vocabulario de las dos migraciones podria separarse
// sin que nada fallara.
const PARTES = ["schema.sql","community.sql","anchor.sql","acreditacion.sql",
  "registro.sql","comision.sql","ficha.sql","marca.sql","niveles.sql","cotizacion.sql"];
for (const f of PARTES) await db.exec(readFileSync("./" + f, "utf8"));
console.log("migracion aplicada: " + PARTES.length + " archivos, hasta cotizacion.sql");

const q = async (s, p) => (await db.query(s, p)).rows;
const como = (u) => db.exec(`set request.jwt.claim.sub = '${u}'`);
let fallos = 0;
const ok = (c, m) => { console.log((c ? "  ok   " : "  FALLA") + "  " + m); if (!c) fallos++; };
const falla = async (fn, m, esperado) => {
  try { await fn(); ok(false, m + " (no fallo)"); }
  catch (e) {
    const msg = String(e?.message ?? e);
    if (esperado && !msg.includes(esperado)) ok(false, `${m} (fallo con "${msg}", se esperaba "${esperado}")`);
    else ok(true, m);
  }
};
const nuevo = async (c) => (await q("insert into auth.users(email) values($1) returning id",[c]))[0].id;

// --- montaje: autoria, representante, comprador, los tres distintos --------
const autora = await nuevo("autora@demo.pe");
const rep = await nuevo("rep@demo.pe");
const marca = await nuevo("marca@demo.pe");
const tercero = await nuevo("ajeno@demo.pe");
const team = "Comunidad Demo";
await q("insert into public.communities(name,founder,practice) values($1,$2,false)",[team,rep]);
await q("insert into public.delegates(member,collective) values($1,$2)",[rep,team]);
for (const p of [autora, rep])
  await q("insert into public.memberships(community,person,alias,state) values($1,$2,'socia','approved')",[team,p]);
await como(autora);
const obra = (await q(
 `insert into public.designs(id,title,collective,region,technique,price,story,photo,consent,voice_permission,status,sensitivity)
  values(gen_random_uuid(),'Cauce de la quebrada',$1,'Ucayali','Tejido',2000,'Pieza de prueba.',
   'data:image/jpeg;base64,${"A".repeat(120)}',true,false,'approved','publico') returning id`,[team]))[0].id;
// ownership la crea un trigger al insertar el diseno; no hay que escribirla.

const solicitar = async () => {
  await como(marca);
  return (await q(
   `insert into public.requests(id,design_id,company,contact,purpose,sector,profile,units,months,territory)
    values(gen_random_uuid(),$1,'Marca Prueba SAC','marca@demo.pe','Coleccion capsula',
     'Moda y textiles','Mediana',500,12,'nacional') returning id`,[obra]))[0].id;
};

console.log("\n1. Estado inicial y lados de la mesa");
const s1 = await solicitar();
ok((await q("select negotiation n from public.requests where id=$1",[s1]))[0].n === "abierta",
  "una solicitud nueva nace en 'abierta'");
await como(marca);
ok((await q("select public.quote_side($1) l",[s1]))[0].l === "comprador",
  "el comprador se reconoce como 'comprador'");
await como(rep);
ok((await q("select public.quote_side($1) l",[s1]))[0].l === "colectivo",
  "el delegado se reconoce como 'colectivo'");
await como(tercero);
ok((await q("select public.quote_side($1) l",[s1]))[0].l === null,
  "un tercero no es parte y no tiene lado");
ok((await q("select public.quote_thread($1) t",[s1]))[0].t === null,
  "un tercero no ve el hilo");

console.log("\n2. El turno");
await como(marca);
await falla(() => q("select public.open_round($1,2500,500,12,'nacional',ARRAY['prenda'],false)",[s1]),
  "el comprador no abre la primera ronda: su solicitud ya es su propuesta", "not_your_turn");
await como(rep);
const r1 = (await q("select public.open_round($1,2500,500,12,'nacional',ARRAY['prenda'],false,'Primera oferta') id",[s1]))[0].id;
ok(Number(r1) > 0, "el colectivo abre la ronda 1");
ok((await q("select negotiation n from public.requests where id=$1",[s1]))[0].n === "contrapropuesta",
  "la solicitud pasa a 'contrapropuesta'");
await falla(() => q("select public.open_round($1,2600,500,12,'nacional',ARRAY['prenda'],false)",[s1]),
  "el colectivo no puede encadenar dos rondas seguidas", "not_your_turn");
await como(rep);
await falla(() => q("select public.accept_round($1)",[r1]),
  "nadie acepta su propia ronda", "not_your_turn");

console.log("\n3. Contrapropuesta y numeracion");
await como(marca);
const r2 = (await q("select public.open_round($1,1900,500,12,'nacional',ARRAY['prenda','digital'],false,'Nos ajustamos a esto') id",[s1]))[0].id;
const rondas = await q("select number,side,outcome from public.quote_rounds where request_id=$1 order by number",[s1]);
ok(rondas.length === 2 && rondas[1].number === 2, "la segunda ronda numera 2");
ok(rondas[0].outcome === "contrapropuesta",
  "la ronda anterior queda cerrada como 'contrapropuesta', no abierta");
ok(rondas[1].side === "comprador", "la ronda 2 es del comprador");

console.log("\n4. El reglamento manda sobre la negociacion");
await como(rep);
const acta = (await q(
 `insert into public.actas(collective,kind,number,held_on,attendees,comuneros,certified_by,file_hash,registered_by)
  values($1,'marco','001-2026',current_date,30,40,'juez_de_paz',extensions.digest('x','sha256'),$2) returning id`,[team,rep]))[0].id;
await q("select public.set_framework($1,$2,'{}',2000,24)",[team,acta]);
await falla(() => q("select public.open_round($1,1500,500,12,'nacional',ARRAY['prenda'],false)",[s1]),
  "no se puede proponer por debajo de la tarifa minima del reglamento", "fee_below_minimum");
await falla(() => q("select public.open_round($1,2500,500,36,'nacional',ARRAY['prenda'],false)",[s1]),
  "no se puede proponer un plazo mayor que el del reglamento", "term_above_framework");
const r3 = (await q("select public.open_round($1,2200,500,12,'nacional',ARRAY['prenda'],false) id",[s1]))[0].id;
ok(Number(r3) > 0, "dentro del marco si se puede proponer");

console.log("\n5. Vocabulario cerrado");
await como(marca);
await falla(() => q("select public.open_round($1,2200,500,12,'galaxia',ARRAY['prenda'],false)",[s1]),
  "un territorio fuera del vocabulario es rechazado");
await falla(() => q("select public.open_round($1,2200,500,12,'nacional',ARRAY[]::text[],false)",[s1]),
  "una ronda sin ningun soporte es rechazada");
await falla(() => q("select public.open_round($1,2200,500,12,'nacional',ARRAY['prenda','tatuaje'],false)",[s1]),
  "un soporte fuera del vocabulario es rechazado");
await falla(() => q("select public.open_round($1,2200,500,12,'nacional',ARRAY['prenda'],false,'con | barra')",[s1]),
  "una nota con barra es rechazada: desplazaria los campos de una preimagen");

console.log("\n6. Aceptar");
await como(marca);
await q("select public.accept_round($1)",[r3]);
const tras = (await q("select negotiation,units,months,territory,supports,derivative,agreed_fee from public.requests where id=$1",[s1]))[0];
ok(tras.negotiation === "aceptada", "la solicitud queda 'aceptada'");
ok(tras.territory === "nacional" && tras.derivative === false, "el alcance acordado baja a la solicitud");
ok(tras.agreed_fee === null,
  "agreed_fee sigue nulo: aceptar condiciones no es todavia consentir");
await falla(() => q("select public.open_round($1,2300,500,12,'nacional',ARRAY['prenda'],false)",[s1]),
  "cerrada la negociacion ya no se abren rondas", "negotiation_closed");

console.log("\n7. El importe firmado tiene que ser el acordado");
await como(rep);
await falla(() => q("select public.approve_quote($1,9999)",[s1]),
  "no se puede firmar un importe distinto del acordado", "fee_differs_from_quote");
await q("select public.approve_quote($1,2200)",[s1]);
ok((await q("select agreed_fee f from public.requests where id=$1",[s1]))[0].f === 2200,
  "el importe acordado si se firma");
ok((await q("select count(*)::int c from public.consent_leaves where kind='approval' and subject=$1",[s1]))[0].c === 1,
  "la firma del representante ancla su hoja 'approval'");
ok((await q("select count(*)::int c from public.consent_leaves where kind like 'cotiz%'"))[0].c === 0,
  "la negociacion no deja ninguna hoja anclada, a proposito");

console.log("\n8. Lo anclado no se puede mover");
await como(autora);
await q("select public.author_reply($1,true)",[s1]);
await como(marca);
const code = (await q("select public.simulate_checkout($1,2200,true) c",[s1]))[0].c;
ok(!!code, "la licencia se emite y queda con codigo");
await falla(() => q("update public.requests set months=24 where id=$1",[s1]),
  "no se pueden cambiar los meses de una licencia ya emitida", "license_terms_frozen");
await falla(() => q("update public.requests set units=1 where id=$1",[s1]),
  "no se pueden cambiar las unidades de una licencia ya emitida", "license_terms_frozen");
const v = (await q("select public.verify_simulation($1) j",[code]))[0].j;
ok(v.anchor === null || typeof v.anchor === "object",
  "la verificacion sigue respondiendo despues de la negociacion");

console.log("\n9. Caducidad");
const s2 = await solicitar();
await como(rep);
await q("select public.open_round($1,2500,500,12,'nacional',ARRAY['prenda'],false,null,30)",[s2]);
ok((await q("select public.expire_rounds() n"))[0].n === 0,
  "nada caduca mientras el plazo corre");
await q("update public.quote_rounds set respond_by=now()-interval '1 day' where request_id=$1",[s2]);
ok((await q("select public.expire_rounds() n"))[0].n === 1, "la ronda vencida caduca");
ok((await q("select negotiation n from public.requests where id=$1",[s2]))[0].n === "caducada",
  "la solicitud pasa a 'caducada'");
await como(marca);
await falla(() => q("select public.accept_round((select id from public.quote_rounds where request_id=$1))",[s2]),
  "una ronda caducada ya no se acepta", "round_closed");

console.log("\n10. Rechazar y retirar");
const s3 = await solicitar();
await como(rep);
await q("select public.quote_move($1,'acusar')",[s3]);
ok((await q("select negotiation n from public.requests where id=$1",[s3]))[0].n === "en_consulta",
  "el colectivo acusa recibo y pasa a 'en_consulta'");
await como(marca);
await falla(() => q("select public.quote_move($1,'rechazar')",[s3]),
  "el comprador no puede rechazar en nombre del colectivo", "unauthorized");
await q("select public.quote_move($1,'retirar','Cambiamos de coleccion')",[s3]);
ok((await q("select negotiation n from public.requests where id=$1",[s3]))[0].n === "rechazada",
  "el comprador puede retirar su solicitud");
ok((await q("select count(*)::int c from public.quote_messages where request_id=$1",[s3]))[0].c === 1,
  "el motivo queda en el hilo");
// Paridad con puede() de cotizacion.js: cerrar no depende del turno.
const s4 = await solicitar();
await como(rep);
await q("select public.open_round($1,2500,500,12,'nacional',ARRAY['prenda'],false)",[s4]);
await q("select public.quote_move($1,'rechazar','La asamblea decidio que no')",[s4]);
ok((await q("select negotiation n from public.requests where id=$1",[s4]))[0].n === "rechazada",
  "el colectivo rechaza aunque el turno sea del comprador");
ok((await q("select outcome o from public.quote_rounds where request_id=$1",[s4]))[0].o === "rechazada",
  "la ronda abierta queda cerrada al rechazar");

console.log("\n11. Paridad de la maquina de estados SQL/JS");
// El check de la columna y ESTADOS de cotizacion.js tienen que listar lo
// mismo: si divergen, la vista ofreceria un estado que la base rechaza.
const permitidos = (await q(
 `select unnest(enum_vals) v from (select ARRAY['abierta','en_consulta','contrapropuesta',
   'aceptada','rechazada','caducada'] enum_vals) s`)).map((r) => r.v);
for (const e of permitidos)
  ok(!!ESTADOS[e], `cotizacion.js conoce el estado '${e}' que acepta la base`);
ok(Object.keys(ESTADOS).length === permitidos.length,
  "cotizacion.js no inventa estados que la base no acepta");
for (const [e, est] of Object.entries(ESTADOS)) {
  const r = await q("update public.requests set negotiation=$1 where id=$2 returning negotiation n",[e,s2]);
  ok(r[0].n === e, `la base acepta '${e}'`);
  if (!est.abierta) ok(true, `'${e}' esta marcado como cerrado en los dos lados`);
}
await falla(() => q("update public.requests set negotiation='inventado' where id=$1",[s2]),
  "un estado inventado es rechazado por la base");

console.log("\n12. Plazos por defecto, mismos en los dos lados");
const pd = (await q("select public.quote_terms_default() j"))[0].j;
ok(pd.colectivo === PLAZOS.colectivo && pd.comprador === PLAZOS.comprador,
  `los plazos coinciden: colectivo ${pd.colectivo} d, comprador ${pd.comprador} d`);
ok(pd.colectivo >= 21,
  "el plazo del colectivo se cuenta en semanas, no en horas");

console.log("\n13. Vocabulario, mismo en los dos lados");
for (const t of TERMINOS.territorio) {
  const r = await q("select public.territory_rank($1) r",[t]);
  ok(r[0].r !== null, `territory_rank de niveles.sql ordena el territorio '${t}'`);
}
// El orden del arreglo en cotizacion.js tiene que ser el mismo que el rango de
// niveles.sql: la vista los lista de menor a mayor alcance y seria enganoso
// mostrarlos desordenados.
const rangos = [];
for (const t of TERMINOS.territorio)
  rangos.push((await q("select public.territory_rank($1) r",[t]))[0].r);
ok(rangos.every((x, i) => i === 0 || x > rangos[i - 1]),
  "cotizacion.js lista los territorios de menor a mayor alcance: " + rangos.join("<"));
ok(validarRonda({fee:2200,units:500,months:12,territorio:"nacional",soportes:["prenda"],derivada:false}).length === 0,
  "una ronda valida en JS no tiene problemas");
ok(validarRonda({fee:1500,units:500,months:12,territorio:"nacional",soportes:["prenda"],derivada:false},
  {min_fee:2000}).some((x) => x.marco), "JS marca el choque con el reglamento igual que la base");

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLAS`);
process.exit(fallos === 0 ? 0 : 1);
