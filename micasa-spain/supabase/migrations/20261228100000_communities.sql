-- Verwaltung von Eigentümergemeinschaften. Mandant ist die Verwaltungsfirma, jede Zeile hängt an einer Anlage (community_id).
-- Beträge werden nie überschrieben: Forderungen und Zahlungen lassen sich nur stornieren. Salden rechnet die App aus beiden.

create table public.platform_admins (user_id uuid primary key references auth.users on delete cascade);

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  contact_email text not null default '' check (length(contact_email) <= 200),
  contact_phone text not null default '' check (length(contact_phone) <= 60),
  created_at timestamptz not null default now()
);
create table public.communities (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies on delete restrict,
  name text not null check (length(name) between 1 and 120),
  municipality text not null default '' check (length(municipality) <= 120),
  payment_info text not null default '' check (length(payment_info) <= 1000),
  created_at timestamptz not null default now()
);
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  company_id uuid references public.companies on delete cascade,
  community_id uuid references public.communities on delete cascade,
  role text not null check (role in ('company_admin', 'community_admin', 'president')),
  created_at timestamptz not null default now(),
  check ((role = 'company_admin') = (company_id is not null) and (role = 'company_admin') = (community_id is null)),
  unique nulls not distinct (user_id, company_id, community_id, role)
);
create table public.buildings (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities on delete cascade,
  name text not null check (length(name) between 1 and 80),
  created_at timestamptz not null default now(),
  unique (community_id, name), unique (id, community_id)
);
create table public.units (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities on delete restrict,
  building_id uuid,
  label text not null check (length(label) between 1 and 60),
  coefficient numeric(9,6) check (coefficient > 0 and coefficient <= 100),
  created_at timestamptz not null default now(),
  unique (community_id, label), unique (id, community_id),
  foreign key (building_id, community_id) references public.buildings (id, community_id) on delete set null (building_id)
);
create table public.ownerships (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null,
  unit_id uuid not null,
  -- Setzt nur die angenommene Einladung, nie der Browser.
  user_id uuid references auth.users on delete set null,
  owner_name text not null check (length(owner_name) between 1 and 160),
  email text not null default '' check (length(email) <= 200),
  share_percent numeric(6,3) not null default 100 check (share_percent > 0 and share_percent <= 100),
  valid_from date,
  valid_to date check (valid_to >= valid_from),
  created_at timestamptz not null default now(),
  unique (unit_id, owner_name, email), unique (id, community_id),
  foreign key (unit_id, community_id) references public.units (id, community_id) on delete cascade
);
create table public.charges (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null,
  unit_id uuid not null,
  kind text not null check (kind in ('regular', 'extraordinary', 'opening')),
  title text not null check (length(title) between 1 and 160),
  amount numeric(12,2) not null check (amount > 0),
  due_date date not null,
  -- Fachlicher Schlüssel gegen doppelte Forderungen
  source_key text not null check (length(source_key) <= 400 and (cancelled_at is not null or source_key not like 'x:%')),
  cancelled_at timestamptz,
  cancel_reason text check (length(cancel_reason) between 3 and 300),
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now(),
  unique (community_id, source_key), unique (id, unit_id, community_id),
  foreign key (unit_id, community_id) references public.units (id, community_id) on delete restrict
);
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null,
  unit_id uuid not null,
  -- Gezielt zugeordnet; ohne Angabe wird die älteste offene Forderung zuerst getilgt.
  charge_id uuid,
  amount numeric(12,2) not null check (amount > 0),
  paid_on date not null,
  reference text not null default '' check (length(reference) <= 200),
  status text not null default 'confirmed' check (status in ('confirmed', 'under_review')),
  source_key text not null check (length(source_key) <= 400),
  reversed_at timestamptz,
  reverse_reason text check (length(reverse_reason) between 3 and 300),
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now(),
  unique (community_id, source_key),
  foreign key (unit_id, community_id) references public.units (id, community_id) on delete restrict,
  foreign key (charge_id, unit_id, community_id) references public.charges (id, unit_id, community_id) on delete restrict
);
create table public.budget_lines (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities on delete cascade,
  year int not null check (year between 2000 and 2100),
  category text not null check (category in ('pool', 'garden', 'cleaning', 'energy', 'insurance', 'repairs', 'administration', 'other')),
  planned numeric(12,2) not null check (planned >= 0),
  created_at timestamptz not null default now(),
  unique (community_id, year, category)
);
create table public.community_expenses (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities on delete cascade,
  category text not null check (category in ('pool', 'garden', 'cleaning', 'energy', 'insurance', 'repairs', 'administration', 'other')),
  title text not null check (length(title) between 1 and 160),
  amount numeric(12,2) not null check (amount > 0),
  spent_on date not null,
  created_at timestamptz not null default now()
);
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities on delete cascade,
  category text not null check (category in ('pool', 'water', 'electricity', 'construction', 'garden', 'security', 'meeting', 'payment', 'other')),
  source_locale text not null check (source_locale in ('de', 'en', 'es')),
  -- { "es": { "title": "", "body": "" }, "de": … }
  texts jsonb not null check (jsonb_typeof(texts) = 'object' and texts ? source_locale and length(texts::text) <= 30000),
  ai_translated boolean not null default false,
  publish_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (id, community_id)
);
create table public.announcement_reads (
  announcement_id uuid not null,
  community_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  read_at timestamptz not null default now(),
  primary key (announcement_id, user_id),
  foreign key (announcement_id, community_id) references public.announcements (id, community_id) on delete cascade
);
create table public.import_batches (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities on delete cascade,
  kind text not null check (kind in ('units', 'owners', 'charges', 'balances', 'payments')),
  file_name text not null check (length(file_name) <= 200),
  rows_total int not null, rows_imported int not null, rows_skipped int not null,
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now()
);
-- Gespeichert wird nur der Fingerabdruck des Einladungscodes.
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  token_hash bytea not null unique,
  role text not null check (role in ('company_admin', 'community_admin', 'president', 'owner')),
  company_id uuid references public.companies on delete cascade,
  community_id uuid references public.communities on delete cascade,
  ownership_id uuid references public.ownerships on delete cascade,
  email text not null,
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz,
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  check ((role = 'owner') = (ownership_id is not null)),
  check ((role = 'company_admin') = (community_id is null) and (role = 'company_admin') = (company_id is not null))
);
-- Höchstens ein Eintrag je Person, Tag und Art. Verwalter sehen daraus nur Summen.
create table public.community_activity (
  community_id uuid not null references public.communities on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null default current_date,
  kind text not null check (kind in ('visit', 'statement')),
  primary key (community_id, user_id, day, kind)
);
create table public.community_audit (
  id bigint generated always as identity primary key,
  community_id uuid not null references public.communities on delete cascade,
  actor uuid references auth.users on delete set null,
  action text not null,
  entity text not null,
  entity_id uuid,
  -- Nur bei Forderungen und Zahlungen, sonst leer
  details jsonb,
  created_at timestamptz not null default now()
);
create table public.community_ai_usage (
  id bigint generated always as identity primary key,
  community_id uuid not null references public.communities on delete cascade,
  created_at timestamptz not null default now()
);

