-- Licencias por niveles. Aplicar despues de ficha.sql.
--
-- Hasta aqui la licencia era una sola: un importe, unas unidades, unos meses.
-- Esto le pone cuatro escalones con alcance explicito -- tirada, duracion,
-- territorio, soportes y obra derivada -- y uno de ellos exclusivo.
--
-- Lo que NO se toca, y es lo mas importante de este archivo:
--
-- 1. public_payload() queda intacta. Es la preimagen de la hoja publica, la
--    que el navegador recalcula en PassportView y que anchor.test.js fija
--    como contrato. Anadirle el nivel habria invalidado todos los sellos ya
--    emitidos. El nivel se ancla en la hoja privada 'license', cuyo cuerpo
--    se reescribe aqui con un grupo opcional al final: una solicitud sin
--    nivel produce exactamente la misma cadena que antes.
--
-- 2. No hay un noveno tipo de hoja. Los niveles que el colectivo habilita
--    son parte del reglamento -- son el Art. 4, condiciones minimas -- asi
--    que se anclan como hoja 'reglamento' sobre la misma acta. Un tipo nuevo
--    habria obligado a tocar el verificador del navegador.
--
-- 3. framework_preimage() tampoco cambia. El plazo de liquidacion y los
--    niveles habilitados viven en su propia tabla y en su propia preimagen,
--    no dentro de la del reglamento, porque esa preimagen tiene gemela en
--    record.js y ese archivo no es de este encargo.


-- 1. Catalogo de niveles -----------------------------------------------------
-- Tabla y no enum: un enum no puede llevar los topes, y los topes son lo que
-- define el nivel. Espeja NIVELES de licencia.js; niveles.pgtest.mjs compara
-- las dos listas fila por fila.
create table public.license_tiers(
 id text primary key check(id ~ '^[a-z_]{3,20}$'),
 rank integer not null unique check(rank between 1 and 9),
 max_units integer not null check(max_units between 1 and 10000000),
 max_months integer not null check(max_months between 1 and 240),
 territory text not null check(territory in ('local','nacional','andino','global')),
 supports text[] not null check(cardinality(supports)>0),
 derivative text not null check(derivative in ('no','con_permiso')),
 exclusive boolean not null,
 base_fee integer not null check(base_fee>0),
 cap_fee integer not null check(cap_fee>0),
 check(cap_fee>=base_fee)
);

insert into public.license_tiers values
 ('piloto',1,300,12,'local',
  array['prenda','accesorio'],'no',false,800,2000),
 ('comercial',2,2000,12,'nacional',
  array['prenda','accesorio','hogar','empaque'],'no',false,2500,6000),
 ('coleccion',3,20000,24,'andino',
  array['prenda','accesorio','hogar','empaque','editorial','digital'],
  'con_permiso',false,7000,20000),
 -- El triple de coleccion. Lo que se cobra no es el uso: es que el colectivo
 -- renuncia a licenciar ese diseno a nadie mas en el rubro mientras dure.
 ('exclusiva',4,20000,24,'global',
  array['prenda','accesorio','hogar','empaque','editorial','digital','exterior'],
  'con_permiso',true,21000,60000);

alter table public.license_tiers enable row level security;
revoke all on public.license_tiers from anon,authenticated;
-- El catalogo es publico a proposito: quien cotiza todavia no entro, y sin
-- los topes no puede saber que nivel pedir.
create policy niveles_publicos on public.license_tiers for select to anon,authenticated using(true);
grant select on public.license_tiers to anon,authenticated;

-- Rango territorial comparable. Separado del catalogo para que la
-- comparacion 'cabe en' no dependa del orden de insercion.
create or replace function public.territory_rank(t text) returns integer
language sql immutable set search_path='' as $$
 select case t when 'local' then 1 when 'nacional' then 2
  when 'andino' then 3 when 'global' then 4 end;
$$;


-- 2. Que niveles ofrece cada colectivo ---------------------------------------
-- Sin fila aqui, solo se pueden pedir los niveles no exclusivos. La exclusiva
-- compromete al colectivo entero y no puede quedar activada por omision: eso
-- es exactamente lo que el encargo pide evitar.
create table public.collective_tiers(
 collective text primary key references public.communities(name) on delete cascade,
 enabled text[] not null check(cardinality(enabled)>0),
 -- Sin DEFAULT, como las columnas de comision: un default escribiria el valor
 -- en las filas existentes y cambiaria su preimagen.
 sell_off_months integer check(sell_off_months between 0 and 24),
 acta_id uuid not null references public.actas,
 version integer not null,
 changed_by uuid not null references auth.users,
 changed_at timestamptz not null default now()
);
alter table public.collective_tiers enable row level security;
revoke all on public.collective_tiers from anon,authenticated;
grant select,insert,update,delete on public.collective_tiers to service_role;

