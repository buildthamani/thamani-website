-- waitlist_signups: the iPhone waitlist from thamani.app.
--
-- NOT APPLIED. For Eric to review first. It goes to the hosted "thamani"
-- project (eu-central-1, free plan), whose migration history lives in
-- thamani-android/supabase/migrations: copy this file there when it is
-- approved, so the history stays in one place.
--
-- One row per address. Emails are stored lower-cased and trimmed, and the
-- unique constraint lets the site insert with `on conflict (email) do nothing`,
-- so joining twice never adds a row or changes joined_at.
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
