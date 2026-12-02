import httpx
import pytest
from fastapi.testclient import TestClient

from app import supabase_api
from app.main import app

EXERCISE_ID = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa"
CATALOG = [
    {
        "id": exercise_id, "name": exercise_id, "instructions": "Test movement",
        "equipment": equipment, "difficulty": {"advanced": "advanced", EXERCISE_ID: "intermediate"}.get(exercise_id, "beginner"),
        "muscle_group": "Core",
        "emphasis": emphasis, "sets": 2, "reps": 10, "seconds": None,
    }
    for exercise_id, equipment, emphasis in [
        ("a", "none", "strength"), ("b", "none", "conditioning"),
        ("c", "none", "strength"), ("d", "none", "conditioning"),
        ("e", "none", "strength"), ("f", "none", "conditioning"),
        (EXERCISE_ID, "dumbbells", "strength"), ("h", "gym", "conditioning"), ("advanced", "dumbbells", "strength"),
    ]
]
WORKOUT = {"duration": 15, "equipment": "none", "goal": "gain_muscle"}
MEMBER = {"Authorization": "Bearer member"}
ADMIN = {"Authorization": "Bearer admin"}


@pytest.fixture
def api(monkeypatch):
    requests = []
    original_client = httpx.Client

    def upstream(request):
        requests.append(request)
        role = request.headers["Authorization"].removeprefix("Bearer ")
        assert request.headers["apikey"] == "test-publishable"
        path = request.url.path
        if path == "/auth/v1/user":
            if role not in {"member", "admin"}:
                return httpx.Response(401, json={"message": "Invalid token"})
            return httpx.Response(200, json={"id": role, "user_metadata": {"role": "admin"}})
        if path == "/rest/v1/rpc/current_app_role":
            return httpx.Response(200, json=role)
        assert path == "/rest/v1/exercises"
        if request.method == "PATCH":
            assert request.url.params["id"] == f"eq.{EXERCISE_ID}"
            assert request.headers["Prefer"] == "return=representation"
            return httpx.Response(200, json=[{**next(row for row in CATALOG if row["id"] == EXERCISE_ID), "instructions": "New instructions"}])
        equipment = request.url.params.get("equipment", "in.(none,dumbbells,gym)")
        difficulty = request.url.params.get("difficulty", "in.(beginner,intermediate,advanced)")
        return httpx.Response(200, json=[
            row for row in CATALOG
            if row["equipment"] in equipment and row["difficulty"] in difficulty
        ])

    monkeypatch.setenv("SUPABASE_URL", "https://project.example")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "test-publishable")
    with TestClient(app) as client:
        monkeypatch.setattr(
            supabase_api.httpx, "Client",
            lambda **kwargs: original_client(transport=httpx.MockTransport(upstream), **kwargs),
        )
        yield client, requests


@pytest.mark.parametrize("path", ["/api/me", "/api/admin/exercises"])
def test_requires_bearer_session(api, path):
    client, requests = api
    assert client.get(path).status_code == 401
    assert not requests
    assert client.get(path, headers={"Authorization": "Bearer invalid"}).status_code == 401
    assert [request.url.path for request in requests] == ["/auth/v1/user"]


def test_member_cannot_use_admin_endpoints_even_with_client_metadata(api):
    client, requests = api
    assert client.get("/api/me", headers=MEMBER).json() == {"role": "member"}
    assert client.get("/api/admin/exercises", headers=MEMBER).status_code == 403
    assert client.patch(
        f"/api/admin/exercises/{EXERCISE_ID}", headers=MEMBER, json={"instructions": "Attempt"},
    ).status_code == 403
    assert all(request.url.path != "/rest/v1/exercises" for request in requests)


def test_admin_can_read_catalog_and_update_instructions(api):
    client, _ = api
    assert client.get("/api/me", headers=ADMIN).json() == {"role": "admin"}
    assert len(client.get("/api/admin/exercises", headers=ADMIN).json()) == len(CATALOG)
    response = client.patch(
        f"/api/admin/exercises/{EXERCISE_ID}", headers=ADMIN, json={"instructions": " New instructions "},
    )
    assert response.status_code == 200
    assert response.json()["instructions"] == "New instructions"
    assert client.patch(
        f"/api/admin/exercises/{EXERCISE_ID}", headers=ADMIN, json={"instructions": "  "},
    ).status_code == 422


@pytest.mark.parametrize(("duration", "equipment", "goal", "count", "first"), [
    (15, "none", "gain_muscle", 3, "a"),
    (15, "none", "lose_weight", 3, "b"),
    (30, "none", "maintain_weight", 6, "a"),
    (15, "dumbbells", "gain_muscle", 3, EXERCISE_ID),
    (30, "gym", "lose_weight", 6, "h"),
])
def test_recommendations_respect_preferences(api, duration, equipment, goal, count, first):
    client, _ = api
    response = client.post("/api/workouts/recommend", headers=MEMBER, json={
        "duration": duration, "equipment": equipment, "goal": goal,
    })
    assert response.status_code == 200
    routine = response.json()
    assert routine["duration"] == duration
    assert len({exercise["id"] for exercise in routine["exercises"]}) == count
    assert routine["exercises"][0]["id"] == first


@pytest.mark.parametrize("invalid", [{"duration": 20}, {"equipment": "bike"}, {"goal": "fast"}])
def test_invalid_preferences(api, invalid):
    client, _ = api
    assert client.post("/api/workouts/recommend", headers=MEMBER, json={**WORKOUT, **invalid}).status_code == 422


def test_empty_catalog(api, monkeypatch):
    client, _ = api
    monkeypatch.setattr("test_workouts.CATALOG", [])
    assert client.post("/api/workouts/recommend", headers=MEMBER, json=WORKOUT).json() == {
        "duration": 15, "exercises": [],
    }


def test_experience_changes_equipment_appropriate_selection(api):
    client, requests = api
    body = {**WORKOUT, "equipment": "dumbbells", "experience": "beginner"}
    beginner = client.post("/api/workouts/recommend", headers=MEMBER, json=body)
    assert beginner.status_code == 200
    assert requests[-1].url.params["difficulty"] == "eq.beginner"
    assert EXERCISE_ID not in {row["id"] for row in beginner.json()["exercises"]}
    experienced = client.post("/api/workouts/recommend", headers=MEMBER, json={**body, "experience": "intermediate"})
    assert experienced.status_code == 200
    assert experienced.json()["exercises"][0]["id"] == EXERCISE_ID

    advanced = client.post("/api/workouts/recommend", headers=MEMBER, json={**body, "experience": "advanced"})
    assert advanced.status_code == 200
    assert advanced.json()["exercises"][0]["id"] == "advanced"
    assert "advanced" not in {row["id"] for row in experienced.json()["exercises"]}
