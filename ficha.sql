-- Expediente de registro de un diseno. Aplicar despues de comision.sql.
--
-- Hasta aqui se anclaba el acta y el reglamento, pero no la ficha del diseno:
-- el eslabon mas debil de la cadena era justamente lo que se registra. Este
-- archivo documenta la obra en serio y, cuando el expediente esta completo,
-- lo ancla como una hoja mas.
--
-- Tres niveles y no todo obligatorio: una ficha vacia no prueba nada, y un
-- formulario largo abandonado a la mitad documenta menos que uno corto
-- completado. Solo el nivel 3 se ancla; anclar una ficha a medias seria
-- publicar como inalterable algo que todavia va a cambiar.
--
-- Nada de lo que hay aqui toca una preimagen ya anclada. La tabla es nueva,
-- la hoja es de un tipo nuevo y las columnas de designs no se tocan salvo la
-- restriccion de tecnica, que no entra en ninguna preimagen.


-- 1. Taxonomia de tecnicas -------------------------------------------------
-- El catalogo estaba modelado sobre el kene shipibo: bordado, tejido y
-- pintura. Una cushma ashaninka en telar de cintura o una chaquira de
-- semillas no entraban, y el piloto es justamente con comunidades
-- ashaninkas. technique no aparece en ninguna preimagen, asi que ampliar la
-- lista no afecta a ninguna prueba ya emitida.
alter table public.designs drop constraint designs_technique_check;
alter table public.designs add constraint designs_technique_check
 check(technique in ('Bordado','Tejido','Pintura','Telar de cintura',
  'Chaquira','Cestería','Talla','Cerámica'));


-- Postgres no admite subconsultas dentro de un CHECK, asi que la validacion
-- de la lista de autores vive en una funcion inmutable. Rechaza un autor sin
-- nombre o sin rol, y los separadores de la preimagen dentro del nombre.
create or replace function public.authors_ok(a jsonb) returns boolean
language sql immutable set search_path='' as $$
 select a is null or (
  jsonb_typeof(a)='array' and jsonb_array_length(a) between 1 and 12
  and not exists(select from jsonb_array_elements(a) e
   where coalesce(e->>'name','')='' or coalesce(e->>'role','')=''
    or e->>'name' ~ '[|;:]' or e->>'role' !~ '^[a-z_]{1,20}$'));
$$;


-- 2. El expediente ---------------------------------------------------------
-- Tabla aparte y no columnas en designs: designs tiene permisos concedidos
-- columna por columna y una politica de insercion publica. Anadir campos ahi
-- obligaria a rehacer esos grants, con riesgo de abrir de mas.
--
-- El caracter | separa los campos de la preimagen. Si se colara dentro de un
-- campo, dos fichas distintas podrian producir la misma cadena y la prueba
-- dejaria de ser univoca. No aparece en prosa en castellano, asi que
-- rechazarlo no le cuesta nada a quien escribe.
create table public.design_record(
 design_id uuid primary key references public.designs on delete cascade,

 -- A. Identificacion
 native_name text check(length(native_name)<=80 and native_name !~ '\|'),
 language text check(length(language)<=40 and language !~ '\|'),
 people text check(length(people)<=60 and people !~ '\|'),
 community text check(length(community)<=80 and community !~ '\|'),
 district text check(length(district)<=80 and district !~ '\|'),
 bdpi_code text check(bdpi_code ~ '^[A-Za-z0-9-]{1,20}$'),

 -- B. Autoria y transmision
 origin text check(origin in ('tradicional','variante','nueva')),
 learned_from text check(length(learned_from)<=120 and learned_from !~ '\|'),
 -- [{"name":...,"role":...}]. Nombre y rol van siempre los dos, para que
 -- 'Rosa:' y 'Rosa' no puedan producir la misma cadena.
 authors jsonb check(public.authors_ok(authors)),

 -- C. El motivo
 motif text check(length(motif)<=80 and motif !~ '\|'),
 meaning text check(length(meaning)<=800 and meaning !~ '\|'),
 elements text[] check(elements is null or (
  array_length(elements,1)<=10 and elements <@ ARRAY[
   'meandro','rombo','zigzag','espiral','cruz','banda','greca','punto',
   'simetria_bilateral','simetria_cuadrante'])),

 -- D. Tecnica y materiales
 support text[] check(support is null or (
  array_length(support,1)<=8 and support <@ ARRAY[
   'algodon_nativo','tocuyo','llanchama','lana','chambira','chaquira',
   'madera','ceramica'])),
 dyes text[] check(dyes is null or (
  array_length(dyes,1)<=8 and dyes <@ ARRAY[
   'huito','achiote','mishquipanga','caoba','barro','corteza','industrial',
   'sin_tinte'])),
 hours integer check(hours between 0 and 10000),
 tools text check(length(tools)<=200 and tools !~ '\|'),

 -- E. Restricciones propias de esta obra, ademas de las del reglamento
 design_forbidden text[] check(design_forbidden is null or
  array_length(design_forbidden,1)<=10),
 ceremonial_note text check(length(ceremonial_note)<=400 and ceremonial_note !~ '\|'),

 updated_at timestamptz default now()
);

