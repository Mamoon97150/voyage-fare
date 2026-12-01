-- Fewer, lighter reads (1 Dec): the database slowed to a crawl twice (29 Nov, 1 Dec). A trip page
-- made 23 reads and Budget 7 more, each planned again from scratch, and Your trips worked out who
-- owes whom twice per trip. Same answers and the same rights: everything here runs as the person
-- asking (security invoker), so the read rules apply as before.

-- A traveller's lines are in the traveller's own trip: saying so lets one trip be read alone.
create or replace view public.v_traveller_shares with (security_invoker = true) as
select
  t.trip_id,
  t.id as traveller_id,
  round(sum(x.amount), 2) as share_current,
  round(sum(x.amount) filter (where x.is_confirmed), 2)     as share_confirmed,
  round(sum(x.amount) filter (where not x.is_confirmed), 2) as share_estimated
from public.travellers t
left join (
  select s.trip_id, s.traveller_id, s.fraction * a.current as amount, a.is_confirmed
  from public.v_item_shares s
  join public.v_item_amounts a on a.item_id = s.item_id and a.trip_id = s.trip_id
  union all
  select d.trip_id, p.traveller_id, round(d.amount * d.rate, 2) * d.days, false
  from public.v_daily_estimate_people p
  join public.daily_estimates d on d.id = p.daily_estimate_id and d.trip_id = p.trip_id
) x on x.traveller_id = t.id and x.trip_id = t.trip_id
group by t.trip_id, t.id;

-- The whole trip in one read. Null when it isn't there, or isn't yours to see. plpgsql keeps its
-- plans from one call to the next on the same connection.
create function public.trip_page(p_trip_id uuid) returns jsonb
language plpgsql stable security invoker set search_path = '' set plan_cache_mode = 'force_generic_plan' as $$
declare v_trip jsonb;
begin
  select to_jsonb(t) into v_trip from public.trips t where t.id = p_trip_id;
  if v_trip is null then return null; end if;
  return jsonb_build_object(
    'trip', v_trip,
    'budget', (select to_jsonb(x) from public.v_trip_budget x where x.trip_id = p_trip_id),
    'travellers', (select coalesce(jsonb_agg(to_jsonb(x) order by x.position), '[]'::jsonb) from public.travellers x where x.trip_id = p_trip_id),
    'places', (select coalesce(jsonb_agg(to_jsonb(x) order by x.position), '[]'::jsonb) from public.places x where x.trip_id = p_trip_id),
    'items', (select coalesce(jsonb_agg(to_jsonb(x) order by x.position), '[]'::jsonb) from public.items x where x.trip_id = p_trip_id),
    'options', (select coalesce(jsonb_agg(to_jsonb(x) order by x.position), '[]'::jsonb) from public.options x where x.trip_id = p_trip_id),
    'legs', (select coalesce(jsonb_agg(to_jsonb(x) order by x.position), '[]'::jsonb) from public.item_legs x where x.trip_id = p_trip_id),
    'amounts', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.v_item_amounts x where x.trip_id = p_trip_id),
    'shares', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.v_item_shares x where x.trip_id = p_trip_id),
    'travellerShares', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.v_traveller_shares x where x.trip_id = p_trip_id),
    'placeTotals', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.v_budget_by_place x where x.trip_id = p_trip_id),
    'travellerPlaceTotals', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.v_traveller_by_place x where x.trip_id = p_trip_id),
    'rooms', (select coalesce(jsonb_agg(to_jsonb(x) order by x.position), '[]'::jsonb) from public.rooms x where x.trip_id = p_trip_id),
    'roomOccupants', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.room_occupants x where x.trip_id = p_trip_id),
    'dailyEstimates', (select coalesce(jsonb_agg(to_jsonb(x) order by x.label), '[]'::jsonb) from public.daily_estimates x where x.trip_id = p_trip_id),
    'estimatePeople', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.v_daily_estimate_people x where x.trip_id = p_trip_id),
    'estimateChecks', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.v_daily_estimate_checks x where x.trip_id = p_trip_id),
    'payments', (select coalesce(jsonb_agg(to_jsonb(x) order by x.paid_on, x.created_at), '[]'::jsonb) from public.payments x where x.trip_id = p_trip_id),
    'itemLeft', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.v_item_left x where x.trip_id = p_trip_id),
    'files', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]'::jsonb) from public.item_files x where x.trip_id = p_trip_id),
    'bills', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.v_item_bills x where x.trip_id = p_trip_id),
    'moments', (select coalesce(jsonb_agg(to_jsonb(x) order by x.position), '[]'::jsonb) from public.moments x where x.trip_id = p_trip_id),
    'mails', (select coalesce(jsonb_agg(to_jsonb(x) order by x.received_at desc), '[]'::jsonb) from public.trip_mails x where x.trip_id = p_trip_id and x.status = 'new')
  );
end $$;

