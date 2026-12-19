// Registro de marcas contra Postgres real (PGlite).
//
// Dos cosas se comprueban aqui y no se pueden comprobar de otro modo. La
// primera es la paridad: la validacion de RUC de marca.js y la de marca.sql
// tienen que coincidir sobre los mismos valores, porque si no la pantalla
// aceptaria numeros que la base rechaza (o peor, al reves). La segunda es que
// las guardas son guardas: que una marca no pueda escribirse 'verificada' a si
// misma, y que quien no es administrador no pueda verificar a nadie.
//
// Ningun RUC de aqui pertenece a una empresa real: todos salen de un tronco
// inventado al que se le calculo el digito con el algoritmo, a mano, en los
// comentarios de marca.js.
//   npm run test:marca
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const {
  rucValido,
  digitoRuc,
  idFiscalValido,
  constanciaPreimage,
  puedeSolicitar,
  avance,
} = await import("./marca.js");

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
  "registro.sql","comision.sql","ficha.sql","marca.sql"];
for (const f of PARTES) await db.exec(readFileSync("./" + f, "utf8"));
console.log("migracion aplicada: " + PARTES.length + " archivos, hasta marca.sql");

const q = async (s, p) => (await db.query(s, p)).rows;
// Dos formas de ponerse en la piel de alguien. `como` deja el rol de
// superusuario y solo fija el uuid: sirve para todo lo que pasa por funciones
// SECURITY DEFINER, que es donde viven las guardas. `comoRol` ademas cambia el
// rol a authenticated, que es lo unico que activa RLS: un superusuario se la
// salta y una prueba de RLS sin esto no probaria nada.
const como = (u) => db.exec(`reset role; set request.jwt.claim.sub = '${u}'`);
const comoRol = (u) =>
  db.exec(`reset role; set request.jwt.claim.sub = '${u}'; set role authenticated`);
const servicio = () => db.exec(`reset role; set request.jwt.claim.sub = ''`);

let fallos = 0;
const ok = (c, m) => { console.log((c ? "  ok   " : "  FALLA") + "  " + m); if (!c) fallos++; };
const falla = async (fn, m) => {
  try { await fn(); ok(false, m); } catch { ok(true, m); }
};
const nuevo = async (c) => (await q("insert into auth.users(email) values($1) returning id",[c]))[0].id;

const dueno = await nuevo("marca@demo.pe");
const otro = await nuevo("otra@demo.pe");
const admin = await nuevo("revision@demo.pe");
await q("insert into public.platform_admins(person) values($1)",[admin]);

const enUnAno = new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);
const ayer = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

// Troncos inventados, con el digito calculado por el algoritmo. Los tres
// primeros tocan las tres ramas del mapeo de SUNAT: resto corriente, 11 que
// va a 1 y 10 que va a 0.
const RUC_OK = ["20123456786", "10987654321", "20000000010", "15000000008", "17000000001"];
const RUC_MAL = ["20123456785", "30123456786", "2012345678", "201234567861",
  "2012345678A", "20123456 86", "", "00000000000"];

console.log("\n1. El digito verificador del RUC");
const sqlRuc = async (v) => (await q("select public.ruc_ok($1) r",[v]))[0].r;
for (const v of RUC_OK) ok(await sqlRuc(v) === true, `acepta ${v}, con el digito calculado`);
ok(await sqlRuc("20123456785") === false,
  "rechaza 20123456785: mismo tronco con el digito cambiado");
ok(await sqlRuc("30123456786") === false,
  "rechaza el prefijo 30, que SUNAT no asigna");
ok(await sqlRuc("2012345678A") === false,
  "una letra en el lugar del digito no revienta la funcion, devuelve false");
ok(await sqlRuc(null) === false,
  "con NULL devuelve false, no NULL (si no, la guarda de verify_brand se saltaria)");

console.log("\n2. Paridad entre la validacion de SQL y la de marca.js");
for (const v of [...RUC_OK, ...RUC_MAL]) {
  const s = await sqlRuc(v), j = rucValido(v);
  ok(s === j, `'${v}': SQL ${s} y marca.js ${j} coinciden`);
}
ok(digitoRuc("2012345678") === 6,
  "digitoRuc reproduce el calculo a mano del comentario (148 mod 11 = 5, 11-5 = 6)");
for (const [k, v, esperado] of [["nif","B12345678",true],["ein","123456789",true],
  ["ein","12345678",false],["otro","ABC123",true],["ruc","20123456786",true]]) {
  const s = (await q("select public.tax_id_ok($1,$2) r",[k,v]))[0].r;
  ok(s === esperado && idFiscalValido(k, v) === esperado,
    `tax_id_ok('${k}','${v}') da ${esperado} en SQL y en marca.js`);
}

console.log("\n3. La marca y su identificador");
await como(dueno);
const marca = (await q(
 `insert into public.brands(owner,legal_name,country,tax_id,tax_id_kind,sector,size)
  values($1,'Textiles Sintéticos SAC','PE','20123456786','ruc','Moda y textiles','pequena')
  returning id`,[dueno]))[0].id;