-- Plazo de liquidacion por defecto, en un solo sitio, como platform_fee_default.
create or replace function public.sell_off_default() returns integer
language sql immutable set search_path='' as $$ select 6 $$;

-- 3. Preimagen de los niveles habilitados ------------------------------------
-- Los topes entran en la preimagen, no solo los nombres de los niveles. Si
-- manana la plataforma subiera el tope del piloto de 300 a 500 unidades, la
-- preimagen recalculada dejaria de cuadrar con la anclada y el sello se
-- pondria rojo. Es deliberado: la asamblea aprobo esas condiciones concretas,
-- no la palabra 'piloto'. Cambiarlas exige volver a asamblea.
create or replace function public.tiers_preimage(t public.collective_tiers)
returns text language sql stable set search_path='' as $$
 select concat_ws('|',
  (select string_agg(concat_ws(':',x.id,x.max_units::text,x.max_months::text,
    x.territory,x.derivative),';' order by x.rank)
   from public.license_tiers x where x.id=any(t.enabled)),
  coalesce(t.sell_off_months::text,''));
$$;

-- 4. La asamblea habilita los niveles ----------------------------------------
-- Misma puerta que set_framework: delegado del colectivo y acta de marco o de
-- acreditacion. Habilitar la exclusiva no basta con la firma del
-- representante, y por eso el acta es obligatoria aqui y no opcional.
create or replace function public.set_tiers(
 team text, acta uuid, tiers text[], sell_off integer default null)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); pre text;
begin
 if u is null or not exists(select from public.delegates where member=u and collective=team)
  then raise exception 'unauthorized'; end if;
 if tiers is null or cardinality(tiers)=0
  or exists(select from unnest(tiers) x where x not in (select id from public.license_tiers))
  then raise exception 'tier_unknown'; end if;
 if not exists(select from public.actas where id=acta and collective=team
   and kind in ('marco','acreditacion'))
  then raise exception 'acta_required'; end if;
 insert into public.collective_tiers(collective,enabled,sell_off_months,acta_id,version,changed_by)
 values(team,tiers,sell_off,acta,1,u)
 on conflict(collective) do update set
  enabled=excluded.enabled, sell_off_months=excluded.sell_off_months,
  acta_id=excluded.acta_id, version=public.collective_tiers.version+1,
  changed_by=u, changed_at=now();
 -- La preimagen se deriva de la fila guardada, no se vuelve a escribir a
 -- mano: comision.sql ya dejo dicho adonde lleva duplicarla.
 select public.tiers_preimage(t) into pre
  from public.collective_tiers t where t.collective=team;
 perform public.record_leaf('reglamento',acta,pre);
end $$;


-- 5. El nivel en la solicitud ------------------------------------------------
-- Columnas nullables y sin DEFAULT: las solicitudes que ya existen no tienen
-- nivel y tienen que seguir produciendo la misma hoja 'license' que ya
-- anclaron.
alter table public.requests
 add column tier text references public.license_tiers(id),
 add column sell_off_until timestamptz;
grant insert(tier) on public.requests to authenticated;

-- No se agrega una columna de territorio: public.requests YA tiene 'territory'
-- desde schema.sql, ya esta en su grant de insert y las solicitudes que existen
-- ya la rellenan. Una 'territory_scope' al lado habria dejado dos columnas de
-- territorio con dos vocabularios sobre la misma tabla, que es peor que una
-- mal puesta: nada falla y en seis meses nadie sabe cual manda.
--
-- El vocabulario cerrado tampoco va como check sobre 'territory'. Esa columna
-- es texto libre desde schema.sql y la base de pruebas puede tener filas con
-- texto libre; un 'add constraint' valida las filas existentes y la migracion
-- fallaria al aplicarse. El vocabulario se cierra donde se escribe: en
-- quote_rounds.territory de cotizacion.sql, que es tabla nueva y no hereda
-- filas, y en territory_rank, que es quien compara.

