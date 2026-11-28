-- A fuller address search (16–17 Nov 2026): the free search (OpenStreetMap) first, Google Maps when
-- it finds nothing. Google's rules (Places API policies): a place ID may be kept forever, a position
-- only 30 days, names and addresses not copied. So a line or an option picked from Google keeps its
-- Google place ID and the date its position was fetched; a daily job fetches positions again before
-- 30 days (and drops any it can't refresh). The name kept is the person's own words.

alter table public.items add column google_place_id text;
alter table public.items add column located_at timestamptz;
alter table public.options add column google_place_id text;
alter table public.options add column located_at timestamptz;

-- The date a Google position was fetched follows the position itself.
create function private.stamp_google_position() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.google_place_id is null or new.latitude is null then
    new.located_at := null;
  elsif tg_op = 'INSERT'
     or new.google_place_id is distinct from old.google_place_id
     or new.latitude is distinct from old.latitude
     or new.longitude is distinct from old.longitude then
    new.located_at := now();
  end if;
  return new;
end $$;
revoke all on function private.stamp_google_position() from public, anon, authenticated;

create trigger items_stamp_google_position
  before insert or update of google_place_id, latitude, longitude on public.items
  for each row execute function private.stamp_google_position();
create trigger options_stamp_google_position
  before insert or update of google_place_id, latitude, longitude on public.options
  for each row execute function private.stamp_google_position();

create index items_google_refresh on public.items (located_at) where google_place_id is not null;
create index options_google_refresh on public.options (located_at) where google_place_id is not null;

-- How many Google calls were made today (all of us, and each person): hard caps in the server function.
create table private.place_search_usage (
  day     date not null default current_date,
  user_id uuid not null,
  kind    text not null check (kind in ('suggest', 'pick', 'refresh')),
  calls   integer not null default 0,
  primary key (day, user_id, kind)
);
revoke all on private.place_search_usage from public, anon, authenticated;

-- Count one call; returns today's totals (yours, everyone's) for that kind.
create function private.count_place_search(p_user uuid, p_kind text)
returns table (mine integer, everyone integer)
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.place_search_usage (user_id, kind, calls) values (p_user, p_kind, 1)
  on conflict (day, user_id, kind) do update set calls = private.place_search_usage.calls + 1;
  return query
    select coalesce(sum(calls) filter (where user_id = p_user), 0)::integer, coalesce(sum(calls), 0)::integer
    from private.place_search_usage where day = current_date and kind = p_kind;
end $$;
revoke all on function private.count_place_search(uuid, text) from public, anon, authenticated;

-- Positions older than 30 days that couldn't be refreshed are dropped (Google's rule): the place ID
-- stays, so the next refresh pins it again.
create function private.drop_stale_google_positions() returns void
language sql security definer set search_path = '' as $$
  update public.items set latitude = null, longitude = null
  where google_place_id is not null and located_at < now() - interval '30 days';
  update public.options set latitude = null, longitude = null
  where google_place_id is not null and located_at < now() - interval '30 days';
$$;
revoke all on function private.drop_stale_google_positions() from public, anon, authenticated;

-- Daily: refresh positions that are 25+ days old, then drop what's still too old (Supabase only).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron')
     and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create or replace function private.refresh_google_positions() returns void
    language plpgsql security definer set search_path = '' as $f$
    begin
      perform net.http_post(
        url := 'https://pvfraoarogagrobqvpzo.supabase.co/functions/v1/place-search',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-hook-token', (select hook_token from private.push_settings where id = 1)
        ),
        body := jsonb_build_object('type', 'refresh')
      );
    end $f$;
    revoke all on function private.refresh_google_positions() from public, anon, authenticated;
    perform cron.schedule('voyage-fare-google-refresh', '30 3 * * *', 'select private.refresh_google_positions()');
    perform cron.schedule('voyage-fare-google-drop', '30 5 * * *', 'select private.drop_stale_google_positions()');
  end if;
end $$;
