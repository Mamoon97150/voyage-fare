-- Days (mockup days-v7, 28 Nov 2026): moments. "Morning in Cartagena" is a moment to fill (pick
-- several); "Lunch" is a meal (pick one). What's in it are ordinary lines: an idea has no day (it
-- doesn't count, like To try), a picked one has the moment's day. The budget's rules don't change.

create table public.moments (
  id         uuid primary key default gen_random_uuid(),
  trip_id    uuid not null references public.trips (id) on delete cascade,
  place_id   uuid not null,
  day_number integer not null check (day_number >= 1),
  kind       text not null check (kind in ('fill', 'meal')),
  meal       text check (meal in ('breakfast', 'lunch', 'dinner')),
  name       text not null check (length(trim(name)) > 0),
  position   integer not null default 0,
  created_at timestamptz not null default now(),
  unique (id, trip_id),
  check (kind = 'meal' or meal is null),
  foreign key (place_id, trip_id) references public.places (id, trip_id) on delete cascade
);
create index on public.moments (trip_id);
create index on public.moments (place_id, trip_id);
create unique index moments_one_of_each_meal on public.moments (place_id, day_number, meal) where meal is not null;

alter table public.items add column moment_id uuid;
alter table public.items add constraint items_moment_fk
  foreign key (moment_id, trip_id) references public.moments (id, trip_id) on delete set null (moment_id);
create index on public.items (moment_id);

-- Unpicking keeps in mind which provider was chosen, so picking again brings it back.
alter table public.options add column was_chosen boolean not null default false;

alter table public.moments enable row level security;
revoke all on public.moments from anon, authenticated;
grant select on public.moments to anon;
grant select, insert, update, delete on public.moments to authenticated;
create policy "read: members, or demo trip" on public.moments
  for select to anon, authenticated using (private.can_read_trip(trip_id));
create policy "insert: members only" on public.moments
  for insert to authenticated with check (private.is_trip_member(trip_id));
create policy "update: members only" on public.moments
  for update to authenticated using (private.is_trip_member(trip_id)) with check (private.is_trip_member(trip_id));
create policy "delete: members only" on public.moments
  for delete to authenticated using (private.is_trip_member(trip_id));

-- A line changed elsewhere (its form, To try) so that it no longer fits its moment leaves it:
-- another day or place, another kind, or a second place picked for the same meal.
create function public.items_fit_moment() returns trigger
language plpgsql set search_path = '' as $$
declare
  m public.moments;
begin
  if new.moment_id is null then
    return new;
  end if;
  select * into m from public.moments where id = new.moment_id;
  if m.id is null then
    return new; -- the foreign key answers
  end if;
  if new.kind not in ('activity', 'restaurant')
     or new.place_id is distinct from m.place_id
     or (new.day_number is not null and new.day_number <> m.day_number)
     or (new.day_number is not null and m.kind = 'meal' and new.status <> 'dropped' and exists (
           select 1 from public.items o
           where o.moment_id = m.id and o.id <> new.id and o.day_number is not null and o.status <> 'dropped')) then
    new.moment_id := null;
  end if;
  return new;
end $$;
create trigger items_fit_moment
  before insert or update of moment_id, day_number, place_id, kind, status on public.items
  for each row execute function public.items_fit_moment();

-- A moment moved to another day or place takes everything in it along.
create function public.moments_move_items() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.items
  set place_id = new.place_id,
      category = public.item_category(kind, new.place_id),
      day_number = case when day_number is null then null else new.day_number end,
      end_day_number = null,
      meal = case when day_number is null or kind <> 'restaurant' then meal else coalesce(new.meal, meal) end
  where moment_id = new.id;
  return null;
end $$;
create trigger moments_move_items
  after update of day_number, place_id, meal on public.moments
  for each row execute function public.moments_move_items();

