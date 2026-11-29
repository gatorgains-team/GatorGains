-- Align the original hosted profiles table with the repository baseline.
-- Adding these constraints preserves existing rows and fails if any violate them.
alter table public.profiles alter column user_id set not null;
do $$
begin
    if not exists (
        select 1 from pg_constraint
        where conrelid = 'public.profiles'::regclass
          and conname = 'profiles_user_id_fkey'
    ) then
        alter table public.profiles add constraint profiles_user_id_fkey
            foreign key (user_id) references auth.users(id) on delete cascade;
    end if;
end;
$$;
