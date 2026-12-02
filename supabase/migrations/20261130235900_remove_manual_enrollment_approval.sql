begin;

create or replace function public.require_student_email(event jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
    select case
        when (event #>> '{user,email}') ~* '^[^[:space:]@]+@ufl[.]edu$'
            then '{}'::jsonb
        else jsonb_build_object('error', jsonb_build_object(
            'http_code', 403, 'message', 'Use your @ufl.edu email address.'
        ))
    end;
$$;

drop table gatorgains_registration.approved_students;
drop schema gatorgains_registration;

commit;
