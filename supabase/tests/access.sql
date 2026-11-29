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
    update public.fitness_goals set daily_calorie_target = 2100
        where user_id = '00000000-0000-4000-8000-000000000002';
    if found then raise exception 'Member modified another goal'; end if;
    delete from public.meal_logs where user_id = '00000000-0000-4000-8000-000000000002';
    if found then raise exception 'Member deleted another meal'; end if;
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
do $$
begin
    if public.current_app_role() is distinct from 'admin' then raise exception 'Admin role missing'; end if;
    update public.exercises set instructions = 'Updated by authorized operator' where name = 'Goblet squat';
    if not found then raise exception 'Admin cannot update exercise'; end if;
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
set local role supabase_auth_admin;
do $$
begin
    if public.require_student_email('{"user":{"email":"student+tag@dept.UFL.EDU"}}') <> '{}'::jsonb
        or (public.require_student_email('{"user":{"email":"student@ufl.edu.example"}}') #>> '{error,http_code}') is distinct from '403'
        or (public.require_student_email('{"user":{"email":"student@example.com"}}') #>> '{error,http_code}') is distinct from '403'
        or (public.require_student_email('{}') #>> '{error,http_code}') is distinct from '403' then
        raise exception 'Student signup hook returned an unexpected result';
    end if;
end;
$$;

rollback;