create index on public.memberships (company_id);
create index on public.memberships (community_id);
create index on public.communities (company_id);
create index on public.units (building_id);
create index on public.ownerships (user_id);
create index on public.ownerships (community_id);
create index on public.charges (unit_id, due_date);
create index on public.payments (unit_id, paid_on);
create index on public.payments (charge_id);
create index on public.community_expenses (community_id, spent_on);
create index on public.announcements (community_id, publish_at desc);
create index on public.announcement_reads (user_id);
create index on public.import_batches (community_id, created_at desc);
create index on public.invitations (community_id);
create index on public.invitations (ownership_id);
create index on public.community_audit (community_id, created_at desc);
create index on public.community_ai_usage (community_id, created_at);

-- ---------- Wer darf was ----------
create function private.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.jwt() ->> 'aal' = 'aal2' and exists (select 1 from public.platform_admins where user_id = auth.uid())
$$;
-- Verwalten geht nur mit Anmeldung in zwei Schritten.
create function private.my_companies() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select company_id from public.memberships where user_id = auth.uid() and role = 'company_admin' and auth.jwt() ->> 'aal' = 'aal2'
$$;
create function private.managed() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select c.id from public.communities c where c.company_id in (select private.my_companies())
  union
  select community_id from public.memberships where user_id = auth.uid() and role = 'community_admin' and auth.jwt() ->> 'aal' = 'aal2'
$$;
create function private.presided() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select community_id from public.memberships where user_id = auth.uid() and role = 'president'
$$;
create function private.my_communities() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select private.managed() union select private.presided()
  union select community_id from public.ownerships where user_id = auth.uid()
    and coalesce(valid_from, '-infinity') <= current_date and coalesce(valid_to, 'infinity') >= current_date
$$;

