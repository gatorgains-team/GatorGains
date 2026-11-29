# GatorGains MVP

| Issues | Implementation |
| --- | --- |
| #32, #33 | Supabase determines each account's role. FastAPI validates bearer sessions and checks admin access. API tests and a transactional SQL access test cover member, admin, and anonymous permissions. |
| #36, #37, #38 | Supabase ships 16 original exercises. The Workout tab sends the saved fitness goal, available equipment, and a 15- or 30-minute duration to FastAPI. |
| #39 | Administrators can view the catalog and edit exercise instructions. The API and database both enforce write permissions. |
| #34, #35 | Members can create and update profiles and save one fitness goal and calorie target. Progress and Nutrition use the saved target. |
| #29 | Mocked Supabase tests cover meal retrieval, persistence, deletion, owner filtering, validation, and errors. |
| #28 | The migration adds a Before User Created hook for .edu addresses. A disposable Supabase stack is configured for direct Auth tests in CI. Hosted Auth activation and verification are deployment steps. |

The existing sign-in, meal journal, dashboard, and public calorie summary API are available. The calorie summary computes totals from the request payload. Profiles, goals, and meals remain private to their owners, including when the caller is an Administrator.

## Shared Supabase status

The shared project is active. Its migration history matches this branch, including the original two migrations applied during the first sprint. The hosted exercise catalog contains 16 exercises, and the hosted database passed its transactional role and private-data policy checks. Hosted Auth settings and the live application sign-in check are pending.

## Local setup

1. Apply the Supabase migrations to a development project. An existing GatorGains database should only receive migrations it has yet to apply.
2. Copy `frontend/.env.example` to `frontend/.env.local` and `backend/.env.example` to `backend/.env`. Set the same project URL and publishable key in each. RLS runs under the signed-in user's token.
3. In `backend/`, run `python -m pip install -r requirements-dev.txt` and `python -m uvicorn app.main:app --reload --port 8000 --env-file .env`.
4. In `frontend/`, run `npm ci` and `npm run dev -- --host 0.0.0.0`. Open port 5173. The Vite proxy routes API calls to port 8000. A deployed frontend should route `/api` to FastAPI on the same origin.

## Administrator setup

A Supabase database operator can grant the role through SQL using the verified user's exact Auth UUID.

```sql
insert into public.administrators (user_id)
values ('<auth-user-uuid>')
on conflict do nothing;
```

To revoke access, delete that UUID's row from `public.administrators`. API requests use the current database role. Reload the frontend to update its navigation after a role change.

## Registration setup

In the hosted project, enable the **Before User Created** hook with `public.require_student_email`. In Auth password settings, require at least eight characters and both letters and digits. Keep email confirmation enabled to verify ownership of the address. Existing users keep their accounts. See the [Supabase hook guide](https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook) and [password settings](https://supabase.com/docs/guides/auth/password-security).

Verify on a disposable project before rollout. Send signup requests directly to Supabase Auth with a non-.edu address, a short password, and passwords missing a letter or digit. Confirm they fail, then register a valid .edu test account and confirm its email.

## Verification

GitHub Actions starts a disposable Supabase stack and runs database policy checks, direct signup requests, and authenticated FastAPI requests with separate Member and Administrator sessions. The local stack skips email confirmation so the tests can use synthetic accounts. Keep confirmation enabled on the shared project.

- In `backend/`, run `python -m pytest -q`.
- In `frontend/`, run `npm test` and `npm run build`.
- On a disposable migrated Supabase database, run `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/access.sql` from the repository root. The test rolls back its fixtures.
- For a deployment smoke test, sign in as two separate accounts, save and reload a profile and fitness goal, request routines using different equipment, verify that private records stay isolated, then use an admin account to update exercise instructions and confirm that a second session can see the change.
