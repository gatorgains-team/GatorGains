begin;

alter table public.profiles
    add column energy_equation text check (energy_equation in ('female', 'male'));
alter table public.fitness_goals
    add column use_estimated_target boolean not null default false;

alter table public.exercises drop constraint exercises_difficulty_check;
alter table public.exercises add constraint exercises_difficulty_check
    check (difficulty in ('beginner', 'intermediate', 'advanced'));

-- Keep the existing Administrator-only UPDATE policy and extend it to the catalog fields.
grant insert, delete on public.exercises to authenticated;
grant update (name, equipment, difficulty, muscle_group, emphasis, sets, reps, seconds)
    on public.exercises to authenticated;
create policy "Administrators can insert exercises" on public.exercises for insert to authenticated
    with check ((select public.current_app_role()) = 'admin');
create policy "Administrators can delete exercises" on public.exercises for delete to authenticated
    using ((select public.current_app_role()) = 'admin');

insert into public.exercises
    (name, instructions, equipment, difficulty, muscle_group, emphasis, sets, reps, seconds)
values
    ('Reverse lunge', 'Step back, lower under control, then stand. Alternate legs.', 'none', 'intermediate', 'Legs', 'strength', 2, 12, null),
    ('Bear crawl', 'Lift knees just off the floor and crawl in small controlled steps.', 'none', 'advanced', 'Core', 'conditioning', 2, null, 40),
    ('Single-leg squat to chair', 'Sit back to a sturdy chair on one leg and stand with control. Alternate sides.', 'none', 'advanced', 'Legs', 'strength', 2, 10, null),
    ('Dumbbell reverse lunge', 'Hold dumbbells at your sides, take a controlled step back, then stand. Alternate sides.', 'dumbbells', 'advanced', 'Legs', 'strength', 2, 12, null),
    ('Cable single-arm press', 'Use a staggered stance and press a light cable handle forward without twisting. Switch sides halfway.', 'gym', 'advanced', 'Chest', 'strength', 2, 12, null);

create table public.workout_logs (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    log_date date not null,
    title text not null check (length(trim(title)) between 1 and 100),
    duration int not null check (duration between 1 and 300),
    notes text not null default '' check (length(notes) <= 2000)
);

create table public.weight_logs (
    user_id uuid not null references auth.users(id) on delete cascade,
    log_date date not null,
    weight_kg numeric(5,1) not null check (weight_kg between 1 and 700),
    primary key (user_id, log_date)
);

create index workout_logs_user_date_idx on public.workout_logs (user_id, log_date desc, id);
alter table public.workout_logs enable row level security;
alter table public.weight_logs enable row level security;
grant select, insert, update, delete on public.workout_logs, public.weight_logs to authenticated;

create policy "Manage own workout history" on public.workout_logs to authenticated
    using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Manage own weight history" on public.weight_logs to authenticated
    using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create table public.meal_ideas (
    id uuid primary key default gen_random_uuid(),
    title text not null unique check (length(trim(title)) between 1 and 100),
    instructions text not null check (length(trim(instructions)) between 1 and 2000),
    cooking text not null check (cooking in ('No cooking', 'Microwave', 'Stovetop')),
    cost_cents int not null check (cost_cents between 1 and 10000),
    calories int not null check (calories between 1 and 3000),
    protein_g int not null check (protein_g between 0 and 300),
    carbs_g int not null check (carbs_g between 0 and 500),
    fat_g int not null check (fat_g between 0 and 300)
);
create table public.workout_plans (
    id uuid primary key default gen_random_uuid(),
    title text not null unique check (length(trim(title)) between 1 and 100),
    instructions text not null check (length(trim(instructions)) between 1 and 2000),
    duration int not null check (duration in (15, 30)),
    equipment text not null check (equipment in ('none', 'dumbbells', 'gym')),
    difficulty text not null check (difficulty in ('beginner', 'intermediate', 'advanced'))
);
alter table public.meal_ideas enable row level security;
alter table public.workout_plans enable row level security;
grant select, insert, update, delete on public.meal_ideas, public.workout_plans to authenticated;
create policy "Read meal ideas" on public.meal_ideas for select to authenticated using (true);
create policy "Read workout plans" on public.workout_plans for select to authenticated using (true);
create policy "Administrators manage meal ideas" on public.meal_ideas to authenticated
    using ((select public.current_app_role()) = 'admin')
    with check ((select public.current_app_role()) = 'admin');
create policy "Administrators manage workout plans" on public.workout_plans to authenticated
    using ((select public.current_app_role()) = 'admin')
    with check ((select public.current_app_role()) = 'admin');

insert into public.meal_ideas (title,instructions,cooking,cost_cents,calories,protein_g,carbs_g,fat_g) values
    ('Yogurt and banana oats','Mix half a cup of oats with three quarters of a cup of plain Greek yogurt and a sliced banana. Let sit for 10 minutes or chill overnight.', 'No cooking', 220, 360, 22, 60, 5),
    ('Black bean rice bowl','Heat three quarters of a cup of cooked rice and half a cup of drained black beans until hot. Add a quarter cup of salsa and an ounce of shredded cheese.', 'Microwave', 270, 390, 17, 57, 10),
    ('Chickpea hummus wrap','Mash half a cup of drained chickpeas with two tablespoons of hummus. Spread on a whole-wheat tortilla and add cucumber and spinach.', 'No cooking', 250, 365, 14, 55, 10),
    ('Egg and spinach toast','Scramble two eggs with a handful of spinach in a teaspoon of oil. Serve with two slices of whole-wheat toast.', 'Stovetop', 200, 345, 19, 29, 17),
    ('Peanut butter apple toast','Spread two tablespoons of peanut butter on two slices of whole-wheat bread. Add a sliced apple and sprinkle with cinnamon.', 'No cooking', 210, 430, 15, 56, 17);

insert into public.workout_plans (title,instructions,duration,equipment,difficulty) values
    ('Quick bodyweight circuit','Warm up with a gentle march. Do two rounds of ten bodyweight squats, ten wall push-ups, and ten glute bridges. Rest between movements as needed and finish with a relaxed walk.',15,'none','beginner'),
    ('Dumbbell strength circuit','Warm up with a short walk. Do three rounds of eight goblet squats, eight floor presses, and eight supported rows per side. Rest between sets and use a load you can control.',30,'dumbbells','intermediate');

commit;
