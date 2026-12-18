-- Acreditacion de colectivos y consentimiento con respaldo documental.
-- Aplicar despues de schema.sql, community.sql y anchor.sql.
--
-- Principio: no inventar documentos. Los que exige este archivo son los que
-- las comunidades ya producen y el Estado peruano ya reconoce: el acta de
-- asamblea y la vigencia de poderes de la junta directiva inscrita en el
-- Libro de Comunidades Campesinas y Nativas de SUNARP (DL 22175,
-- Directiva 05-2013-SUNARP/SN).
--
-- El archivo es seguro de aplicar sobre una base en uso: la exigencia de
-- acreditacion nace apagada. Para encenderla:
--   update public.platform_flags set enabled=true where flag='require_accreditation';


-- 1. Interruptores de plataforma -------------------------------------------
-- Separar el esquema de su exigencia permite desplegar el procedimiento
-- antes de que ningun colectivo lo haya completado.
create table public.platform_flags(
 flag text primary key,
 enabled boolean not null default false,
 changed_at timestamptz not null default now()
);
insert into public.platform_flags(flag) values('require_accreditation');

-- 2. Estado de acreditacion del colectivo ----------------------------------
alter table public.communities
 add column status text not null default 'demo'
  check(status in ('demo','review','accredited','suspended')),
 add column entity text
  check(entity in ('comunidad_nativa','comunidad_campesina','asociacion','cooperativa')),
 add column sunarp_partida text check(length(trim(sunarp_partida)) between 4 and 40),
 add column powers_until date,
 add column federation text check(length(trim(federation)) between 2 and 80),
 add column bdpi_code text check(length(trim(bdpi_code)) between 2 and 40),
 add column accredited_at timestamptz,
 -- Un colectivo acreditado necesita partida y vigencia: sin eso la
 -- acreditacion seria una casilla marcada, que es justo lo que se evita.
 add constraint acreditacion_respaldada check(
  status<>'accredited' or (sunarp_partida is not null and powers_until is not null));

-- 3. Actas de asamblea -----------------------------------------------------
-- El hash es de la foto o el escaneo del acta certificada. El archivo no se
-- guarda aqui: la comunidad conserva el original en papel, como siempre.
create table public.actas(
 id uuid primary key default gen_random_uuid(),
 collective text not null references public.communities(name) on delete cascade,
 kind text not null check(kind in ('acreditacion','marco','especifica','revocacion')),
 number text not null check(length(trim(number)) between 1 and 40),
 held_on date not null check(held_on<=current_date),
 file_hash bytea not null check(length(file_hash)=32),
 certified_by text not null
  check(certified_by in ('juez_de_paz','notario','fedatario','federacion')),
 attendees integer check(attendees>=0),
 comuneros integer check(comuneros>=0),
 registered_by uuid not null references auth.users,
 registered_at timestamptz not null default now(),
 unique(collective,kind,number)
);
create index actas_por_colectivo on public.actas(collective,kind);

-- Proporcion de asistencia, para que un abogado pueda juzgar si el acuerdo
-- alcanza la mayoria calificada que el Tribunal Registral exige a los
-- poderes especiales de una comunidad nativa (Res. 1724-2012-SUNARP-TR).
create or replace function public.acta_quorum(a public.actas)
returns numeric language sql immutable set search_path='' as $$
 select case when a.comuneros>0 then round(a.attendees::numeric/a.comuneros,4) end;
$$;

-- 4. Reglamento de uso: extiende sector_rules, no lo reemplaza -------------
alter table public.sector_rules
 add column acta_id uuid references public.actas,
 add column min_fee integer check(min_fee between 1 and 10000000),
 add column max_months integer check(max_months between 1 and 240),
 add column forbidden_uses text[] not null default '{}',
 add column attribution_required boolean not null default true,
 add column sublicense_allowed boolean not null default false,
 add column valid_until date;

