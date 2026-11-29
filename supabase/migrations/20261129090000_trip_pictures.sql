-- A picture for each trip (29 Nov). Nothing here by default: the app picks it from the places. Once
-- someone picks another in Trip settings, its name is kept. The pictures themselves are in the app.
alter table public.trips add column picture text
  check (picture is null or picture ~ '^[a-z][a-z-]{1,29}$');

-- Your trips: the same cards, with the picture picked and each place's country. (A new column in its
-- answer: the function is made again, with the same rights.)
drop function public.trip_cards();

create function public.trip_cards()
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
language sql stable security invoker set search_path = '' as $$
  with undecided as (
    select i.trip_id, i.name, i.position, count(*)::integer as n
    from public.items i join public.options o on o.item_id = i.id
    where i.status <> 'dropped'
    group by i.id
    having count(*) >= 2 and not bool_or(o.is_chosen)
  )
  select
    t.id, t.name, t.start_date, t.end_date, t.created_at, t.currency, t.home_city,
    coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'nights', p.nights, 'country', p.country) order by p.position, p.name)
      from public.places p where p.trip_id = t.id
    ), '[]'::jsonb),
    coalesce((
      select jsonb_agg(jsonb_build_object('id', tr.id, 'name', tr.name, 'me', coalesce(tr.user_id = auth.uid(), false))
                       order by tr.position, tr.name)
      from public.travellers tr where tr.trip_id = t.id
    ), '[]'::jsonb),
    coalesce(mine.share_confirmed, b.confirmed_per_person, 0),
    coalesce(mine.share_estimated, b.estimated_per_person, 0),
    (
      select jsonb_build_object('name', i.name, 'due_on', l.due_on, 'left', l.left_to_pay)
      from public.v_item_left l join public.items i on i.id = l.item_id
      where l.trip_id = t.id and l.due_on is not null and l.left_to_pay > 0
      order by l.due_on, i.name limit 1
    ),
    (
      select jsonb_build_object('name', u.name, 'options', u.n)
      from undecided u where u.trip_id = t.id order by u.position, u.name limit 1
    ),
    (select count(*)::integer from undecided u where u.trip_id = t.id),
    case when current_date between t.start_date and coalesce(t.end_date, t.start_date) then (
      select coalesce(array_agg(i.name order by i.day_number, i.position, i.name), '{}')
      from public.items i
      where i.trip_id = t.id and i.status not in ('idea', 'dropped') and i.kind not in ('housing', 'transport')
        and (current_date - t.start_date + 1) between i.day_number and coalesce(i.end_day_number, i.day_number)
    ) end,
    (
      select jsonb_agg(jsonb_build_object('name', x.other, 'amount', x.amount, 'you_pay', x.you_pay) order by x.amount desc)
      from (
        select s.amount,
               coalesce(s.from_traveller = me.id or s.from_group = me.pay_group_id, false) as you_pay,
               case when coalesce(s.from_traveller = me.id or s.from_group = me.pay_group_id, false)
                    then public.party_name(s.to_group, s.to_traveller)
                    else public.party_name(s.from_group, s.from_traveller) end as other
        from public.trip_settlement(t.id) s
        where me.id in (s.from_traveller, s.to_traveller) or me.pay_group_id in (s.from_group, s.to_group)
      ) x
    ),
    not exists (select 1 from public.trip_settlement(t.id)),
    t.picture
  from public.trips t
  left join public.travellers me on me.trip_id = t.id and me.user_id = auth.uid()
  left join public.v_traveller_shares mine on mine.traveller_id = me.id
  left join public.v_trip_budget b on b.trip_id = t.id
  where exists (select 1 from public.trip_members m where m.trip_id = t.id and m.user_id = auth.uid())
  order by t.created_at desc
$$;

revoke all on function public.trip_cards() from public, anon;
grant execute on function public.trip_cards() to authenticated;
