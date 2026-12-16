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
