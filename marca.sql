-- Registro y verificacion de marcas. Aplicar despues de ficha.sql.
--
-- SHINAN le pide a un colectivo un expediente de seis secciones, acta de
-- asamblea certificada, vigencia de poderes inscrita en SUNARP y carta de su
-- federacion. A quien licencia no le pedia nada: bastaba una cuenta de correo
-- para solicitar el uso del kene de una comunidad sin decir siquiera quien se
-- es. Esa asimetria estaba en la direccion equivocada y este archivo la
-- nivela.
--
-- Lo que NO hace, y conviene decirlo antes de leer el codigo: no consulta a
-- SUNAT. Comprobar el digito verificador de un RUC dice que el numero esta
-- bien formado, no que la empresa exista ni que siga activa. El paso de
-- 'en_revision' a 'verificada' lo da una persona, y queda constancia de
-- quien, cuando y sobre que documentos.
--
-- Es seguro de aplicar sobre una base en uso: todo lo que hay aqui es nuevo.
-- No toca ninguna tabla existente, ninguna preimagen ya anclada y ningun tipo
-- de hoja de consent_leaves. Una marca no se ancla en la cadena: el anclaje
-- es para el consentimiento de las comunidades, y publicar ahi la revision
-- administrativa de una empresa mezclaria dos cosas distintas.


-- 1. Quien administra la plataforma ----------------------------------------
-- Hace falta un sujeto para la verificacion. Podria resolverse dando el
-- permiso solo a service_role, como hace accredit() en acreditacion.sql, pero
-- entonces la constancia diria "lo verifico la plataforma" y no habria nadie
-- detras. Una constancia sin persona responsable no sirve para lo que una
-- constancia existe. Asi que el administrador es una fila con un uuid, y
-- verify_brand exige que quien llama sea una de esas filas aunque entre con
-- service_role.
create table public.platform_admins(
 person uuid primary key references auth.users on delete cascade,
 added_at timestamptz not null default now()
);

-- SECURITY DEFINER porque se usa dentro de politicas RLS de otras tablas y
-- tiene que poder leer platform_admins aunque quien consulta no pueda.
create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce((select true from public.platform_admins
  where person=auth.uid()), false);
$$;


-- 2. Validacion del RUC ----------------------------------------------------
-- Modulo 11 de SUNAT: pesos 5 4 3 2 7 6 5 4 3 2 sobre los diez primeros
-- digitos. 11 - (suma mod 11) puede dar 10 u 11, que no son digitos; SUNAT
-- los mapea a 0 y a 1. Omitir ese mapeo rechaza dos de cada once RUC validos.
--
-- Postgres no admite subconsultas dentro de un CHECK, asi que la validacion
-- vive en una funcion inmutable declarada antes de la tabla, igual que
-- public.authors_ok en ficha.sql.
--
-- Total a proposito: devuelve false para NULL en vez de NULL. Un CHECK deja
-- pasar el NULL, pero esta funcion tambien se llama desde verify_brand, y
-- alli `if not ruc_ok(...)` con NULL no seria verdadero y la guarda se
-- saltaria en silencio. Es el mismo tropiezo que dejo ficha_level devolviendo
-- 3 para un expediente vacio.
--
-- La suma va desplegada en diez terminos y la validacion de forma va en un
-- CASE, no en un `and`. Las dos cosas son por lo mismo: `substr(v,11,1)::int`
-- revienta con '2012345678A', y el operando derecho de un `and` no tiene
-- garantizado no evaluarse (con una subconsulta el planificador puede
-- promoverla a InitPlan y calcularla antes). Un CASE sin subconsulta si
-- garantiza que la rama no tomada no se evalua.
--
-- El mapeo de SUNAT (10 va a 0 y 11 va a 1) sale de `% 10`, no de un case:
-- para m en 0..10, (11-m) % 10 da 1,0,9,8,7,6,5,4,3,2,1, que es exactamente
-- la tabla. marca.js lo escribe con el condicional explicito; marca.pgtest.mjs
-- compara las dos formas sobre valores que tocan las dos ramas.
create or replace function public.ruc_ok(v text) returns boolean
language sql immutable set search_path='' as $$
 select case when coalesce(v ~ '^(10|15|17|20)[0-9]{9}$', false) then
   substr(v,11,1)::int = (11 - (
    substr(v,1,1)::int*5 + substr(v,2,1)::int*4 + substr(v,3,1)::int*3 +
    substr(v,4,1)::int*2 + substr(v,5,1)::int*7 + substr(v,6,1)::int*6 +
    substr(v,7,1)::int*5 + substr(v,8,1)::int*4 + substr(v,9,1)::int*3 +
    substr(v,10,1)::int*2) % 11) % 10
  else false end;