-- Stornieren ist endgültig, alles andere an einer Buchung bleibt unveränderlich.
create function private.protect_ledger() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'charges' then
    if old.cancelled_at is not null then raise exception 'ledger_locked' using errcode = 'P0001'; end if;
    if new.cancelled_at is not null then
      if new.cancel_reason is null then raise exception 'ledger_reason' using errcode = 'P0001'; end if;
      -- Der Schlüssel wird frei, damit sich die Forderung berichtigt neu anlegen lässt.
      new.cancelled_at := now(); new.source_key := 'x:' || old.id || ':' || old.source_key;
      if exists (select 1 from public.payments where charge_id = old.id and reversed_at is null) then raise exception 'ledger_paid' using errcode = 'P0001'; end if;
    end if;
  else
    if old.reversed_at is not null then raise exception 'ledger_locked' using errcode = 'P0001'; end if;
    if new.reversed_at is not null then
      if new.reverse_reason is null then raise exception 'ledger_reason' using errcode = 'P0001'; end if;
      new.reversed_at := now(); new.source_key := 'x:' || old.id || ':' || old.source_key;
    end if;
  end if;
  return new;
end $$;
create trigger protect before update on public.charges for each row execute function private.protect_ledger();
create trigger protect before update on public.payments for each row execute function private.protect_ledger();

create function private.community_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r jsonb := to_jsonb(coalesce(new, old)); cid uuid := coalesce(r ->> 'community_id', case when tg_table_name = 'communities' then r ->> 'id' end)::uuid;
begin
  if cid is not null and exists (select 1 from public.communities where id = cid) then
    insert into public.community_audit (community_id, actor, action, entity, entity_id, details)
    values (cid, auth.uid(), lower(tg_op), tg_table_name, (r ->> 'id')::uuid,
      case when tg_table_name in ('charges', 'payments') then jsonb_build_object('unit_id', r -> 'unit_id', 'amount', r -> 'amount', 'status', r -> 'status', 'cancel_reason', r -> 'cancel_reason', 'reverse_reason', r -> 'reverse_reason') end);
  end if;
  return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['communities','memberships','units','ownerships','charges','payments','budget_lines','community_expenses','announcements','import_batches','invitations'] loop
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function private.community_audit()', t);
  end loop;
end $$;

