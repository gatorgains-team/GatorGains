begin;

-- Enable this function as the Before User Created hook in Supabase Auth.
create function public.require_student_email(event jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
    select case
        when (event #>> '{user,email}') ~* '^[^[:space:]@]+@[^[:space:]@.]+([.][^[:space:]@.]+)*[.]edu$'
            then '{}'::jsonb
        else jsonb_build_object('error', jsonb_build_object(
            'http_code', 403, 'message', 'Use a college .edu email address.'
        ))
    end;
$$;
revoke all on function public.require_student_email(jsonb) from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.require_student_email(jsonb) to supabase_auth_admin;
commit;
