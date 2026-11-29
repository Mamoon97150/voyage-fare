-- The public demo trip (29 Nov 2026): Colombia & Panama while it's being planned, based on a real
-- trip. Read-only, opened from the welcome page without an account. Nothing is read from anybody's
-- trip: everything is written here (the route and the ideas are real; hotels' and flights' prices,
-- the bookings and the four travellers aren't). No package. Run it as the database owner, as often
-- as needed: it replaces the old demo. Its French is src/lang/demoFr.ts (a test checks it's whole).
--
-- A line: place (key below, none = the whole trip), day, kind, name, options [...], plus any column.
-- "state": chosen | booked (chosen = its first option). An idea in a moment: "moment" + "picked".
do $$
declare
  demo constant uuid := gen_random_uuid();
  cop constant numeric := 0.00024;
  usd constant numeric := 0.86;
  who jsonb := '{}';
  place jsonb := '{}';
  moment jsonb := '{}';
  r jsonb;
  o jsonb;
  v uuid;
  v_option uuid;
  v_room uuid;
  n integer := 0;
  k integer;
  j integer;
begin
  delete from public.trips where is_demo;

  insert into public.trips (id, name, start_date, end_date, currency, target_amount, target_scope, is_demo,
                            created_by, home_city, home_latitude, home_longitude)
  values (demo, 'Colombia & Panama', '2027-09-04', '2027-09-18', 'EUR', 2000, 'per_person', true,
          null, 'St Martin', 18.0425, -63.0548);

  for r in select * from jsonb_array_elements('["Ana","Bea","Cleo","Eva"]') loop
    insert into public.travellers (trip_id, name, position) values (demo, r #>> '{}', n) returning id into v;
    who := who || jsonb_build_object(r #>> '{}', v);
    n := n + 1;
  end loop;

  n := 0;
  for r in select * from jsonb_array_elements('[
    {"key":"bogota","name":"Bogotá","country":"Colombia","lat":4.711,"lng":-74.0721,"nights":2},
    {"key":"guatape","name":"Guatapé","country":"Colombia","lat":6.2326,"lng":-75.158,"nights":2},
    {"key":"medellin","name":"Medellín","country":"Colombia","lat":6.2442,"lng":-75.5812,"nights":4},
    {"key":"cartagena","name":"Cartagena","country":"Colombia","lat":10.391,"lng":-75.4794,"nights":5},
    {"key":"panama","name":"Panama City","country":"Panama","lat":8.9824,"lng":-79.5199,"nights":1}
  ]') loop
    insert into public.places (trip_id, name, country, latitude, longitude, nights, position)
    values (demo, r->>'name', r->>'country', (r->>'lat')::float, (r->>'lng')::float, (r->>'nights')::int, n)
    returning id into v;
    place := place || jsonb_build_object(r->>'key', v);
    n := n + 1;
  end loop;

  n := 0;
  for r in select * from jsonb_array_elements('[
    {"key":"b1-dinner","place":"bogota","day":1,"kind":"meal","meal":"dinner","name":"Dinner"},
    {"key":"b2-morning","place":"bogota","day":2,"kind":"fill","name":"Morning"},
    {"key":"b2-lunch","place":"bogota","day":2,"kind":"meal","meal":"lunch","name":"Lunch"},
    {"key":"b2-afternoon","place":"bogota","day":2,"kind":"fill","name":"Afternoon"},
    {"key":"b2-dinner","place":"bogota","day":2,"kind":"meal","meal":"dinner","name":"Dinner"},
    {"key":"g3-dinner","place":"guatape","day":3,"kind":"meal","meal":"dinner","name":"Dinner"},
    {"key":"g4-lake","place":"guatape","day":4,"kind":"fill","name":"On the lake"},
    {"key":"m5-dinner","place":"medellin","day":5,"kind":"meal","meal":"dinner","name":"Dinner"},
    {"key":"m6-lunch","place":"medellin","day":6,"kind":"meal","meal":"lunch","name":"Lunch"},
    {"key":"m6-evening","place":"medellin","day":6,"kind":"fill","name":"Evening"},
    {"key":"m7-thrill","place":"medellin","day":7,"kind":"fill","name":"Something thrilling"},
    {"key":"c9-dinner","place":"cartagena","day":9,"kind":"meal","meal":"dinner","name":"Dinner"},
    {"key":"c10-trip","place":"cartagena","day":10,"kind":"fill","name":"Day trip"},
    {"key":"c12-dinner","place":"cartagena","day":12,"kind":"meal","meal":"dinner","name":"Birthday dinner"},
    {"key":"p14-afternoon","place":"panama","day":14,"kind":"fill","name":"Afternoon"}
  ]') loop
    insert into public.moments (trip_id, place_id, day_number, kind, meal, name, position)
    values (demo, (place->>(r->>'place'))::uuid, (r->>'day')::int, r->>'kind', r->>'meal', r->>'name', n)
    returning id into v;
    moment := moment || jsonb_build_object(r->>'key', v);
    n := n + 1;
  end loop;

  n := 0;
  for r in select * from jsonb_array_elements($lines$[
    {"kind":"transport","name":"Flights there and back","day":1,"state":"booked",
     "paid":[{"kind":"payment","amount":2240,"by":"Ana","on":"2026-11-12"}],
     "legs":[{"mode":"plane","from":"St Martin","to":"Bogotá","via":"Panama","day":1},
             {"mode":"plane","from":"Panama City","to":"St Martin","after":"panama","day":15}],
     "options":[{"name":"Copa","amount":2240,"details":{"mode":"plane","bag":true,"refundable":false,
       "out":{"fromAirport":"SXM","toAirport":"BOG","leaves":"12:32","arrives":"17:07","stops":1,"via":"Panama"},
       "back":{"fromAirport":"PTY","toAirport":"SXM","leaves":"07:24","arrives":"11:33","stops":0}}}]},
    {"kind":"transport","name":"Bogotá → Guatapé","day":3,"state":"booked",
     "paid":[{"kind":"payment","amount":328,"by":"Bea","on":"2026-11-20"}],
     "legs":[{"mode":"plane","from":"Bogotá","to":"Guatapé","via":"Medellín","after":"bogota","day":3}],
     "options":[{"name":"Avianca","amount":328,"details":{"mode":"plane","bag":true,
       "out":{"fromAirport":"BOG","toAirport":"MDE","leaves":"16:50","arrives":"17:50","stops":0}}}]},
    {"kind":"transport","name":"Guatapé → Medellín","day":5,"state":"chosen",
     "legs":[{"mode":"car","from":"Guatapé","to":"Medellín","after":"guatape","day":5}],
     "options":[{"name":"Private transfer","amount":70,"details":{"mode":"car"}}, {"name":"Bus","amount":20,"details":{"mode":"bus"}}]},
    {"kind":"transport","name":"Medellín → Cartagena","day":9,"state":"chosen",
     "legs":[{"mode":"plane","from":"Medellín","to":"Cartagena","after":"medellin","day":9}],
     "options":[
      {"name":"Avianca","amount":296,"details":{"mode":"plane","bag":true,
       "out":{"fromAirport":"MDE","toAirport":"CTG","leaves":"17:40","arrives":"18:55","stops":0}}},
      {"name":"LATAM","amount":252,"details":{"mode":"plane","bag":false,
       "out":{"fromAirport":"MDE","toAirport":"CTG","leaves":"21:05","arrives":"22:20","stops":0}}}]},
    {"kind":"transport","name":"Cartagena → Panama City","day":14,"state":"booked",
     "paid":[{"kind":"payment","amount":620,"each":true,"on":"2026-11-20"}],
     "legs":[{"mode":"plane","from":"Cartagena","to":"Panama City","after":"cartagena","day":14}],
     "options":[{"name":"Copa","amount":620,"details":{"mode":"plane","bag":true,
       "out":{"fromAirport":"CTG","toAirport":"PTY","leaves":"09:45","arrives":"11:07","stops":0}}}]},
    {"kind":"insurance","name":"Travel insurance","state":"chosen","options":[{"name":"For the four of us","amount":148}]},

    {"place":"bogota","kind":"housing","name":"Stay in Bogotá","day":1,"end":3,"state":"booked",
     "paid":[{"kind":"payment","amount":436,"by":"Bea","on":"2026-11-22"}],
     "options":[{"name":"Grand Hyatt Bogotá","amount":436,"lat":4.6586,"lng":-74.1087,
      "details":{"type":"Hotel","looks":4,"location":"Close to the old town","breakfast":true}}]},
    {"place":"guatape","kind":"housing","name":"Stay in Guatapé","day":3,"end":5,"state":"booked","due":"2027-07-01",
     "paid":[{"kind":"deposit","amount":120,"by":"Cleo","on":"2026-11-24"}],
     "options":[{"name":"The Boato Hotel","amount":400,"lat":6.2338,"lng":-75.1600,
      "details":{"type":"Hotel","looks":5,"location":"On the lake","breakfast":true,"freeCancellation":false}}]},
    {"place":"medellin","kind":"housing","name":"Stay in Medellín","day":5,"end":9,
     "options":[
      {"name":"Hotel Los Balcones","amount":620,"favourite":true,"lat":6.2088,"lng":-75.5671,
       "details":{"type":"Hotel","looks":5,"location":"In El Poblado, close to everything","breakfast":true,"freeCancellation":true}},
      {"name":"Loft Provenza","amount":540,"lat":6.2099,"lng":-75.5690,
       "details":{"type":"Apartment","looks":4,"location":"Lively street, noisy at night","breakfast":false,"freeCancellation":false}},
      {"name":"Casa Jardín","amount":460,"lat":6.2457,"lng":-75.5896,
       "details":{"type":"Guesthouse","looks":3,"location":"Quiet, 15 min from the centre","breakfast":true,"freeCancellation":true}}]},
    {"place":"cartagena","kind":"housing","name":"Stay in Cartagena","day":9,"end":14,"state":"chosen",
     "options":[
      {"name":"Hotel Casona del Porvenir","amount":960,"lat":10.4255,"lng":-75.5502,
       "rooms":[{"name":"Room with the balcony","amount":540,"who":["Ana","Bea"]},{"name":"Room on the patio","amount":420,"who":["Cleo","Eva"]}],
       "details":{"type":"Hotel","looks":5,"location":"Inside the walls","breakfast":true,"freeCancellation":true}},
      {"name":"Apartamento Getsemaní","amount":780,"lat":10.4219,"lng":-75.5457,
       "details":{"type":"Apartment","looks":3,"location":"In Getsemaní, no lift","breakfast":false,"freeCancellation":true}}]},
    {"place":"panama","kind":"housing","name":"Stay in Panama City","day":14,"end":15,"state":"chosen",
     "options":[{"name":"Riande Aeropuerto","amount":168,"lat":9.0666,"lng":-79.3964,
      "details":{"type":"Hotel","looks":3,"location":"5 min from the airport","breakfast":true,"freeCancellation":true}}]},

    {"place":"bogota","moment":"b1-dinner","kind":"restaurant","name":"El Chato","amount":280,"lat":4.6446,"lng":-74.0560,"needs_booking":true,"food_kind":"Colombian, modern"},
    {"place":"bogota","moment":"b1-dinner","kind":"restaurant","name":"Villanos en Bermudas","amount":200,"lat":4.6503,"lng":-74.0570,"needs_booking":true},
    {"place":"bogota","moment":"b1-dinner","kind":"restaurant","name":"Andrés DC","amount":162823,"currency":"COP","lat":4.6666,"lng":-74.0530,"food_kind":"Grill and dancing"},
    {"place":"bogota","moment":"b1-dinner","kind":"restaurant","name":"Mesa Franca","amount":140,"lat":4.6457,"lng":-74.0620},
    {"place":"bogota","moment":"b2-morning","kind":"activity","name":"Paloquemao market","amount":28,"lat":4.6171,"lng":-74.0849},
    {"place":"bogota","moment":"b2-morning","kind":"activity","name":"Usaquén flea market","amount":0,"lat":4.6949,"lng":-74.0311},
    {"place":"bogota","moment":"b2-lunch","kind":"restaurant","name":"La Puerta Falsa","amount":28,"picked":true,"day":2,"lat":4.5975,"lng":-74.0748,"food_kind":"Ajiaco and tamales"},
    {"place":"bogota","moment":"b2-afternoon","kind":"activity","name":"Museo Botero","amount":0,"picked":true,"day":2,"lat":4.5967,"lng":-74.0731},
    {"place":"bogota","moment":"b2-afternoon","kind":"activity","name":"Museo del Oro","amount":4,"lat":4.6019,"lng":-74.0722},
    {"place":"bogota","moment":"b2-afternoon","kind":"activity","name":"Graffiti tour","amount":40,"lat":4.6010,"lng":-74.0690},
    {"place":"bogota","kind":"activity","name":"Sunset from Monserrate","lat":4.6058,"lng":-74.0555},
    {"place":"bogota","kind":"restaurant","name":"Prudencia","lat":4.5951,"lng":-74.0710,"food_kind":"Colombian, modern"},

    {"place":"guatape","moment":"g3-dinner","kind":"restaurant","name":"La Fogata","amount":48,"picked":true,"day":3,"lat":6.2345,"lng":-75.1583,"food_kind":"Trout from the lake"},
    {"place":"guatape","moment":"g3-dinner","kind":"restaurant","name":"Restaurant of The Boato","amount":90,"lat":6.2338,"lng":-75.1600},
    {"place":"guatape","kind":"activity","name":"Climb La Piedra del Peñol","day":4,"state":"chosen","start":"09:00","lat":6.2206,"lng":-75.1786,
     "duration":"2 h","options":[{"name":"Climb La Piedra del Peñol","amount":80000,"currency":"COP"}]},
    {"place":"guatape","moment":"g4-lake","kind":"activity","name":"Shared boat","amount":24,"lat":6.2360,"lng":-75.1600},
    {"place":"guatape","moment":"g4-lake","kind":"activity","name":"Private boat","amount":55,"lat":6.2365,"lng":-75.1605},
    {"place":"guatape","kind":"activity","name":"Walk down the Calle del Recuerdo","lat":6.2326,"lng":-75.1590},

    {"place":"medellin","moment":"m5-dinner","kind":"restaurant","name":"Carmen","amount":240,"lat":6.2080,"lng":-75.5670,"needs_booking":true,"food_kind":"Colombian, modern"},
    {"place":"medellin","moment":"m5-dinner","kind":"restaurant","name":"Mar y Fuego","amount":137025,"currency":"COP","lat":6.2095,"lng":-75.5678},
    {"place":"medellin","moment":"m5-dinner","kind":"restaurant","name":"OCI.mde","lat":6.2105,"lng":-75.5705},
    {"place":"medellin","kind":"activity","name":"Comuna 13 with a local guide","day":6,"state":"booked","start":"10:00","duration":"3 h","lat":6.2560,"lng":-75.6210,
     "options":[{"name":"Comuna 13 with a local guide","amount":100}]},
    {"place":"medellin","moment":"m6-lunch","kind":"restaurant","name":"Mondongo’s","amount":60,"picked":true,"day":6,"lat":6.2085,"lng":-75.5685,"food_kind":"Bandeja paisa"},
    {"place":"medellin","moment":"m6-lunch","kind":"restaurant","name":"Hatoviejo","amount":72,"lat":6.2070,"lng":-75.5660},
    {"place":"medellin","moment":"m6-evening","kind":"activity","name":"La 70, then Son Havana","lat":6.2460,"lng":-75.5890},
    {"place":"medellin","moment":"m6-evening","kind":"activity","name":"Provenza","lat":6.2092,"lng":-75.5680},
    {"place":"medellin","moment":"m7-thrill","kind":"activity","name":"Paragliding","amount":315,"currency":"USD","picked":true,"day":7,"for":["Ana","Cleo","Eva"],"lat":6.3290,"lng":-75.5540,"needs_booking":true},
    {"place":"medellin","moment":"m7-thrill","kind":"activity","name":"Quad bikes","amount":160,"lat":6.2700,"lng":-75.6600},
    {"place":"medellin","kind":"activity","name":"Coffee finca","day":8,"options":[
      {"name":"With transport and lunch","amount":312,"currency":"USD"},{"name":"On our own","amount":120}]},
    {"place":"medellin","kind":"activity","name":"Pueblito Paisa","lat":6.2353,"lng":-75.5800},

    {"place":"cartagena","moment":"c9-dinner","kind":"restaurant","name":"La Cevichería","amount":103796,"currency":"COP","lat":10.4277,"lng":-75.5487,"food_kind":"Seafood"},
    {"place":"cartagena","moment":"c9-dinner","kind":"restaurant","name":"Candé","amount":120,"lat":10.4262,"lng":-75.5495,"food_kind":"Cooking from the coast"},
    {"place":"cartagena","moment":"c10-trip","kind":"activity","name":"Rosario Islands by boat","amount":260,"picked":true,"day":10,"lat":10.1760,"lng":-75.7480,"needs_booking":true},
    {"place":"cartagena","moment":"c10-trip","kind":"activity","name":"Palenque","amount":1680000,"currency":"COP","lat":10.1033,"lng":-75.1990},
    {"place":"cartagena","moment":"c10-trip","kind":"activity","name":"Totumo mud volcano","amount":140,"lat":10.7444,"lng":-75.2414},
    {"place":"cartagena","kind":"activity","name":"Ana’s photoshoot","day":11,"for":["Ana"],"lat":10.4240,"lng":-75.5510,
     "options":[{"name":"Local photographer","amount":90},{"name":"Flytographer","amount":425},{"name":"Flying dress","amount":230,"currency":"USD","favourite":true}]},
    {"place":"cartagena","moment":"c12-dinner","kind":"restaurant","name":"Celele","amount":340,"lat":10.4213,"lng":-75.5470,"needs_booking":true,"food_kind":"Cooking from the coast"},
    {"place":"cartagena","moment":"c12-dinner","kind":"restaurant","name":"Juan del Mar","amount":180,"lat":10.4282,"lng":-75.5480,"food_kind":"Seafood"},
    {"place":"cartagena","kind":"restaurant","name":"Café del Mar","lat":10.4250,"lng":-75.5530,"food_kind":"Drinks at sunset"},
    {"place":"cartagena","kind":"activity","name":"Salsa class","lat":10.4220,"lng":-75.5465},

    {"place":"panama","moment":"p14-afternoon","kind":"activity","name":"Casco Viejo","amount":0,"lat":8.9525,"lng":-79.5350},
    {"place":"panama","moment":"p14-afternoon","kind":"activity","name":"Miraflores locks","amount":80,"lat":8.9970,"lng":-79.5910},
    {"place":"panama","kind":"restaurant","name":"Fish market","lat":8.9570,"lng":-79.5355,"food_kind":"Seafood"}
  ]$lines$) loop
    n := n + 1;
    -- An idea that isn't in a list of options is one option of its own, as the app makes it.
    if r ? 'moment' or not r ? 'options' then
      r := r || jsonb_build_object('options', jsonb_build_array(
        jsonb_strip_nulls(jsonb_build_object('name', r->>'name', 'amount', r->'amount', 'currency', r->'currency',
                                             'lat', r->'lat', 'lng', r->'lng'))));
    end if;
    insert into public.items (trip_id, place_id, kind, category, name, day_number, end_day_number, moment_id, meal, start_time,
                              duration, food_kind, needs_booking, due_on, latitude, longitude, position)
    values (demo, (place->>(r->>'place'))::uuid, r->>'kind',
            public.item_category(r->>'kind', (place->>(r->>'place'))::uuid), r->>'name', (r->>'day')::int, (r->>'end')::int,
            (moment->>(r->>'moment'))::uuid,
            (select m.meal from public.moments m where m.id = (moment->>(r->>'moment'))::uuid),
            (r->>'start')::time, r->>'duration', r->>'food_kind', (r->>'needs_booking')::boolean,
            (r->>'due')::date, (r->>'lat')::float, (r->>'lng')::float, n)
    returning id into v;

    k := 0;
    for o in select * from jsonb_array_elements(r->'options') loop
      insert into public.options (trip_id, item_id, name, amount, currency, rate, is_chosen, is_favourite, details,
                                  latitude, longitude, position)
      values (demo, v, o->>'name', (o->>'amount')::numeric, coalesce(o->>'currency', 'EUR'),
              case o->>'currency' when 'COP' then cop when 'USD' then usd else 1 end,
              k = 0 and (r ? 'state' or coalesce((r->>'picked')::boolean, false)),
              coalesce((o->>'favourite')::boolean, false), coalesce(o->'details', '{}'),
              (o->>'lat')::float, (o->>'lng')::float, k)
      returning id into v_option;
      for j in 0 .. coalesce(jsonb_array_length(o->'rooms'), 0) - 1 loop
        insert into public.rooms (trip_id, option_id, name, amount, position)
        values (demo, v_option, o->'rooms'->j->>'name', (o->'rooms'->j->>'amount')::numeric, j) returning id into v_room;
        insert into public.room_occupants (room_id, traveller_id, trip_id)
        select v_room, (who->>x)::uuid, demo from jsonb_array_elements_text(o->'rooms'->j->'who') x;
      end loop;
      k := k + 1;
    end loop;

    insert into public.item_split_travellers (item_id, traveller_id, trip_id)
    select v, (who->>x)::uuid, demo from jsonb_array_elements_text(coalesce(r->'for', '[]')) x;

    k := 0;
    for o in select * from jsonb_array_elements(coalesce(r->'legs', '[]')) loop
      k := k + 1;
      insert into public.item_legs (trip_id, item_id, leg_number, mode, from_name, to_name, via, day_number, after_place_id)
      values (demo, v, k, o->>'mode', o->>'from', o->>'to', o->>'via', (o->>'day')::int, (place->>(o->>'after'))::uuid);
    end loop;

    if r->>'state' = 'booked' then
      update public.items i set status = 'booked', actual_amount = c.amount, actual_currency = c.currency, actual_rate = c.rate
      from public.options c where i.id = v and c.item_id = i.id and c.is_chosen;
      for o in select * from jsonb_array_elements(coalesce(r->'paid', '[]')) loop
        insert into public.payments (trip_id, item_id, kind, amount, currency, paid_by, paid_each, paid_on)
        values (demo, v, o->>'kind', (o->>'amount')::numeric, 'EUR', (who->>(o->>'by'))::uuid,
                coalesce((o->>'each')::boolean, false), (o->>'on')::date);
      end loop;
      -- What add_payment does after each payment: all paid → paid.
      perform private.sync_paid(v);
    end if;
  end loop;

  -- What isn't planned line by line, each a day.
  insert into public.daily_estimates (trip_id, place_id, category, label, amount, currency, days)
  values (demo, null, 'food', 'Breakfasts, coffees, small meals', 12, 'EUR', 14),
         (demo, null, 'local_transport', 'Ubers and taxis', 4, 'EUR', 12);
end $$;
