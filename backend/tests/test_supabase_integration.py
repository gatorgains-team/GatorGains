"""Exercise the real Auth and Data APIs on a freshly started local stack."""

import os
import subprocess
from uuid import UUID, uuid4

import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.mark.skipif(
    os.getenv("GATORGAINS_SUPABASE_INTEGRATION") != "1",
    reason="requires the disposable Supabase stack",
)
def test_live_signup_workouts_and_two_account_authorization(monkeypatch):
    url = os.environ["SUPABASE_URL"]
    assert httpx.URL(url).host in {"127.0.0.1", "localhost"}, "Use a disposable local stack."
    key = os.environ["SUPABASE_PUBLISHABLE_KEY"]
    suffix = uuid4().hex
    password = "Strong123password"

    with httpx.Client(base_url=url, headers={"apikey": key}, timeout=15) as supabase:
        def signup(email, candidate, **extra):
            return supabase.post("/auth/v1/signup", json={
                "email": email, "password": candidate, **extra,
            })

        for domain in ("example.edu", "example.com", "dept.ufl.edu", "ufl.edu.example"):
            response = signup(f"rejected-{suffix}@{domain}", password)
            assert response.status_code == 403, response.text
            assert "Use your @ufl.edu email address." in response.text

        response = signup(f"unapproved-{suffix}@ufl.edu", password, data={"student_approved": True})
        assert response.status_code == 403, response.text
        assert "requires current UF student approval" in response.text

        candidates = ", ".join(
            f"('{name}-{suffix}@ufl.edu', now() + interval '1 day')"
            for name in ("member", "administrator", "weak-0", "weak-1", "weak-2")
        )
        subprocess.run(
            ["docker", "exec", "supabase_db_gatorgains", "psql", "-U", "postgres", "-d", "postgres",
             "-v", "ON_ERROR_STOP=1", "-c",
             "insert into gatorgains_registration.approved_students (email, expires_at) "
             f"values {candidates}, ('expired-{suffix}@ufl.edu', now() - interval '1 day')"],
            check=True,
        )
        response = signup(f"expired-{suffix}@ufl.edu", password)
        assert response.status_code == 403, response.text
        assert "requires current UF student approval" in response.text
        for index, weak in enumerate(("Ab12", "onlyletters", "123456789")):
            response = signup(f"weak-{index}-{suffix}@ufl.edu", weak)
            assert response.status_code == 422, response.text
            assert response.json()["error_code"] == "weak_password"

        def register(name, **extra):
            email = f"{name}-{suffix}@ufl.edu"
            response = signup(email, password, **extra)
            assert response.is_success, response.text
            session = supabase.post("/auth/v1/token", params={"grant_type": "password"}, json={
                "email": email, "password": password,
            })
            assert session.is_success, session.text
            data = session.json()
            return UUID(data["user"]["id"]), {"Authorization": f"Bearer {data['access_token']}"}

        member_id, member_headers = register("member", data={"role": "admin"})
        admin_id, admin_headers = register("administrator")
        subprocess.run(
            ["docker", "exec", "supabase_db_gatorgains", "psql", "-U", "postgres", "-d", "postgres",
             "-v", "ON_ERROR_STOP=1", "-c",
             f"insert into public.administrators (user_id) values ('{admin_id}')"],
            check=True,
        )

        for table, values in {
            "profiles": {"age": 22, "name": "Test Member", "sex": "prefer_not_to_say"},
            "fitness_goals": {"goal": "gain_muscle", "daily_calorie_target": 2200},
            "meal_logs": {"meal_name": "Lunch", "calories": 450, "log_date": "2026-11-29"},
            "workout_logs": {"title": "Completed workout", "duration": 15, "log_date": "2026-11-29"},
            "weight_logs": {"weight_kg": 80.5, "log_date": "2026-11-29"},
        }.items():
            path = f"/rest/v1/{table}"
            response = supabase.post(path, headers=admin_headers, json={"user_id": str(admin_id), **values})
            assert response.is_success, response.text
            own = supabase.get(path, headers=admin_headers, params={"user_id": f"eq.{admin_id}"})
            assert own.is_success and len(own.json()) == 1
            other = supabase.get(path, headers=member_headers, params={"user_id": f"eq.{admin_id}"})
            assert other.is_success and other.json() == []

        for table, data in {
            "meal_ideas": {"title": "Test idea", "instructions": "Test instructions", "cooking": "No cooking",
                          "cost_cents": 200, "calories": 250, "protein_g": 15, "carbs_g": 30, "fat_g": 8},
            "workout_plans": {"title": "Test plan", "instructions": "Test instructions",
                              "duration": 15, "equipment": "none", "difficulty": "beginner"},
        }.items():
            path = f"/rest/v1/{table}"
            assert supabase.post(path, headers=member_headers, json=data).status_code == 403
            created = supabase.post(path, headers=admin_headers, json=data)
            assert created.status_code == 201, created.text
            visible = supabase.get(path, headers=member_headers, params={"title": f"eq.{data['title']}"})
            assert visible.status_code == 200 and len(visible.json()) == 1

        denied = supabase.post("/rest/v1/administrators", headers=member_headers, json={"user_id": str(member_id)})
        assert denied.status_code == 403, denied.text

        monkeypatch.setenv("SUPABASE_URL", url)
        monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", key)
        with TestClient(app) as api:
            assert api.get("/api/me", headers=member_headers).json() == {"role": "member"}
            assert api.get("/api/me", headers=admin_headers).json() == {"role": "admin"}
            exercise = {
                "name": "Temporary catalog exercise", "instructions": "Test instructions",
                "equipment": "none", "difficulty": "beginner", "muscle_group": "Core",
                "emphasis": "strength", "sets": 2, "reps": 10,
            }
            assert api.post("/api/admin/exercises", headers=member_headers, json=exercise).status_code == 403
            invalid_exercise = {**exercise, "seconds": 30}
            assert api.post("/api/admin/exercises", headers=admin_headers, json=invalid_exercise).status_code == 422
            created = api.post("/api/admin/exercises", headers=admin_headers, json=exercise)
            assert created.status_code == 201, created.text
            created_path = f"/api/admin/exercises/{created.json()['id']}"
            modified = api.patch(created_path, headers=admin_headers, json={**exercise, "sets": 3})
            assert modified.status_code == 200 and modified.json()["sets"] == 3, modified.text
            assert api.delete(created_path, headers=member_headers).status_code == 403
            assert api.delete(created_path, headers=admin_headers).status_code == 200

            request = {"duration": 15, "equipment": "none", "goal": "gain_muscle"}
            assert api.post("/api/workouts/recommend", json=request).status_code == 401
            workout = api.post("/api/workouts/recommend", headers=member_headers, json=request)
            assert workout.status_code == 200, workout.text
            exercises = workout.json()["exercises"]
            assert len(exercises) == 3
            assert all(exercise["equipment"] == "none" for exercise in exercises)
            exercise_id = exercises[0]["id"]
            admin_path = f"/api/admin/exercises/{exercise_id}"
            update = {"instructions": "Verified through the Administrator API."}
            assert api.patch(admin_path, headers=member_headers, json=update).status_code == 403
            saved = api.patch(admin_path, headers=admin_headers, json=update)
            assert saved.status_code == 200, saved.text
            assert saved.json()["instructions"] == update["instructions"]
            repeated = api.post("/api/workouts/recommend", headers=member_headers, json=request)
            assert repeated.status_code == 200, repeated.text
            assert repeated.json()["exercises"][0]["instructions"] == update["instructions"]
