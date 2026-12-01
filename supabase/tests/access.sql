-- Run against a disposable Supabase database after migrations. All fixtures
-- and exercise updates are rolled back.
begin;

insert into auth.users (id, email) values
    ('00000000-0000-4000-8000-000000000001', 'member@example.edu'),
    ('00000000-0000-4000-8000-000000000002', 'admin@example.edu');

insert into public.administrators (user_id)
values ('00000000-0000-4000-8000-000000000002');

insert into public.profiles (user_id, age) values
    ('00000000-0000-4000-8000-000000000001', 21),
    ('00000000-0000-4000-8000-000000000002', 22);
insert into public.fitness_goals (user_id, goal, daily_calorie_target) values
    ('00000000-0000-4000-8000-000000000001', 'gain_muscle', 2200),
    ('00000000-0000-4000-8000-000000000002', 'maintain_weight', 2000);
insert into public.meal_logs (user_id, meal_name, calories, log_date) values
    ('00000000-0000-4000-8000-000000000001', 'Member lunch', 450, '2026-11-29'),
    ('00000000-0000-4000-8000-000000000002', 'Admin lunch', 500, '2026-11-29');

insert into public.workout_logs (user_id, title, duration, log_date) values
    ('00000000-0000-4000-8000-000000000001', 'Member routine', 15, '2026-11-29'),
    ('00000000-0000-4000-8000-000000000002', 'Admin routine', 30, '2026-11-29');
insert into public.weight_logs (user_id, weight_kg, log_date) values
    ('00000000-0000-4000-8000-000000000001', 78.5, '2026-11-29'),
    ('00000000-0000-4000-8000-000000000002', 83.2, '2026-11-29');

