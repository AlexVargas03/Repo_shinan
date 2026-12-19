// Revision de propuestas contra Postgres real (PGlite).
// Lo decisivo: que el consejo tenga una tercera salida -- 'en observacion' --
// que NO gaste la unica fila posible en decisions (target es primary key), y
// que aprobar o rechazar despues siga pasando por decide(), como siempre.
//   npm run test:revision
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
const PARTES = ["schema.sql","community.sql","anchor.sql","acreditacion.sql","registro.sql",
  "comision.sql","ficha.sql","marca.sql","niveles.sql","cotizacion.sql","firmas.sql","revision.sql"];
for (const f of PARTES) await db.exec(readFileSync("./" + f, "utf8"));
console.log("migracion aplicada: " + PARTES.length + " archivos, hasta revision.sql");

const q = async (s, p) => (await db.query(s, p)).rows;
const como = (u) => db.exec(`set request.jwt.claim.sub = '${u}'`);
let fallos = 0;
const ok = (c, m) => { console.log((c ? "  ok   " : "  FALLA") + "  " + m); if (!c) fallos++; };
// falla(fn, m, code): la llamada tiene que fallar; si se pasa code, ademas el
// error tiene que llevar ese codigo (unavailable, note_required, ...).
const falla = async (fn, m, code) => {
  try { await fn(); ok(false, m); }
  catch (e) {
    const msg = String(e?.message ?? e);
    ok(!code || msg.includes(code), m + (code ? ` [${code}]` : ""));
    if (code && !msg.includes(code)) console.log("    error real: " + msg);
  }
};
const nuevo = async (c) => (await q("insert into auth.users(email) values($1) returning id",[c]))[0].id;

const autora = await nuevo("autora@demo.pe"), rep = await nuevo("rep@demo.pe");
const segunda = await nuevo("segunda@demo.pe"), ajena = await nuevo("ajena@demo.pe");
const team = "Comunidad Demo";
await q("insert into public.communities(name,founder,practice) values($1,$2,false)",[team,rep]);
await q("insert into public.delegates(member,collective) values($1,$2)",[rep,team]);
await q("insert into public.memberships(community,person,alias,state) values($1,$2,'Rosa K.','approved')",[team,autora]);
await q("insert into public.memberships(community,person,alias,state) values($1,$2,'Luz V.','approved')",[team,segunda]);

// publish_member exige membresia aprobada de auth.uid(); direct=false deja la
// propuesta en 'pending'; record_creator llena ownership desde auth.uid().
const FOTO = "data:image/jpeg;base64," + "A".repeat(120);
const propuesta = async (titulo) => (await q(
 `insert into public.designs(id,title,collective,region,technique,price,story,photo,consent,voice_permission)
  values(gen_random_uuid(),$1,$2,'Ucayali','Tejido',100,'relato',$3,true,false) returning id`,[titulo,team,FOTO]))[0].id;
await como(autora);
const obra = await propuesta("Kene de agua alta");
const obra2 = await propuesta("Camino de la boa");
const obra3 = await propuesta("Flor de la chacra");
await como(segunda);
const pieza2 = await propuesta("Cushma de fiesta");

const diseno = async (id) =>
  (await q("select status,review_state,review_note,reviewed_at,reviewed_by from public.designs where id=$1",[id]))[0];
const decisiones = async (id) => q("select reviewer,verdict from public.decisions where target=$1",[id]);
const NOTA = "Falta la foto del reverso";

console.log("\n0. Punto de partida");
ok((await q("select count(*)::int c from public.designs where status='pending' and review_state is null and id in ($1,$2,$3,$4)",
  [obra,obra2,obra3,pieza2]))[0].c === 4, "las cuatro propuestas entran pendientes y sin revision");
ok((await q("select count(*)::int c from public.ownership where design in ($1,$2,$3) and creator=$4",[obra,obra2,obra3,autora]))[0].c === 3,
  "ownership quedo en la autora (record_creator)");

console.log("\n1. Observar: una tercera salida que no cierra nada");
await como(rep);
await q("select public.review_design($1,'observed',$2)",[obra,NOTA]);
let d = await diseno(obra);
ok(d.status === "pending", "la propuesta sigue 'pending'");
ok(d.review_state === "observed", "review_state queda en 'observed'");
ok(d.review_note === NOTA, "la nota del consejo se guarda");
ok(d.reviewed_by === rep, "reviewed_by es el delegado que observo");
ok(d.reviewed_at !== null, "y queda la fecha");
ok((await decisiones(obra)).length === 0, "no se gasta la unica fila posible en decisions");

