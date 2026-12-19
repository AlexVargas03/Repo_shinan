-- Las firmas del expediente. Aplicar despues de cotizacion.sql.
--
-- Cierra un hueco que detecto el modulo 02: la ficha publica tiene que decir
-- quien firmo y cuando, y design_record_public no lo devolvia. El hecho
-- existia -- publish_ficha exige que quien publique sea delegado del colectivo
-- -- pero no se guardaba ni se exponia, asi que la vista pintaba "Falta esta
-- firma" para todas.
--
-- El hueco era EN PARTE DELIBERADO. ficha.sql dice, con todas sus letras:
--
--   "Lo que no sale de aqui es quien lo edito ni cuando, que no aportan a la
--    prueba y si identifican a personas."
--
-- Esa preocupacion es buena y no se tira. Lo que se corrige es la conclusion,
-- no el motivo: en una plataforma cuyo argumento entero es el consentimiento
-- colectivo, no poder enseñar quien consintio deja cojo justo lo que se
-- vende. La salida no es elegir entre las dos cosas, es publicar MENOS DE LO
-- QUE SE GUARDA.
--
-- Lo que se guarda: el uuid de quien documento y de quien publico.
-- Lo que se publica: el alias que esa persona eligio en su comunidad, el rol y
-- la fecha. Ni uuid, ni correo, ni nombre legal.
--
-- El alias es el campo de memberships que la propia persona escribio y con el
-- que su comunidad ya la nombra. Publicar eso no es publicar una identidad; es
-- publicar como quiso que la llamaran.

-- 1. Quien documento y quien publico --------------------------------------
-- Sin DEFAULT. Aqui no es imprescindible porque ninguna de estas columnas
-- entra en ficha_preimage -- esa funcion enumera sus campos uno a uno, se
-- comprobo -- pero el habito se mantiene: una columna con DEFAULT reescribe
-- las filas que ya existen, y en este repo eso ha invalidado pruebas antes.
alter table public.design_record
 add column documented_by uuid references auth.users on delete set null,
 add column documented_at timestamptz,
 add column published_by uuid references auth.users on delete set null,
 add column published_at timestamptz;

-- La autoria edita design_record directamente por RLS, no a traves de una
-- funcion, asi que el sello va en un trigger. Se queda con la PRIMERA
-- documentacion y no con la ultima: la pregunta que contesta la ficha es
-- "quien levanto este expediente", no "quien le corrigio una tilde".
create or replace function public.stamp_documented() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.documented_by is null then
  new.documented_by := auth.uid();
  new.documented_at := now();
 end if;
 return new;
end $$;
-- 'a_documentada' por el orden alfabetico, no por estetica: los triggers de
-- una tabla corren alfabeticamente y este tiene que sellar antes de que
-- cualquier otro lea la fila. Es la misma razon por la que check_tier se
-- llama 'coherencia_nivel' en niveles.sql.
create trigger a_documentada before insert or update on public.design_record
 for each row execute function public.stamp_documented();

-- La publicacion se sella desde la hoja, no reescribiendo publish_ficha. Dos
-- razones:
--  - El cuerpo de approve_quote ya se duplico una vez entre anchor.sql y
--    acreditacion.sql y comision.sql dejo escrito adonde lleva eso. Un
--    'create or replace' de publish_ficha aqui pondria su cuerpo en dos
--    archivos, y la proxima vez que alguien cambie la preimagen cambiara uno.
--  - La hoja ES el acto de publicacion. record_leaf lleva
--    'on conflict(leaf) do nothing', asi que republicar no vuelve a sellar y
--    manda la primera publicacion, que es lo correcto.
create or replace function public.stamp_published() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update public.design_record
  set published_by=auth.uid(), published_at=now()
  where design_id=new.subject and published_by is null;
 return null;
end $$;
create trigger ficha_publicada after insert on public.consent_leaves
 for each row when (new.kind='ficha') execute function public.stamp_published();

