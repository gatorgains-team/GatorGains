begin;

-- Capture the first valid profile weight, not subsequent profile edits.
-- Use the UF campus calendar date for automatic baseline entries.
create function public.seed_profile_weight_history()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
    if new.weight_kg is null or not (new.weight_kg between 1 and 700) then
        return new;
    end if;

    if tg_op = 'UPDATE' then
        if old.weight_kg between 1 and 700 then
            return new;
        end if;
    end if;

    insert into public.weight_logs (user_id, log_date, weight_kg)
    select new.user_id, (current_timestamp at time zone 'America/New_York')::date, new.weight_kg
    where not exists (
        select 1 from public.weight_logs where user_id = new.user_id
    )
    on conflict (user_id, log_date) do nothing;

    return new;
end;
$$;

create trigger seed_profile_weight_history
    after insert or update of weight_kg on public.profiles
    for each row execute function public.seed_profile_weight_history();

-- Existing accounts with no history get their CURRENT saved weight as a
-- baseline on the migration date. The original signup weight is unknown.
insert into public.weight_logs (user_id, log_date, weight_kg)
select p.user_id, (current_timestamp at time zone 'America/New_York')::date, p.weight_kg
from public.profiles p
where p.weight_kg between 1 and 700
    and not exists (
        select 1 from public.weight_logs w where w.user_id = p.user_id
    )
on conflict (user_id, log_date) do nothing;

commit;