console.log("\n2. El delegado la sigue viendo en su cola, con la observacion");
const cola = (await q("select public.my_work() j"))[0].j.designs || [];
const enCola = cola.find((x) => x.id === obra);
ok(!!enCola, "my_work()->'designs' sigue listando la propuesta observada");
ok(enCola?.status === "pending", "como pendiente");
ok(enCola?.review_state === "observed", "y el elemento trae review_state");
ok(enCola?.review_note === NOTA, "y la nota");

console.log("\n3. La autora lee la observacion en sus piezas");
await como(autora);
const piezas = (await q("select public.family_work() j"))[0].j.pieces || [];
const mia = piezas.find((x) => x.id === obra);
ok(!!mia, "family_work()->'pieces' lista la pieza");
ok(mia?.review_state === "observed", "con review_state");
ok(mia?.review_note === NOTA, "con review_note");
ok(mia?.reviewed_at != null, "y reviewed_at");
ok(mia?.status === "pending" && mia?.title === "Kene de agua alta" && mia?.collective === team,
  "sin perder id, title, collective ni status");
ok(!piezas.some((x) => x.id === pieza2), "y no ve la pieza de la otra artesana");
await como(segunda);
const piezas2 = (await q("select public.family_work() j"))[0].j.pieces || [];
ok(piezas2.length === 1 && piezas2[0].id === pieza2 && piezas2[0].review_state === null,
  "la otra artesana ve solo la suya, sin revision todavia");

console.log("\n4. Observar sin decir que: no");
await como(rep);
await falla(() => q("select public.review_design($1,'observed','')",[obra2]), "nota vacia", "note_required");
await falla(() => q("select public.review_design($1,'observed','   ')",[obra2]), "nota de puros espacios", "note_required");
await falla(() => q("select public.review_design($1,'observed',null)",[obra2]), "nota nula", "note_required");
await falla(() => q("select public.review_design($1,'observed')",[obra2]), "sin nota (valor por defecto)", "note_required");
ok((await diseno(obra2)).review_state === null, "y la propuesta queda sin tocar");

console.log("\n5. Quien puede revisar");
await como(autora);
await falla(() => q("select public.review_design($1,'observed','me la reviso yo')",[obra]), "la autora no revisa su propia pieza", "unavailable");
await falla(() => q("select public.review_design($1,'approved','me la apruebo yo')",[obra]), "ni se la aprueba", "unavailable");
await como(segunda);
await falla(() => q("select public.review_design($1,'approved','vecina')",[obra]), "una socia sin delegacion tampoco", "unavailable");
await como(ajena);
await falla(() => q("select public.review_design($1,'approved','x')",[obra]), "alguien ajeno a la comunidad tampoco", "unavailable");
await como("");
await falla(() => q("select public.review_design($1,'approved','x')",[obra]), "sin sesion", "unauthorized");
await falla(() => q("select public.review_design($1,'observed','x')",[obra]), "sin sesion tampoco se observa", "unauthorized");
d = await diseno(obra);
ok(d.status === "pending" && d.review_state === "observed" && d.reviewed_by === rep && (await decisiones(obra)).length === 0,
  "nada de eso movio la propuesta ni su observacion");

console.log("\n6. Aprobar despues de observar: pasa por decide() como siempre");
await como(rep);
await q("select public.review_design($1,'approved','Reverso recibido. Aprobada.')",[obra]);
d = await diseno(obra);
ok(d.status === "approved", "status pasa a 'approved'");
ok(d.review_state === "approved", "review_state tambien");
ok(d.review_note === "Reverso recibido. Aprobada.", "la nota final reemplaza a la observacion");
ok(d.reviewed_by === rep && d.reviewed_at !== null, "firmada y fechada por el delegado");
const dec = await decisiones(obra);
ok(dec.length === 1 && dec[0].verdict === "approved" && dec[0].reviewer === rep,
  "queda exactamente una fila en decisions, 'approved', del delegado");
await falla(() => q("select public.review_design($1,'rejected','ya no')",[obra]), "revisarla otra vez", "unavailable");
await falla(() => q("select public.review_design($1,'observed','tampoco')",[obra]), "ni volver a observarla", "unavailable");
await falla(() => q("select public.decide($1,'design',false)",[obra]), "ni decide() la toca ya", "unavailable");
ok((await decisiones(obra)).length === 1, "y decisions sigue con una sola fila");
const cola2 = (await q("select public.my_work() j"))[0].j.designs || [];
ok(!cola2.some((x) => x.id === obra), "sale de la cola del delegado");
ok(cola2.some((x) => x.id === obra2) && cola2.some((x) => x.id === obra3) && cola2.some((x) => x.id === pieza2),
  "las otras tres siguen en la cola");

