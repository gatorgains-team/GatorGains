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

The shared project is active. Its migration history matches this branch, including the original two migrations applied during the first sprint. The first MVP seeded 16 exercises. The follow-up added five exercises, five meal ideas, and two workout plans. The hosted database passed its transactional role and private-data policy checks. Hosted signup restrictions and separate Member and Administrator sessions were verified for the first MVP in issues #28 and #33.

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

New accounts require an exact `@ufl.edu` address, an unexpired database approval, and email confirmation. The **Before User Created** hook enforces the address and approval before account creation. UF also issues email to other affiliations, so the project team must verify current enrollment before approving an address. Approvals control new registrations and do not change existing accounts. Require at least eight password characters, including a letter and a digit.

A Supabase database operator can record a verified student's email and the end of the verified eligibility period. The private approval list starts empty. Never populate it from email domain or existing accounts alone.

```sql
insert into gatorgains_registration.approved_students (email, expires_at)
values (lower('<verified-student>@ufl.edu'), '<verified-expiry-iso8601>'::timestamptz)
on conflict (email) do update set expires_at = excluded.expires_at;
```

Run the Supabase integration job on a disposable project to verify approved registration, rejection of other domains, expired or missing approvals, and weak passwords. In the shared project, test positive signup with an approved address whose inbox the tester controls.

## Verification

GitHub Actions starts a disposable Supabase stack and runs database policy checks, direct signup requests, and authenticated FastAPI requests with separate Member and Administrator sessions. The local stack skips email confirmation so the tests can use synthetic accounts. Keep confirmation enabled on the shared project.

- In `backend/`, run `python -m pytest -q`.
- In `frontend/`, run `npm test` and `npm run build`.
- On a disposable migrated Supabase database, run `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/access.sql` from the repository root. The test rolls back its fixtures.
- For a deployment smoke test, sign in as two separate accounts, save and reload a profile and fitness goal, request routines using different equipment, verify that private records stay isolated, then use an admin account to update exercise instructions and confirm that a second session can see the change.

## Original user stories

The original [User Stories document](https://docs.google.com/document/d/1nAaKvEyHj6Gc2L4PjaS9qwJgXs1gb5n7OTuIuwfJyWc/edit) includes work beyond the first MVP. This follow-up completes the application flows below.

| Stories | Application behavior |
| --- | --- |
| 1–3, 12 | Student signup, sessions, profile editing with optional name and sex, Member and Administrator roles, and private per-account data. |
| 4 | Nutrition can estimate a target from a saved adult profile and goal, or accept a manual target. The estimate uses the [Mifflin–St Jeor resting energy equation](https://pubmed.ncbi.nlm.nih.gov/2305711/) with approximate activity and goal adjustments. Automatic mode recalculates when the saved profile or goal changes. |
| 5 | Add, edit, and remove meals by date. The daily calorie summary updates when a meal is saved. |
| 6–7 | Workout recommendations use goal, saved experience, time, and equipment. Members can log a generated routine, a shared plan, or a manual workout, then edit and view their dated history. |
| 8 | Meal Ideas shows estimated cost and nutrition per serving, with filters for price and cooking setup. Members can carry an idea into the meal journal. |
| 9–10 | Progress shows daily calories, completed workouts for the selected date, dated weight entries and change over time, and a seven-day calorie history. |
| 11 | Administrators can create, edit, and remove exercises, meal ideas with nutrition details, and workout plans. Members retain read access to shared content. |

The shared project has the follow-up migration applied. Run the migration before using these screens on another Supabase project. For a demo, save a profile, enable an estimated target in Nutrition, add and edit a meal, generate a workout as a beginner and then as an advanced user, log one workout and two weights on different dates, and confirm the entries appear in Progress. With an Administrator account, add a meal idea and a workout plan, then verify a Member can see them.

The signed-in browser walkthrough on the shared database verified the calorie estimate, meal editing, experience-aware recommendations, completed workout date changes, separate dated weights after reload, and Administrator publishing. The temporary accounts and their private and shared test records were removed.