$$;

-- Forma plausible para los identificadores de fuera de Peru. No hay digito
-- verificador que comprobar: inventar una regla para el NIF o el EIN y
-- aplicarla mal rechazaria empresas reales, que es peor que admitir un numero
-- mal escrito y dejar que lo vea la revision. Espeja idFiscalValido() de
-- marca.js.
create or replace function public.tax_id_ok(kind text, v text) returns boolean
language sql immutable set search_path='' as $$
 select case kind
  when 'ruc' then public.ruc_ok(v)
  when 'nif' then coalesce(v ~ '^[A-Z0-9]{8,10}$', false)
  when 'ein' then coalesce(v ~ '^[0-9]{9}$', false)
  when 'otro' then coalesce(v ~ '^[A-Z0-9]{4,20}$', false)
  else false end;
$$;


-- 3. La marca --------------------------------------------------------------
create table public.brands(
 id uuid primary key default gen_random_uuid(),
 owner uuid not null references auth.users on delete cascade,

 legal_name text not null check(length(btrim(legal_name)) between 2 and 160),
 trade_name text check(length(btrim(trade_name)) between 2 and 120),
 country text not null check(country ~ '^[A-Z]{2}$'),
 -- Normalizado en mayusculas y sin separadores: la unicidad es
 -- (pais, identificador), y '20-123456786' no puede colarse como distinto de
 -- '20123456786'.
 tax_id text not null check(tax_id = upper(tax_id) and tax_id ~ '^[A-Z0-9]{4,20}$'),
 tax_id_kind text not null check(tax_id_kind in ('ruc','nif','ein','otro')),
 address text check(length(btrim(address)) between 4 and 200),
 website text check(website ~ '^https?://[^[:space:]]{4,200}$'),
 -- Sin lista cerrada: sectors.js hoy solo tiene "Moda y textiles" y va a
 -- crecer. Un CHECK con la lista obligaria a una migracion cada vez que se
 -- anada un rubro, y el rubro no entra en ninguna prueba criptografica.
 sector text check(length(btrim(sector)) between 2 and 60),
 size text check(size in ('micro','pequena','mediana','grande')),

 status text not null default 'borrador'
  check(status in ('borrador','en_revision','verificada','rechazada','suspendida')),
 submitted_at timestamptz,
 verified_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),

 -- Una marca, un identificador fiscal por pais.
 unique(country, tax_id),
 constraint identificador_bien_formado check(public.tax_id_ok(tax_id_kind, tax_id)),
 -- Espeja acreditacion_respaldada de acreditacion.sql: una marca verificada
 -- sin constancia seria una casilla marcada.
 constraint verificacion_respaldada check(status<>'verificada' or verified_at is not null)
);
create index marcas_por_dueno on public.brands(owner);