ok(!!marca, "una marca con RUC valido se crea");
await falla(() => q(
 `insert into public.brands(owner,legal_name,country,tax_id,tax_id_kind)
  values($1,'Copia SAC','PE','20123456786','ruc')`,[dueno]),
  "unique(country,tax_id) impide el duplicado del mismo RUC en el mismo pais");
await q(`insert into public.brands(owner,legal_name,country,tax_id,tax_id_kind)
 values($1,'Misma cifra en otro pais','ES','20123456786','otro')`,[dueno]);
ok(true, "el mismo numero en otro pais si entra: la unicidad es por pais");
await falla(() => q(
 `insert into public.brands(owner,legal_name,country,tax_id,tax_id_kind)
  values($1,'Digito malo SAC','PE','20123456785','ruc')`,[dueno]),
  "un RUC con el digito cambiado es rechazado por el CHECK de la tabla");
await falla(() => q(
 `insert into public.brands(owner,legal_name,country,tax_id,tax_id_kind)
  values($1,'Minusculas SAC','PE','20123456786x','ruc')`,[dueno]),
  "un identificador en minuscula es rechazado (rompe la unicidad normalizada)");
ok((await q("select status from public.brands where id=$1",[marca]))[0].status === "borrador",
  "nace en borrador");

console.log("\n4. brand_can_request: el contrato que consume el encargo 04");
const puede = async (b) => (await q("select public.brand_can_request($1) r",[b]))[0].r;
ok(await puede("00000000-0000-0000-0000-000000000000") === false,
  "un uuid que no existe da false, no NULL ni excepcion");
ok(await puede(null) === false, "con NULL tambien da false");
ok(await puede(marca) === false, "en borrador no puede solicitar");

const rep = (await q(
 `insert into public.brand_reps(brand,full_name,position,email,phone,powers_accredited,powers_until)
  values($1,'Ana Quispe','Gerente general','ana@demo.pe','+51 999 111 222',true,$2)
  returning id`,[marca, enUnAno]))[0].id;
ok(!!rep, "se declara un representante con poder");
ok(await puede(marca) === false,
  "con representante pero en borrador sigue siendo false: hace falta la revision");

console.log("\n5. Presentar el expediente a revision");
await falla(() => q("select public.submit_brand($1)",[marca]),
  "sin documentos no se puede presentar");
for (const [k, p] of [["ficha_ruc","marcas/ficha.pdf"],["poder_representacion","marcas/poder.pdf"]])
  await q(`insert into public.brand_docs(brand,kind,storage_path,sha,uploaded_by)
   values($1,$2,$3,extensions.digest($2,'sha256'),$4)`,[marca,k,p,dueno]);
await como(otro);
await falla(() => q("select public.submit_brand($1)",[marca]),
  "quien no es el dueno de la marca no puede presentarla");
await como(dueno);
await q("select public.submit_brand($1)",[marca]);
ok((await q("select status from public.brands where id=$1",[marca]))[0].status === "en_revision",
  "con los dos documentos y el representante, pasa a en_revision");
ok(await puede(marca) === false,
  "en_revision devuelve false: presentarse no es estar verificada");
await falla(() => q("select public.submit_brand($1)",[marca]),
  "no se puede presentar dos veces");

console.log("\n6. La identidad queda congelada y el estado no se escribe a mano");
await falla(() => q("update public.brands set tax_id='20000000010' where id=$1",[marca]),
  "el RUC no se puede cambiar una vez presentada la marca");
await falla(() => q("update public.brands set status='verificada' where id=$1",[marca]),
  "nadie puede escribir 'verificada' con un update: el estado solo se mueve por las funciones");
await q("update public.brands set website='https://ejemplo.pe' where id=$1",[marca]);
ok(true, "lo que no es identidad (la web) sigue siendo editable en revision");

console.log("\n7. Verificar es un acto humano con constancia");
await como(dueno);
await falla(() => q("select public.verify_brand($1)",[marca]),
  "la propia marca no puede verificarse a si misma");
await como(otro);
await falla(() => q("select public.verify_brand($1)",[marca]),
  "un usuario cualquiera no puede verificar");
await comoRol(otro);
await falla(() => q("select public.verify_brand($1)",[marca]),
  "tampoco con el rol authenticated: verify_brand exige fila en platform_admins");
await servicio();
await falla(() => q("select public.verify_brand($1)",[marca]),
  "ni service_role sin persona detras: una constancia sin responsable no es constancia");

await como(admin);
const constancia = (await q("select public.verify_brand($1,$2) r",[marca,"Ficha RUC y poder revisados."]))[0].r;
ok(!!constancia.preimage, "un administrador la verifica y queda la constancia");
ok((await q("select status from public.brands where id=$1",[marca]))[0].status === "verificada",
  "la marca queda verificada");
ok(await puede(marca) === true,
  "ahora si puede solicitar: verificada y con poder declarado vigente");