-- 5. Cada firma apunta a un acuerdo ----------------------------------------
-- Una firma deja de ser un clic: dice en que acta se apoya y como se
-- expreso el consentimiento. 'voz' guarda el hash de una nota de audio, que
-- para quien no escribe castellano es mas accesible y mejor prueba que una
-- casilla marcada. designs.voice ya usa ese mismo patron.
alter table public.signatures
 add column acta_id uuid references public.actas,
 add column rep_mode text not null default 'app'
  check(rep_mode in ('app','voz','presencial')),
 add column author_mode text check(author_mode in ('app','voz','presencial')),
 add column rep_audio_hash bytea check(length(rep_audio_hash)=32),
 add column author_audio_hash bytea check(length(author_audio_hash)=32);

-- 6. Procedencia, autoria y sensibilidad de la obra ------------------------
-- 'no_licenciable' se registra con fines defensivos y jamas se ofrece.
-- 'heredado' importa porque el derecho de autor protege lo original:
-- declararlo mal debilita cualquier reclamo posterior.
alter table public.designs
 add column sensitivity text not null default 'publico'
  check(sensitivity in ('publico','restringido','no_licenciable')),
 add column authorship text not null default 'individual'
  check(authorship in ('individual','varias','colectiva')),
 add column origin text not null default 'creado'
  check(origin in ('creado','heredado','adaptado')),
 add column basin text check(length(trim(basin)) between 2 and 60),
 add column lineage text check(length(trim(lineage)) between 2 and 80);

-- 7. Solicitudes que exceden el consentimiento marco -----------------------
-- No se rechazan: se marcan. La comunidad las ve y las lleva a asamblea.
alter table public.requests
 add column within_framework boolean,
 add column needs_assembly boolean not null default false;

-- 8. Revocacion ------------------------------------------------------------
create table public.revocations(
 license uuid primary key references public.requests(simulated_code) on delete cascade,
 reason text not null check(length(trim(reason)) between 4 and 500),
 acta_id uuid references public.actas,
 revoked_by uuid not null references auth.users,
 revoked_at timestamptz not null default now()
);

-- 9. Hojas nuevas para el anclaje ------------------------------------------
-- 'revocation' ya estaba previsto en anchor.sql.
alter table public.consent_leaves drop constraint consent_leaves_kind_check;
alter table public.consent_leaves add constraint consent_leaves_kind_check
 check(kind in ('approval','author_reply','license','license_public','revocation','acta','reglamento'));

alter table public.platform_flags enable row level security;
alter table public.actas enable row level security;
alter table public.revocations enable row level security;
revoke all on public.platform_flags,public.actas,public.revocations from anon,authenticated;
grant select,insert,update,delete on public.actas,public.revocations,public.platform_flags to service_role;


-- 10. Operaciones ----------------------------------------------------------

-- Registrar un acta. Solo el representante del colectivo. El acta queda
-- anclada como hoja propia: a partir de aqui una firma puede apuntar a ella.
create or replace function public.register_acta(
 team text, acta_kind text, acta_number text, held date,
 file_hash_hex text, certified text,
 present integer default null, total integer default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); h bytea; new_id uuid;
begin
 if u is null then raise exception 'unauthorized'; end if;
 if not exists(select from public.delegates where member=u and collective=team)
  then raise exception 'unauthorized'; end if;
 if file_hash_hex !~ '^[0-9a-f]{64}$' then raise exception 'invalid_hash'; end if;
 h:=decode(file_hash_hex,'hex');
 insert into public.actas(collective,kind,number,held_on,file_hash,certified_by,attendees,comuneros,registered_by)
 values(team,acta_kind,trim(acta_number),held,h,certified,present,total,u)
 returning id into new_id;
 perform public.record_leaf('acta',new_id,
  concat_ws('|',acta_kind,trim(acta_number),held::text,file_hash_hex,certified));
 return new_id;
end $$;

