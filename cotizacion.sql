-- Cotizacion y negociacion. Aplicar despues de ficha.sql.
--
-- Lo que habia era una sola ronda: approve_quote exige 'agreed_fee is null',
-- asi que el representante tenia un unico disparo. Si el importe no servia a
-- la empresa, no habia como responder: la solicitud se quedaba en 'pending'
-- indefinidamente y el comprador no veia ningun estado. Esto agrega el ida y
-- vuelta, con plazos, y sin tocar el consentimiento que ya esta anclado.
--
-- Tres decisiones que conviene entender antes de cambiar nada:
--
-- 1. No se crea una entidad nueva. 'requests' ya es la solicitud; aqui se le
--    agrega el historial de la negociacion. Duplicarla en una tabla 'quotes'
--    paralela habria dejado dos sitios donde vive el mismo importe.
--
-- 2. La negociacion NO se ancla. Anclar el ida y vuelta publicaria para
--    siempre hasta donde estuvo dispuesto a ceder el colectivo, y eso lo deja
--    en peor posicion en la siguiente negociacion. Lo que se ancla es el
--    consentimiento final, con las hojas 'approval' y 'author_reply' que ya
--    existen. No se agrega un noveno tipo de hoja.
--
-- 3. Los plazos se cuentan en semanas. Una asamblea se reune cuando se reune.
--    Un plazo de 48 horas solo consigue que todo caduque sin respuesta y que
--    la culpa parezca de la comunidad.

-- 1. El estado de la negociacion -------------------------------------------
-- Columna aparte de 'status', que no se toca: de 'status' cuelgan los
-- triggers two_keys, framework_guard y check_sector, y la hoja 'license'
-- depende de que su semantica no cambie. Dos maquinas de estados distintas
-- conviviendo es mas claro que una sola con diez valores.
--
-- Aqui el DEFAULT si es seguro: ninguna preimagen anclada lee esta columna.
-- Las preimagenes nombran sus campos uno a uno (design_id, fee, units,
-- months, accepted_at, expires_at); ninguna serializa la fila entera. Por eso
-- agregar columnas a 'requests' no invalida nada ya anclado. Verificado
-- contra public_payload, la hoja 'license' y la hoja 'approval'.
alter table public.requests
 add column negotiation text not null default 'abierta'
  check(negotiation in ('abierta','en_consulta','contrapropuesta',
   'aceptada','rechazada','caducada')),
 add column supports text[],
 add column derivative boolean;

-- 'territory' ya existia como texto libre de 2 a 100 caracteres. No se crea
-- una columna nueva al lado: las rondas usan el vocabulario controlado
-- ('local','nacional','andino','global'), que cabe en ese check, y las filas
-- anteriores conservan su texto libre. Una columna 'territorio' junto a
-- 'territory' seria la clase de duplicado que nadie recuerda cual manda.
--
-- El vocabulario es el de niveles.sql, no el que tenia este archivo
-- ('peru','andina','america','mundo'). Se cedio a proposito: el de niveles
-- esta estrictamente anidado, que es lo que la comparacion de alcances
-- necesita, e incluye 'local', un caso real para estas comunidades que el
-- otro se dejaba fuera.

-- 2. El historial de rondas -------------------------------------------------
create table public.quote_rounds (
 id bigserial primary key,
 request_id uuid not null references public.requests on delete cascade,
 number integer not null check(number between 1 and 50),
 side text not null check(side in ('comprador','colectivo')),
 fee integer not null check(fee between 1 and 10000000),
 units integer not null check(units between 1 and 10000000),
 months integer not null check(months between 1 and 120),
 -- Mismo vocabulario que territory_rank en niveles.sql, y en el mismo orden.
 -- Esta anidado a proposito: local esta contenido en nacional, nacional en
 -- andino y andino en global. Eso permite preguntar "cabe este alcance en
 -- aquel nivel" con una comparacion de enteros en vez de una tabla de casos.
 -- cotizacion.pgtest.mjs comprueba que los cuatro tienen rango, para que las
 -- dos migraciones no se separen sin que nadie se entere.
 territory text not null check(territory in ('local','nacional','andino','global')),
 -- coalesce obligatorio: array_length de un arreglo vacio devuelve NULL, no 0,
 -- y un CHECK que da NULL se da por cumplido. Sin esto, ARRAY[]::text[] pasaba
 -- y se guardaba una ronda sin ningun soporte. Mismo error que ya nos costo
 -- 'not (subquery)' en ficha_level: en Postgres, lo vacio no es cero.
 supports text[] not null check(coalesce(array_length(supports,1),0) between 1 and 6
  and supports <@ ARRAY['prenda','textil_hogar','empaque','editorial','digital','publicidad']),
 derivative boolean not null,
 -- La barra separa campos en las preimagenes. Aunque esta nota no se ancla
 -- hoy, el modulo 04 puede querer incluir las condiciones acordadas en la
 -- hoja de la licencia, y entonces una barra aqui desplazaria los campos.
 note text check(note is null or (length(note)<=600 and note !~ '\|')),
 respond_by timestamptz not null,
 outcome text not null default 'abierta'
  check(outcome in ('abierta','aceptada','contrapropuesta','rechazada','caducada')),
 created_by uuid not null references auth.users,
 created_at timestamptz not null default now(),
 unique(request_id, number)
);