-- Guardia de coherencia del nivel. Se llama 'coherencia_nivel' y no
-- 'nivel_guard' por una razon que no es estetica: los triggers de una tabla
-- corren en orden alfabetico, y este tiene que correr antes que
-- framework_guard (c antes que f). framework_guard cierra con
-- within_framework := not needs_assembly, asi que si marcara despues de el,
-- la solicitud quedaria marcada y dentro del marco a la vez.
create or replace function public.check_tier() returns trigger
language plpgsql security definer set search_path='' as $$
declare g text; t public.license_tiers; habilitados text[];
begin
 if new.tier is null or new.design_id is null or new.status='rejected' then return new; end if;
 select * into t from public.license_tiers where id=new.tier;
 if not found then raise exception 'tier_unknown'; end if;
 select collective into strict g from public.designs where id=new.design_id;
 select enabled into habilitados from public.collective_tiers where collective=g;
 -- Sin fila del colectivo valen los niveles no exclusivos: el catalogo es de
 -- la plataforma y la exclusividad es del colectivo.
 if habilitados is null then
  if t.exclusive then raise exception 'tier_not_enabled'; end if;
 elsif not (new.tier = any(habilitados)) then
  raise exception 'tier_not_enabled';
 end if;
 -- Exceder el nivel no se rechaza, se marca: la misma regla que aplica
 -- framework_guard a lo que excede el reglamento. Rechazar en silencio le
 -- quitaria a la asamblea una decision que es suya.
 if new.units>t.max_units or new.months>t.max_months then new.needs_assembly:=true; end if;
 -- territory_rank devuelve NULL para lo que no reconoce, y NULL>NULL es NULL,
 -- asi que un territorio en texto libre heredado se colaria sin marcar nada.
 -- coalesce(...,true): lo que no se puede comparar va a la asamblea. Es el
 -- mismo fallo que ya nos costo 'not (subquery)' en ficha_level, y aqui el
 -- coste de equivocarse lo paga la comunidad.
 if new.territory is not null
  and coalesce(public.territory_rank(new.territory)>public.territory_rank(t.territory), true)
  then new.needs_assembly:=true; end if;
 -- La exclusiva exige asamblea siempre, quepa o no en los topes. Asi hereda
 -- la maquinaria que ya existe: needs_assembly obliga a approve_quote a
 -- pedir un acta de tipo 'especifica', y esa acta ya se ancla.
 if t.exclusive then new.needs_assembly:=true; end if;
 return new;
end $$;
create trigger coherencia_nivel before insert or update of status on public.requests
 for each row execute function public.check_tier();

-- El nivel se congela al emitir, por lo mismo que units y months: la hoja
-- privada 'license' lo lleva en su preimagen y cambiarlo despues dejaria la
-- prueba sin verificar.
create or replace function public.tier_frozen() returns trigger
language plpgsql set search_path='' as $$
begin
 if old.accepted_at is not null and (
   new.tier is distinct from old.tier
   or new.territory is distinct from old.territory
   or new.sell_off_until is distinct from old.sell_off_until)
  then raise exception 'license_tier_frozen'; end if;
 return new;
end $$;
create trigger tier_frozen before update of tier,territory,sell_off_until
 on public.requests for each row execute function public.tier_frozen();


-- 6. Exclusividad ------------------------------------------------------------
-- Por sector, no absoluta: el diseno se retira del rubro licenciado y el
-- colectivo puede seguir autorizandolo en otro. Una exclusiva absoluta
-- quemaria el diseno entero por una sola venta.
--
-- La exclusividad termina el dia del vencimiento, no al acabar la
-- liquidacion. Esa era la pregunta abierta -- que pasa si vence y nadie
-- renueva -- y se resuelve calculando la disponibilidad de las fechas en vez
-- de guardarla en una casilla: el diseno vuelve a la vitrina solo, sin que
-- nadie tenga que acordarse de devolverlo, aunque el licenciatario siga
-- agotando stock.
create or replace function public.design_exclusive(design uuid, rubro text)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('until',max(r.expires_at))
 from public.requests r join public.license_tiers t on t.id=r.tier
 where r.design_id=design and r.sector=rubro and t.exclusive
  and r.simulated_code is not null and r.sample is null
  and now()<r.expires_at
  and not exists(select from public.revocations v where v.license=r.simulated_code)
 having max(r.expires_at) is not null;
$$;

