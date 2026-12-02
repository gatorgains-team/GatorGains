begin;

-- Replace the initial-only trigger, if it was already installed.
drop trigger if exists seed_profile_weight_history on public.profiles;
drop function if exists public.seed_profile_weight_history();

-- Preserve existing history; seed accounts that have none.
insert into public.weight_logs (user_id, log_date, weight_kg)
select p.user_id, (current_timestamp at time zone 'America/New_York')::date, p.weight_kg
from public.profiles p
where p.weight_kg between 1 and 700
    and not exists (select 1 from public.weight_logs w where w.user_id = p.user_id)
on conflict (user_id, log_date) do nothing;

-- The most recent recorded measurement is the current profile weight.
update public.profiles p
set weight_kg = latest.weight_kg, updated_at = now()
from (
    select distinct on (user_id) user_id, weight_kg
    from public.weight_logs
    order by user_id, log_date desc
) latest
where p.user_id = latest.user_id
    and p.weight_kg is distinct from latest.weight_kg;

create function public.record_profile_weight()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
    -- A weight-log-triggered profile update must not create another entry.
    if pg_trigger_depth() > 1 or new.weight_kg is null
        or not (new.weight_kg between 1 and 700) then
        return new;
    end if;
    if tg_op = 'UPDATE' then
        if new.weight_kg is not distinct from old.weight_kg then
            return new;
        end if;
    end if;

    -- One measurement per day; use the UF campus date for profile edits.
    insert into public.weight_logs (user_id, log_date, weight_kg)
    values (new.user_id, (current_timestamp at time zone 'America/New_York')::date, new.weight_kg)
    on conflict (user_id, log_date) do update set weight_kg = excluded.weight_kg;
    return new;
end;
$$;

create function public.sync_weight_log_to_profile()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
    -- Profile-triggered entries already have the correct profile weight.
    if pg_trigger_depth() > 1 then
        return new;
    end if;
    update public.profiles p
    set weight_kg = new.weight_kg, updated_at = now()
    where p.user_id = new.user_id
        and p.weight_kg is distinct from new.weight_kg
        and not exists (
            select 1 from public.weight_logs w
            where w.user_id = new.user_id and w.log_date > new.log_date
        );
    return new;
end;
$$;

create trigger record_profile_weight
    after insert or update of weight_kg on public.profiles
    for each row execute function public.record_profile_weight();

create trigger sync_weight_log_to_profile
    after insert or update of weight_kg on public.weight_logs
    for each row execute function public.sync_weight_log_to_profile();

commit;
