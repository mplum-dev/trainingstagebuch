-- Direkte Nachrichten zwischen einer Person und ihrer Hausverwaltung, dazu das Land von Immobilie und Anlage.
-- Jedes Gespräch gehört zu genau einer Einheit und einer Person. Miteigentümer, Nachbarn und Vorsitz sehen es nicht.

alter table public.properties add column country text not null default 'ES' check (country ~ '^[A-Z]{2}$');
alter table public.communities add column country text not null default 'ES' check (country ~ '^[A-Z]{2}$');
grant insert (country), update (country) on public.communities to authenticated;

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null,
  unit_id uuid not null,
  -- Die Person, der das Gespräch gehört. Mit ihrem Konto verschwinden auch die Nachrichten.
  owner_id uuid not null references auth.users on delete cascade,
  from_manager boolean not null,
  body text not null check (length(trim(body)) between 1 and 4000),
  locale text not null check (locale in ('de', 'en', 'es')),
  texts jsonb not null default '{}' check (jsonb_typeof(texts) = 'object' and length(texts::text) <= 30000),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  foreign key (unit_id, community_id) references public.units (id, community_id) on delete cascade
);
create index on public.messages (community_id, created_at desc);
create index on public.messages (owner_id, created_at);
create index on public.messages (unit_id);

create function private.limit_messages() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not new.from_manager then
    perform pg_advisory_xact_lock(hashtextextended(new.owner_id::text, 4));
    if (select count(*) from public.messages where owner_id = new.owner_id and not from_manager and created_at > now() - interval '1 day') >= 30 then raise exception 'message_limit' using errcode = 'P0001'; end if;
  end if;
  return new;
end $$;
create trigger message_limit before insert on public.messages for each row execute function private.limit_messages();

-- Gelesen setzt nur die Gegenseite.
create function public.read_messages(p_unit uuid, p_owner uuid, p_manager boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.mfa_ok() then raise exception 'forbidden' using errcode = 'P0001'; end if;
  update public.messages set read_at = now() where unit_id = p_unit and owner_id = p_owner and read_at is null and from_manager <> p_manager
    and case when p_manager then community_id in (select private.managed()) else owner_id = auth.uid() end;
end $$;

revoke all on public.messages from anon, authenticated;
grant all on public.messages to service_role;
grant select on public.messages to authenticated;
grant insert (id, community_id, unit_id, owner_id, from_manager, body, locale, texts), update (texts) on public.messages to authenticated;
alter table public.messages enable row level security;
create policy mfa on public.messages as restrictive for all to authenticated using ((select private.mfa_ok())) with check ((select private.mfa_ok()));
create policy manage_read on public.messages for select to authenticated using (community_id in (select private.managed()));
create policy own on public.messages for select to authenticated using (owner_id = (select auth.uid()));
create policy ask on public.messages for insert to authenticated with check (not from_manager and owner_id = (select auth.uid()) and private.owns(unit_id, current_date));
create policy answer on public.messages for insert to authenticated with check (from_manager and community_id in (select private.managed())
  and exists (select 1 from public.ownerships o where o.unit_id = messages.unit_id and o.user_id = messages.owner_id));
-- Die Verwaltung darf Übersetzungen eingegangener Nachrichten ablegen, der Wortlaut bleibt.
create policy translate on public.messages for update to authenticated using (not from_manager and community_id in (select private.managed())) with check (community_id in (select private.managed()));

revoke execute on function private.limit_messages() from public;
revoke execute on function public.read_messages(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.read_messages(uuid, uuid, boolean) to authenticated;
