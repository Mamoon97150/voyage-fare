-- Faster pages (29 Nov): the read rules asked "may you see this trip?" again for every row, in every
-- part of a calculation. Same rules, asked once per read: the list of trips you may see, then
-- "is this row's trip in it?". Who may read what doesn't change.

/** The trips the signed-in person belongs to. */
create function private.my_trips() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.trip_id from public.trip_members m where m.user_id = (select auth.uid());
$$;

/** The same, plus the demo: what may be read. */
create function private.readable_trips() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.trip_id from public.trip_members m where m.user_id = (select auth.uid())
  union
  select t.id from public.trips t where t.is_demo;
$$;

revoke all on function private.my_trips() from public;
revoke all on function private.readable_trips() from public;
grant execute on function private.my_trips() to anon, authenticated;
grant execute on function private.readable_trips() to anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'travellers', 'places', 'items', 'options', 'rooms', 'room_occupants', 'item_split_travellers',
    'day_split_travellers', 'daily_estimates', 'daily_estimate_travellers', 'repayments', 'item_legs',
    'payments', 'item_files', 'pay_groups', 'moments'
  ] loop
    execute format(
      'alter policy "read: members, or demo trip" on public.%I
         using (trip_id = any (array(select private.readable_trips())))', t);
  end loop;
end $$;

-- These two also have an "all" rule, read along with the one above. Only its reading half changes;
-- what may be written (with check) stays as it was.
alter policy "write: members only" on public.item_files using (trip_id = any (array(select private.my_trips())));
alter policy "write: members only" on public.pay_groups using (trip_id = any (array(select private.my_trips())));

alter policy "members: read own trips" on public.trip_members using (trip_id = any (array(select private.my_trips())));
alter policy "invitations: members read" on public.invitations using (trip_id = any (array(select private.my_trips())));
alter policy "trip mails: members read" on public.trip_mails using (trip_id = any (array(select private.my_trips())));

alter policy "trips: read own or demo" on public.trips
  using (is_demo or created_by = (select auth.uid()) or id = any (array(select private.my_trips())));