-- Budget and Who paid's money side, in one read.
create function public.trip_money(p_trip_id uuid) returns jsonb
language plpgsql stable security invoker set search_path = '' set plan_cache_mode = 'force_generic_plan' as $$
begin
  return jsonb_build_object(
    'settlement', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.trip_settlement(p_trip_id) x),
    'categories', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.v_budget_by_category x where x.trip_id = p_trip_id),
    'travellerCategories', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.v_traveller_by_category x where x.trip_id = p_trip_id),
    'balances', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.v_traveller_balances x where x.trip_id = p_trip_id),
    'repayments', (select coalesce(jsonb_agg(to_jsonb(x) order by x.paid_on), '[]'::jsonb) from public.repayments x where x.trip_id = p_trip_id),
    'parties', (select coalesce(jsonb_agg(to_jsonb(x) order by x.position), '[]'::jsonb) from public.v_party_balances x where x.trip_id = p_trip_id),
    'between', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.v_group_between x where x.trip_id = p_trip_id)
  );
end $$;

revoke all on function public.trip_page(uuid) from public;
revoke all on function public.trip_money(uuid) from public;
grant execute on function public.trip_page(uuid) to anon, authenticated;
grant execute on function public.trip_money(uuid) to anon, authenticated;

-- Your trips: one trip at a time, each sum once.
create or replace function public.trip_cards()
returns table (
  id uuid,
  name text,
  start_date date,
  end_date date,
  created_at timestamptz,
  currency text,
  home_city text,
  places jsonb,
  travellers jsonb,
  share_confirmed numeric,
  share_estimated numeric,
  next_due jsonb,
  undecided jsonb,
  undecided_count integer,
  today text[],
  settle jsonb,
  settled boolean,
  picture text
)
language plpgsql stable security invoker set search_path = '' set plan_cache_mode = 'force_generic_plan' as $$
#variable_conflict use_column
declare
  v_me uuid := auth.uid();
  r record;
  me record;
begin
  for r in
    select t.* from public.trips t
    where exists (select 1 from public.trip_members m where m.trip_id = t.id and m.user_id = v_me)
    order by t.created_at desc
  loop
    id := r.id; name := r.name; start_date := r.start_date; end_date := r.end_date;
    created_at := r.created_at; currency := r.currency; home_city := r.home_city; picture := r.picture;

    places := (
      select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'nights', p.nights, 'country', p.country)
                                order by p.position, p.name), '[]'::jsonb)
      from public.places p where p.trip_id = r.id);
    travellers := (
      select coalesce(jsonb_agg(jsonb_build_object('id', tr.id, 'name', tr.name, 'me', coalesce(tr.user_id = v_me, false))
                                order by tr.position, tr.name), '[]'::jsonb)
      from public.travellers tr where tr.trip_id = r.id);

    select tr.id, tr.pay_group_id into me from public.travellers tr where tr.trip_id = r.id and tr.user_id = v_me limit 1;

    share_confirmed := null;
    share_estimated := null;
    if me.id is not null then
      select s.share_confirmed, s.share_estimated into share_confirmed, share_estimated
      from public.v_traveller_shares s where s.trip_id = r.id and s.traveller_id = me.id;
    end if;
    if share_confirmed is null or share_estimated is null then
      select coalesce(trip_cards.share_confirmed, b.confirmed_per_person, 0), coalesce(trip_cards.share_estimated, b.estimated_per_person, 0)
        into share_confirmed, share_estimated
      from public.v_trip_budget b where b.trip_id = r.id;
    end if;

    next_due := (
      select jsonb_build_object('name', i.name, 'due_on', l.due_on, 'left', l.left_to_pay)
      from public.v_item_left l join public.items i on i.id = l.item_id
      where l.trip_id = r.id and l.due_on is not null and l.left_to_pay > 0
      order by l.due_on, i.name limit 1);

    select (array_agg(jsonb_build_object('name', u.name, 'options', u.n) order by u.position, u.name))[1], count(*)::integer
      into undecided, undecided_count
    from (
      select i.name, i.position, count(*)::integer as n
      from public.items i join public.options o on o.item_id = i.id
      where i.trip_id = r.id and o.trip_id = r.id and i.status <> 'dropped'
      group by i.id
      having count(*) >= 2 and not bool_or(o.is_chosen)
    ) u;

    today := case when current_date between r.start_date and coalesce(r.end_date, r.start_date) then (
      select coalesce(array_agg(i.name order by i.day_number, i.position, i.name), '{}')
      from public.items i
      where i.trip_id = r.id and i.status not in ('idea', 'dropped') and i.kind not in ('housing', 'transport')
        and (current_date - r.start_date + 1) between i.day_number and coalesce(i.end_day_number, i.day_number)
    ) end;

    select jsonb_agg(jsonb_build_object('name',
             case when s.mine then public.party_name(s.to_group, s.to_traveller)
                  else public.party_name(s.from_group, s.from_traveller) end,
             'amount', s.amount, 'you_pay', s.mine) order by s.amount desc)
             filter (where me.id in (s.from_traveller, s.to_traveller) or me.pay_group_id in (s.from_group, s.to_group)),
           count(*) = 0
      into settle, settled
    from (
      select x.*, coalesce(x.from_traveller = me.id or x.from_group = me.pay_group_id, false) as mine
      from public.trip_settlement(r.id) x
    ) s;

    return next;
  end loop;
end $$;
revoke all on function public.trip_cards() from public, anon;
grant execute on function public.trip_cards() to authenticated;