-- Las fotos en tabla aparte: una fila con cinco JPEG en base64 pesaria varios
-- megabytes y se leeria entera en cada consulta del expediente.
create table public.design_photos(
 design_id uuid references public.designs on delete cascade,
 slot text check(slot in ('completa','detalle','reverso','proceso','autora')),
 image text not null check(image like 'data:image/jpeg;base64,%'
  and length(image) between 100 and 1200000),
 sha bytea not null check(length(sha)=32),
 created_at timestamptz default now(),
 primary key(design_id,slot)
);

create index fotos_por_diseno on public.design_photos(design_id);


-- 3. Preimagen -------------------------------------------------------------
-- Debe reproducir byte a byte fichaPreimage() de expediente.js;
-- ficha.pgtest.mjs compara las dos implementaciones sobre datos reales.
-- Cada campo se pasa por coalesce porque concat_ws omite los nulos: sin eso
-- una ficha con el distrito vacio produciria una cadena mas corta y no se
-- podria distinguir de otra con un campo menos.
--
-- Las fotos entran por su huella y no por sus bytes: la preimagen tiene que
-- poder recalcularse en el navegador sin descargar las imagenes. Van
-- ordenadas por slot, que es ascii en minuscula, de modo que el orden de
-- Postgres y el de JavaScript coinciden.
create or replace function public.ficha_preimage(r public.design_record)
returns text language sql stable set search_path='' as $$
 select concat_ws('|',
  r.design_id::text,
  coalesce(r.native_name,''), coalesce(r.language,''), coalesce(r.people,''),
  coalesce(r.community,''), coalesce(r.district,''), coalesce(r.bdpi_code,''),
  coalesce(r.origin,''), coalesce(r.learned_from,''),
  coalesce((select string_agg(concat(e->>'name',':',e->>'role'),';' order by n)
   from jsonb_array_elements(coalesce(r.authors,'[]'::jsonb))
    with ordinality t(e,n)),''),
  coalesce(r.motif,''), coalesce(r.meaning,''),
  coalesce(array_to_string(r.elements,','),''),
  coalesce(array_to_string(r.support,','),''),
  coalesce(array_to_string(r.dyes,','),''),
  coalesce(r.hours::text,''), coalesce(r.tools,''),
  coalesce(array_to_string(r.design_forbidden,','),''),
  coalesce(r.ceremonial_note,''),
  coalesce((select string_agg(concat(p.slot,':',encode(p.sha,'hex')),';'
   order by p.slot) from public.design_photos p
   where p.design_id=r.design_id),''));
$$;


-- 4. Nivel del expediente --------------------------------------------------
-- Espeja nivelDe() de expediente.js. El nivel es el mayor cuyos requisitos, y
-- los de todos los anteriores, estan cubiertos: si falta algo del nivel 1 el
-- nivel es 0 aunque el 2 este lleno, porque un expediente no puede estar
-- documentado sin estar identificado.
create or replace function public.ficha_level(d uuid) returns integer
language sql stable set search_path='' as $$
 with g as (select * from public.designs where id=d),
      r as (select * from public.design_record where design_id=d),
      f as (select count(*) n from public.design_photos where design_id=d)
 select case
  when not (select count(*)>0 from g) then 0
  when not (
   (select btrim(title)<>'' and btrim(region)<>'' and btrim(collective)<>'' from g)
   and (select sensitivity is not null from g)
   and (select n>=1 from f)) then 0
  -- coalesce a false y no solo `not (...)`: si todavia no hay fila en
  -- design_record la subconsulta devuelve NULL, `not NULL` no es verdadero y
  -- el case se caeria hasta el else, dando 3 a un expediente vacio.
  when not coalesce(
   (select coalesce(btrim(native_name),'')<>'' and coalesce(btrim(people),'')<>''
     and coalesce(btrim(community),'')<>'' and origin is not null
     and coalesce(jsonb_array_length(authors),0)>0
     and coalesce(btrim(motif),'')<>'' and coalesce(btrim(meaning),'')<>''
    from r), false) then 1
  when not (coalesce(
   (select coalesce(array_length(elements,1),0)>0
     and coalesce(array_length(support,1),0)>0
     and coalesce(array_length(dyes,1),0)>0 from r), false)
   and (select n>=3 from f)) then 2
  else 3 end;