-- 2. Como se nombra a quien firma -------------------------------------------
-- El alias de la comunidad, nunca el uuid. Si no hay fila de membresia
-- -- un delegado puede no ser socio registrado -- devuelve null y la vista
-- dice que falta la firma, que es la verdad, en vez de inventar un nombre.
-- Los parametros van con guion bajo delante A PROPOSITO. 'person' a secas
-- choca con memberships.person: Postgres resuelve el nombre a la COLUMNA, asi
-- que 'where m.person=person' es m.person=m.person, siempre cierto, y el
-- limit 1 devolvia un socio cualquiera de la comunidad. Falla en silencio y
-- con datos plausibles, que es la peor forma de fallar: la prueba lo cazo
-- porque compara el alias esperado y no solo que venga algo.
create or replace function public.signer_alias(_person uuid, _team text)
returns text language sql stable security definer set search_path='' as $$
 select m.alias from public.memberships m
 where m.person=_person and m.community=_team and m.state='approved'
 limit 1;
$$;

-- 3. Las dos firmas, con la forma que consume obra.js -------------------------
-- [{rol, nombre, cargo, fecha}] con rol en ('autoria','representante'), que es
-- exactamente lo que espera firmas() en obra.js. La forma se fija aqui y la
-- prueba la compara contra el modulo, para que no se separen.
create or replace function public.ficha_signatures(d uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(f order by f->>'rol'),'[]'::jsonb)
 from public.designs g
 join public.design_record r on r.design_id=g.id,
 lateral (values
  ('autoria', public.signer_alias(r.documented_by,g.collective),
   'Documentó el expediente', r.documented_at),
  ('representante', public.signer_alias(r.published_by,g.collective),
   'Publicó en nombre del colectivo', r.published_at)
 ) as v(rol,nombre,cargo,en),
 lateral (select jsonb_build_object('rol',v.rol,'nombre',v.nombre,
  'cargo',v.cargo,'fecha',v.en) as f) as j
 where g.id=d and v.nombre is not null and v.en is not null;
$$;

-- 4. La lectura publica devuelve las firmas -----------------------------------
-- Mismo cuerpo que en ficha.sql con dos cambios, y el segundo es el que
-- importa:
--
--  - 'firmas' se agrega.
--  - Al 'record' se le restan las cuatro columnas nuevas. SIN ESTO la funcion
--    publicaria los uuid de auth.users, porque 'record' es to_jsonb(r) y
--    to_jsonb serializa la fila ENTERA: cada columna que se agregue a
--    design_record sale sola por ahi. Era justo lo que ficha.sql queria
--    evitar, y se habria colado sin que nada fallara.
create or replace function public.design_record_public(d uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'design',d,
  'level',public.ficha_level(d),
  'record',(select to_jsonb(r)-'updated_at'
    -'documented_by'-'documented_at'-'published_by'-'published_at'
   from public.design_record r where r.design_id=d),
  'photos',(select jsonb_agg(jsonb_build_object('slot',p.slot,'image',p.image,
    'sha',encode(p.sha,'hex')) order by p.slot)
   from public.design_photos p where p.design_id=d),
  'firmas',public.ficha_signatures(d),
  -- Las firmas se registran, pero NO van en la preimagen anclada. Quien lee
  -- la pagina tiene derecho a saber que el sello verde no las cubre: prueba
  -- que el expediente existia y no fue alterado, no quien lo firmo. Anclarlas
  -- exigiria un noveno tipo de hoja y es una decision abierta, no un olvido.
  'firmas_ancladas',false,
  'anchor',(select public.leaf_anchor('ficha',d,public.ficha_preimage(r))
   from public.design_record r where r.design_id=d))
 from public.designs g where g.id=d and g.status='approved';
$$;

-- 5. Permisos ------------------------------------------------------------------
-- signer_alias y ficha_signatures no se exponen sueltas: por signer_alias se
-- podria preguntar el alias de cualquier uuid en cualquier comunidad, que es
-- justo el cruce que este archivo evita. Se llega a las firmas por
-- design_record_public, que ya filtra por obra publicada.
revoke all on function public.signer_alias(uuid,text),
 public.ficha_signatures(uuid), public.stamp_published(),
 public.stamp_documented() from public,anon,authenticated;
grant execute on function public.design_record_public(uuid) to anon,authenticated;
