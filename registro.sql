-- Registro publico del colectivo. Aplicar despues de acreditacion.sql.
--
-- El acta y el reglamento ya se anclaban, pero no se veian en ninguna parte:
-- quien escaneaba un QR veia la licencia y nada del acuerdo que la sostiene.
-- Este archivo no cambia ningun dato ni ninguna regla. Solo abre una lectura
-- publica de lo que ya esta anclado, con su prueba de Merkle, para que la
-- comprobacion pueda hacerse en el navegador de quien consulta.
--
-- Lo que NO se publica: quien registro cada acta, los nombres de los
-- asistentes, el importe acordado de una licencia y el motivo escrito de una
-- revocacion. De esos dos ultimos sale solo lo que ya estaba en la preimagen.


-- 1. Prueba de una hoja concreta -------------------------------------------
-- Se busca por el hash y no por (kind,subject): un mismo sujeto puede tener
-- varias hojas del mismo tipo (un reglamento reformado, por ejemplo) y la
-- unica que interesa es la que corresponde a lo que la pagina esta mostrando.
-- Si el dato mostrado no es el anclado, no hay fila y la pagina lo dice.
create or replace function public.leaf_anchor(k text, s uuid, pre text)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('leaf',encode(c.leaf,'hex'),'proof',c.proof,
  'root',encode(a.root,'hex'),'tx',a.tx_hash,'chain',a.chain_id,'at',a.mined_at,
  'kind',c.kind,'subject',c.subject,'preimage',pre)
 from public.consent_leaves c join public.anchors a on a.id=c.anchor_id
 where c.leaf=public.leaf_hash(k,s,pre) and a.tx_hash is not null;
$$;

-- 2. Preimagenes. Deben reproducir byte a byte las de acreditacion.sql ------
-- Si alguna de las dos cambia, registro.pgtest.mjs falla: una preimagen que
-- no coincide no es un detalle estetico, deja la prueba sin verificar.
create or replace function public.acta_preimage(a public.actas)
returns text language sql immutable set search_path='' as $$
 select concat_ws('|',a.kind,a.number,a.held_on::text,
  encode(a.file_hash,'hex'),a.certified_by);
$$;

create or replace function public.framework_preimage(s public.sector_rules)
returns text language sql immutable set search_path='' as $$
 select concat_ws('|',array_to_string(s.blocked,','),coalesce(s.min_fee::text,''),
  coalesce(s.max_months::text,''),array_to_string(s.forbidden_uses,','),
  s.attribution_required::text,s.sublicense_allowed::text,
  coalesce(s.valid_until::text,''));
$$;

-- 3. Ficha publica del colectivo -------------------------------------------
-- Solo para colectivos con obra publicada: la funcion acompana al catalogo,
-- no es un directorio de las comunidades que usan la plataforma.
-- La tarifa minima si se publica, a diferencia del importe de cada licencia:
-- es una regla que la asamblea fijo, entra en la preimagen del reglamento y
-- sin ella la prueba no se podria recalcular. Publicarla ademas protege: un
-- comprador no puede alegar que no conocia el piso.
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

-- 4. La revocacion deja de ser invisible -----------------------------------
-- Cuerpo identico al de anchor.sql salvo dos cosas: una licencia revocada ya
-- no se declara vigente, y se expone la hoja de revocacion con su prueba.
-- Del motivo sale solo su hash, que es lo que se anclo: basta para comprobar
-- el registro sin publicar lo que el colectivo escribio sobre un comprador.
create or replace function public.verify_simulation(code uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('sample',r.sample,'design',r.design_id,'title',d.title,'collective',d.collective,
 'company',case when r.sample is null then r.company end,'units',r.units,'months',r.months,
 'start',r.accepted_at,'end',r.expires_at,
 'active',now()>=r.accepted_at and now()<r.expires_at
  and not exists(select from public.revocations v where v.license=r.simulated_code),
 'revoked',(select jsonb_build_object('at',v.revoked_at,
    'anchor',public.leaf_anchor('revocation',r.simulated_code,
     concat_ws('|',floor(extract(epoch from v.revoked_at)*1000)::bigint::text,
      encode(extensions.digest(trim(v.reason),'sha256'),'hex'))))
   from public.revocations v where v.license=r.simulated_code),
 'anchor',(select jsonb_build_object('leaf',encode(c.leaf,'hex'),'proof',c.proof,
    'root',encode(a.root,'hex'),'tx',a.tx_hash,'chain',a.chain_id,'at',a.mined_at,
    'kind',c.kind,'subject',c.subject,'preimage',public.public_payload(r))
   from public.consent_leaves c join public.anchors a on a.id=c.anchor_id
   where c.subject=r.simulated_code and c.kind='license_public' and a.tx_hash is not null))
 from public.requests r left join public.designs d on d.id=r.design_id
 where r.simulated_code=code and (r.sample is not null or (d.status='approved' and r.status='approved'));
$$;

-- 5. Permisos --------------------------------------------------------------
-- leaf_anchor no se expone: se llega a ella por las dos funciones de arriba,
-- que ya deciden que puede hacerse publico.
revoke all on function public.leaf_anchor(text,uuid,text),
 public.acta_preimage(public.actas),
 public.framework_preimage(public.sector_rules),
 public.collective_record(text) from public,anon,authenticated;
grant execute on function public.collective_record(text) to anon,authenticated;
grant execute on function public.verify_simulation(uuid) to anon,authenticated;