-- 4. Quien firma -----------------------------------------------------------
-- Lo minimo para que una firma signifique algo: nombre, cargo y un medio de
-- contacto. No se pide numero de documento de identidad, ni fecha de
-- nacimiento, ni direccion particular. Para firmar una licencia no hacen
-- falta, y un registro de empresas no es sitio para datos personales que no
-- cumplen una funcion: lo que no se guarda no se puede filtrar.
--
-- powers_accredited lo declara la marca y lo respalda el poder que sube al
-- expediente. La declaracion por si sola no habilita nada: brand_can_request
-- exige ademas que la marca este 'verificada', y a 'verificada' solo se llega
-- por verify_brand, que comprueba que el poder este en el expediente.
create table public.brand_reps(
 id uuid primary key default gen_random_uuid(),
 brand uuid not null references public.brands on delete cascade,
 full_name text not null check(length(btrim(full_name)) between 3 and 120),
 position text not null check(length(btrim(position)) between 2 and 80),
 email text not null check(email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$'),
 phone text check(length(btrim(phone)) between 6 and 30),
 powers_accredited boolean not null default false,
 -- Vigencia del poder. Un colectivo acreditado ya tiene communities.powers_until
 -- y framework_guard() rechaza los poderes vencidos; la simetria es
 -- deliberada, porque un poder vencido del lado de la marca invalida la firma
 -- igual que del otro lado.
 powers_until date,
 created_at timestamptz not null default now()
);
create index representantes_por_marca on public.brand_reps(brand);


-- 5. Los documentos --------------------------------------------------------
-- El archivo vive en Storage; aqui solo queda su ruta y su huella. La huella
-- es lo que permite demostrar despues que el documento que hay es el mismo
-- que se reviso: sin ella, sustituir un PDF por otro no dejaria rastro.
create table public.brand_docs(
 id uuid primary key default gen_random_uuid(),
 brand uuid not null references public.brands on delete cascade,
 kind text not null
  check(kind in ('ficha_ruc','poder_representacion','estatutos','otro')),
 label text check(length(btrim(label)) between 2 and 80),
 storage_path text not null check(length(btrim(storage_path)) between 3 and 300),
 sha bytea not null check(length(sha)=32),
 uploaded_by uuid not null references auth.users,
 uploaded_at timestamptz not null default now(),
 -- El mismo archivo dos veces bajo el mismo tipo es un doble clic, no dos
 -- documentos.
 unique(brand, kind, sha)
);
create index documentos_por_marca on public.brand_docs(brand);


-- 6. La constancia ---------------------------------------------------------
-- Cada decision de revision deja fila, y la fila lleva la huella de los
-- documentos que habia cuando se decidio. Si manana se sustituye uno, la fila
-- seguiria diciendo lo mismo, pero su preimagen ya no cuadraria con el
-- expediente: ahi se nota.
create table public.brand_verifications(
 id uuid primary key default gen_random_uuid(),
 brand uuid not null references public.brands on delete cascade,
 decision text not null check(decision in ('verificada','rechazada','suspendida')),
 reviewer uuid not null references auth.users,
 note text check(length(btrim(note)) between 4 and 500),
 preimage text not null,
 digest bytea not null check(length(digest)=32),
 decided_at timestamptz not null default now()
);
create index constancias_por_marca on public.brand_verifications(brand, decided_at desc);

-- Preimagen de la constancia. Debe reproducir byte a byte constanciaPreimage()
-- de marca.js; marca.pgtest.mjs compara las dos implementaciones.
--
-- Cada campo pasa por coalesce porque concat_ws omite los nulos: sin eso, una
-- constancia sin nota produciria una cadena mas corta y no se podria
-- distinguir de otra con un campo menos.
--
-- `collate "C"` en el orden no es decoracion: JavaScript ordena por unidad de
-- codigo, es decir por byte, y una colacion como en_US.UTF-8 ignora la
-- puntuacion en el primer nivel de comparacion. Con guiones bajos dentro de
-- los nombres de tipo ('ficha_ruc', 'poder_representacion') los dos ordenes
-- podrian discrepar y la paridad se rompia solo en algunos expedientes.
create or replace function public.constancia_preimage(
 b uuid, decision text, reviewer uuid, ts timestamptz)
returns text language sql stable set search_path='' as $$
 select concat_ws('|',
  coalesce(b::text,''),
  coalesce(decision,''),
  coalesce(reviewer::text,''),
  coalesce(floor(extract(epoch from ts)*1000)::bigint::text,''),
  coalesce((select string_agg(x,';' order by x collate "C") from (
    select concat(d.kind,':',encode(d.sha,'hex')) x
    from public.brand_docs d where d.brand=b) t),''));
$$;


-- 7. El flujo de estados ---------------------------------------------------
-- El estado no es un campo mas. Si la duena de la cuenta pudiera escribir
-- 'verificada' con un update, todo lo anterior seria decorativo. La politica
-- RLS ya le impide dejar la fila fuera de 'borrador' y 'rechazada', pero eso
-- solo protege del camino normal; este disparador cierra tambien cualquier
-- ruta con permisos amplios que no pase por las funciones del modulo.
--
-- La marca de transaccion es local (set_config con is_local), asi que vive lo
-- que dura la llamada a la funcion y no puede quedarse encendida.
create or replace function public.brands_flow_guard() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.status is distinct from old.status
  and coalesce(current_setting('shinan.brand_flow', true),'') <> '1' then
  raise exception 'brand_status_locked';
 end if;
 -- Una vez presentada, la identidad queda congelada: la revision tiene que
 -- poder decir sobre que razon social y que RUC se pronuncio. Lo demas
 -- (direccion, web, sector) sigue siendo editable, que no cambia el objeto
 -- de la revision.
 if old.status not in ('borrador','rechazada') and (
   new.legal_name is distinct from old.legal_name
   or new.country is distinct from old.country
   or new.tax_id is distinct from old.tax_id
   or new.tax_id_kind is distinct from old.tax_id_kind) then
  raise exception 'brand_identity_locked';
 end if;
 new.updated_at := now();
 return new;
end $$;
create trigger brands_flow before update on public.brands
 for each row execute function public.brands_flow_guard();


-- 8. La guarda que consume el encargo 04 -----------------------------------
-- CONTRATO, estable: public.brand_can_request(uuid) returns boolean.
--   true   solo si la marca esta 'verificada' y tiene al menos un
--          representante con poder declarado y no vencido.
--   false  en cualquier otro caso, incluido un uuid que no existe.
--   Nunca lanza excepcion y nunca devuelve NULL: quien la llama puede usarla
--   dentro de un CHECK, de un trigger o de un if sin envolverla.
--
-- El coalesce exterior es el punto fino. Sin el, una marca inexistente daria
-- NULL, `if not brand_can_request(x)` no seria verdadero y la solicitud
-- pasaria. Es exactamente el fallo que dejo ficha_level devolviendo 3 para un
-- expediente vacio.
create or replace function public.brand_can_request(b uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce((
  select m.status='verificada' and exists(
   select from public.brand_reps r
   where r.brand=m.id and r.powers_accredited
    and (r.powers_until is null or r.powers_until>=current_date))
  from public.brands m where m.id=b), false);
$$;


-- 9. Operaciones -----------------------------------------------------------

-- Presentar el expediente a revision. Espeja avance().completo de marca.js:
-- los mismos requisitos, para que la pantalla no habilite un boton que la
-- base va a rechazar.
create or replace function public.submit_brand(b uuid) returns void
language plpgsql security definer set search_path='' as $$
declare m public.brands;
begin
 select * into m from public.brands where id=b;
 if m.id is null then raise exception 'unavailable'; end if;
 if m.owner<>auth.uid() then raise exception 'unauthorized'; end if;
 if m.status not in ('borrador','rechazada') then raise exception 'already_submitted'; end if;
 if m.sector is null or m.size is null then raise exception 'incomplete_identity'; end if;
 if not exists(select from public.brand_reps r where r.brand=b
   and r.powers_accredited
   and (r.powers_until is null or r.powers_until>=current_date))
  then raise exception 'representative_required'; end if;
 if exists(select unnest(ARRAY['ficha_ruc','poder_representacion']) k
   except select d.kind from public.brand_docs d where d.brand=b)
  then raise exception 'documents_required'; end if;
 perform set_config('shinan.brand_flow','1',true);
 update public.brands set status='en_revision', submitted_at=now() where id=b;
 perform set_config('shinan.brand_flow','0',true);
end $$;

-- Dejar constancia y mover el estado. Las tres decisiones de revision pasan
-- por aqui para que ninguna pueda ocurrir sin fila que la respalde.
create or replace function public.decide_brand(
 b uuid, verdict text, why text, nuevo_estado text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); ts timestamptz:=now(); pre text; dig bytea;
begin
 if not public.is_platform_admin() then raise exception 'unauthorized'; end if;
 if not exists(select from public.brands where id=b) then raise exception 'unavailable'; end if;
 pre := public.constancia_preimage(b, verdict, u, ts);
 dig := extensions.digest(pre,'sha256');
 insert into public.brand_verifications(brand,decision,reviewer,note,preimage,digest,decided_at)
 values(b, verdict, u, nullif(btrim(coalesce(why,'')),''), pre, dig, ts);
 perform set_config('shinan.brand_flow','1',true);
 update public.brands set status=nuevo_estado,
  verified_at=case when verdict='verificada' then ts else verified_at end
 where id=b;
 perform set_config('shinan.brand_flow','0',true);
 return jsonb_build_object('brand',b,'decision',verdict,'reviewer',u,
  'decided_at_ms',floor(extract(epoch from ts)*1000)::bigint,
  'preimage',pre,'digest',encode(dig,'hex'));
end $$;

-- Verificar una marca. Es un acto humano y el codigo no finge otra cosa: lo
-- unico que comprueba por su cuenta es que el expediente tenga con que
-- sostener la decision. Que la empresa exista, que el poder sea autentico y
-- que siga vigente lo juzga quien revisa.
create or replace function public.verify_brand(b uuid, why text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.brands;
begin
 if not public.is_platform_admin() then raise exception 'unauthorized'; end if;
 select * into m from public.brands where id=b;
 if m.id is null then raise exception 'unavailable'; end if;
 if m.status<>'en_revision' then raise exception 'not_under_review'; end if;
 if not public.tax_id_ok(m.tax_id_kind, m.tax_id) then raise exception 'invalid_tax_id'; end if;
 if not exists(select from public.brand_reps r where r.brand=b
   and r.powers_accredited
   and (r.powers_until is null or r.powers_until>=current_date))
  then raise exception 'representative_required'; end if;
 -- Sin ficha RUC y sin poder no hay nada que revisar. Verificar igual seria
 -- producir una constancia de haber mirado un expediente vacio.
 if exists(select unnest(ARRAY['ficha_ruc','poder_representacion']) k
   except select d.kind from public.brand_docs d where d.brand=b)
  then raise exception 'documents_required'; end if;
 return public.decide_brand(b,'verificada',why,'verificada');
end $$;

create or replace function public.reject_brand(b uuid, why text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare st text;
begin
 if not public.is_platform_admin() then raise exception 'unauthorized'; end if;
 if btrim(coalesce(why,''))='' then raise exception 'reason_required'; end if;
 select status into st from public.brands where id=b;
 if st is null then raise exception 'unavailable'; end if;
 if st<>'en_revision' then raise exception 'not_under_review'; end if;
 return public.decide_brand(b,'rechazada',why,'rechazada');
end $$;

-- Suspender deja la marca sin poder solicitar, pero conserva su historia:
-- brand_can_request pasa a false sola, porque mira el estado.
create or replace function public.suspend_brand(b uuid, why text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare st text;
begin
 if not public.is_platform_admin() then raise exception 'unauthorized'; end if;
 if btrim(coalesce(why,''))='' then raise exception 'reason_required'; end if;
 select status into st from public.brands where id=b;
 if st is null then raise exception 'unavailable'; end if;
 if st<>'verificada' then raise exception 'not_verified'; end if;
 return public.decide_brand(b,'suspendida',why,'suspendida');
end $$;


-- 10. Lectura publica ------------------------------------------------------
-- Lo publico de una marca son cuatro campos: razon social, pais, sector y
-- estado. Ni el correo del representante, ni su telefono, ni la direccion, ni
-- los documentos. Una comunidad que recibe una solicitud tiene derecho a
-- saber a quien le estaria licenciando; no tiene por que recibir de paso la
-- agenda de contactos de la empresa.
--
-- Tambien sale la suspendida, y a proposito: si solo se publicara la
-- verificada, el estado seria siempre el mismo y no informaria de nada. Que
-- una marca aparezca como suspendida es justo lo que un comprador y una
-- comunidad necesitan poder ver.
create or replace function public.brand_public(b uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'id', m.id,
  'legal_name', m.legal_name,
  'country', m.country,
  'sector', m.sector,
  'status', m.status,
  'can_request', public.brand_can_request(m.id))
 from public.brands m
 where m.id=b and m.status in ('verificada','suspendida');
$$;


-- 11. Permisos -------------------------------------------------------------
alter table public.platform_admins enable row level security;
alter table public.brands enable row level security;
alter table public.brand_reps enable row level security;
alter table public.brand_docs enable row level security;
alter table public.brand_verifications enable row level security;

revoke all on public.platform_admins, public.brands, public.brand_reps,
 public.brand_docs, public.brand_verifications from anon, authenticated;
grant select,insert,update,delete on public.platform_admins to service_role;

grant select,insert,update,delete on public.brands to authenticated;
grant select,insert,update,delete on public.brand_reps to authenticated;
grant select,insert,delete on public.brand_docs to authenticated;
grant select on public.brand_verifications to authenticated;

-- La marca es de quien la administra. Crear solo en borrador, y editar
-- mientras no este suspendida: el disparador de arriba es el que distingue
-- que campos siguen abiertos una vez presentada.
create policy marca_propia_lee on public.brands for select to authenticated
 using(owner=auth.uid() or public.is_platform_admin());
create policy marca_propia_crea on public.brands for insert to authenticated
 with check(owner=auth.uid() and status='borrador');
create policy marca_propia_edita on public.brands for update to authenticated
 using(owner=auth.uid() and status<>'suspendida')
 with check(owner=auth.uid() and status<>'suspendida');
-- Borrar solo el borrador. Un expediente ya presentado no desaparece: la
-- revision que lo miro tiene que seguir apuntando a algo.
create policy marca_propia_borra on public.brands for delete to authenticated
 using(owner=auth.uid() and status='borrador');

-- Los datos de contacto del representante no son publicos. Solo los ve quien
-- administra la marca y quien revisa.
create policy representante_propio on public.brand_reps for all to authenticated
 using(exists(select from public.brands m where m.id=brand and m.owner=auth.uid())
  or public.is_platform_admin())
 with check(exists(select from public.brands m
  where m.id=brand and m.owner=auth.uid() and m.status in ('borrador','rechazada')));

-- Los documentos los ve quien los subio y quien revisa. Ni siquiera otro
-- administrador de la misma marca: el que sube responde por lo que subio.
create policy documento_propio_lee on public.brand_docs for select to authenticated
 using(uploaded_by=auth.uid() or public.is_platform_admin());
create policy documento_propio_sube on public.brand_docs for insert to authenticated
 with check(uploaded_by=auth.uid()
  and exists(select from public.brands m where m.id=brand and m.owner=auth.uid()
   and m.status in ('borrador','rechazada')));
create policy documento_propio_quita on public.brand_docs for delete to authenticated
 using(uploaded_by=auth.uid()
  and exists(select from public.brands m where m.id=brand and m.owner=auth.uid()
   and m.status in ('borrador','rechazada')));

-- La marca lee las constancias sobre si misma: si la rechazaron, tiene que
-- poder leer por que. Escribirlas solo pasa por decide_brand.
create policy constancia_visible on public.brand_verifications for select to authenticated
 using(exists(select from public.brands m where m.id=brand and m.owner=auth.uid())
  or public.is_platform_admin());

-- Las funciones internas no se exponen: constancia_preimage y decide_brand se
-- llaman desde verify_brand, reject_brand y suspend_brand, que son las que
-- traen las guardas.
revoke all on function public.constancia_preimage(uuid,text,uuid,timestamptz),
 public.decide_brand(uuid,text,text,text) from public,anon,authenticated;

grant execute on function public.ruc_ok(text), public.tax_id_ok(text,text),
 public.brand_can_request(uuid), public.brand_public(uuid),
 public.is_platform_admin() to anon,authenticated;
grant execute on function public.submit_brand(uuid) to authenticated;
grant execute on function public.verify_brand(uuid,text),
 public.reject_brand(uuid,text), public.suspend_brand(uuid,text)
 to authenticated,service_role;