create index rondas_por_solicitud on public.quote_rounds(request_id, number desc);
-- Las abiertas se barren en cada corrida de caducidad: igual que el indice
-- parcial de consent_leaves, filtra la tabla entera a lo que importa.
create index rondas_abiertas on public.quote_rounds(respond_by)
 where outcome='abierta';

create table public.quote_messages (
 id bigserial primary key,
 request_id uuid not null references public.requests on delete cascade,
 side text not null check(side in ('comprador','colectivo')),
 body text not null check(length(trim(body)) between 1 and 1200),
 author uuid not null references auth.users,
 created_at timestamptz not null default now()
);
create index mensajes_por_solicitud on public.quote_messages(request_id, created_at);

alter table public.quote_rounds enable row level security;
alter table public.quote_messages enable row level security;
-- Mismo criterio que consent_leaves: no se exponen en bloque. Se llega a
-- ellas por quote_thread, que ya filtra segun quien pregunta. Una politica de
-- select sobre la tabla obligaria a repetir ahi la logica de los dos lados.
revoke all on public.quote_rounds, public.quote_messages from anon, authenticated;
grant select,insert,update,delete on public.quote_rounds, public.quote_messages to service_role;
grant usage,select on sequence public.quote_rounds_id_seq, public.quote_messages_id_seq to service_role;

-- 3. Plazos por defecto ------------------------------------------------------
-- En un solo sitio, como platform_fee_default. El colectivo tiene cuatro
-- semanas porque puede necesitar convocar asamblea; el comprador dos porque
-- responde una persona.
create or replace function public.quote_terms_default() returns jsonb
language sql immutable set search_path='' as $$
 select jsonb_build_object('colectivo',28,'comprador',14);
$$;

-- 4. De que lado esta quien pregunta -----------------------------------------
-- Devuelve null si no es parte: ni comprador ni delegado del colectivo del
-- diseno. two_keys ya garantiza que nadie es las dos cosas a la vez.
create or replace function public.quote_side(target_id uuid) returns text
language sql stable security definer set search_path='' as $$
 select case
  when r.buyer = auth.uid() then 'comprador'
  when exists(select from public.delegates g join public.designs d on d.collective=g.collective
   where d.id=r.design_id and g.member=auth.uid()) then 'colectivo'
  end
 from public.requests r where r.id=target_id;
$$;

-- 5. Congelar lo que ya se anclo ---------------------------------------------
-- public_payload lee units y months de la fila viva. Si una negociacion los
-- cambiara despues de aceptada, la prueba de una licencia ya publicada
-- dejaria de verificar y el sello verde mentiria. Esto no es una regla de
-- negocio: es la unica forma de que anclar sirva de algo.
create or replace function public.license_terms_frozen() returns trigger
language plpgsql set search_path='' as $$
begin
 if old.accepted_at is not null and (
   new.design_id is distinct from old.design_id
   or new.units is distinct from old.units
   or new.months is distinct from old.months)
  then raise exception 'license_terms_frozen'; end if;
 return new;
end $$;
create trigger license_terms_frozen before update on public.requests
 for each row execute function public.license_terms_frozen();

-- 6. El importe firmado es el acordado ---------------------------------------
-- approve_quote no se reescribe: su cuerpo ya se duplico una vez entre
-- anchor.sql y acreditacion.sql, y comision.sql dejo dicho adonde lleva eso.
-- Un trigger sobre agreed_fee ata el importe firmado a la ronda aceptada sin
-- tocar la funcion, y vale tambien si manana se firma desde otro sitio.
create or replace function public.quote_fee_match() returns trigger
language plpgsql set search_path='' as $$
declare acordado integer;
begin
 if new.agreed_fee is null or new.negotiation <> 'aceptada' then return new; end if;
 select fee into acordado from public.quote_rounds
  where request_id=new.id and outcome='aceptada' order by number desc limit 1;
 -- coalesce explicito: sin ronda aceptada la comparacion seria null y el if
 -- no entraria, dejando pasar cualquier importe. Ya nos paso con ficha_level.
 if coalesce(acordado <> new.agreed_fee, false)
  then raise exception 'fee_differs_from_quote'; end if;
 return new;