console.log("\n8. Paridad de la preimagen de la constancia");
const docs = await q("select kind, encode(sha,'hex') sha from public.brand_docs where brand=$1",[marca]);
const js = constanciaPreimage({
  brand: marca, decision: "verificada", reviewer: admin,
  decided_at_ms: constancia.decided_at_ms, docs,
});
ok(constancia.preimage === js, "la preimagen de Postgres y la de marca.js coinciden");
if (constancia.preimage !== js)
  console.log("    SQL: " + constancia.preimage + "\n    JS : " + js);
ok(constancia.preimage.split("|").length === 5, "la preimagen tiene los 5 campos esperados");
ok(constancia.digest === createHash("sha256").update(constancia.preimage).digest("hex"),
  "la huella guardada es el sha256 de esa preimagen");
const guardada = (await q("select preimage, encode(digest,'hex') d, note from public.brand_verifications where brand=$1",[marca]))[0];
ok(guardada.preimage === constancia.preimage && guardada.d === constancia.digest,
  "la fila de brand_verifications guarda la misma preimagen y la misma huella");
ok(guardada.note === "Ficha RUC y poder revisados.", "la nota de quien reviso queda escrita");

console.log("\n9. Un poder vencido deja de habilitar");
await servicio();
await q("update public.brand_reps set powers_until=$1 where id=$2",[ayer,rep]);
ok(await puede(marca) === false,
  "con el poder vencido, brand_can_request vuelve a false sin tocar el estado");
ok(puedeSolicitar({ status: "verificada" }, [{ powers_accredited: true, powers_until: ayer }]) === false,
  "puedeSolicitar() de marca.js dice lo mismo sobre los mismos datos");
await q("update public.brand_reps set powers_until=$1 where id=$2",[enUnAno,rep]);
await q("update public.brand_reps set powers_accredited=false where id=$1",[rep]);
ok(await puede(marca) === false, "sin ningun representante con poder, tampoco");
ok(puedeSolicitar({ status: "verificada" }, [{ powers_accredited: false }]) === false,
  "y marca.js coincide");
await q("update public.brand_reps set powers_accredited=true where id=$1",[rep]);

console.log("\n10. Suspender");
await como(admin);
await q("select public.suspend_brand($1,$2)",[marca,"Denuncia de uso fuera de licencia."]);
ok(await puede(marca) === false, "una marca suspendida no puede solicitar");
ok((await q("select count(*) n from public.brand_verifications where brand=$1",[marca]))[0].n === 2,
  "la suspension deja su propia constancia, no pisa la anterior");

console.log("\n11. RLS: la marca de otro no se ve");
await comoRol(dueno);
ok((await q("select id from public.brands where id=$1",[marca])).length === 1,
  "el dueno ve su marca con el rol authenticated");
await comoRol(otro);
ok((await q("select id from public.brands where id=$1",[marca])).length === 0,
  "otro usuario no ve ni una fila de esa marca");
ok((await q("select id from public.brand_reps where brand=$1",[marca])).length === 0,
  "tampoco ve a su representante: los datos de contacto no son de nadie mas");
ok((await q("select id from public.brand_docs where brand=$1",[marca])).length === 0,
  "ni sus documentos");
await comoRol(admin);
ok((await q("select id from public.brand_docs where brand=$1",[marca])).length === 2,
  "quien revisa si ve los documentos");

console.log("\n12. Lo publico de una marca son cuatro campos");
await servicio();
const publico = (await q("select public.brand_public($1) r",[marca]))[0].r;
ok(Object.keys(publico).sort().join(",") === "can_request,country,id,legal_name,sector,status",
  "brand_public devuelve razon social, pais, sector y estado (mas id y si puede solicitar)");
ok(publico.status === "suspendida",
  "una marca suspendida si es publica: si no, el estado no informaria de nada");
const nueva = (await q(
 `insert into public.brands(owner,legal_name,country,tax_id,tax_id_kind)
  values($1,'Sin presentar SAC','PE','15000000008','ruc') returning id`,[dueno]))[0].id;
ok((await q("select public.brand_public($1) r",[nueva]))[0].r === null,
  "una marca en borrador no es publica");

console.log("\n13. Nada de lo anterior se movio");
ok((await q("select count(*) n from public.consent_leaves"))[0].n === 0,
  "no se anclo ninguna hoja: una marca no entra en la cadena de consentimiento");
ok((await q("select count(*) n from public.requests"))[0].n === 0,
  "requests sigue intacta: el enganche con las solicitudes es del encargo 04");
ok(avance({ legal_name: "x", country: "PE", tax_id_kind: "ruc", tax_id: "20123456786",
  sector: "Moda y textiles", size: "micro" },
  [{ full_name: "Ana Quispe", position: "Gerente general", email: "ana@demo.pe", powers_accredited: true }],
  [{ kind: "ficha_ruc" }, { kind: "poder_representacion" }]).completo === true,
  "avance() de marca.js da por completo el mismo expediente que submit_brand acepto");

console.log(fallos ? `\n${fallos} FALLOS` : "\nTODO OK");
process.exit(fallos ? 1 : 0);