-- Contrato para la vitrina y la ficha publica: una sola llamada por tarjeta,
-- sin exponer quien tiene la exclusiva ni por cuanto. Solo el hasta cuando,
-- que es lo que un comprador necesita para decidir si espera.
create or replace function public.design_available(design uuid, rubro text)
returns boolean language sql stable security definer set search_path='' as $$
 select public.design_exclusive(design,rubro) is null;
$$;


-- 7. Emision de la licencia --------------------------------------------------
-- Cuerpo de anchor.sql con tres anadidos: la guarda de exclusividad, el
-- calculo del plazo de liquidacion y el nivel dentro de la hoja privada.
create or replace function public.simulate_checkout(target_id uuid,fee integer,accepted boolean) returns uuid
language plpgsql security definer set search_path='' set timezone='America/Lima' as $$
declare r public.requests; g text; code uuid; t public.license_tiers; meses integer;
begin
 select * into r from public.requests where id=target_id and buyer=auth.uid() for update;
 if not found or accepted is not true or fee is null or fee not between 1 and 10000000 then raise exception 'unavailable'; end if;
 if r.simulated_code is not null then return r.simulated_code; end if;
 if r.months not between 1 and 1200 then raise exception 'invalid_term';end if;
 if r.sample is null then
  if r.status<>'approved' or r.agreed_fee is distinct from fee then raise exception 'unavailable'; end if;
  select collective into strict g from public.designs where id=r.design_id and status='approved';
  perform pg_advisory_xact_lock(hashtext(g));
  if not(r.sector=any(public.sector_options())) or exists(select from public.sector_rules where collective=g and r.sector=any(blocked)) then raise exception 'sector_blocked';end if;
  if r.tier is not null then
   select * into t from public.license_tiers where id=r.tier;
   -- El cerrojo es por diseno y rubro, no por colectivo: dos licencias de
   -- distintos disenos del mismo colectivo no tienen por que esperarse, y
   -- dos del mismo diseno y rubro no pueden decidirse a la vez o las dos
   -- creerian que no hay exclusiva viva.
   perform pg_advisory_xact_lock(hashtext(r.design_id::text||'|'||r.sector));
   if public.design_exclusive(r.design_id,r.sector) is not null then
    raise exception 'exclusive_active'; end if;
   -- Una exclusiva no puede emitirse sobre un diseno que ya tiene licencias
   -- vivas en el rubro: la marca estaria pagando una exclusividad que el
   -- colectivo no puede entregar.
   if t.exclusive and exists(
     select from public.requests o where o.design_id=r.design_id and o.sector=r.sector
      and o.id<>r.id and o.simulated_code is not null and o.sample is null
      and now()<o.expires_at
      and not exists(select from public.revocations v where v.license=o.simulated_code))
    then raise exception 'exclusive_blocked'; end if;
  end if;
 end if;
 code:=gen_random_uuid();
 select coalesce(ct.sell_off_months,public.sell_off_default()) into meses
  from public.collective_tiers ct where ct.collective=g;
 meses:=coalesce(meses,public.sell_off_default());
 update public.requests set agreed_fee=fee,simulated_code=code,accepted_at=now(),
  expires_at=now()+make_interval(months=>r.months),
  -- Al vencer cesa fabricar; vender lo ya fabricado sigue permitido hasta
  -- aqui. Se guarda en vez de recalcularse para que el plazo no cambie si
  -- manana la asamblea reforma el reglamento.
  sell_off_until=case when r.tier is null then null
   else now()+make_interval(months=>r.months+meses) end
  where id=r.id returning * into r;
 if r.sample is null then
  -- La hoja privada gana un grupo opcional al final, como hizo comision.sql
  -- con el reglamento. concat_ws omite los nulos: una solicitud sin nivel
  -- produce exactamente los cuatro campos de antes y su ancla sigue
  -- comprobando.
  perform public.record_leaf('license',r.id,
   concat_ws('|',r.design_id::text,fee::text,r.months::text,code::text,
    case when r.tier is null then null
     else concat_ws('|',r.tier,r.units::text,coalesce(r.territory,''),
      floor(extract(epoch from r.sell_off_until)*1000)::bigint::text) end));
  -- La hoja publica no cambia ni un byte: PassportView recalcula su
  -- preimagen en el navegador y anchor.test.js la fija como contrato.
  perform public.record_leaf('license_public',code,public.public_payload(r));
 end if;
 return code;
end $$;