console.log("\n7. Rechazar con motivo; aprobar sin nota");
await q("select public.review_design($1,'rejected','No corresponde al repertorio de la comunidad')",[obra2]);
d = await diseno(obra2);
ok(d.status === "rejected" && d.review_state === "rejected", "status y review_state en 'rejected'");
ok(d.review_note === "No corresponde al repertorio de la comunidad", "con el motivo guardado");
const dec2 = await decisiones(obra2);
ok(dec2.length === 1 && dec2[0].verdict === "rejected" && dec2[0].reviewer === rep, "decisions dice 'rejected'");
await q("select public.review_design($1,'approved')",[pieza2]);
d = await diseno(pieza2);
ok(d.status === "approved" && d.review_state === "approved" && d.review_note === null,
  "la nota solo es obligatoria para observar: 'approved' sin nota deja review_note null");
ok(d.reviewed_by === rep && (await decisiones(pieza2))[0]?.verdict === "approved", "y aun asi queda firmada y en decisions");

console.log("\n8. Veredictos y notas fuera de rango");
await falla(() => q("select public.review_design($1,'maybe','x')",[obra3]), "veredicto desconocido", "invalid");
await falla(() => q("select public.review_design($1,null,'x')",[obra3]), "veredicto nulo", "invalid");
await falla(() => q("select public.review_design($1,'pending','x')",[obra3]), "'pending' no es un veredicto", "invalid");
const larga = "x".repeat(601), justa = "y".repeat(600);
await falla(() => q("select public.review_design($1,'observed',$2)",[obra3,larga]), "nota de 601 caracteres", "note_too_long");
await falla(() => q("select public.review_design($1,'approved',$2)",[obra3,larga]), "601 caracteres tampoco al aprobar", "note_too_long");
d = await diseno(obra3);
ok(d.status === "pending" && d.review_state === null && (await decisiones(obra3)).length === 0,
  "ninguno de esos intentos dejo rastro");
await q("select public.review_design($1,'observed',$2)",[obra3,justa]);
d = await diseno(obra3);
ok(d.review_state === "observed" && d.review_note?.length === 600, "600 justos entran");
await falla(() => q("update public.designs set review_state='pendiente' where id=$1",[obra3]),
  "la columna rechaza un estado fuera de la lista");
await falla(() => q("update public.designs set review_note=$2 where id=$1",[obra3,larga]),
  "y una nota de mas de 600 por fuera de la funcion");

console.log("\n9. decide() sigue funcionando, tambien sobre una propuesta observada");
await como(rep);
await q("select public.decide($1,'design',true)",[obra3]);
d = await diseno(obra3);
ok(d.status === "approved", "el camino viejo aprueba igual");
const dec3 = await decisiones(obra3);
ok(dec3.length === 1 && dec3[0].verdict === "approved", "y deja su fila en decisions");
ok(d.review_state === "observed" && d.review_note === justa,
  "decide() no toca las columnas de revision: para el estado final manda status");
ok(((await q("select public.my_work() j"))[0].j.designs || []).length === 0, "la cola del delegado queda vacia");

console.log("\n10. Permisos");
const priv = async (rol, fn) => (await q(`select has_function_privilege($1,$2,'execute') ok`,[rol,fn]))[0].ok;
ok(await priv("authenticated","public.review_design(uuid,text,text)") === true, "authenticated puede llamar review_design");
ok(await priv("anon","public.review_design(uuid,text,text)") === false, "anon no");
ok(await priv("authenticated","public.family_work()") === true, "family_work sigue abierta a authenticated tras el create or replace");
ok(await priv("anon","public.family_work()") === false, "y cerrada a anon");
ok(await priv("authenticated","public.decide(uuid,text,boolean)") === true, "decide() sigue como estaba");
const col = async (rol, c) => (await q("select has_column_privilege($1,'public.designs',$2,'select') ok",[rol,c]))[0].ok;
ok(await col("anon","title") === true && await col("authenticated","photo") === true, "el catalogo sigue leyendo designs");
ok(await col("anon","review_state") === true, "review_state si se puede leer (no dice nada que status no diga)");
ok(await col("anon","review_note") === false && await col("authenticated","review_note") === false, "la nota del consejo no sale por /rest/v1/designs");
ok(await col("anon","reviewed_by") === false && await col("authenticated","reviewed_by") === false, "ni quien reviso");
await como(autora);
ok(((await q("select public.family_work() j"))[0].j.pieces || []).some((p) => p.review_note === justa),
  "la autora la sigue viendo por family_work (security definer)");

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLAS`);
process.exit(fallos === 0 ? 0 : 1);
