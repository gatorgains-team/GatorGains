begin;

-- Explicit Data API grants for projects without legacy default grants.
-- The original owner-only RLS policies continue to restrict all rows.
grant select, insert, update on public.profiles, public.fitness_goals to authenticated;
grant select, insert, update, delete on public.meal_logs to authenticated;

-- Accounts without an explicit override are Members. Only database operators
-- can grant or revoke Administrator access.
create table public.administrators (
    user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.administrators enable row level security;
revoke all on public.administrators from public, anon, authenticated;

create function public.current_app_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
    select case
        when auth.uid() is null then null
        when exists (
            select 1 from public.administrators where user_id = auth.uid()
        ) then 'admin'
        else 'member'
    end;
$$;
revoke all on function public.current_app_role() from public, anon, authenticated;
grant execute on function public.current_app_role() to authenticated;

create table public.exercises (
    id uuid primary key default gen_random_uuid(),
    name text not null unique check (length(trim(name)) between 1 and 100),
    instructions text not null check (length(trim(instructions)) between 1 and 2000),
    equipment text not null check (equipment in ('none', 'dumbbells', 'gym')),
    difficulty text not null check (difficulty in ('beginner', 'intermediate')),
    muscle_group text not null check (length(trim(muscle_group)) between 1 and 100),
    emphasis text not null check (emphasis in ('strength', 'conditioning')),
    sets int not null check (sets between 1 and 5),
    reps int check (reps between 1 and 40),
    seconds int check (seconds between 5 and 120),
    check ((reps is null) <> (seconds is null))
);
create index exercises_equipment_difficulty_idx on public.exercises (equipment, difficulty);
alter table public.exercises enable row level security;
revoke all on public.exercises from public, anon, authenticated;
grant select, update (instructions) on public.exercises to authenticated;
create policy "Signed in users can read exercises" on public.exercises
    for select to authenticated using (true);
create policy "Administrators can update exercises" on public.exercises
    for update to authenticated
    using ((select public.current_app_role()) = 'admin')
    with check ((select public.current_app_role()) = 'admin');

insert into public.exercises
    (name, instructions, equipment, difficulty, muscle_group, emphasis, sets, reps, seconds)
values
    ('Bodyweight squat', 'Sit your hips back, then stand through your whole foot.', 'none', 'beginner', 'Legs', 'strength', 2, 10, null),
    ('Wall push-up', 'Place hands against a wall, bend elbows slowly, then push away.', 'none', 'beginner', 'Chest', 'strength', 2, 10, null),
    ('Glute bridge', 'Lie with knees bent and lift your hips while keeping ribs down.', 'none', 'beginner', 'Glutes', 'strength', 2, 12, null),
    ('March in place', 'March at a steady pace and swing your arms naturally.', 'none', 'beginner', 'Full body', 'conditioning', 2, null, 45),
    ('Step jack', 'Step out to one side while raising both arms. Alternate sides.', 'none', 'beginner', 'Full body', 'conditioning', 2, null, 40),
    ('Shadow boxing', 'Alternate light punches while keeping your knees soft.', 'none', 'beginner', 'Full body', 'conditioning', 2, null, 40),
    ('Bird dog', 'From hands and knees, extend opposite arm and leg. Alternate sides.', 'none', 'beginner', 'Core', 'strength', 2, 10, null),
    ('Standing knee drive', 'Raise one knee at a time and lower it with control.', 'none', 'beginner', 'Core', 'conditioning', 2, null, 40),
    ('Goblet squat', 'Hold one dumbbell at chest height and sit into a squat.', 'dumbbells', 'beginner', 'Legs', 'strength', 2, 10, null),
    ('Dumbbell floor press', 'Lie on the floor and press light dumbbells up over your chest.', 'dumbbells', 'beginner', 'Chest', 'strength', 2, 10, null),
    ('Supported dumbbell row', 'Support one hand and row with the other. Switch sides halfway.', 'dumbbells', 'intermediate', 'Back', 'strength', 2, 12, null),
    ('Farmer carry', 'Walk steadily with light dumbbells at your sides and shoulders relaxed.', 'dumbbells', 'beginner', 'Full body', 'conditioning', 2, null, 40),
    ('Leg press', 'Use a light load, lower slowly, and press without locking your knees.', 'gym', 'beginner', 'Legs', 'strength', 2, 10, null),
    ('Seated cable row', 'Pull the handle toward your ribs and return it slowly.', 'gym', 'beginner', 'Back', 'strength', 2, 10, null),
    ('Stationary bike', 'Pedal at a steady, comfortable cadence with light resistance.', 'gym', 'beginner', 'Legs', 'conditioning', 2, null, 60),
    ('Treadmill walk', 'Walk at a comfortable pace on a flat incline.', 'gym', 'beginner', 'Legs', 'conditioning', 2, null, 60);

commit;
