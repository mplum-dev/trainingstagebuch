-- Freigegebene Antworten der Hausverwaltung und die Suche darin.
-- Fragen und private Nachrichten werden hier nicht gespeichert. In die Sammlung kommt nur, was die Verwaltung selbst schreibt.

-- Die Suche mit KI bleibt aus, bis die Verwaltung sie einschaltet.
alter table public.communities add column ai_answers boolean not null default false;
grant insert (ai_answers), update (ai_answers) on public.communities to authenticated;

create table public.answers (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities on delete cascade,
  -- Gilt für alle Anlagen der Firma, nicht nur für diese
  company_wide boolean not null default false,
  source_locale text not null check (source_locale in ('de', 'en', 'es')),
  -- wie bei Mitteilungen: { de: { title: Frage, body: Antwort } }
  texts jsonb not null check (jsonb_typeof(texts) = 'object' and length(texts::text) <= 12000
    and length(trim(coalesce(texts -> source_locale ->> 'title', ''))) between 1 and 200 and length(trim(coalesce(texts -> source_locale ->> 'body', ''))) between 1 and 2000),
  ai_translated boolean not null default false,
  published boolean not null default false,
  helped integer not null default 0,
  updated_at timestamptz not null default now()
);
create index on public.answers (community_id);
-- Nur gegen doppeltes Zählen. Für niemanden lesbar, auch nicht für die Verwaltung.
create table public.answer_votes (
  answer_id uuid not null references public.answers on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  primary key (answer_id, user_id)
);

create function private.touch_answer() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.helped = old.helped then new.updated_at := now(); end if;
  return new;
end $$;
create trigger touch before update on public.answers for each row execute function private.touch_answer();
create function private.limit_answers() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.community_id::text, 5));
  if (select count(*) from public.answers where community_id = new.community_id) >= 200 then raise exception 'answer_limit' using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger answer_limit before insert on public.answers for each row execute function private.limit_answers();
create trigger audit after insert or delete or update of texts, published, company_wide on public.answers for each row execute function private.community_audit();

-- Firmen, zu deren Anlagen die Person gehört
create function private.my_managers() returns setof uuid
language sql stable security definer set search_path = '' as $$ select company_id from public.communities where id in (select private.my_communities()) $$;
create function private.company_of(p_community uuid) returns uuid
language sql stable security definer set search_path = '' as $$ select company_id from public.communities where id = p_community $$;

do $$ declare t text; begin
  foreach t in array array['answers','answer_votes'] loop
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy mfa on public.%I as restrictive for all to authenticated using ((select private.mfa_ok())) with check ((select private.mfa_ok()))', t);
  end loop;
end $$;
grant select, delete on public.answers to authenticated;
grant insert (id, community_id, company_wide, source_locale, texts, ai_translated, published), update (company_wide, source_locale, texts, ai_translated, published) on public.answers to authenticated;
create policy manage_read on public.answers for select to authenticated using (community_id in (select private.managed()));
create policy read on public.answers for select to authenticated using (published and (community_id in (select private.my_communities()) or (company_wide and private.company_of(community_id) in (select private.my_managers()))));
-- Was für alle Anlagen gilt, darf nur die Leitung der Firma schreiben.
create policy manage_insert on public.answers for insert to authenticated with check (community_id in (select private.managed()) and (not company_wide or private.company_of(community_id) in (select private.my_companies())));
create policy manage_update on public.answers for update to authenticated
  using (community_id in (select private.managed()) and (not company_wide or private.company_of(community_id) in (select private.my_companies())))
  with check (community_id in (select private.managed()) and (not company_wide or private.company_of(community_id) in (select private.my_companies())));
create policy manage_delete on public.answers for delete to authenticated using (community_id in (select private.managed()) and (not company_wide or private.company_of(community_id) in (select private.my_companies())));

-- Alle Antworten, die für eine Anlage gelten. Läuft mit den Rechten der Person, die Regeln oben gelten also weiter.
create function public.community_answers(p_community uuid) returns setof public.answers
language sql stable set search_path = '' as $$
  select * from public.answers where community_id = p_community or (company_wide and private.company_of(community_id) = private.company_of(p_community)) order by id
$$;

-- "Das hilft mir": zählt je Person einmal
create function public.answer_helped(p_answer uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.mfa_ok() or not exists (select 1 from public.answers a where a.id = p_answer and a.published
    and (a.community_id in (select private.my_communities()) or (a.company_wide and private.company_of(a.community_id) in (select private.my_managers())))) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  insert into public.answer_votes (answer_id, user_id) values (p_answer, auth.uid()) on conflict do nothing;
  if found then update public.answers set helped = helped + 1 where id = p_answer; end if;
end $$;

-- Eigenes Kontingent, damit Fragen nicht das Übersetzen der Verwaltung aufbrauchen: 20 je Person und Tag, 300 je Anlage und Monat.
alter table public.community_ai_usage add column asked_by uuid references auth.users on delete set null, add column question boolean not null default false;
create function public.reserve_answer(p_community uuid, p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_community::text, 2));
  if (select count(*) from public.community_ai_usage where community_id = p_community and question and created_at >= date_trunc('month', now())) >= 300
    or (select count(*) from public.community_ai_usage where asked_by = p_user and created_at > now() - interval '1 day') >= 20 then return false; end if;
  insert into public.community_ai_usage (community_id, asked_by, question) values (p_community, p_user, true);
  return true;
end $$;
create or replace function public.reserve_community_ai(p_community uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_community::text, 2));
  if (select count(*) from public.community_ai_usage where community_id = p_community and not question and created_at >= date_trunc('month', now())) >= 100 then return false; end if;
  insert into public.community_ai_usage (community_id) values (p_community);
  return true;
end $$;

revoke execute on function private.touch_answer(), private.limit_answers(), private.my_managers(), private.company_of(uuid) from public;
grant execute on function private.my_managers(), private.company_of(uuid) to authenticated;
revoke execute on function public.community_answers(uuid), public.answer_helped(uuid), public.reserve_answer(uuid, uuid), public.reserve_community_ai(uuid) from public, anon, authenticated;
grant execute on function public.community_answers(uuid), public.answer_helped(uuid) to authenticated;
grant execute on function public.reserve_answer(uuid, uuid), public.reserve_community_ai(uuid) to service_role;