end $$;
create trigger quote_fee_match before update of agreed_fee on public.requests
 for each row execute function public.quote_fee_match();

-- 7. Abrir una ronda ----------------------------------------------------------
create or replace function public.open_round(
 target_id uuid, fee integer, units integer, months integer,
 territory text, supports text[], derivative boolean,
 note text default null, days integer default null)
returns bigint language plpgsql security definer set search_path='' as $$
declare lado text; est text; prev public.quote_rounds; n integer; plazo integer;
 g text; floor_fee integer; ceil_months integer; nueva bigint;
begin
 lado := public.quote_side(target_id);
 if lado is null then raise exception 'unauthorized'; end if;
 select negotiation into est from public.requests where id=target_id for update;
 if est is null then raise exception 'unavailable'; end if;
 if est not in ('abierta','en_consulta','contrapropuesta')
  then raise exception 'negotiation_closed'; end if;
 select * into prev from public.quote_rounds
  where request_id=target_id order by number desc limit 1;
 -- Nadie contesta su propia ronda: si no, un lado encadena propuestas y deja
 -- al otro sin turno.
 if prev.id is not null and prev.side = lado and prev.outcome='abierta'
  then raise exception 'not_your_turn'; end if;
 -- La primera ronda solo la abre el colectivo: la solicitud del comprador ya
 -- es su propuesta inicial y esta en la propia fila de requests.
 if prev.id is null and lado <> 'colectivo' then raise exception 'not_your_turn'; end if;
 select d.collective into g from public.requests r
  join public.designs d on d.id=r.design_id where r.id=target_id;
 select min_fee, max_months into floor_fee, ceil_months
  from public.sector_rules where collective=g;
 if floor_fee is not null and fee < floor_fee then raise exception 'fee_below_minimum'; end if;
 if ceil_months is not null and months > ceil_months then raise exception 'term_above_framework'; end if;
 n := coalesce(prev.number, 0) + 1;
 plazo := coalesce(days,
  (public.quote_terms_default()->>(case when lado='colectivo' then 'comprador' else 'colectivo' end))::integer);
 if plazo not between 1 and 120 then raise exception 'invalid_deadline'; end if;
 update public.quote_rounds set outcome='contrapropuesta'
  where request_id=target_id and outcome='abierta';
 insert into public.quote_rounds(request_id,number,side,fee,units,months,territory,
  supports,derivative,note,respond_by,created_by)
 values(target_id,n,lado,fee,units,months,territory,supports,derivative,
  nullif(trim(coalesce(note,'')),''), now()+make_interval(days=>plazo), auth.uid())
 returning id into nueva;
 update public.requests set negotiation='contrapropuesta' where id=target_id;
 return nueva;
end $$;

-- 8. Aceptar las condiciones ---------------------------------------------------
-- Escribe el alcance en requests y deja agreed_fee en null a proposito: la
-- firma formal sigue siendo approve_quote, y el trigger del punto 6 obliga a
-- que el importe firmado sea el de esta ronda. Aceptar condiciones no es
-- todavia consentir: el consentimiento son las dos firmas.
create or replace function public.accept_round(round_id bigint)
returns void language plpgsql security definer set search_path='' as $$
declare lado text; r public.quote_rounds;
begin
 select * into r from public.quote_rounds where id=round_id for update;
 if r.id is null then raise exception 'unavailable'; end if;
 lado := public.quote_side(r.request_id);
 if lado is null then raise exception 'unauthorized'; end if;
 if r.outcome <> 'abierta' then raise exception 'round_closed'; end if;
 if r.side = lado then raise exception 'not_your_turn'; end if;
 if r.respond_by < now() then raise exception 'deadline_passed'; end if;
 update public.quote_rounds set outcome='aceptada' where id=round_id;
 update public.requests set negotiation='aceptada', units=r.units, months=r.months,
  territory=r.territory, supports=r.supports, derivative=r.derivative
  where id=r.request_id;
end $$;

-- 9. Las salidas de la negociacion ---------------------------------------------
-- Una sola funcion para acusar recibo, rechazar y retirar: los tres son el
-- mismo movimiento con distinto destino, y separarlos en tres funciones
-- habria repetido tres veces la comprobacion de lado y estado.
create or replace function public.quote_move(target_id uuid, op text, why text default null)
returns void language plpgsql security definer set search_path='' as $$
declare lado text; est text; destino text;
begin
 lado := public.quote_side(target_id);
 if lado is null then raise exception 'unauthorized'; end if;
 select negotiation into est from public.requests where id=target_id for update;
 if est is null or est not in ('abierta','en_consulta','contrapropuesta')
  then raise exception 'negotiation_closed'; end if;
 destino := case
  when op='acusar' and lado='colectivo' and est='abierta' then 'en_consulta'
  when op='rechazar' and lado='colectivo' then 'rechazada'
  -- Retirar no depende del turno: el comprador puede desistir aunque la
  -- asamblea este deliberando.
  when op='retirar' and lado='comprador' then 'rechazada'
  end;
 if destino is null then raise exception 'unauthorized'; end if;
 update public.quote_rounds set outcome='rechazada'
  where request_id=target_id and outcome='abierta' and destino='rechazada';
 update public.requests set negotiation=destino where id=target_id;
 if why is not null and length(trim(why)) > 0 then
  insert into public.quote_messages(request_id,side,body,author)
  values(target_id,lado,trim(why),auth.uid());
 end if;
