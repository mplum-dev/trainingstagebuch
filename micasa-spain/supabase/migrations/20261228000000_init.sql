-- MiCasa Spain: Grundschema. Jede Tabelle gehört genau einem Nutzer (user_id) und ist per RLS geschützt.

create type public.plan as enum ('free', 'premium', 'premium_plus');

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null default '' check (length(full_name) <= 120),
  locale text not null default 'de' check (locale in ('de', 'en', 'es')),
  tax_country text not null default 'DE' check (tax_country ~ '^[A-Z]{2}$'),
  ai_consent_at timestamptz,
  email_reminders boolean not null default false,
  retention_months int check (retention_months between 1 and 240),
  created_at timestamptz not null default now()
);

-- Abos schreibt ausschließlich der Server (Stripe-Webhook mit Service-Rolle).
create table public.subscriptions (
  user_id uuid primary key references auth.users on delete cascade,
  plan public.plan not null default 'free',
  status text not null default 'active',
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);

create table public.properties (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (length(name) between 1 and 120),
  address text not null default '' check (length(address) <= 300),
  municipality text not null default '' check (length(municipality) <= 120),
  purchase_date date,
  purchase_price numeric(14,2) check (purchase_price >= 0),
  market_value numeric(14,2) check (market_value >= 0),
  cadastral_reference text not null default '' check (length(cadastral_reference) <= 30),
  cadastral_value numeric(14,2) check (cadastral_value >= 0),
  cadastral_revision_year int check (cadastral_revision_year between 1900 and 2100),
  ownership_percent numeric(6,3) not null default 100 check (ownership_percent > 0 and ownership_percent <= 100),
  size_sqm numeric(8,1) check (size_sqm > 0),
  ownership_structure text not null default 'sole' check (ownership_structure in ('sole', 'joint', 'company')),
  rental_status text not null default 'own_use' check (rental_status in ('own_use', 'mixed', 'rented')),
  manager_contact text not null default '' check (length(manager_contact) <= 500),
  community_contact text not null default '' check (length(community_contact) <= 500),
  image_path text unique check (image_path like user_id::text || '/%'),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  property_id uuid,
  title text not null check (length(title) between 1 and 200),
  file_path text not null unique,
  mime_type text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 10485760),
  category text not null default 'other' check (category in ('tax', 'community', 'insurance', 'utilities', 'contract', 'invoice', 'official', 'other')),
  analysis jsonb,
  analysis_status text not null default 'none' check (analysis_status in ('none', 'running', 'done', 'failed')),
  analysis_locale text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  check (file_path like user_id::text || '/%'),
  foreign key (property_id, user_id) references public.properties (id, user_id) on delete set null (property_id)
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  property_id uuid,
  document_id uuid,
  title text not null check (length(title) between 1 and 200),
  notes text not null default '' check (length(notes) <= 2000),
  category text not null default 'other' check (category in ('tax', 'community', 'insurance', 'utilities', 'vehicle', 'appointment', 'other')),
  due_date date,
  amount numeric(12,2) check (amount >= 0),
  remind_days int not null default 14 check (remind_days between 0 and 365),
  source_key text,
  done_at timestamptz,
  email_reminded_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, source_key),
  foreign key (property_id, user_id) references public.properties (id, user_id) on delete set null (property_id),
  foreign key (document_id, user_id) references public.documents (id, user_id) on delete set null (document_id)
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  property_id uuid,
  document_id uuid,
  title text not null default '' check (length(title) <= 200),
  category text not null check (category in ('community', 'tax', 'insurance', 'electricity', 'water', 'internet', 'maintenance', 'mortgage', 'other')),
  amount numeric(12,2) not null check (amount > 0),
  spent_on date not null,
  created_at timestamptz not null default now(),
  foreign key (property_id, user_id) references public.properties (id, user_id) on delete set null (property_id),
  foreign key (document_id, user_id) references public.documents (id, user_id) on delete set null (document_id)
);

