begin;

alter table public.profiles
    add column name text check (length(trim(name)) between 1 and 100),
    add column sex text check (sex in ('female', 'male', 'intersex', 'prefer_not_to_say'));

-- Enrollment is verified by the project operator outside the app.
-- Keep approvals outside API-exposed schemas and inaccessible to app roles.
create schema gatorgains_registration;
revoke all on schema gatorgains_registration from public, anon, authenticated;
grant usage on schema gatorgains_registration to supabase_auth_admin;

create table gatorgains_registration.approved_students (
    email text primary key check (email ~ '^[^[:space:]@]+@ufl[.]edu$' and email = lower(email)),
    expires_at timestamptz not null check (isfinite(expires_at))
);
revoke all on gatorgains_registration.approved_students from public, anon, authenticated, supabase_auth_admin;
grant select on gatorgains_registration.approved_students to supabase_auth_admin;
alter table gatorgains_registration.approved_students enable row level security;
create policy "Signup hook can read student approvals"
    on gatorgains_registration.approved_students for select to supabase_auth_admin using (true);

-- Preserve the hook URI and its existing execute grants.
create or replace function public.require_student_email(event jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
    select case
        when coalesce(event #>> '{user,email}', '') !~* '^[^[:space:]@]+@ufl[.]edu$'
            then jsonb_build_object('error', jsonb_build_object(
                'http_code', 403, 'message', 'Use your @ufl.edu email address.'
            ))
        when exists (
            select 1
            from gatorgains_registration.approved_students approved
            where approved.email = lower(event #>> '{user,email}')
                and approved.expires_at > now()
        ) then '{}'::jsonb
        else jsonb_build_object('error', jsonb_build_object(
            'http_code', 403, 'message', 'Registration requires current UF student approval. Contact the GatorGains team.'
        ))
    end;
$$;

commit;