end $$;

create or replace function public.quote_say(target_id uuid, body text)
returns bigint language plpgsql security definer set search_path='' as $$
declare lado text; nuevo bigint;
begin
 lado := public.quote_side(target_id);
 if lado is null then raise exception 'unauthorized'; end if;
 if length(trim(coalesce(body,''))) = 0 then raise exception 'empty_message'; end if;
 insert into public.quote_messages(request_id,side,body,author)
 values(target_id,lado,trim(body),auth.uid()) returning id into nuevo;
 return nuevo;
end $$;

-- 10. Caducidad -----------------------------------------------------------------
-- Pensada para pg_cron, igual que el anclaje. Que caduque sola importa: una
-- solicitud eterna en 'pending' es peor que un no, porque la empresa cree que
-- sigue viva y el colectivo carga con una pregunta sin cerrar.
create or replace function public.expire_rounds() returns integer
language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 with vencidas as (
  update public.quote_rounds set outcome='caducada'
  where outcome='abierta' and respond_by < now()
  returning request_id)
 update public.requests set negotiation='caducada'
 where id in (select request_id from vencidas)
  and negotiation in ('abierta','en_consulta','contrapropuesta');
 get diagnostics n = row_count;
 return n;
end $$;

-- 11. El hilo que ve cada parte ----------------------------------------------
create or replace function public.quote_thread(target_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select case when public.quote_side(target_id) is null then null else
  jsonb_build_object(
   'request', target_id,
   'side', public.quote_side(target_id),
   'negotiation', r.negotiation,
   'status', r.status,
   'design', r.design_id,
   'title', d.title,
   'collective', d.collective,
   'purpose', r.purpose,
   -- La razon social se muestra a las dos partes; el correo de contacto solo
   -- al propio comprador, igual que family_work ya hace con 'contact'.
   'company', r.company,
   'contact', case when r.buyer=auth.uid() then r.contact end,
   'agreed_fee', r.agreed_fee,
   'framework', (select jsonb_build_object('min_fee',s.min_fee,'max_months',s.max_months)
     from public.sector_rules s where s.collective=d.collective),
   'rounds', (select coalesce(jsonb_agg(jsonb_build_object(
      'id',q.id,'numero',q.number,'lado',q.side,'fee',q.fee,'units',q.units,
      'months',q.months,'territorio',q.territory,'soportes',to_jsonb(q.supports),
      'derivada',q.derivative,'nota',q.note,'vence',q.respond_by,
      'resultado',q.outcome,'creada',q.created_at) order by q.number),'[]'::jsonb)
    from public.quote_rounds q where q.request_id=target_id),
   'messages', (select coalesce(jsonb_agg(jsonb_build_object(
      'id',m.id,'lado',m.side,'cuerpo',m.body,'creado',m.created_at)
      order by m.created_at),'[]'::jsonb)
    from public.quote_messages m where m.request_id=target_id))
  end
 from public.requests r left join public.designs d on d.id=r.design_id
 where r.id=target_id;
$$;

-- 12. Permisos ------------------------------------------------------------------
revoke all on function
 public.open_round(uuid,integer,integer,integer,text,text[],boolean,text,integer),
 public.accept_round(bigint), public.quote_move(uuid,text,text),
 public.quote_say(uuid,text), public.quote_thread(uuid),
 public.quote_side(uuid), public.quote_terms_default()
 from public, anon, authenticated;
grant execute on function
 public.open_round(uuid,integer,integer,integer,text,text[],boolean,text,integer),
 public.accept_round(bigint), public.quote_move(uuid,text,text),
 public.quote_say(uuid,text), public.quote_thread(uuid),
 public.quote_side(uuid)
 to authenticated;
-- Los plazos son informacion publica: quien va a solicitar tiene derecho a
-- saber cuanto puede tardar antes de enviar nada.
grant execute on function public.quote_terms_default() to anon, authenticated;
-- expire_rounds no se expone a la aplicacion: la corre el cron como
-- service_role, igual que el anclaje.
revoke all on function public.expire_rounds() from public, anon, authenticated;
