create table public.designs (
 id uuid primary key, title text not null check(length(trim(title)) between 1 and 80),
 collective text not null check(length(trim(collective)) between 1 and 80),
 region text not null check(length(region) between 1 and 50),
 technique text not null check(technique in ('Bordado','Tejido','Pintura')),
 price integer not null check(price between 1 and 100000),
 story text not null check(length(story)<=600),
 photo text not null check(photo like 'data:image/jpeg;base64,%' and length(photo) between 100 and 1200000),
 voice text check(voice like 'data:audio/%;base64,%' and length(voice)<=1000000),
 consent boolean not null check(consent), voice_permission boolean not null check(voice is null or voice_permission),
 status text default 'pending' not null check(status in ('pending','approved','rejected')),
 created_at timestamptz default now()
);
alter table public.designs enable row level security;
revoke all on public.designs from anon, authenticated;
grant select, insert(id,title,collective,region,technique,price,story,photo,voice,consent,voice_permission) on public.designs to anon;
create policy catalog on public.designs for select to anon using(status='approved');
create policy submit on public.designs for insert to anon with check(status='pending' and consent);

create table public.requests(id uuid primary key, design_id uuid references public.designs(id), company text not null check(length(company) between 2 and 100), contact text not null check(length(contact) between 5 and 160), purpose text not null check(length(purpose) between 4 and 500), created_at timestamptz default now());
alter table public.requests enable row level security;
revoke all on public.requests from anon, authenticated;
grant insert(id,design_id,company,contact,purpose) on public.requests to anon;
create policy request on public.requests for insert to anon with check(exists(select 1 from public.designs where id=design_id and status='approved'));
alter table public.designs alter column price drop not null;
revoke insert on public.requests from anon;
drop policy request on public.requests;
alter table public.requests
 add column buyer uuid default auth.uid() references auth.users on delete cascade,
 add column sector text check(length(trim(sector)) between 2 and 80),
 add column profile text check(profile in ('MYPE','Mediana','Retail')),
 add column units integer check(units>0),
 add column months integer check(months>0),
 add column territory text check(length(trim(territory)) between 2 and 100),
 add column sample text check(sample ~ '^demo[0-5]$');
grant select on public.requests to authenticated;
grant insert(id,design_id,sample,company,contact,purpose,sector,profile,units,months,territory) on public.requests to authenticated;
grant select on public.designs to authenticated;
alter policy catalog on public.designs to anon,authenticated;
create policy own_requests on public.requests for select to authenticated using(buyer=(select auth.uid()));
create policy buyer_insert on public.requests for insert to authenticated with check(
buyer=(select auth.uid()) and contact=(select auth.jwt()->>'email')
and profile is not null and units is not null and months is not null and territory is not null and sector is not null
and length(trim(company))>=2 and length(trim(purpose))>=4 and
((sample is not null and design_id is null) or (sample is null and exists(select from public.designs where id=design_id and status='approved'))));
create table public.delegates(member uuid references auth.users on delete cascade, collective text, primary key(member,collective));
create table public.ownership(design uuid primary key references public.designs on delete cascade, creator uuid references auth.users on delete set null);
create table public.decisions(target uuid primary key, reviewer uuid not null, verdict text not null, decided_at timestamptz default now());
create table public.registration_limits(bucket text primary key, hits integer not null);
alter table public.delegates enable row level security;
alter table public.ownership enable row level security;
alter table public.decisions enable row level security;
alter table public.registration_limits enable row level security;
revoke all on public.delegates,public.ownership,public.decisions,public.registration_limits from anon,authenticated;
create function public.allow_registration(k text) returns boolean language sql security definer set search_path='' as $$
insert into public.registration_limits values(k,1) on conflict(bucket) do update set hits=public.registration_limits.hits+1 returning hits<=12;
$$;
revoke all on function public.allow_registration(text) from public,anon,authenticated;
grant execute on function public.allow_registration(text) to service_role;
revoke insert(id,title,collective,region,technique,price,story,photo,voice,consent,voice_permission) on public.designs from anon;
grant insert(id,title,collective,region,technique,price,story,photo,voice,consent,voice_permission) on public.designs to authenticated;
alter policy submit on public.designs to authenticated;
create function public.record_creator() returns trigger language plpgsql security definer set search_path='' as $$
begin insert into public.ownership values(new.id,auth.uid());return new;end $$;
create trigger capture_creator after insert on public.designs for each row execute function public.record_creator();
alter table public.requests add column status text not null default 'pending';
create function public.my_work() returns jsonb language sql security definer set search_path='' as $$
select jsonb_build_object(
'mine',(select jsonb_object_agg(d.id,d.status) from public.designs d join public.ownership o on o.design=d.id where o.creator=auth.uid()),
'groups',(select jsonb_agg(collective) from public.delegates where member=auth.uid()),
'designs',(select jsonb_agg(d) from public.designs d join public.delegates g using(collective) join public.ownership o on o.design=d.id where g.member=auth.uid() and o.creator<>auth.uid() and d.status='pending'),
'requests',(select jsonb_agg((to_jsonb(r)-'contact'-'buyer')||jsonb_build_object('title',d.title,'collective',d.collective)) from public.requests r join public.designs d on d.id=r.design_id join public.delegates g using(collective) where g.member=auth.uid() and r.buyer<>auth.uid() and r.status='pending' and d.status='approved'));
$$;
create function public.decide(target_id uuid,kind text,accept boolean) returns void language plpgsql security definer set search_path='' as $$
declare v text:=case when accept then 'approved' else 'rejected' end;
begin
if kind='design' then
update public.designs d set status=v from public.delegates g,public.ownership o where d.id=target_id and d.status='pending' and o.design=d.id and o.creator<>auth.uid() and g.collective=d.collective and g.member=auth.uid();
elsif kind='request' then
update public.requests r set status=v from public.designs d,public.delegates g where r.id=target_id and r.design_id=d.id and r.status='pending' and d.status='approved' and r.buyer<>auth.uid() and g.collective=d.collective and g.member=auth.uid();
else raise exception 'invalid';end if;
if not found then raise exception 'unavailable';end if;
insert into public.decisions(target,reviewer,verdict) values(target_id,auth.uid(),v);
end $$;
revoke all on function public.my_work(),public.decide(uuid,text,boolean) from public,anon;
grant execute on function public.my_work(),public.decide(uuid,text,boolean) to authenticated;
