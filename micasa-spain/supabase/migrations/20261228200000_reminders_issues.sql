-- Zahlungserinnerungen und Schadensmeldungen.
-- Eine Erinnerung gibt immer die Verwaltung frei. "Ich habe überwiesen" ist nur ein Hinweis und ändert keinen Saldo.
-- Bei Schäden an Gemeinschaftsflächen sehen andere Eigentümer Ort, Art, Stand und Antwort, aber nie Text, Foto oder Namen.

alter table public.ownerships add column locale text not null default 'es' check (locale in ('de', 'en', 'es'));
grant insert (locale), update (locale) on public.ownerships to authenticated;

create table public.payment_reminders (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null,
  unit_id uuid not null,
  locale text not null check (locale in ('de', 'en', 'es')),
  amount numeric(12,2) not null check (amount > 0),
  subject text not null check (length(subject) between 1 and 200),
  body text not null check (length(body) between 1 and 4000),
  released_at timestamptz not null default now(),
  -- Höchstens eine Erinnerung je Einheit und Tag
  released_on date not null default current_date,
  created_by uuid default auth.uid() references auth.users on delete set null,
  unique (unit_id, released_on),
  foreign key (unit_id, community_id) references public.units (id, community_id) on delete cascade
);
create table public.payment_notices (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null,
  unit_id uuid not null,
  user_id uuid default auth.uid() references auth.users on delete set null,
  amount numeric(12,2) not null check (amount > 0),
  paid_on date not null check (paid_on <= current_date + 1),
  status text not null default 'open' check (status in ('open', 'confirmed', 'not_found')),
  created_at timestamptz not null default now(),
  foreign key (unit_id, community_id) references public.units (id, community_id) on delete cascade
);
create unique index one_open_notice on public.payment_notices (unit_id) where status = 'open';

create table public.issues (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities on delete cascade,
  -- "apartment" ist privat, alles andere gehört der Gemeinschaft
  place text not null check (place in ('apartment', 'pool', 'elevator', 'stairs', 'garden', 'garage', 'facade', 'other')),
  problem text not null check (problem in ('broken', 'leak', 'light', 'dirt', 'danger', 'other')),
  status text not null default 'new' check (status in ('new', 'progress', 'done')),
  reply_locale text check (reply_locale in ('de', 'en', 'es')),
  reply jsonb not null default '{}' check (jsonb_typeof(reply) = 'object' and length(reply::text) <= 12000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, community_id)
);
create table public.issue_details (
  id uuid primary key,
  community_id uuid not null,
  unit_id uuid references public.units on delete set null,
  user_id uuid references auth.users on delete set null,
  body text not null check (length(body) between 3 and 2000),
  locale text not null check (locale in ('de', 'en', 'es')),
  -- Übersetzungen für die Verwaltung
  texts jsonb not null default '{}' check (jsonb_typeof(texts) = 'object' and length(texts::text) <= 20000),
  photo boolean not null default false,
  created_at timestamptz not null default now(),
  foreign key (id, community_id) references public.issues (id, community_id) on delete cascade
);
create index on public.payment_reminders (community_id, released_at desc);
create index on public.payment_notices (community_id, created_at desc);
create index on public.payment_notices (user_id);
create index on public.issues (community_id, created_at desc);
create index on public.issue_details (community_id);
create index on public.issue_details (unit_id);
create index on public.issue_details (user_id, created_at);

create function private.owns(p_unit uuid, p_day date) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.ownerships where unit_id = p_unit and user_id = auth.uid()
    and p_day between coalesce(valid_from, '-infinity') and coalesce(valid_to, 'infinity'))
$$;
create function private.touch_issue() returns trigger language plpgsql set search_path = '' as $$ begin new.updated_at := now(); return new; end $$;
create trigger touch before update on public.issues for each row execute function private.touch_issue();
do $$ declare t text; begin
  foreach t in array array['payment_reminders', 'payment_notices', 'issues'] loop
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function private.community_audit()', t);
  end loop;