-- ---------- Einladungen ----------
create function private.new_invitation(p_role text, p_company uuid, p_community uuid, p_ownership uuid, p_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare token text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  if p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'invite_email' using errcode = 'P0001'; end if;
  -- Eine neue Einladung ersetzt die alte.
  delete from public.invitations where accepted_at is null and role = p_role and lower(email) = lower(p_email)
    and company_id is not distinct from p_company and community_id is not distinct from p_community and ownership_id is not distinct from p_ownership;
  insert into public.invitations (token_hash, role, company_id, community_id, ownership_id, email, created_by)
  values (extensions.digest(token, 'sha256'), p_role, p_company, p_community, p_ownership, lower(p_email), auth.uid());
  return token;
end $$;

create function public.invite_owner(p_ownership uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare o public.ownerships;
begin
  select * into o from public.ownerships where id = p_ownership and community_id in (select private.managed());
  if not found then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if o.user_id is not null then raise exception 'invite_done' using errcode = 'P0001'; end if;
  return private.new_invitation('owner', null, o.community_id, o.id, o.email);
end $$;

create function public.invite_staff(p_community uuid, p_role text, p_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare cid uuid;
begin
  if p_role = 'president' then
    if p_community not in (select private.managed()) then raise exception 'forbidden' using errcode = 'P0001'; end if;
    return private.new_invitation(p_role, null, p_community, null, p_email);
  end if;
  select company_id into cid from public.communities where id = p_community;
  -- Weitere Verwalter lädt nur die Verwaltungsfirma ein.
  if cid is null or cid not in (select private.my_companies()) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if p_role = 'community_admin' then return private.new_invitation(p_role, null, p_community, null, p_email); end if;
  if p_role = 'company_admin' then return private.new_invitation(p_role, cid, null, null, p_email); end if;
  raise exception 'forbidden' using errcode = 'P0001';
end $$;

create function public.create_company(p_name text, p_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare cid uuid;
begin
  if not coalesce(private.is_platform_admin(), false) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  insert into public.companies (name, contact_email) values (p_name, lower(p_email)) returning id into cid;
  return private.new_invitation('company_admin', cid, null, null, p_email);
end $$;

-- Annehmen kann nur, wer sich mit genau der eingeladenen, bestätigten E-Mail-Adresse angemeldet hat.
create function public.accept_invitation(p_token text) returns text
language plpgsql security definer set search_path = '' as $$
declare i public.invitations; u auth.users;
begin
  if auth.uid() is null or not private.mfa_ok() then raise exception 'forbidden' using errcode = 'P0001'; end if;
  select * into u from auth.users where id = auth.uid();
  select * into i from public.invitations where token_hash = extensions.digest(p_token, 'sha256') for update;
  if not found or i.accepted_at is not null or i.expires_at < now() then raise exception 'invite_invalid' using errcode = 'P0001'; end if;
  if u.email_confirmed_at is null or lower(u.email) <> i.email then raise exception 'invite_other_email' using errcode = 'P0001'; end if;
  if i.role = 'owner' then
    update public.ownerships set user_id = u.id where id = i.ownership_id and user_id is null and lower(email) = i.email;
    if not found then raise exception 'invite_invalid' using errcode = 'P0001'; end if;
  else
    insert into public.memberships (user_id, company_id, community_id, role) values (u.id, i.company_id, i.community_id, i.role) on conflict do nothing;
  end if;
  update public.invitations set accepted_at = now() where id = i.id;
  return i.role;
end $$;

-- ---------- Summen ohne Einzeldaten ----------
create function public.community_totals(p_community uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.mfa_ok() or p_community not in (select private.managed() union select private.presided()) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'units', (select count(*) from public.units where community_id = p_community),
    'charged', (select coalesce(sum(amount), 0) from public.charges where community_id = p_community and cancelled_at is null and due_date <= current_date),
    'received', (select coalesce(sum(amount), 0) from public.payments where community_id = p_community and reversed_at is null and status = 'confirmed'));
end $$;

create function public.pilot_metrics(p_community uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_community not in (select private.managed()) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'invited', (select count(distinct ownership_id) from public.invitations where community_id = p_community and role = 'owner'),
    'activated', (select count(*) from public.ownerships where community_id = p_community and user_id is not null),
    'active30', (select count(distinct user_id) from public.community_activity where community_id = p_community and day > current_date - 30),
    'statements', (select count(*) from public.community_activity where community_id = p_community and kind = 'statement'),
    'reads', (select count(*) from public.announcement_reads where community_id = p_community));
end $$;

-- Übersetzungen: höchstens 100 je Anlage und Monat. Aufruf nur durch den Server, der vorher den Nutzer prüft.
create function public.can_manage(p_community uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select p_community in (select private.managed()) $$;
create function public.reserve_community_ai(p_community uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_community::text, 2));
  if (select count(*) from public.community_ai_usage where community_id = p_community and created_at >= date_trunc('month', now())) >= 100 then return false; end if;
  insert into public.community_ai_usage (community_id) values (p_community);
  return true;
end $$;

-- ---------- Rechte ----------
do $$ declare t text; begin
  foreach t in array array['platform_admins','companies','communities','memberships','buildings','units','ownerships','charges','payments','budget_lines','community_expenses','announcements','announcement_reads','import_batches','invitations','community_activity','community_audit','community_ai_usage'] loop
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy mfa on public.%I as restrictive for all to authenticated using ((select private.mfa_ok())) with check ((select private.mfa_ok()))', t);
  end loop;
  foreach t in array array['buildings','units','budget_lines','community_expenses','announcements'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy manage on public.%I for all to authenticated using (community_id in (select private.managed())) with check (community_id in (select private.managed()))', t);
  end loop;
  foreach t in array array['ownerships','charges','payments'] loop
    execute format('create policy manage_read on public.%I for select to authenticated using (community_id in (select private.managed()))', t);
    execute format('create policy manage_insert on public.%I for insert to authenticated with check (community_id in (select private.managed()))', t);
    execute format('create policy manage_update on public.%I for update to authenticated using (community_id in (select private.managed())) with check (community_id in (select private.managed()))', t);
  end loop;
end $$;
-- Spaltenrechte: Der Browser kann weder Personen zuordnen noch gebuchte Beträge ändern.
grant select on public.ownerships, public.charges, public.payments to authenticated;
grant insert (id, community_id, unit_id, owner_name, email, share_percent, valid_from, valid_to), update (owner_name, share_percent, valid_from, valid_to) on public.ownerships to authenticated;
grant insert (id, community_id, unit_id, kind, title, amount, due_date, source_key), update (cancelled_at, cancel_reason) on public.charges to authenticated;
grant insert (id, community_id, unit_id, charge_id, amount, paid_on, reference, status, source_key), update (status, reversed_at, reverse_reason) on public.payments to authenticated;

grant select on public.platform_admins, public.companies, public.communities, public.memberships, public.announcement_reads, public.import_batches, public.community_audit to authenticated;
grant select (id, role, company_id, community_id, ownership_id, email, expires_at, accepted_at, created_at) on public.invitations to authenticated;
grant update (contact_email, contact_phone) on public.companies to authenticated;
grant insert (id, company_id, name, municipality, payment_info), update (name, municipality, payment_info) on public.communities to authenticated;
grant insert (id, community_id, kind, file_name, rows_total, rows_imported, rows_skipped) on public.import_batches to authenticated;
grant insert (announcement_id, community_id) on public.announcement_reads to authenticated;
grant insert (community_id, kind) on public.community_activity to authenticated;
grant delete on public.memberships to authenticated;

create policy self on public.platform_admins for select to authenticated using (user_id = (select auth.uid()));
create policy read on public.companies for select to authenticated using (id in (select private.my_companies())
  or id in (select c.company_id from public.communities c) or (select private.is_platform_admin()));
create policy edit on public.companies for update to authenticated using (id in (select private.my_companies())) with check (id in (select private.my_companies()));
create policy read on public.communities for select to authenticated using (id in (select private.my_communities()) or company_id in (select private.my_companies()));
create policy add on public.communities for insert to authenticated with check (company_id in (select private.my_companies()));
create policy edit on public.communities for update to authenticated using (id in (select private.managed())) with check (id in (select private.managed()));
create policy read on public.memberships for select to authenticated using (user_id = (select auth.uid()) or company_id in (select private.my_companies()) or community_id in (select private.managed()));
create policy revoke_staff on public.memberships for delete to authenticated using (user_id <> (select auth.uid()) and (company_id in (select private.my_companies())
  or community_id in (select c.id from public.communities c where c.company_id in (select private.my_companies()))));
create policy read on public.import_batches for select to authenticated using (community_id in (select private.managed()));
create policy add on public.import_batches for insert to authenticated with check (community_id in (select private.managed()));
create policy read on public.community_audit for select to authenticated using (community_id in (select private.managed()));
create policy read on public.invitations for select to authenticated using (community_id in (select private.managed()) or company_id in (select private.my_companies()));
create policy president on public.budget_lines for select to authenticated using (community_id in (select private.presided()));
create policy president on public.community_expenses for select to authenticated using (community_id in (select private.presided()));

-- Eigentümer: nur die eigene Einheit und nur Buchungen aus der eigenen Eigentumszeit
create policy own on public.ownerships for select to authenticated using (user_id = (select auth.uid()));
create policy own on public.units for select to authenticated using (id in (select o.unit_id from public.ownerships o where o.user_id = (select auth.uid())));
create policy own on public.buildings for select to authenticated using (id in (select u.building_id from public.units u join public.ownerships o on o.unit_id = u.id where o.user_id = (select auth.uid())));
create policy own on public.charges for select to authenticated using (exists (select 1 from public.ownerships o where o.unit_id = charges.unit_id and o.user_id = (select auth.uid())
  and due_date between coalesce(o.valid_from, '-infinity') and coalesce(o.valid_to, 'infinity')));
create policy own on public.payments for select to authenticated using (exists (select 1 from public.ownerships o where o.unit_id = payments.unit_id and o.user_id = (select auth.uid())
  and paid_on between coalesce(o.valid_from, '-infinity') and coalesce(o.valid_to, 'infinity')));
create policy member on public.announcements for select to authenticated using (publish_at <= now() and community_id in (select private.my_communities()));
create policy own on public.announcement_reads for select to authenticated using (user_id = (select auth.uid()) or community_id in (select private.managed()));
create policy mark on public.announcement_reads for insert to authenticated with check (user_id = (select auth.uid()) and announcement_id in (select a.id from public.announcements a));
create policy visit on public.community_activity for insert to authenticated with check (user_id = (select auth.uid()) and community_id in (select private.my_communities()));

revoke execute on all functions in schema private from public;
grant execute on function private.is_platform_admin(), private.my_companies(), private.managed(), private.presided(), private.my_communities() to authenticated;
revoke execute on function public.invite_owner(uuid), public.invite_staff(uuid, text, text), public.create_company(text, text), public.accept_invitation(text),
  public.community_totals(uuid), public.pilot_metrics(uuid), public.can_manage(uuid), public.reserve_community_ai(uuid) from public, anon, authenticated;
grant execute on function public.invite_owner(uuid), public.invite_staff(uuid, text, text), public.create_company(text, text), public.accept_invitation(text),
  public.community_totals(uuid), public.pilot_metrics(uuid), public.can_manage(uuid) to authenticated;
grant execute on function public.reserve_community_ai(uuid) to service_role;