do $$
begin
    if exists (
        select 1 from unnest(array['student@ufl.edu', 'Student-Test@UFL.EDU']) email
        where public.require_student_email(jsonb_build_object('user', jsonb_build_object('email', email)))
          is distinct from '{}'::jsonb
    ) then
        raise exception 'A UF address cannot register';
    end if;
    if exists (
        select 1 from unnest(array[
            'other@example.edu', 'other@example.com', 'other@dept.ufl.edu', 'other@ufl.edu.example',
            'other@@ufl.edu', '@ufl.edu', 'other name@ufl.edu', '', null
        ]::text[]) email
        where (public.require_student_email(jsonb_build_object('user', jsonb_build_object('email', email)))
          #>> '{error,http_code}') is distinct from '403'
    ) or (public.require_student_email('{}'::jsonb) #>> '{error,http_code}') is distinct from '403' then
        raise exception 'An ineligible address passed the signup hook';
    end if;
    if exists (select 1 from pg_namespace where nspname = 'gatorgains_registration') then
        raise exception 'Obsolete enrollment approval schema still exists';
    end if;
end;
$$;

set local role anon;
do $$
begin
    begin
        perform 1 from public.exercises;
        raise exception 'Anonymous catalog read succeeded';
    exception when insufficient_privilege then null;
    end;
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
do $$
begin
    if public.current_app_role() is distinct from 'member' then
        raise exception 'Default role is wrong';
    end if;
    if not exists (select 1 from public.exercises where equipment = 'dumbbells' and difficulty = 'beginner') then
        raise exception 'Member cannot filter catalog';
    end if;
    update public.exercises set instructions = 'Unauthorized' where name = 'Goblet squat';
    if found then raise exception 'Member modified catalog'; end if;
    delete from public.exercises where name = 'Goblet squat';
    if found then raise exception 'Member removed a catalog exercise'; end if;
    begin
        insert into public.exercises (name,instructions,equipment,difficulty,muscle_group,emphasis,sets,reps)
        values ('Unauthorized exercise','test','none','beginner','Core','strength',2,10);
        raise exception 'Member inserted a catalog exercise';
    exception when insufficient_privilege then null;
    end;
    begin
        insert into public.administrators values (auth.uid());
        raise exception 'Member assigned own administrator role';
    exception when insufficient_privilege then null;
    end;

    if (select count(*) from public.profiles where age in (21, 22)) <> 1
        or not exists (select 1 from public.profiles where age = 21)
        or exists (select 1 from public.fitness_goals where user_id <> auth.uid())
        or exists (select 1 from public.meal_logs where user_id <> auth.uid()) then
        raise exception 'Member private data isolation failed';
    end if;
    update public.profiles set age = 23 where user_id = '00000000-0000-4000-8000-000000000002';
    if found then raise exception 'Member modified another profile'; end if;
    update public.profiles set name = 'Member fixture', sex = 'prefer_not_to_say' where user_id = auth.uid();
    if not found then raise exception 'Member cannot update their profile name and sex'; end if;
    update public.fitness_goals set daily_calorie_target = 2100
        where user_id = '00000000-0000-4000-8000-000000000002';
    if found then raise exception 'Member modified another goal'; end if;
    delete from public.meal_logs where user_id = '00000000-0000-4000-8000-000000000002';
    if found then raise exception 'Member deleted another meal'; end if;
    if (select count(*) from public.workout_logs) <> 1
        or (select count(*) from public.weight_logs) <> 1
        or exists (select 1 from public.workout_logs where user_id <> auth.uid())
        or exists (select 1 from public.weight_logs where user_id <> auth.uid()) then
        raise exception 'Member activity history isolation failed';
    end if;
    update public.workout_logs set duration = 25 where user_id = '00000000-0000-4000-8000-000000000002';
    if found then raise exception 'Member edited another user''s workout'; end if;
    update public.weight_logs set weight_kg = 77 where user_id = auth.uid();
    if not found then raise exception 'Member cannot edit their weight'; end if;
    if not exists (select 1 from public.meal_ideas)
        or not exists (select 1 from public.workout_plans) then
        raise exception 'Member cannot read shared content';
    end if;
    update public.meal_ideas set title = 'Unauthorized write' where cooking = 'No cooking';
    if found then raise exception 'Member edited shared meal ideas'; end if;
    delete from public.workout_plans where duration = 15;
    if found then raise exception 'Member removed a shared workout plan'; end if;
    begin
        insert into public.workout_plans (title,instructions,duration,equipment,difficulty)
        values ('Unauthorized plan','test',15,'none','beginner');
        raise exception 'Member inserted a shared workout plan';
    exception when insufficient_privilege then null;
    end;
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
do $$
begin
    if public.current_app_role() is distinct from 'admin' then raise exception 'Admin role missing'; end if;
    update public.exercises set instructions = 'Updated by authorized operator' where name = 'Goblet squat';
    if not found then raise exception 'Admin cannot update exercise'; end if;
    update public.meal_ideas set cost_cents = 199 where title = 'Yogurt and banana oats';
    if not found then raise exception 'Administrator cannot update a meal idea'; end if;
    insert into public.workout_plans (title,instructions,duration,equipment,difficulty)
        values ('Temporary administrator plan','test',15,'none','beginner');
    delete from public.workout_plans where title = 'Temporary administrator plan';
    if not found then raise exception 'Administrator cannot remove a workout plan'; end if;
    if exists (select 1 from public.workout_logs where user_id <> auth.uid())
        or exists (select 1 from public.weight_logs where user_id <> auth.uid()) then
        raise exception 'Administrator can see another account''s activity history';
    end if;
    if exists (select 1 from public.profiles where user_id <> auth.uid())
        or exists (select 1 from public.fitness_goals where user_id <> auth.uid())
        or exists (select 1 from public.meal_logs where user_id <> auth.uid()) then
        raise exception 'Administrator can see another account''s private data';
    end if;
    begin
        perform public.require_student_email('{}'::jsonb);
        raise exception 'Application account can invoke the signup hook';
    exception when insufficient_privilege then null;
    end;
end;
$$;

reset role;
do $$
begin
    if not has_function_privilege('supabase_auth_admin', 'public.require_student_email(jsonb)', 'EXECUTE') then
        raise exception 'Supabase Auth cannot execute the signup hook';
    end if;
end;
$$;

-- Weight synchronization: exercise the same owner-scoped writes as the UI.
insert into auth.users (id, email)
values ('00000000-0000-4000-8000-000000000003', 'weight-fixture@ufl.edu');
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000003', true);
do $$
declare
    today date := (current_timestamp at time zone 'America/New_York')::date;
begin
    insert into public.profiles (user_id, age, weight_kg) values (auth.uid(), 22, 63);
    if (select weight_kg from public.weight_logs where user_id = auth.uid() and log_date = today) is distinct from 63::numeric then
        raise exception 'Initial profile weight was not recorded';
    end if;
    insert into public.weight_logs (user_id, log_date, weight_kg) values (auth.uid(), today - 1, 60);
    if (select weight_kg from public.profiles where user_id = auth.uid()) is distinct from 63::numeric then
        raise exception 'Historical weight overwrote current profile';
    end if;
    insert into public.weight_logs (user_id, log_date, weight_kg) values (auth.uid(), today, 64)
        on conflict (user_id, log_date) do update set weight_kg = excluded.weight_kg;
    if (select weight_kg from public.profiles where user_id = auth.uid()) is distinct from 64::numeric then
        raise exception 'Latest weight did not update profile';
    end if;
    update public.profiles set weight_kg = 65 where user_id = auth.uid();
    if (select weight_kg from public.weight_logs where user_id = auth.uid() and log_date = today) is distinct from 65::numeric
        or (select weight_kg from public.weight_logs where user_id = auth.uid() and log_date = today - 1) is distinct from 60::numeric
        or (select count(*) from public.weight_logs where user_id = auth.uid()) <> 2 then
        raise exception 'Profile edit did not preserve dated weight history';
    end if;
    update public.profiles set weight_kg = 65, age = 23 where user_id = auth.uid();
    if (select count(*) from public.weight_logs where user_id = auth.uid()) <> 2 then
        raise exception 'Unchanged profile weight created an extra entry';
    end if;
end;
$$;
reset role;

rollback;
