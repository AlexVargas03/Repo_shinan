-- Comision de la plataforma. Aplicar despues de registro.sql.
--
-- Dos cambios de fondo respecto del 20 % que estaba escrito a mano:
--
-- 1. La comision se cobra al comprador, no se descuenta del colectivo. El
--    reglamento dice 'tarifa minima 2000' y esta anclado en cadena; si la
--    comunidad recibiera 1600 ese dato publicado seria falso. Ahora la
--    comunidad recibe integro lo acordado y la empresa paga ese importe mas
--    el servicio.
-- 2. La comision deja de vivir en el codigo y pasa al reglamento, que la
--    asamblea aprueba y que se ancla. Cualquiera puede comprobar cuanto cobra
--    SHINAN por ese colectivo y que la asamblea lo acepto. Es el punto mas
--    atacable del modelo convertido en prueba verificable.
--
-- Se cobra en puntos basicos con piso y tope porque el trabajo por licencia
-- es casi fijo -- verificar un acta, revisar quorum, anclar, sostener el
-- registro -- y no crece con el importe: un porcentaje sin tope sobrecobra
-- las licencias grandes y no cubre las chicas.

-- 1. Columnas del reglamento ------------------------------------------------
-- Sin DEFAULT, a proposito. 'add column ... default 1500' escribiria 1500 en
-- las filas que ya existen, eso cambiaria su preimagen y dejaria sin verificar
-- el reglamento que ya esta anclado en cadena. Quedan nulas y el valor por
-- defecto se resuelve al calcular, no al guardar.
alter table public.sector_rules
 add column platform_fee_bps integer check(platform_fee_bps between 0 and 3000),
 add column platform_fee_min integer check(platform_fee_min between 0 and 10000000),
 add column platform_fee_cap integer check(platform_fee_cap between 0 and 10000000),
 add constraint tope_sobre_piso check(
  platform_fee_cap is null or platform_fee_min is null
  or platform_fee_cap >= platform_fee_min);

-- 2. El valor por defecto en un solo sitio -----------------------------------
-- 15 % con piso de S/ 150 y tope de S/ 900. El tope cae justo en el 15 % de la
-- licencia mas cara de la escalera actual (6000), asi que hoy no descuenta
-- nada: solo limita licencias mayores a las que la plataforma ya cotiza.
create or replace function public.platform_fee_default() returns jsonb
language sql immutable set search_path='' as $$
 select jsonb_build_object('bps',1500,'min',150,'cap',900);
$$;

-- 3. Preimagen del reglamento ------------------------------------------------
-- Los campos nuevos van al final y como un solo grupo opcional. concat_ws
-- omite los nulos, de modo que una fila sin comision produce exactamente la
-- misma cadena que antes y su ancla sigue comprobando. El grupo es todo o
-- nada para que no haya ambiguedad: con tres campos sueltos, bps=1500 sin
-- piso y con tope 900 daria '1500|900', igual que bps=1500 con piso 900 y sin
-- tope.
create or replace function public.framework_preimage(s public.sector_rules)
returns text language sql immutable set search_path='' as $$
 select concat_ws('|',array_to_string(s.blocked,','),coalesce(s.min_fee::text,''),
  coalesce(s.max_months::text,''),array_to_string(s.forbidden_uses,','),
  s.attribution_required::text,s.sublicense_allowed::text,
  coalesce(s.valid_until::text,''),
  case when s.platform_fee_bps is null then null
   else concat_ws('|',s.platform_fee_bps::text,
    coalesce(s.platform_fee_min::text,''),
    coalesce(s.platform_fee_cap::text,'')) end);
$$;

-- 4. Calculo del reparto -----------------------------------------------------
-- Todo o nada: si el reglamento fijo bps, manda el reglamento completo y sus
-- nulos significan 'sin piso' o 'sin tope'. Si no lo fijo, se aplica el valor
-- por defecto de la plataforma. Mezclar los dos origenes haria imposible
-- explicar de donde sale la cifra.
create or replace function public.platform_fee(team text, fee numeric)
returns jsonb language sql stable set search_path='' as $$
 with d as (select public.platform_fee_default() as j),
 r as (
  select
   case when s.platform_fee_bps is not null then s.platform_fee_bps
    else (d.j->>'bps')::integer end as bps,
   case when s.platform_fee_bps is not null then s.platform_fee_min
    else (d.j->>'min')::integer end as piso,
   case when s.platform_fee_bps is not null then s.platform_fee_cap
    else (d.j->>'cap')::integer end as tope,
   s.platform_fee_bps is not null as del_reglamento
  from d left join public.sector_rules s on s.collective=team),
 b as (select bps,piso,tope,del_reglamento,
   round(fee*bps/10000.0,2) as bruto from r),
 c as (select bps,piso,tope,del_reglamento,bruto,
   greatest(coalesce(piso,0),least(coalesce(tope,bruto),bruto)) as com from b)
 select jsonb_build_object(
  'bps',bps,
  'community',fee,
  'commission',com,
  'buyer_total',fee+com,
  'floor',piso,
  'cap',tope,
  'floored',coalesce(bruto<piso,false),
  'capped',coalesce(bruto>tope,false),
  'from_reglamento',del_reglamento)
 from c where fee>0;
$$;

