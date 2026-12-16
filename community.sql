create table public.communities (
 name text primary key check(length(name) between 2 and 80),
 founder uuid not null references auth.users, practice boolean not null,
 direct boolean not null default false, unique(founder,practice)
);
create table public.memberships (
 community text references public.communities(name), person uuid references auth.users,
 alias text not null check(length(alias) between 2 and 60),
 state text not null default 'pending' check(state in ('pending','approved','rejected')),
 primary key(community,person)
);
create table public.signatures (
 request_id uuid primary key references public.requests on delete cascade,
 representative uuid not null references auth.users,
 proposed_at timestamptz default now(), author_id uuid references auth.users,
 author_at timestamptz
);
alter table public.communities enable row level security;
alter table public.memberships enable row level security;
alter table public.signatures enable row level security;
revoke all on public.communities,public.memberships,public.signatures from anon,authenticated;

create function public.community_action(op text, team text, label text default '', person_id uuid default null, enabled boolean default false, piece uuid default null)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); g text:=trim(team); rep boolean; auto boolean;
begin
 if u is null then raise exception 'unauthorized';end if;
 select exists(select from public.delegates where member=u and collective=g) into rep;
 if op='create' then
  if length(g) not between 2 and 40 or lower(g) like 'demo%' then raise exception 'invalid_name';end if;
  if enabled then g:='Demo · '||g||' · '||left(gen_random_uuid()::text,8);end if;
  if exists(select from public.delegates where collective=g) or (enabled and exists(select from public.designs where collective=g)) then raise exception 'reserved';end if;
  insert into public.communities(name,founder,practice) values(g,u,enabled);
  if enabled then insert into public.delegates(member,collective) values(u,g);end if;
 elsif op='join' then
  if rep or not exists(select from public.delegates where collective=g) then raise exception 'unavailable';end if;
  insert into public.memberships(community,person,alias) values(g,u,trim(label));
 elsif op='member' and rep and person_id<>u then
  update public.memberships set state=case when enabled then 'approved' else 'rejected' end where person=person_id and community=g;
  if not found then raise exception 'unavailable';end if;
 elsif op='policy' and rep then
  update public.communities set direct=enabled where name=g;
 elsif op='route' and exists(select from public.memberships where community=g and person=u and state='approved') then
  select direct into auto from public.communities where name=g;
  update public.designs d set collective=g,status=case when auto then 'approved' else 'pending' end
  from public.ownership o where d.id=piece and o.design=d.id and o.creator=u and d.status='pending' and d.consent;
  if not found then raise exception 'unavailable';end if;
 else raise exception 'unauthorized';end if;
end $$;

create function public.publish_member() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from public.communities where name=new.collective) then
  if not exists(select from public.memberships where community=new.collective and person=auth.uid() and state='approved') then raise exception 'membership_required';end if;
  if (select direct from public.communities where name=new.collective) then
   update public.designs set status='approved' where id=new.id and consent;
  end if;
 end if;
 return new;
end $$;
create trigger publish_member after insert on public.designs for each row execute function public.publish_member();

create function public.family_work() returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object(
 'teams',(select jsonb_agg(jsonb_build_object('name',c.name,'direct',c.direct,'state',m.state,'active',exists(select from public.delegates where collective=c.name)) order by c.name)
 from public.communities c left join public.memberships m on m.community=c.name and m.person=auth.uid()
 where c.founder=auth.uid() or exists(select from public.delegates where collective=c.name)),
 'people',(select jsonb_agg(m) from public.memberships m join public.delegates g on g.collective=m.community and g.member=auth.uid()),
 'pieces',(select jsonb_agg(jsonb_build_object('id',d.id,'title',d.title,'collective',d.collective,'status',d.status)) from public.designs d join public.ownership o on o.design=d.id where o.creator=auth.uid()),
 'offers',(select jsonb_agg((to_jsonb(r)-'buyer'-'contact')||jsonb_build_object('title',d.title,'collective',d.collective))
 from public.requests r join public.designs d on d.id=r.design_id join public.ownership o on o.design=d.id
 where o.creator=auth.uid() and r.buyer<>auth.uid() and r.agreed_fee is not null),
 'orders',(select jsonb_agg(jsonb_build_object('id',id,'status',status,'fee',agreed_fee)) from public.requests where buyer=auth.uid() and sample is null)
);
$$;

create function public.two_keys() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.design_id is null then return new;end if;
 if exists(select from public.ownership o where o.design=new.design_id and o.creator=new.buyer) or exists(select from public.delegates g join public.designs d on d.collective=g.collective where d.id=new.design_id and g.member=new.buyer) then raise exception 'separate_buyer';end if;
 if new.status='approved' and not exists(select from public.signatures s join public.ownership o on o.design=new.design_id and o.creator=s.author_id where s.request_id=new.id and s.author_id<>s.representative) then raise exception 'two_keys_required';end if;
 return new;
end $$;
create trigger two_keys before insert or update of status on public.requests for each row execute function public.two_keys();

create or replace function public.approve_quote(target_id uuid,fee integer) returns void language plpgsql security definer set search_path='' as $$
begin
 if fee is null or fee not between 1 and 10000000 then raise exception 'invalid_fee';end if;
 update public.requests r set agreed_fee=fee,status='pending'
 from public.designs d,public.ownership o,public.delegates g
 where r.id=target_id and d.id=r.design_id and d.status='approved' and r.status='pending' and r.agreed_fee is null
 and o.design=d.id and o.creator<>auth.uid() and g.member=auth.uid() and g.collective=d.collective and r.buyer<>auth.uid();
 if not found then raise exception 'unavailable';end if;
 insert into public.signatures(request_id,representative) values(target_id,auth.uid());
end $$;

create function public.author_reply(target_id uuid,accept boolean) returns void language plpgsql security definer set search_path='' as $$
declare v text:=case when accept then 'approved' else 'rejected' end;
begin
 perform 1 from public.requests r join public.ownership o on o.design=r.design_id join public.signatures s on s.request_id=r.id
 where r.id=target_id and r.status='pending' and o.creator=auth.uid() and s.representative<>auth.uid() and r.buyer<>auth.uid() for update of r;
 if not found then raise exception 'unavailable';end if;
 update public.signatures set author_id=auth.uid(),author_at=now() where request_id=target_id;
 update public.requests set status=v where id=target_id;
 insert into public.decisions(target,reviewer,verdict) values(target_id,auth.uid(),v);
end $$;
revoke all on function public.family_work(),public.author_reply(uuid,boolean),public.community_action(text,text,text,uuid,boolean,uuid) from public,anon;
grant execute on function public.family_work(),public.author_reply(uuid,boolean),public.community_action(text,text,text,uuid,boolean,uuid) to authenticated;