create table public.tax_declarations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  property_id uuid not null,
  tax_year int not null check (tax_year between 2000 and 2100),
  step int not null default 0 check (step between 0 and 20),
  input jsonb not null default '{}',
  result jsonb,
  rules_version text,
  status text not null default 'draft' check (status in ('draft', 'prepared', 'filed')),
  proof_document_id uuid,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_id, property_id, tax_year),
  foreign key (property_id, user_id) references public.properties (id, user_id) on delete cascade,
  foreign key (proof_document_id, user_id) references public.documents (id, user_id) on delete set null (proof_document_id)
);

-- Zählt KI-Analysen je Monat. Nur der Server schreibt.
create table public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  document_id uuid,
  created_at timestamptz not null default now()
);

-- Protokoll ohne Inhalte: wer hat wann welche Zeile wie geändert.
create table public.audit_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  action text not null,
  entity text not null,
  entity_id uuid,
  created_at timestamptz not null default now()
);

create index on public.properties (user_id);
create index on public.documents (user_id, created_at desc);
create index on public.documents (property_id);
create index on public.tasks (user_id, due_date);
create index on public.tasks (due_date) where done_at is null and email_reminded_at is null;
create index on public.expenses (user_id, spent_on desc);
create index on public.tax_declarations (property_id);
create index on public.ai_usage (user_id, created_at);
create index on public.audit_log (user_id, created_at desc);

-- ---------- Funktionen ----------
create schema if not exists private;
grant usage on schema private to authenticated, service_role;

create function private.plan_of(uid uuid) returns public.plan
language sql stable security definer set search_path = '' as $$
  select coalesce((select s.plan from public.subscriptions s
    where s.user_id = uid and s.status in ('active', 'trialing', 'past_due')), 'free'::public.plan)
$$;