-- 8. Revocacion con causa ----------------------------------------------------
-- Antes cualquier delegado revocaba con un motivo escrito y el acta era
-- opcional. Dos cambios: la causa sale de una lista cerrada y el acta de
-- asamblea de tipo 'revocacion' es obligatoria.
--
-- Por que cerrar la lista: una revocacion libre deja la licencia
-- indefendible ante una marca -- nadie invierte en una coleccion revocable
-- sin motivo -- y una sin causa no se puede juzgar despues.
-- Por que exigir acta: es la misma razon por la que la exclusiva la exige.
-- Retirar una autorizacion vigente no es una decision de una persona.
alter table public.revocations
 add column cause text check(cause in
  ('sin_atribucion','uso_prohibido','excede_alcance','dato_falso'));

create or replace function public.revoke_license(code uuid, why text, acta uuid default null,
 cause text default null)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); g text; ts timestamptz;
begin
 select d.collective into g from public.requests r join public.designs d on d.id=r.design_id
 where r.simulated_code=code and r.sample is null;
 if g is null then raise exception 'unavailable'; end if;
 if u is null or not exists(select from public.delegates where member=u and collective=g)
  then raise exception 'unauthorized'; end if;
 if cause is null or cause not in ('sin_atribucion','uso_prohibido','excede_alcance','dato_falso')
  then raise exception 'cause_required'; end if;
 if not exists(select from public.actas where id=acta and collective=g and kind='revocacion')
  then raise exception 'acta_required'; end if;
 insert into public.revocations(license,reason,acta_id,revoked_by,cause)
 values(code,trim(why),acta,u,cause) returning revoked_at into ts;
 -- La preimagen no cambia: sigue siendo el instante y el hash del motivo.
 -- registro.sql la reconstruye asi dentro de verify_simulation y record.js
 -- la comprueba en el navegador; meter la causa aqui habria dejado sin
 -- verificar las revocaciones ya ancladas. La causa se guarda, no se ancla.
 perform public.record_leaf('revocation',code,
  concat_ws('|',floor(extract(epoch from ts)*1000)::bigint::text,
   encode(extensions.digest(trim(why),'sha256'),'hex')));
end $$;


-- 9. Lectura publica del alcance ---------------------------------------------
-- Lo que la pagina de verificacion puede decir sin exponer el importe: que
-- nivel se autorizo, hasta donde llega y en que estado esta hoy.
create or replace function public.license_scope(code uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'tier',r.tier,
  'exclusive',t.exclusive,
  'max_units',t.max_units,
  'max_months',t.max_months,
  'territory',coalesce(r.territory,t.territory),
  'supports',to_jsonb(t.supports),
  'derivative',t.derivative,
  'units',r.units,
  'months',r.months,
  'start',r.accepted_at,
  'end',r.expires_at,
  'sell_off_until',r.sell_off_until,
  'state',case
   when exists(select from public.revocations v where v.license=r.simulated_code) then 'revocada'
   when now()<r.expires_at then 'vigente'
   when r.sell_off_until is not null and now()<r.sell_off_until then 'liquidacion'
   else 'vencida' end)
 from public.requests r join public.license_tiers t on t.id=r.tier
 where r.simulated_code=code and r.sample is null
  and exists(select from public.designs d where d.id=r.design_id and d.status='approved');
$$;


-- 10. Permisos ---------------------------------------------------------------
-- check_tier y tier_frozen no se revocan, igual que two_keys o
-- framework_guard: Postgres comprueba el permiso sobre la funcion al crear el
-- trigger, no al dispararlo, y revocarla no anade nada.
-- revoke_license cambia de firma: la anterior de tres argumentos se retira
-- para que no convivan dos sobrecargas con la causa opcional.
drop function if exists public.revoke_license(uuid,text,uuid);
revoke all on function public.set_tiers(text,uuid,text[],integer),
 public.tiers_preimage(public.collective_tiers),
 public.territory_rank(text), public.sell_off_default(),
 public.design_exclusive(uuid,text), public.design_available(uuid,text),
 public.license_scope(uuid), public.revoke_license(uuid,text,uuid,text)
 from public,anon,authenticated;
grant execute on function public.set_tiers(text,uuid,text[],integer),
 public.revoke_license(uuid,text,uuid,text) to authenticated;
-- La disponibilidad y el alcance los consulta la vitrina publica, que todavia
-- no tiene sesion.
grant execute on function public.design_available(uuid,text),
 public.design_exclusive(uuid,text), public.license_scope(uuid),
 public.territory_rank(text), public.sell_off_default() to anon,authenticated;