create function public.add_moment(
  p_place_id uuid,
  p_day      integer,
  p_kind     text,
  p_name     text default null,
  p_meal     text default null
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_trip uuid;
  v_id uuid;
begin
  select trip_id into v_trip from public.places where id = p_place_id;
  if v_trip is null then
    raise exception 'Place not found' using errcode = 'P0002';
  end if;
  if p_meal is not null then
    select id into v_id from public.moments where place_id = p_place_id and day_number = p_day and meal = p_meal;
    if v_id is not null then
      return v_id; -- that meal is already there
    end if;
  end if;
  if length(trim(coalesce(p_name, initcap(p_meal), ''))) = 0 then
    raise exception 'Give it a name.' using errcode = 'P0001';
  end if;
  insert into public.moments (trip_id, place_id, day_number, kind, meal, name, position)
  values (v_trip, p_place_id, p_day, p_kind, p_meal, trim(coalesce(nullif(trim(p_name), ''), initcap(p_meal))),
          (select coalesce(max(position), 0) + 1 from public.moments where trip_id = v_trip))
  returning id into v_id;
  return v_id;
end $$;

-- Taken off a day: its price stops counting. Not what's booked, paid, or has payments.
create function public.unpick_item(p_item_id uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  v_item public.items;
begin
  select * into v_item from public.items where id = p_item_id;
  if v_item.id is null then
    raise exception 'Item not found' using errcode = 'P0002';
  end if;
  if v_item.status in ('booked', 'paid') then
    raise exception '% is booked: change it on the trip page first.', v_item.name using errcode = 'P0001';
  end if;
  if exists (select 1 from public.payments where item_id = p_item_id) then
    raise exception '% has payments: change it on the trip page first.', v_item.name using errcode = 'P0001';
  end if;
  if v_item.package_id is not null then
    raise exception '% is in a package: change it on the trip page first.', v_item.name using errcode = 'P0001';
  end if;
  if exists (select 1 from public.options where item_id = p_item_id and is_chosen) then
    update public.options set was_chosen = is_chosen where item_id = p_item_id and was_chosen <> is_chosen;
  end if;
  update public.options set is_chosen = false where item_id = p_item_id and is_chosen;
  update public.items set day_number = null, end_day_number = null, meal = null, verdict = null where id = p_item_id;
end $$;

-- Pick (or not) a line of a moment. A meal has one: picking another takes the first off.
create function public.pick_in_moment(p_item_id uuid, p_picked boolean) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  v_item public.items;
  m public.moments;
  r record;
begin
  select * into v_item from public.items where id = p_item_id;
  if v_item.id is null then
    raise exception 'Item not found' using errcode = 'P0002';
  end if;
  -- One at a time per moment: two people picking a lunch together still end with one.
  select * into m from public.moments where id = v_item.moment_id for update;
  if m.id is null then
    raise exception 'This isn’t in a moment any more.' using errcode = 'P0001';
  end if;
  if not p_picked then
    perform public.unpick_item(p_item_id);
    return;
  end if;
  if m.kind = 'meal' then
    for r in select id from public.items
             where moment_id = m.id and id <> p_item_id and day_number is not null and status <> 'dropped' loop
      perform public.unpick_item(r.id);
    end loop;
  end if;
  update public.items
  set day_number = m.day_number, end_day_number = null,
      meal = case when kind = 'restaurant' then m.meal end,
      status = case when status = 'dropped' then 'idea' else status end
  where id = p_item_id;
  if not exists (select 1 from public.options where item_id = p_item_id and is_chosen) then
    update public.options set is_chosen = true
    where item_id = p_item_id
      and (was_chosen or (select count(*) from public.options where item_id = p_item_id) = 1);
  end if;
end $$;

-- Put a line in a moment as an idea (from No day yet, or another moment), or back to No day yet (null).
create function public.put_in_moment(p_item_id uuid, p_moment_id uuid, p_pick boolean default false) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  v_item public.items;
  m public.moments;
begin
  select * into v_item from public.items where id = p_item_id;
  if v_item.id is null then
    raise exception 'Item not found' using errcode = 'P0002';
  end if;
  if p_moment_id is not null then
    select * into m from public.moments where id = p_moment_id and trip_id = v_item.trip_id;
    if m.id is null then
      raise exception 'Moment not found' using errcode = 'P0002';
    end if;
    if v_item.kind not in ('activity', 'restaurant') then
      raise exception 'Moments are for activities and restaurants.' using errcode = 'P0001';
    end if;
  end if;
  perform public.unpick_item(p_item_id);
  update public.items
  set moment_id = p_moment_id,
      place_id = coalesce(m.place_id, place_id),
      category = case when m.id is null then category else public.item_category(kind, m.place_id) end
  where id = p_item_id;
  if p_pick and p_moment_id is not null then
    perform public.pick_in_moment(p_item_id, true);
  end if;
end $$;

-- Add something to a moment: an idea, or picked straight away.
create function public.add_to_moment(
  p_moment_id uuid,
  p_name      text,
  p_kind      text,
  p_amount    numeric default null,
  p_pick      boolean default false,
  p_link      text default null,
  p_note      text default null
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  m public.moments;
  v_item uuid;
begin
  select * into m from public.moments where id = p_moment_id;
  if m.id is null then
    raise exception 'Moment not found' using errcode = 'P0002';
  end if;
  v_item := public.add_to_try(m.place_id, p_name, p_link, p_note, p_amount, p_kind);
  perform public.put_in_moment(v_item, p_moment_id, p_pick);
  return v_item;
end $$;

-- The first other option of a line that has none: the line itself stays, as the one chosen
-- (28 Nov: adding Carmen to La Cevichería lost La Cevichería).
create function public.keep_line_as_option(p_item_id uuid) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.options (trip_id, item_id, name, amount, currency, is_chosen, link, location_name, latitude,
                              longitude, google_place_id)
  select i.trip_id, i.id, i.name, null, t.currency, i.day_number is not null, i.link, i.location_name, i.latitude,
         i.longitude, i.google_place_id
  from public.items i join public.trips t on t.id = i.trip_id
  where i.id = p_item_id and i.kind in ('activity', 'restaurant')
    and not exists (select 1 from public.options o where o.item_id = i.id);
end $$;

revoke all on function public.items_fit_moment() from public, anon, authenticated;
revoke all on function public.moments_move_items() from public, anon, authenticated;
revoke all on function public.add_moment(uuid, integer, text, text, text) from public, anon;
revoke all on function public.unpick_item(uuid) from public, anon;
revoke all on function public.pick_in_moment(uuid, boolean) from public, anon;
revoke all on function public.put_in_moment(uuid, uuid, boolean) from public, anon;
revoke all on function public.add_to_moment(uuid, text, text, numeric, boolean, text, text) from public, anon;
revoke all on function public.keep_line_as_option(uuid) from public, anon;
grant execute on function public.add_moment(uuid, integer, text, text, text) to authenticated;
grant execute on function public.unpick_item(uuid) to authenticated;
grant execute on function public.pick_in_moment(uuid, boolean) to authenticated;
grant execute on function public.put_in_moment(uuid, uuid, boolean) to authenticated;
grant execute on function public.add_to_moment(uuid, text, text, numeric, boolean, text, text) to authenticated;
grant execute on function public.keep_line_as_option(uuid) to authenticated;

-- A duplicated trip keeps its moments, and what Google positions need (the ID, the date).
create or replace function public.duplicate_trip(
  p_trip_id     uuid,
  p_name        text,
  p_travellers  uuid[] default '{}',   -- the others who come (you always do)
  p_all_options boolean default true   -- false: only what was chosen
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_source public.trips;
  v_new uuid;
  v_me_old uuid;
  v_me_name text;
  v_id uuid;
  v_position integer := 1;
  r record;
  v_travellers jsonb := '{}';
  v_places jsonb := '{}';
  v_moments jsonb := '{}';
  v_items jsonb := '{}';
  v_options jsonb := '{}';
  v_rooms jsonb := '{}';
  v_estimates jsonb := '{}';
begin
  if auth.uid() is null then
    raise exception 'Sign in to start a trip' using errcode = '42501';
  end if;
  select * into v_source from public.trips where id = p_trip_id;
  if v_source.id is null then
    raise exception 'Trip not found' using errcode = 'P0002';
  end if;
  if nullif(trim(p_name), '') is null then
    raise exception 'Give the new trip a name.' using errcode = 'P0001';
  end if;

  insert into public.trips (name, currency, target_amount, target_scope, home_city, home_latitude, home_longitude)
  values (trim(p_name), v_source.currency, v_source.target_amount, v_source.target_scope,
          v_source.home_city, v_source.home_latitude, v_source.home_longitude)
  returning id into v_new;

  -- You, then the others who come, in their order.
  select id, name into v_me_old, v_me_name
  from public.travellers where trip_id = p_trip_id and user_id = auth.uid();
  insert into public.travellers (trip_id, name, user_id, position)
  values (v_new, coalesce(v_me_name, 'Me'), auth.uid(), 0)
  returning id into v_id;
  if v_me_old is not null then
    v_travellers := v_travellers || jsonb_build_object(v_me_old, v_id);
  end if;
  for r in
    select id, name from public.travellers
    where trip_id = p_trip_id and id = any(coalesce(p_travellers, '{}')) and id is distinct from v_me_old
    order by position
  loop
    insert into public.travellers (trip_id, name, position) values (v_new, r.name, v_position) returning id into v_id;
    v_travellers := v_travellers || jsonb_build_object(r.id, v_id);
    v_position := v_position + 1;
  end loop;

  for r in select * from public.places where trip_id = p_trip_id order by position loop
    insert into public.places (trip_id, name, country, latitude, longitude, nights, position)
    values (v_new, r.name, r.country, r.latitude, r.longitude, r.nights, r.position)
    returning id into v_id;
    v_places := v_places || jsonb_build_object(r.id, v_id);
  end loop;

  for r in select * from public.moments where trip_id = p_trip_id order by position loop
    insert into public.moments (trip_id, place_id, day_number, kind, meal, name, position)
    values (v_new, (v_places->>r.place_id::text)::uuid, r.day_number, r.kind, r.meal, r.name, r.position)
    returning id into v_id;
    v_moments := v_moments || jsonb_build_object(r.id, v_id);
  end loop;

  for r in select * from public.items where trip_id = p_trip_id and status <> 'dropped' order by position loop
    insert into public.items (trip_id, place_id, kind, category, name, day_number, end_day_number, note,
                              location_name, latitude, longitude, position, link, meal,
                              start_time, price_per_person, needs_booking, duration, food_kind,
                              from_place, to_place, local_mode, insurance_included, deposit, google_place_id, moment_id)
    values (v_new, (v_places->>r.place_id::text)::uuid, r.kind, r.category, r.name, r.day_number,
            r.end_day_number, r.note, r.location_name, r.latitude, r.longitude, r.position, r.link, r.meal,
            r.start_time, r.price_per_person, r.needs_booking, r.duration, r.food_kind,
            r.from_place, r.to_place, r.local_mode, r.insurance_included, r.deposit, r.google_place_id,
            (v_moments->>r.moment_id::text)::uuid)
    returning id into v_id;
    -- A Google position keeps the date it was fetched: 30 days, copy or not.
    update public.items set located_at = r.located_at where id = v_id and r.located_at is not null;
    v_items := v_items || jsonb_build_object(r.id, v_id);
  end loop;

  -- A package's lines still point to their package.
  update public.items n set package_id = (v_items->>o.package_id::text)::uuid
  from public.items o
  where o.trip_id = p_trip_id and o.package_id is not null and n.id = (v_items->>o.id::text)::uuid
    and v_items ? o.package_id::text;

  -- Options: all of them, or only the chosen one (a line with nothing chosen keeps its options).
  for r in
    select o.* from public.options o
    where o.trip_id = p_trip_id and v_items ? o.item_id::text
      and (p_all_options or o.is_chosen
           or not exists (select 1 from public.options c where c.item_id = o.item_id and c.is_chosen))
    order by o.item_id, o.position
  loop
    insert into public.options (trip_id, item_id, name, amount, currency, rate, rate_is_manual, is_chosen,
                                is_favourite, details, link, note, location_name, latitude, longitude, position,
                                google_place_id)
    values (v_new, (v_items->>r.item_id::text)::uuid, r.name, r.amount, r.currency, r.rate, r.rate_is_manual,
            r.is_chosen, r.is_favourite, r.details, r.link, r.note, r.location_name, r.latitude, r.longitude, r.position,
            r.google_place_id)
    returning id into v_id;
    update public.options set located_at = r.located_at where id = v_id and r.located_at is not null;
    v_options := v_options || jsonb_build_object(r.id, v_id);
  end loop;

  for r in select * from public.rooms where trip_id = p_trip_id and v_options ? option_id::text order by position loop
    insert into public.rooms (trip_id, option_id, name, amount, position)
    values (v_new, (v_options->>r.option_id::text)::uuid, r.name, r.amount, r.position)
    returning id into v_id;
    v_rooms := v_rooms || jsonb_build_object(r.id, v_id);
  end loop;
  insert into public.room_occupants (trip_id, room_id, traveller_id)
  select v_new, (v_rooms->>o.room_id::text)::uuid, (v_travellers->>o.traveller_id::text)::uuid
  from public.room_occupants o
  where o.trip_id = p_trip_id and v_rooms ? o.room_id::text and v_travellers ? o.traveller_id::text;

  insert into public.item_legs (trip_id, item_id, leg_number, mode, from_name, to_name, via, day_number,
                                after_place_id, position)
  select v_new, (v_items->>l.item_id::text)::uuid, l.leg_number, l.mode, l.from_name, l.to_name, l.via,
         l.day_number, (v_places->>l.after_place_id::text)::uuid, l.position
  from public.item_legs l
  where l.trip_id = p_trip_id and v_items ? l.item_id::text;

  -- Who each line is for, and who's in each day, among those who come.
  insert into public.item_split_travellers (trip_id, item_id, traveller_id)
  select v_new, (v_items->>s.item_id::text)::uuid, (v_travellers->>s.traveller_id::text)::uuid
  from public.item_split_travellers s
  where s.trip_id = p_trip_id and v_items ? s.item_id::text and v_travellers ? s.traveller_id::text;
  insert into public.day_split_travellers (trip_id, day_number, traveller_id)
  select v_new, d.day_number, (v_travellers->>d.traveller_id::text)::uuid
  from public.day_split_travellers d
  where d.trip_id = p_trip_id and v_travellers ? d.traveller_id::text;

  for r in select * from public.daily_estimates where trip_id = p_trip_id loop
    insert into public.daily_estimates (trip_id, place_id, category, label, amount, currency, rate, days)
    values (v_new, (v_places->>r.place_id::text)::uuid, r.category, r.label, r.amount, r.currency, r.rate, r.days)
    returning id into v_id;
    v_estimates := v_estimates || jsonb_build_object(r.id, v_id);
  end loop;
  insert into public.daily_estimate_travellers (trip_id, daily_estimate_id, traveller_id)
  select v_new, (v_estimates->>e.daily_estimate_id::text)::uuid, (v_travellers->>e.traveller_id::text)::uuid
  from public.daily_estimate_travellers e
  where e.trip_id = p_trip_id and v_estimates ? e.daily_estimate_id::text and v_travellers ? e.traveller_id::text;

  return v_new;
end $$;

-- The share link shows them too.
create or replace function public.shared_trip(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_share public.trip_shares;
  v_trip uuid;
  v_prices boolean;
begin
  select * into v_share from public.trip_shares where token = p_token;
  if not found then
    return null;
  end if;
  v_trip := v_share.trip_id;
  v_prices := v_share.show_prices;

  return jsonb_build_object(
    'share', jsonb_build_object('token', v_share.token, 'show_prices', v_prices, 'show_names', v_share.show_names),
    'trip', (select to_jsonb(t) - 'mail_code' - 'created_by'
                    || jsonb_build_object('target_amount', case when v_prices then t.target_amount end)
             from public.trips t where t.id = v_trip),
    'travellers', coalesce((
      select jsonb_agg(
               to_jsonb(r) - 'user_id' - 'n'
               || jsonb_build_object('user_id', null,
                                     'name', case when v_share.show_names then r.name else 'Traveller ' || r.n end)
               order by r.position)
      from (select x.*, row_number() over (order by x.position) as n from public.travellers x where x.trip_id = v_trip) r
    ), '[]'::jsonb),
    'places', coalesce((select jsonb_agg(to_jsonb(p) order by p.position) from public.places p where p.trip_id = v_trip), '[]'::jsonb),
    'items', coalesce((
      select jsonb_agg(
               to_jsonb(i) || jsonb_build_object(
                 'booking_ref', null, 'booking_link', null, 'paid_by', null, 'paid_on', null, 'paid_each', false,
                 'actual_amount', case when v_prices then i.actual_amount end)
               order by i.position)
      from public.items i where i.trip_id = v_trip
    ), '[]'::jsonb),
    'moments', coalesce((select jsonb_agg(to_jsonb(m) order by m.position) from public.moments m where m.trip_id = v_trip), '[]'::jsonb),
    'options', coalesce((
      select jsonb_agg(to_jsonb(o) || jsonb_build_object('amount', case when v_prices then o.amount end) order by o.position)
      from public.options o where o.trip_id = v_trip
    ), '[]'::jsonb),
    'legs', coalesce((select jsonb_agg(to_jsonb(l) order by l.position) from public.item_legs l where l.trip_id = v_trip), '[]'::jsonb),
    'amounts', case when v_prices then coalesce((select jsonb_agg(to_jsonb(a)) from public.v_item_amounts a where a.trip_id = v_trip), '[]'::jsonb) else '[]'::jsonb end,
    'shares', case when v_prices then coalesce((select jsonb_agg(to_jsonb(s)) from public.v_item_shares s where s.trip_id = v_trip), '[]'::jsonb) else '[]'::jsonb end,
    'budget', case when v_prices then (select to_jsonb(b) from public.v_trip_budget b where b.trip_id = v_trip) end,
    'travellerShares', case when v_prices then coalesce((select jsonb_agg(to_jsonb(s)) from public.v_traveller_shares s where s.trip_id = v_trip), '[]'::jsonb) else '[]'::jsonb end,
    'placeTotals', case when v_prices then coalesce((select jsonb_agg(to_jsonb(s)) from public.v_budget_by_place s where s.trip_id = v_trip), '[]'::jsonb) else '[]'::jsonb end,
    'travellerPlaceTotals', case when v_prices then coalesce((select jsonb_agg(to_jsonb(s)) from public.v_traveller_by_place s where s.trip_id = v_trip), '[]'::jsonb) else '[]'::jsonb end,
    'rooms', case when v_prices then coalesce((select jsonb_agg(to_jsonb(r) order by r.position) from public.rooms r where r.trip_id = v_trip), '[]'::jsonb) else '[]'::jsonb end,
    'roomOccupants', case when v_prices then coalesce((select jsonb_agg(to_jsonb(r)) from public.room_occupants r where r.trip_id = v_trip), '[]'::jsonb) else '[]'::jsonb end,
    'dailyEstimates', case when v_prices then coalesce((select jsonb_agg(to_jsonb(d) order by d.label) from public.daily_estimates d where d.trip_id = v_trip), '[]'::jsonb) else '[]'::jsonb end,
    'estimatePeople', case when v_prices then coalesce((select jsonb_agg(to_jsonb(d)) from public.v_daily_estimate_people d where d.trip_id = v_trip), '[]'::jsonb) else '[]'::jsonb end,
    'estimateChecks', case when v_prices then coalesce((select jsonb_agg(to_jsonb(d)) from public.v_daily_estimate_checks d where d.trip_id = v_trip), '[]'::jsonb) else '[]'::jsonb end,
    -- Budget's totals by category (never who paid: no balances, settlement or repayments).
    'money', jsonb_build_object(
      'categories', case when v_prices then coalesce((select jsonb_agg(to_jsonb(c)) from public.v_budget_by_category c where c.trip_id = v_trip), '[]'::jsonb) else '[]'::jsonb end,
      'travellerCategories', case when v_prices then coalesce((select jsonb_agg(to_jsonb(c)) from public.v_traveller_by_category c where c.trip_id = v_trip), '[]'::jsonb) else '[]'::jsonb end,
      'balances', '[]'::jsonb,
      'settlement', '[]'::jsonb,
      'repayments', '[]'::jsonb
    ),
    'payments', '[]'::jsonb,
    'itemLeft', '[]'::jsonb,
    'files', '[]'::jsonb,
    'mails', '[]'::jsonb
  );
end $$;