-- Wer eine Zwei-Faktor-Anmeldung eingerichtet hat, kommt ohne zweiten Faktor nicht an die Daten.
create function private.mfa_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
$$;

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare loc text := new.raw_user_meta_data ->> 'locale';
begin
  insert into public.profiles (id, full_name, locale)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120),
    case when loc in ('de', 'en', 'es') then loc else 'de' end);
  insert into public.subscriptions (user_id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- Tarifgrenzen gelten in der Datenbank, nicht nur in der Oberfläche. Werte wie in src/lib/plans.ts.
create function private.enforce_limits() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p public.plan; used bigint; cap bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  p := private.plan_of(new.user_id);
  if tg_table_name = 'properties' then
    if p <> 'premium_plus' and (select count(*) from public.properties where user_id = new.user_id) >= 1 then
      raise exception 'limit_properties' using errcode = 'P0001';
    end if;
  elsif tg_table_name = 'documents' then
    cap := case p when 'free' then 52428800 when 'premium' then 1073741824 else 5368709120 end;
    select coalesce(sum(size_bytes), 0) into used from public.documents where user_id = new.user_id;
    if used + new.size_bytes > cap then raise exception 'limit_storage' using errcode = 'P0001'; end if;
  elsif tg_table_name = 'tax_declarations' then
    if p = 'free' then raise exception 'limit_tax' using errcode = 'P0001'; end if;
  end if;
  return new;
end $$;
create trigger limits before insert on public.properties for each row execute function private.enforce_limits();
create trigger limits before insert on public.documents for each row execute function private.enforce_limits();
create trigger limits before insert on public.tax_declarations for each row execute function private.enforce_limits();

-- Analyseergebnisse setzt nur der Server; Nutzer dürfen sie nicht fälschen.
create function private.protect_document() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' then
    if tg_op = 'INSERT' then
      new.analysis := null; new.analysis_status := 'none'; new.analysis_locale := null;
    else
      new.analysis := old.analysis; new.analysis_status := old.analysis_status; new.analysis_locale := old.analysis_locale;
      new.file_path := old.file_path; new.size_bytes := old.size_bytes; new.mime_type := old.mime_type;
    end if;
  end if;
  return new;
end $$;
create trigger protect before insert or update on public.documents for each row execute function private.protect_document();

create function private.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r jsonb := to_jsonb(coalesce(new, old)); uid uuid := coalesce(r ->> 'user_id', r ->> 'id')::uuid;
begin
  -- Beim Löschen des Kontos ist der Nutzer schon weg, dann gibt es nichts mehr zu protokollieren.
  if exists (select 1 from auth.users where id = uid) then
    insert into public.audit_log (user_id, action, entity, entity_id)
    values (uid, lower(tg_op), tg_table_name, coalesce(r ->> 'id', r ->> 'user_id')::uuid);
  end if;
  return null;
end $$;

do $$ declare t text; begin
  foreach t in array array['profiles','subscriptions','properties','documents','tasks','expenses','tax_declarations'] loop
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function private.audit()', t);
  end loop;
end $$;

-- Reserviert eine Analyse, bevor die KI läuft. So lässt sich das Kontingent auch parallel nicht überziehen.
create function public.reserve_ai_analysis(uid uuid, doc uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare cap int; used int;
begin
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 1));
  if not exists (select 1 from public.profiles where id = uid and ai_consent_at is not null) then return 'consent'; end if;
  cap := case private.plan_of(uid) when 'free' then 0 when 'premium' then 50 else 200 end;
  if cap = 0 then return 'plan'; end if;
  select count(*) into used from public.ai_usage where user_id = uid and created_at >= date_trunc('month', now());
  if used >= cap then return 'quota'; end if;
  update public.documents set analysis_status = 'running'
    where id = doc and user_id = uid and (analysis_status <> 'running'
      -- Abgebrochene Läufe blockieren höchstens zehn Minuten.
      or not exists (select 1 from public.ai_usage u where u.document_id = doc and u.created_at > now() - interval '10 minutes'));
  if not found then return 'busy'; end if;
  insert into public.ai_usage (user_id, document_id) values (uid, doc);
  return 'ok';
end $$;

-- ---------- Rechte ----------
revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema private from public;
revoke execute on function public.reserve_ai_analysis(uuid, uuid) from public, anon, authenticated;
grant execute on function public.reserve_ai_analysis(uuid, uuid) to service_role;
grant execute on function private.mfa_ok() to authenticated;
grant all on all tables in schema public to service_role;
grant select, insert, update, delete on public.properties, public.documents, public.tasks, public.expenses, public.tax_declarations to authenticated;
grant select on public.profiles, public.subscriptions, public.ai_usage, public.audit_log to authenticated;
grant update (full_name, locale, tax_country, ai_consent_at, email_reminders, retention_months) on public.profiles to authenticated;

do $$ declare t text; begin
  foreach t in array array['profiles','subscriptions','properties','documents','tasks','expenses','tax_declarations','ai_usage','audit_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy mfa on public.%I as restrictive for all to authenticated using ((select private.mfa_ok())) with check ((select private.mfa_ok()))', t);
  end loop;
  foreach t in array array['properties','documents','tasks','expenses','tax_declarations'] loop
    execute format('create policy own on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
  foreach t in array array['subscriptions','ai_usage','audit_log'] loop
    execute format('create policy own on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
  end loop;
end $$;
create policy own_read on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy own_update on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- ---------- Privater Dokumentenspeicher ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy own_files_read on storage.objects for select to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text and (select private.mfa_ok()));
-- Hochladen geht nur zu einem vorher angelegten Eintrag, damit die Speichergrenze nicht umgangen wird.
create policy own_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text and (select private.mfa_ok())
    and (exists (select 1 from public.documents d where d.file_path = objects.name)
      or exists (select 1 from public.properties p where p.image_path = objects.name)));
create policy own_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text and (select private.mfa_ok()));