-- 5. set_framework acepta la comision ----------------------------------------
-- Hay que soltar la firma anterior antes de crear la nueva: con los tres
-- parametros nuevos por defecto, las dos conviven y una llamada de nueve
-- argumentos quedaria ambigua.
drop function if exists public.set_framework(
 text,uuid,text[],integer,integer,text[],boolean,boolean,date);

create function public.set_framework(
 team text, acta uuid, blocked_sectors text[] default '{}',
 fee_floor integer default null, months_ceiling integer default null,
 forbidden text[] default '{}', attribution boolean default true,
 sublicense boolean default false, expires date default null,
 fee_bps integer default null, fee_min integer default null,
 fee_cap integer default null)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); pre text;
begin
 if u is null or not exists(select from public.delegates where member=u and collective=team)
  then raise exception 'unauthorized'; end if;
 if not exists(select from public.actas where id=acta and collective=team and kind in ('marco','acreditacion'))
  then raise exception 'acta_required'; end if;
 insert into public.sector_rules(collective,blocked,version,changed_by,acta_id,min_fee,max_months,
  forbidden_uses,attribution_required,sublicense_allowed,valid_until,
  platform_fee_bps,platform_fee_min,platform_fee_cap)
 values(team,blocked_sectors,1,u,acta,fee_floor,months_ceiling,forbidden,attribution,sublicense,expires,
  fee_bps,fee_min,fee_cap)
 on conflict(collective) do update set
  blocked=excluded.blocked, version=public.sector_rules.version+1, changed_by=u, changed_at=now(),
  acta_id=excluded.acta_id, min_fee=excluded.min_fee, max_months=excluded.max_months,
  forbidden_uses=excluded.forbidden_uses, attribution_required=excluded.attribution_required,
  sublicense_allowed=excluded.sublicense_allowed, valid_until=excluded.valid_until,
  platform_fee_bps=excluded.platform_fee_bps, platform_fee_min=excluded.platform_fee_min,
  platform_fee_cap=excluded.platform_fee_cap;
 -- La preimagen se deriva de la fila guardada en vez de volver a escribirla a
 -- mano. Antes estaba duplicada aqui y en framework_preimage: cualquier
 -- divergencia entre las dos dejaba sin verificar un reglamento ya anclado.
 select public.framework_preimage(s) into pre
  from public.sector_rules s where s.collective=team;
 perform public.record_leaf('reglamento',acta,pre);
end $$;

-- 6. La ficha publica muestra lo que cobra la plataforma ----------------------
-- Mismo cuerpo que en registro.sql con el bloque de comision agregado al
-- marco. Se publica por la misma razon que la tarifa minima: es una regla, no
-- el importe de una licencia, y quien compra tiene derecho a saberla antes.
create or replace function public.collective_record(team text) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'collective',c.name,
  'status',c.status,
  'entity',c.entity,
  'partida',c.sunarp_partida,
  'powers_until',c.powers_until,
  'powers_valid',case when c.powers_until is null then null
   else c.powers_until>=current_date end,
  'federation',c.federation,
  'bdpi',c.bdpi_code,
  'accredited_at',c.accredited_at,
  'framework',(select jsonb_build_object(
    'version',s.version,
    'blocked',to_jsonb(s.blocked),
    'min_fee',s.min_fee,
    'max_months',s.max_months,
    'forbidden',to_jsonb(s.forbidden_uses),
    'attribution',s.attribution_required,
    'sublicense',s.sublicense_allowed,
    'valid_until',s.valid_until,
    'current',s.valid_until is null or s.valid_until>=current_date,
    'acta',s.acta_id,
    'fee_bps',s.platform_fee_bps,
    'fee_min',s.platform_fee_min,
    'fee_cap',s.platform_fee_cap,
    'anchor',public.leaf_anchor('reglamento',s.acta_id,public.framework_preimage(s)))
   from public.sector_rules s where s.collective=c.name),
  'actas',(select coalesce(jsonb_agg(jsonb_build_object(
    'id',a.id,'kind',a.kind,'number',a.number,'held_on',a.held_on,
    'certified_by',a.certified_by,'file_hash',encode(a.file_hash,'hex'),
    'attendees',a.attendees,'comuneros',a.comuneros,'quorum',public.acta_quorum(a),
    'anchor',public.leaf_anchor('acta',a.id,public.acta_preimage(a)))
    order by a.held_on desc,a.number desc),'[]'::jsonb)
   from public.actas a where a.collective=c.name))
 from public.communities c
 where c.name=team
  and exists(select from public.designs d where d.collective=c.name and d.status='approved');
$$;

-- 7. Permisos ----------------------------------------------------------------
-- set_framework perdio sus permisos al soltarse la firma anterior.
revoke all on function
 public.set_framework(text,uuid,text[],integer,integer,text[],boolean,boolean,date,integer,integer,integer),
 public.platform_fee_default(),
 public.platform_fee(text,numeric) from public,anon,authenticated;
grant execute on function
 public.set_framework(text,uuid,text[],integer,integer,text[],boolean,boolean,date,integer,integer,integer)
 to authenticated;
-- platform_fee es consulta de tarifa publica: quien cotiza todavia no entro.
grant execute on function public.platform_fee(text,numeric) to anon,authenticated;
grant execute on function public.platform_fee_default() to anon,authenticated;
grant execute on function public.collective_record(text) to anon,authenticated;
