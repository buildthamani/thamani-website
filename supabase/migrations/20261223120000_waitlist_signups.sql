-- waitlist_signups: the iPhone waitlist from thamani.app.
--
-- NOT APPLIED. For Eric to review first. It goes to the hosted "thamani"
-- project (eu-central-1, free plan), whose migration history lives in
-- thamani-android/supabase/migrations: copy this file there when it is
-- approved, so the history stays in one place.
--
-- One row per address. Emails are stored lower-cased and trimmed, and the
-- unique constraint lets public.waitlist_join insert with
-- `on conflict (email) do nothing`, so joining twice never adds a row or
-- changes joined_at. Someone who unsubscribed and joins again is
-- resubscribed: unsubscribed_at, welcome_sent_at and ready_sent_at are
-- cleared, so their first email (the welcome, or email 3 after launch) goes
-- out again.
--
-- Backend-only, like edge_rate_limits: RLS on and every grant revoked from
-- anon and authenticated, so no client can read or write it. Only the
-- website's server routes use it, with the service-role key.
--
-- The site's join route also calls public.consume_rate_limit (from
-- 20261121170000_edge_rate_limits.sql) with keys like
-- 'waitlist-join:<keyed hash of the visitor address>', 5 per 10 minutes.

create table if not exists public.waitlist_signups (
  id               bigint generated always as identity primary key,
  email            text not null
                   check (email = lower(btrim(email)) and char_length(email) between 3 and 254),
  -- Set by the database on first insert, in UTC.
  joined_at        timestamptz not null default now(),
  unsubscribed_at  timestamptz,
  -- When each email went out. Sending skips anyone with unsubscribed_at set.
  welcome_sent_at  timestamptz,
  setup_sent_at    timestamptz,
  ready_sent_at    timestamptz,
  -- Goes up by one each time someone rejoins after unsubscribing, so the
  -- email they get again isn't dropped as a repeat of the first one.
  welcome_round    integer not null default 0,
  constraint waitlist_signups_email_key unique (email)
);

comment on table public.waitlist_signups is
  'iPhone waitlist from thamani.app. Private: backend only, never exposed to clients.';

-- The daily job's lookups: people still subscribed and owed an email.
create index if not exists waitlist_signups_due_idx
  on public.waitlist_signups (joined_at)
  where unsubscribed_at is null;

alter table public.waitlist_signups enable row level security;

revoke all on public.waitlist_signups from anon, authenticated;
revoke all on sequence public.waitlist_signups_id_seq from anon, authenticated;

grant select, insert, update on public.waitlist_signups to service_role;
grant usage on sequence public.waitlist_signups_id_seq to service_role;

-- Joining, in one statement-safe step. The site calls this through the REST
-- API with the email in the request body, so the address never appears in a
-- URL (and so never in request logs). Returns one row:
--   ('added',    id, 0)      a new signup
--   ('rejoined', id, round)  was unsubscribed; now subscribed again
--   ('exists',   null, null) already on the list and subscribed
create or replace function public.waitlist_join(p_email text)
returns table (outcome text, signup_id bigint, round integer)
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
begin
  return query
    insert into public.waitlist_signups as w (email)
    values (p_email)
    on conflict (email) do nothing
    returning 'added'::text, w.id, w.welcome_round;
  if found then
    return;
  end if;

  return query
    update public.waitlist_signups as w
       set unsubscribed_at = null,
           welcome_sent_at = null,
           ready_sent_at   = null,
           welcome_round   = w.welcome_round + 1
     where w.email = p_email
       and w.unsubscribed_at is not null
    returning 'rejoined'::text, w.id, w.welcome_round;
  if found then
    return;
  end if;

  return query select 'exists'::text, null::bigint, null::integer;
end;
$$;

revoke all on function public.waitlist_join(text) from public, anon, authenticated;
grant execute on function public.waitlist_join(text) to service_role;
