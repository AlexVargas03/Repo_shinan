-- Anclaje de consentimiento. Aplicar despues de schema.sql y community.sql.
-- La cadena actua de notario: publica solo raices de Merkle. Ningun dato
-- personal sale de Postgres, y el registro sigue siendo borrable.

create extension if not exists pgcrypto with schema extensions;

-- Debe coincidir byte a byte con leafHash() en anchor.js.
-- 0x00 separa el dominio de hoja del de nodo interno (0x01), de modo que un
-- nodo interno nunca es una hoja valida (segunda preimagen).
create or replace function public.leaf_hash(kind text, subject uuid, payload text)
returns bytea language sql immutable set search_path='' as $$
 select extensions.digest(
  '\x00'::bytea || convert_to('shinan.v1|'||kind||'|'||subject::text||'|'||payload,'UTF8'),
  'sha256');
$$;

create table public.anchors(
 id bigserial primary key,
 root bytea not null check(length(root)=32),
 chain_id integer not null,
 tx_hash text unique check(tx_hash ~ '^0x[a-f\d]{64}$'),
 mined_at timestamptz,
 created_at timestamptz default now()
);

create table public.consent_leaves(
 id bigserial primary key,
 kind text not null check(kind in ('approval','author_reply','license','license_public','revocation')),
 subject uuid not null,
 leaf bytea not null unique check(length(leaf)=32),
 proof jsonb,
 anchor_id bigint references public.anchors on delete set null,
 created_at timestamptz default now()
);

-- Las pendientes se consultan en cada corrida del anclaje: un fallo no pierde
-- nada, la siguiente corrida las recoge junto con las nuevas.
create index pendientes on public.consent_leaves(id) where anchor_id is null;
create index por_sujeto on public.consent_leaves(subject);

alter table public.anchors enable row level security;
alter table public.consent_leaves enable row level security;

-- Las anclas son publicas a proposito: sin la raiz nadie puede verificar.
create policy anclas_publicas on public.anchors for select to anon,authenticated using(true);

-- Las hojas no se exponen en bloque: se llega a ellas por verify_simulation,
-- que ya filtra lo que puede hacerse publico de cada solicitud.
revoke all on public.consent_leaves from anon,authenticated;
revoke all on public.anchors from anon,authenticated;
grant select on public.anchors to anon,authenticated;

-- La Edge Function se conecta como service_role: necesita los permisos de
-- forma explicita. No alcanza con no haberselos revocado, porque los
-- privilegios por defecto de Supabase pueden no cubrir tablas nuevas.
grant select,insert,update,delete on public.consent_leaves,public.anchors to service_role;
grant usage,select on sequence public.consent_leaves_id_seq,public.anchors_id_seq to service_role;

-- Preimagen publica de una licencia: solo campos que la pagina de
-- verificacion ya muestra. Deliberadamente excluye el importe acordado, que
-- sigue siendo privado entre comprador y colectivo.
-- Los instantes van en milisegundos epoch, no en texto ISO: evita que un
-- cambio de formato o de precision rompa pruebas ya emitidas.
create or replace function public.public_payload(r public.requests)
returns text language sql immutable set search_path='' as $$
 select concat_ws('|', coalesce(r.design_id::text,''), r.units::text, r.months::text,
  floor(extract(epoch from r.accepted_at)*1000)::bigint::text,
  floor(extract(epoch from r.expires_at)*1000)::bigint::text);
$$;

-- Registro de una hoja. Idempotente: la misma evidencia no se ancla dos veces.
create or replace function public.record_leaf(k text, s uuid, payload text)
returns void language sql security definer set search_path='' as $$
 insert into public.consent_leaves(kind,subject,leaf)
 values(k,s,public.leaf_hash(k,s,payload))
 on conflict(leaf) do nothing;
$$;