-- Fijar el consentimiento marco a partir de un acta de asamblea.
-- Sin acta no hay marco: ese es el punto del procedimiento.
create or replace function public.set_framework(
 team text, acta uuid, blocked_sectors text[] default '{}',
 fee_floor integer default null, months_ceiling integer default null,
 forbidden text[] default '{}', attribution boolean default true,
 sublicense boolean default false, expires date default null)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if u is null or not exists(select from public.delegates where member=u and collective=team)
  then raise exception 'unauthorized'; end if;
 if not exists(select from public.actas where id=acta and collective=team and kind in ('marco','acreditacion'))
  then raise exception 'acta_required'; end if;
 insert into public.sector_rules(collective,blocked,version,changed_by,acta_id,min_fee,max_months,
  forbidden_uses,attribution_required,sublicense_allowed,valid_until)
 values(team,blocked_sectors,1,u,acta,fee_floor,months_ceiling,forbidden,attribution,sublicense,expires)
 on conflict(collective) do update set
  blocked=excluded.blocked, version=public.sector_rules.version+1, changed_by=u, changed_at=now(),
  acta_id=excluded.acta_id, min_fee=excluded.min_fee, max_months=excluded.max_months,
  forbidden_uses=excluded.forbidden_uses, attribution_required=excluded.attribution_required,
  sublicense_allowed=excluded.sublicense_allowed, valid_until=excluded.valid_until;
 perform public.record_leaf('reglamento',acta,
  concat_ws('|',array_to_string(blocked_sectors,','),coalesce(fee_floor::text,''),
   coalesce(months_ceiling::text,''),array_to_string(forbidden,','),
   attribution::text,sublicense::text,coalesce(expires::text,'')));
end $$;

-- Guardia del marco. Corre antes que sector_review (f antes que s).
-- Distingue lo prohibido, que se rechaza, de lo que excede el marco, que se
-- marca para asamblea: una comunidad no puede reunirse por cada pedido, y
-- rechazar en silencio le quitaria la decision.
create or replace function public.framework_guard() returns trigger
language plpgsql security definer set search_path='' as $$
declare g text; sens text; st text; pu date; rule public.sector_rules; gate boolean;
begin
 if new.design_id is null or new.status='rejected' then return new; end if;
 select d.collective,d.sensitivity into strict g,sens from public.designs d where d.id=new.design_id;
 if sens='no_licenciable' then raise exception 'design_not_licensable'; end if;
 select c.status,c.powers_until into st,pu from public.communities c where c.name=g;
 if st='suspended' then raise exception 'collective_suspended'; end if;
 if st='accredited' and pu is not null and pu<current_date then raise exception 'powers_expired'; end if;
 select enabled into gate from public.platform_flags where flag='require_accreditation';
 if coalesce(gate,false) and st<>'accredited' then raise exception 'collective_not_accredited'; end if;
 select * into rule from public.sector_rules where collective=g;
 if found then
  if rule.valid_until is not null and rule.valid_until<current_date then new.needs_assembly:=true; end if;
  if rule.max_months is not null and new.months>rule.max_months then new.needs_assembly:=true; end if;
  -- Coincidencia de texto: es una senal para la asamblea, no una barrera.
  if exists(select from unnest(rule.forbidden_uses) x where new.purpose ilike '%'||x||'%')
   then new.needs_assembly:=true; end if;
 end if;
 new.within_framework:=not new.needs_assembly;
 return new;
end $$;
create trigger framework_guard before insert or update of status on public.requests
 for each row execute function public.framework_guard();