$$;


-- 5. La hoja ficha ---------------------------------------------------------
alter table public.consent_leaves drop constraint consent_leaves_kind_check;
alter table public.consent_leaves add constraint consent_leaves_kind_check
 check(kind in ('approval','author_reply','license','license_public',
  'revocation','acta','reglamento','ficha'));

-- Publicar el expediente. Tres guardas, y las tres importan:
--  - nivel 3: no se ancla una ficha a medias.
--  - diseno aprobado: lo pendiente o rechazado no esta en el catalogo y
--    anclarlo publicaria como consentido algo que nadie reviso.
--  - quien llama es delegado del colectivo: la autora documenta, pero quien
--    publica en nombre del colectivo es su representante, igual que en
--    set_framework.
create or replace function public.publish_ficha(design uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r public.design_record; pre text; team text; st text;
begin
 select collective,status into team,st from public.designs where id=design;
 if team is null then raise exception 'diseno inexistente'; end if;
 if st<>'approved' then raise exception 'el diseno no esta publicado'; end if;
 if not exists(select from public.delegates
  where member=auth.uid() and collective=team) then
  raise exception 'unauthorized';
 end if;
 if public.ficha_level(design)<3 then
  raise exception 'el expediente no esta completo';
 end if;
 select * into r from public.design_record where design_id=design;
 pre := public.ficha_preimage(r);
 perform public.record_leaf('ficha',design,pre);
 return jsonb_build_object('design',design,'preimage',pre,
  'leaf',encode(public.leaf_hash('ficha',design,pre),'hex'));
end $$;


-- 6. Lectura publica -------------------------------------------------------
-- El expediente de una obra publicada es publico: es lo que sostiene la
-- licencia. Lo que no sale de aqui es quien lo edito ni cuando, que no
-- aportan a la prueba y si identifican a personas.
create or replace function public.design_record_public(d uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'design',d,
  'level',public.ficha_level(d),
  'record',(select to_jsonb(r)-'updated_at' from public.design_record r
   where r.design_id=d),
  'photos',(select jsonb_agg(jsonb_build_object('slot',p.slot,'image',p.image,
    'sha',encode(p.sha,'hex')) order by p.slot)
   from public.design_photos p where p.design_id=d),
  'anchor',(select public.leaf_anchor('ficha',d,public.ficha_preimage(r))
   from public.design_record r where r.design_id=d))
 from public.designs g where g.id=d and g.status='approved';
$$;


-- 7. Permisos --------------------------------------------------------------
alter table public.design_record enable row level security;
alter table public.design_photos enable row level security;
revoke all on public.design_record from anon,authenticated;
revoke all on public.design_photos from anon,authenticated;

-- La autora edita el expediente de la obra de su colectivo. La lectura
-- publica pasa por design_record_public, que ya filtra por obra publicada.
grant select,insert,update on public.design_record to authenticated;
grant select,insert,update,delete on public.design_photos to authenticated;

create policy expediente_propio on public.design_record for all to authenticated
 using(exists(select from public.designs g join public.delegates t
  on t.collective=g.collective
  where g.id=design_id and t.member=auth.uid()))
 with check(exists(select from public.designs g join public.delegates t
  on t.collective=g.collective
  where g.id=design_id and t.member=auth.uid()));

create policy fotos_propias on public.design_photos for all to authenticated
 using(exists(select from public.designs g join public.delegates t
  on t.collective=g.collective
  where g.id=design_id and t.member=auth.uid()))
 with check(exists(select from public.designs g join public.delegates t
  on t.collective=g.collective
  where g.id=design_id and t.member=auth.uid()));

revoke all on function public.ficha_preimage(public.design_record) from public,anon,authenticated;
grant execute on function public.ficha_level(uuid) to anon,authenticated;
grant execute on function public.publish_ficha(uuid) to authenticated;
grant execute on function public.design_record_public(uuid) to anon,authenticated;