-- verify_simulation extendida: agrega prueba, raiz y transaccion.
-- 'anchor' queda null mientras la hoja esta pendiente, y el cliente lo
-- muestra como "pendiente de anclaje", nunca como verificado.
create or replace function public.verify_simulation(code uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('sample',r.sample,'design',r.design_id,'title',d.title,'collective',d.collective,
 'company',case when r.sample is null then r.company end,'units',r.units,'months',r.months,
 'start',r.accepted_at,'end',r.expires_at,'active',now()>=r.accepted_at and now()<r.expires_at,
 'anchor',(select jsonb_build_object('leaf',encode(c.leaf,'hex'),'proof',c.proof,
    'root',encode(a.root,'hex'),'tx',a.tx_hash,'chain',a.chain_id,'at',a.mined_at,
    'kind',c.kind,'subject',c.subject,'preimage',public.public_payload(r))
   from public.consent_leaves c join public.anchors a on a.id=c.anchor_id
   where c.subject=r.simulated_code and c.kind='license_public' and a.tx_hash is not null))
 from public.requests r left join public.designs d on d.id=r.design_id
 where r.simulated_code=code and (r.sample is not null or (d.status='approved' and r.status='approved'));
$$;

revoke all on function public.record_leaf(text,uuid,text) from public,anon,authenticated;
grant execute on function public.verify_simulation(uuid) to anon,authenticated;

-- Vector de paridad JS/SQL. Debe dar exactamente el hash de abajo, que es el
-- que produce leafHash() en anchor.js. Si difiere, no anclar: las pruebas
-- emitidas no verificarian en el cliente.
do $$
declare h text;
begin
 select encode(public.leaf_hash('license','3f2504e0-4f89-41d3-9a0c-0305e82c3301',
  'a1b2c3d4-0000-4000-8000-000000000001|1900|12|7c9e6679-7425-40de-944b-e07fc1f90ae7'),'hex') into h;
 if h <> 'e790f418ae4519e3a380acaa0d3ff72b7a01428190dc97b5820ed6aaf370fc5f' then
  raise exception 'leaf_hash no coincide con anchor.js: %',h;
 end if;
 raise notice 'paridad JS/SQL verificada';
end $$;

-- simulate_checkout con el registro de la hoja. Cuerpo identico al de
-- schema.sql salvo el perform final: la evidencia se graba en la misma
-- transaccion que emite el codigo, asi no existe licencia sin hoja.
create or replace function public.simulate_checkout(target_id uuid,fee integer,accepted boolean) returns uuid
language plpgsql security definer set search_path='' set timezone='America/Lima' as $$
declare r public.requests; g text; code uuid;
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
 end if;
 code:=gen_random_uuid();
 -- returning repuebla r con accepted_at y expires_at ya calculados, que la
 -- hoja publica necesita como parte de su preimagen.
 update public.requests set agreed_fee=fee,simulated_code=code,accepted_at=now(),expires_at=now()+make_interval(months=>r.months)
  where id=r.id returning * into r;
 -- Las muestras demo no se anclan: no representan consentimiento real.
 if r.sample is null then
  perform public.record_leaf('license',r.id,
   r.design_id::text||'|'||fee::text||'|'||r.months::text||'|'||code::text);
  -- Hoja publica: su preimagen es exactamente lo que muestra la pagina de
  -- verificacion, para que cualquiera pueda recalcularla sin conocer el importe.
  perform public.record_leaf('license_public',code,public.public_payload(r));
 end if;
 return code;
end $$;

revoke all on function public.simulate_checkout(uuid,integer,boolean) from public,anon,authenticated;
grant execute on function public.simulate_checkout(uuid,integer,boolean) to authenticated;

-- Las dos autorizaciones que preceden a la licencia. Cuerpos identicos a los
-- de community.sql salvo el perform final: quedan en la misma transaccion que
-- la decision, asi no puede existir una aprobacion sin su hoja.
-- El uuid de quien decide entra en la preimagen, no en la cadena: la hoja
-- prueba quien autorizo sin publicarlo.
create or replace function public.approve_quote(target_id uuid,fee integer) returns void language plpgsql security definer set search_path='' as $$
declare dsg uuid;
begin
 if fee is null or fee not between 1 and 10000000 then raise exception 'invalid_fee';end if;
 update public.requests r set agreed_fee=fee,status='pending'
 from public.designs d,public.ownership o,public.delegates g
 where r.id=target_id and d.id=r.design_id and d.status='approved' and r.status='pending' and r.agreed_fee is null
 and o.design=d.id and o.creator<>auth.uid() and g.member=auth.uid() and g.collective=d.collective and r.buyer<>auth.uid();
 if not found then raise exception 'unavailable';end if;
 insert into public.signatures(request_id,representative) values(target_id,auth.uid());
 select design_id into dsg from public.requests where id=target_id;
 perform public.record_leaf('approval',target_id,
  dsg::text||'|'||fee::text||'|'||auth.uid()::text);
end $$;

create or replace function public.author_reply(target_id uuid,accept boolean) returns void language plpgsql security definer set search_path='' as $$
declare v text:=case when accept then 'approved' else 'rejected' end;
begin
 perform 1 from public.requests r join public.ownership o on o.design=r.design_id join public.signatures s on s.request_id=r.id
 where r.id=target_id and r.status='pending' and o.creator=auth.uid() and s.representative<>auth.uid() and r.buyer<>auth.uid() for update of r;
 if not found then raise exception 'unavailable';end if;
 update public.signatures set author_id=auth.uid(),author_at=now() where request_id=target_id;
 update public.requests set status=v where id=target_id;
 insert into public.decisions(target,reviewer,verdict) values(target_id,auth.uid(),v);
 -- Se ancla tambien el rechazo: que una autora dijera que no, y cuando, es
 -- evidencia tan relevante como el si.
 perform public.record_leaf('author_reply',target_id,v||'|'||auth.uid()::text);
end $$;

revoke all on function public.approve_quote(uuid,integer),public.author_reply(uuid,boolean) from public,anon;
grant execute on function public.approve_quote(uuid,integer),public.author_reply(uuid,boolean) to authenticated;