-- approve_quote con respaldo: tarifa minima del reglamento y, si la
-- solicitud excede el marco, acta especifica de asamblea.
-- La firma del tercer parametro es opcional para no romper las llamadas
-- que ya existen en el frontend.
-- La version de dos parametros se retira: con un tercero opcional convivirian
-- dos sobrecargas y Postgres no sabria cual llamar.
drop function if exists public.approve_quote(uuid,integer);
create or replace function public.approve_quote(target_id uuid, fee integer, acta uuid default null)
returns void language plpgsql security definer set search_path='' as $$
declare g text; floor_fee integer; wants_assembly boolean; dsg uuid;
begin
 if fee is null or fee not between 1 and 10000000 then raise exception 'invalid_fee'; end if;
 select d.collective,r.needs_assembly into g,wants_assembly
 from public.requests r join public.designs d on d.id=r.design_id where r.id=target_id;
 if g is null then raise exception 'unavailable'; end if;
 select min_fee into floor_fee from public.sector_rules where collective=g;
 if floor_fee is not null and fee<floor_fee then raise exception 'fee_below_minimum'; end if;
 if coalesce(wants_assembly,false)
  and not exists(select from public.actas where id=acta and collective=g and kind='especifica')
  then raise exception 'assembly_required'; end if;
 if acta is not null and not exists(select from public.actas where id=acta and collective=g)
  then raise exception 'acta_required'; end if;
 update public.requests r set agreed_fee=fee,status='pending'
 from public.designs d,public.ownership o,public.delegates dg
 where r.id=target_id and d.id=r.design_id and d.status='approved' and r.status='pending'
  and r.agreed_fee is null and o.design=d.id and o.creator<>auth.uid()
  and dg.member=auth.uid() and dg.collective=d.collective and r.buyer<>auth.uid();
 if not found then raise exception 'unavailable'; end if;
 insert into public.signatures(request_id,representative,acta_id) values(target_id,auth.uid(),acta);
 -- La hoja de aprobacion es la de anchor.sql con un campo mas: el acta que
 -- respalda la firma. Las hojas emitidas antes de esta migracion usan la
 -- forma de tres campos y siguen siendo validas con su propia preimagen.
 select design_id into dsg from public.requests where id=target_id;
 perform public.record_leaf('approval',target_id,
  concat_ws('|',dsg::text,fee::text,auth.uid()::text,coalesce(acta::text,'')));
end $$;

-- Revocar una licencia. El retiro tambien se ancla: una licencia revocada
-- deja rastro verificable, no desaparece sin mas.
create or replace function public.revoke_license(code uuid, why text, acta uuid default null)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); g text; ts timestamptz;
begin
 select d.collective into g from public.requests r join public.designs d on d.id=r.design_id
 where r.simulated_code=code and r.sample is null;
 if g is null then raise exception 'unavailable'; end if;
 if u is null or not exists(select from public.delegates where member=u and collective=g)
  then raise exception 'unauthorized'; end if;
 insert into public.revocations(license,reason,acta_id,revoked_by)
 values(code,trim(why),acta,u) returning revoked_at into ts;
 perform public.record_leaf('revocation',code,
  concat_ws('|',floor(extract(epoch from ts)*1000)::bigint::text,
   encode(extensions.digest(trim(why),'sha256'),'hex')));
end $$;

-- Acreditar un colectivo. No se expone a la aplicacion: es un acto humano
-- de revision de expediente, y se ejecuta con service_role desde el panel.
create or replace function public.accredit(
 team text, kind_entity text, partida text, powers date,
 fed text default null, bdpi text default null, acta uuid default null)
returns void language plpgsql security definer set search_path='' as $$
begin
 if acta is not null and not exists(select from public.actas where id=acta and collective=team and kind='acreditacion')
  then raise exception 'acta_required'; end if;
 update public.communities set status='accredited', entity=kind_entity, sunarp_partida=partida,
  powers_until=powers, federation=fed, bdpi_code=bdpi, accredited_at=now()
 where name=team;
 if not found then raise exception 'unavailable'; end if;
end $$;

revoke all on function public.register_acta(text,text,text,date,text,text,integer,integer),
 public.set_framework(text,uuid,text[],integer,integer,text[],boolean,boolean,date),
 public.revoke_license(uuid,text,uuid),
 public.accredit(text,text,text,date,text,text,uuid) from public,anon,authenticated;
grant execute on function public.register_acta(text,text,text,date,text,text,integer,integer),
 public.set_framework(text,uuid,text[],integer,integer,text[],boolean,boolean,date),
 public.revoke_license(uuid,text,uuid) to authenticated;
grant execute on function public.accredit(text,text,text,date,text,text,uuid) to service_role;

grant execute on function public.approve_quote(uuid,integer,uuid) to authenticated;