end $$;

-- Legt Meldung und private Einzelheiten zusammen an.
create function public.report_issue(p_community uuid, p_unit uuid, p_place text, p_problem text, p_body text, p_locale text, p_photo boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if auth.uid() is null or not private.mfa_ok() or p_community not in (select private.my_communities()) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if p_unit is not null and not exists (select 1 from public.units where id = p_unit and community_id = p_community and private.owns(p_unit, current_date)) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if p_unit is null and p_place = 'apartment' then raise exception 'forbidden' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 3));
  if (select count(*) from public.issue_details where user_id = auth.uid() and created_at > now() - interval '1 day') >= 10 then raise exception 'issue_limit' using errcode = 'P0001'; end if;
  insert into public.issues (community_id, place, problem) values (p_community, p_place, p_problem) returning id into v;
  insert into public.issue_details (id, community_id, unit_id, user_id, body, locale, photo) values (v, p_community, p_unit, auth.uid(), trim(p_body), p_locale, p_photo);
  return v;
end $$;

-- ---------- Rechte ----------
do $$ declare t text; begin
  foreach t in array array['payment_reminders', 'payment_notices', 'issues', 'issue_details'] loop
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy mfa on public.%I as restrictive for all to authenticated using ((select private.mfa_ok())) with check ((select private.mfa_ok()))', t);
    execute format('create policy manage_read on public.%I for select to authenticated using (community_id in (select private.managed()))', t);
  end loop;
end $$;
grant insert (id, community_id, unit_id, locale, amount, subject, body) on public.payment_reminders to authenticated;
grant insert (id, community_id, unit_id, amount, paid_on), update (status) on public.payment_notices to authenticated;
grant update (status, reply_locale, reply) on public.issues to authenticated;
grant update (texts) on public.issue_details to authenticated;

create policy release on public.payment_reminders for insert to authenticated with check (community_id in (select private.managed()));
create policy own on public.payment_reminders for select to authenticated using (private.owns(unit_id, released_on));
create policy own on public.payment_notices for select to authenticated using (private.owns(unit_id, created_at::date));
create policy report on public.payment_notices for insert to authenticated with check (user_id = (select auth.uid()) and private.owns(unit_id, current_date));
create policy settle on public.payment_notices for update to authenticated using (status = 'open' and community_id in (select private.managed())) with check (community_id in (select private.managed()));
create policy own on public.issue_details for select to authenticated using (user_id = (select auth.uid()));
create policy translate on public.issue_details for update to authenticated using (community_id in (select private.managed())) with check (community_id in (select private.managed()));
create policy member on public.issues for select to authenticated using (
  (place <> 'apartment' and community_id in (select private.my_communities())) or id in (select d.id from public.issue_details d where d.user_id = (select auth.uid())));
create policy answer on public.issues for update to authenticated using (community_id in (select private.managed())) with check (community_id in (select private.managed()));

revoke execute on function private.owns(uuid, date), private.touch_issue() from public;
grant execute on function private.owns(uuid, date) to authenticated;
revoke execute on function public.report_issue(uuid, uuid, text, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.report_issue(uuid, uuid, text, text, text, text, boolean) to authenticated;

-- Fotos: eines je Meldung. Hochladen darf nur, wer gemeldet hat; ansehen außerdem die Verwaltung. Das regeln die Rechte von issue_details.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('issues', 'issues', false, 3145728, array['image/jpeg']) on conflict (id) do nothing;
create policy issue_photo_read on storage.objects for select to authenticated
  using (bucket_id = 'issues' and (select private.mfa_ok()) and exists (select 1 from public.issue_details d where d.photo and objects.name = d.community_id || '/' || d.id || '.jpg'));
create policy issue_photo_add on storage.objects for insert to authenticated
  with check (bucket_id = 'issues' and (select private.mfa_ok()) and exists (select 1 from public.issue_details d where d.photo and d.user_id = (select auth.uid()) and objects.name = d.community_id || '/' || d.id || '.jpg'));
