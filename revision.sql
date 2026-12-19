-- revision.sql · Revision de propuestas por el consejo: una tercera salida, 'en observacion'.
-- Aplicar despues de firmas.sql.
--
-- Hasta aqui el consejo solo tenia dos botones sobre una propuesta pendiente:
-- decide(id,'design',true|false). Y decisions tiene PRIMARY KEY sobre target,
-- asi que cada propuesta admite UNA sola fila de decision en toda su vida.
-- Eso sirve para aprobar y rechazar, pero no deja lugar a lo que mas pasa en
-- una revision real: "falta algo, corrijanlo y vuelvan". Si eso se escribiera
-- en decisions, la propuesta quedaria cerrada para siempre.
--
-- Lo que se agrega:
--   * cuatro columnas en designs (review_state, review_note, reviewed_at,
--     reviewed_by) que viven al lado de status sin tocarlo;
--   * review_design(id, veredicto, nota): 'observed' solo escribe esas
--     columnas y deja status en 'pending'; 'approved' y 'rejected' pasan por
--     decide() -- misma guarda, misma fila en decisions -- y ademas guardan la
--     nota y la firma del revisor;
--   * family_work() devuelve en 'pieces' la observacion, para que la autora
--     la lea desde su panel. my_work() no se toca: su 'designs' es
--     jsonb_agg(d) y ya trae las columnas nuevas.
--
-- Codigos de error: unauthorized, invalid, note_required, note_too_long,
-- unavailable (el mismo que decide()).

-- 1. Columnas de revision ------------------------------------------------------
-- review_state es independiente de status a proposito: status sigue siendo el
-- estado que manda (catalogo, licencias, ficha). review_state cuenta la ultima
-- palabra del consejo; una propuesta observada sigue 'pending'.
alter table public.designs
  add column review_state text check (review_state in ('observed','approved','rejected')),
  add column review_note text check (length(review_note) <= 600),
  add column reviewed_at timestamptz,
  add column reviewed_by uuid references auth.users on delete set null;

-- 2. review_design -------------------------------------------------------------
-- La guarda es la misma que la de decide(): delegado del colectivo, no autor,
-- propuesta pendiente. Se comprueba antes para dar 'unavailable' tambien en el
-- camino 'observed', que no pasa por decide().
create function public.review_design(target_id uuid, verdict text, note text default '')
returns void language plpgsql security definer set search_path='' as $$
declare u uuid := auth.uid(); n text := nullif(trim(coalesce(note,'')),'');
begin
  if u is null then raise exception 'unauthorized'; end if;
  if verdict is null or verdict not in ('approved','rejected','observed') then raise exception 'invalid'; end if;
  if verdict = 'observed' and n is null then raise exception 'note_required'; end if;
  if length(coalesce(n,'')) > 600 then raise exception 'note_too_long'; end if;
  if not exists (select from public.designs d
                 join public.delegates g on g.collective = d.collective
                 join public.ownership o on o.design = d.id
                 where d.id = target_id and d.status = 'pending' and g.member = u and o.creator <> u)
  then raise exception 'unavailable'; end if;
  if verdict = 'observed' then
    update public.designs set review_state = 'observed', review_note = n, reviewed_at = now(), reviewed_by = u where id = target_id;
  else
    perform public.decide(target_id, 'design', verdict = 'approved');  -- misma invariante, misma fila en decisions
    update public.designs set review_state = verdict, review_note = n, reviewed_at = now(), reviewed_by = u where id = target_id;
  end if;
end $$;
revoke all on function public.review_design(uuid,text,text) from public, anon;
grant execute on function public.review_design(uuid,text,text) to authenticated;

-- 3. family_work: la autora lee la observacion ---------------------------------
-- Copia de community.sql; solo cambia el objeto de 'pieces'. create or replace
-- conserva los permisos que ya tenia la funcion.
create or replace function public.family_work() returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object(
 'teams',(select jsonb_agg(jsonb_build_object('name',c.name,'direct',c.direct,'state',m.state,'active',exists(select from public.delegates where collective=c.name)) order by c.name)
 from public.communities c left join public.memberships m on m.community=c.name and m.person=auth.uid()
 where c.founder=auth.uid() or exists(select from public.delegates where collective=c.name)),
 'people',(select jsonb_agg(m) from public.memberships m join public.delegates g on g.collective=m.community and g.member=auth.uid()),
 'pieces',(select jsonb_agg(jsonb_build_object('id',d.id,'title',d.title,'collective',d.collective,'status',d.status,'review_state',d.review_state,'review_note',d.review_note,'reviewed_at',d.reviewed_at,'created_at',d.created_at)) from public.designs d join public.ownership o on o.design=d.id where o.creator=auth.uid()),
 'offers',(select jsonb_agg((to_jsonb(r)-'buyer'-'contact')||jsonb_build_object('title',d.title,'collective',d.collective))
 from public.requests r join public.designs d on d.id=r.design_id join public.ownership o on o.design=d.id
 where o.creator=auth.uid() and r.buyer<>auth.uid() and r.agreed_fee is not null),
 'orders',(select jsonb_agg(jsonb_build_object('id',id,'status',status,'fee',agreed_fee)) from public.requests where buyer=auth.uid() and sample is null)
);
$$;

-- 4. my_work: el consejo ve quien firma cada propuesta -------------------------
-- Copia de schema.sql; 'designs' pasa de jsonb_agg(d) a la misma fila mas el
-- alias con el que la autora entro a la comunidad. Sin esto, la tarjeta del
-- consejo solo podia decir "integrante de la comunidad".
create or replace function public.my_work() returns jsonb language sql security definer set search_path='' as $$
select jsonb_build_object(
'mine',(select jsonb_object_agg(d.id,d.status) from public.designs d join public.ownership o on o.design=d.id where o.creator=auth.uid()),
'groups',(select jsonb_agg(collective) from public.delegates where member=auth.uid()),
'designs',(select jsonb_agg(to_jsonb(d)||jsonb_build_object('autora',(select m.alias from public.memberships m where m.person=o.creator and m.community=d.collective))) from public.designs d join public.delegates g using(collective) join public.ownership o on o.design=d.id where g.member=auth.uid() and o.creator<>auth.uid() and d.status='pending'),
'requests',(select jsonb_agg((to_jsonb(r)-'contact'-'buyer')||jsonb_build_object('title',d.title,'collective',d.collective)) from public.requests r join public.designs d on d.id=r.design_id join public.delegates g using(collective) where g.member=auth.uid() and r.buyer<>auth.uid() and r.status='pending' and d.status='approved'));
$$;

-- 5. La nota del consejo no es publica -----------------------------------------
-- designs tiene grant select de tabla para anon y authenticated (el catalogo
-- lee /rest/v1/designs). Con eso, review_note y reviewed_by de una obra
-- aprobada los leia cualquiera. Se cambia el permiso de tabla por uno de
-- columnas, con todas las columnas menos esas dos: PostgREST expande
-- select=* solo a las columnas permitidas. Las funciones security definer
-- (my_work, family_work, review_design) siguen leyendolas, y por ahi las ven
-- el consejo y la autora. La lista se arma al vuelo para no depender de que
-- columnas agregaron las migraciones anteriores.
do $$
declare cols text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
    from information_schema.columns
   where table_schema = 'public' and table_name = 'designs'
     and column_name not in ('review_note', 'reviewed_by');
  execute 'revoke select on public.designs from anon, authenticated';
  execute format('grant select (%s) on public.designs to anon, authenticated', cols);
end $$;
