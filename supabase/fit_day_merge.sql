-- Superhero: одна тренировка в день. День начинается в 04:00 по местному времени.
alter table fit_workouts add column if not exists merged_ids uuid[] not null default '{}';

-- местный «тренировочный» день: сдвиг часового пояса (минуты, как getTimezoneOffset) и граница в 04:00
create or replace function private.fit_day(t timestamptz, tzo int) returns date
language sql immutable as $$ select ((t at time zone 'UTC') - make_interval(mins => coalesce(tzo, -300)) - interval '4 hours')::date $$;

create or replace function public.fit_save_workout(p jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  uid uuid := auth.uid(); wid uuid; did uuid; st jsonb; i int := 0; t0 timestamptz; t1 timestamptz; tzo int;
  before_lv jsonb; before_xp jsonb; before_rec jsonb; before_hero int; res jsonb; mus jsonb; prs jsonb; ex_ok boolean;
begin
  if uid is null then raise exception 'login'; end if;
  wid := (p->>'id')::uuid;
  -- уже сохранено (повторная отправка из очереди)
  select id into did from fit_workouts where user_id = uid and (id = wid or wid = any(merged_ids)) limit 1;
  if did is not null then return (select summary from fit_workouts where id = did); end if;
  if exists(select 1 from fit_workouts where id = wid) then raise exception 'bad_id'; end if;
  if jsonb_array_length(coalesce(p->'sets','[]')) > 300 then raise exception 'too_many_sets'; end if;
  insert into fit_profiles(user_id) values (uid) on conflict do nothing;

  select coalesce(jsonb_object_agg(muscle, level), '{}'), coalesce(jsonb_object_agg(muscle, xp), '{}') into before_lv, before_xp from fit_muscle_stats where user_id = uid;
  select coalesce(jsonb_object_agg(ex, e1rm), '{}') into before_rec from fit_records where user_id = uid;
  select level into before_hero from fit_profiles where user_id = uid;

  t0 := coalesce((p->>'started_at')::timestamptz, now());
  t1 := coalesce((p->>'finished_at')::timestamptz, now());
  tzo := coalesce(nullif(p->>'tzo','')::int, -300);

  -- тренировка этого дня уже есть - дописываем подходы в неё
  select id into did from fit_workouts
    where user_id = uid and private.fit_day(started_at, tzo) = private.fit_day(t0, tzo)
    order by started_at limit 1;
  if did is not null then
    update fit_workouts set merged_ids = array_append(merged_ids, wid),
      started_at = least(started_at, t0), finished_at = greatest(finished_at, t1),
      name = case when name = 'Свободная тренировка' and coalesce(p->>'name','') <> '' then left(p->>'name', 80) else name end,
      program_id = coalesce(program_id, nullif(p->>'program_id','')::uuid),
      day_idx = coalesce(day_idx, nullif(p->>'day_idx','')::int)
      where id = did;
    select coalesce(max(idx) + 1, 0) into i from fit_sets where workout_id = did;
  else
    did := wid;
    insert into fit_workouts(id, user_id, started_at, finished_at, name, program_id, day_idx, note, feel)
    values (did, uid, t0, t1, left(p->>'name', 80),
      nullif(p->>'program_id','')::uuid, nullif(p->>'day_idx','')::int, left(p->>'note', 1000), nullif(p->>'feel','')::int);
  end if;

  for st in select * from jsonb_array_elements(coalesce(p->'sets','[]')) loop
    select exists(select 1 from fit_exercises e where e.id = st->>'ex' and (e.owner is null or e.owner = uid)) into ex_ok;
    if not ex_ok then continue; end if;
    insert into fit_sets(workout_id, user_id, ex, idx, w, reps, rir, kind, at)
    values (did, uid, st->>'ex', i,
      least(greatest(coalesce((st->>'w')::numeric, 0), 0), 1000),
      least(greatest(coalesce((st->>'reps')::int, 0), 0), 200),
      case when st ? 'rir' and st->>'rir' <> '' then least(greatest((st->>'rir')::int, 0), 10) end,
      case when st->>'kind' in ('warm','work','drop','fail') then st->>'kind' else 'work' end,
      coalesce((st->>'at')::timestamptz, t0 + make_interval(secs => i * 90)));
    i := i + 1;
  end loop;

  perform private.fit_recalc(uid);

  select coalesce(jsonb_agg(jsonb_build_object('m', s.muscle, 'gain', round(s.xp - coalesce((before_xp->>s.muscle)::numeric, 0), 1),
      'lv0', coalesce((before_lv->>s.muscle)::int, 1), 'lv', s.level, 'xp', s.xp) order by s.xp - coalesce((before_xp->>s.muscle)::numeric, 0) desc), '[]')
    into mus from fit_muscle_stats s where s.user_id = uid and s.xp - coalesce((before_xp->>s.muscle)::numeric, 0) > 0.05;
  select coalesce(jsonb_agg(jsonb_build_object('ex', r.ex, 'e1rm', r.e1rm, 'prev', (before_rec->>r.ex)::numeric, 'w', r.w, 'reps', r.reps)), '[]')
    into prs from fit_records r where r.user_id = uid and r.e1rm > coalesce((before_rec->>r.ex)::numeric, 0) + 0.05 and before_rec ? r.ex;

  select jsonb_build_object('xp', w.xp, 'muscles', mus, 'prs', prs, 'hero0', before_hero, 'hero', p2.level, 'hero_xp', p2.xp, 'rank', p2.rank, 'day', did <> wid, 'wid', did)
    into res from fit_workouts w, fit_profiles p2 where w.id = did and p2.user_id = uid;
  update fit_workouts set summary = res where id = did;
  return res;
end $function$;

-- склеить старые записи: все тренировки одного дня в одну (первую)
create or replace function private.fit_merge_days(uid uuid, tzo int) returns int
language plpgsql security definer set search_path to 'public' as $function$
declare g record; n int := 0; off int;
begin
  for g in
    select private.fit_day(started_at, tzo) d, array_agg(id order by started_at, created_at) ids
    from fit_workouts where user_id = uid group by 1 having count(*) > 1
  loop
    select coalesce(max(idx) + 1, 0) into off from fit_sets where workout_id = g.ids[1];
    -- переносим подходы остальных по порядку времени
    with s as (select id, row_number() over (order by at, workout_id, idx) - 1 rn from fit_sets where workout_id = any(g.ids[2:]))
      update fit_sets f set workout_id = g.ids[1], idx = off + s.rn from s where f.id = s.id;
    update fit_workouts w set
      started_at = (select min(started_at) from fit_workouts where id = any(g.ids)),
      finished_at = (select max(finished_at) from fit_workouts where id = any(g.ids)),
      merged_ids = w.merged_ids || g.ids[2:] || (select coalesce(array_agg(m), '{}') from fit_workouts x, unnest(x.merged_ids) m where x.id = any(g.ids[2:]))
      where w.id = g.ids[1];
    delete from fit_workouts where id = any(g.ids[2:]) and user_id = uid;
    n := n + array_length(g.ids, 1) - 1;
  end loop;
  if n > 0 then perform private.fit_recalc(uid); end if;
  return n;
end $function$;

create or replace function public.fit_merge_me(p_tzo int default -300) returns int
language plpgsql security definer set search_path to 'public' as $function$
begin
  if auth.uid() is null then raise exception 'login'; end if;
  return private.fit_merge_days(auth.uid(), p_tzo);
end $function$;
