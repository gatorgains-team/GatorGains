import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)
PROFILE = {
    "age": 23, "height_cm": 175, "weight_kg": 75,
    "activity_level": "Moderate", "energy_equation": "male",
    "goal": "maintain_weight",
}


def estimate(changes):
    response = client.post("/api/calories/estimate", json={**PROFILE, **changes})
    assert response.status_code == 200
    return response.json()


def test_all_energy_metrics():
    assert estimate({}) == {
        "bmi": 24.5,
        "bmr": 1734,
        "maintenance_calories": 2687,
        "estimated_daily_target": 2700,
    }


@pytest.mark.parametrize("changes, expected", [
    ({}, 2700),
    ({"goal": "lose_weight"}, 2450),
    ({"goal": "gain_muscle"}, 2950),
    ({"weight_kg": 80}, 2750),
    ({"activity_level": "Light"}, 2400),
    ({"energy_equation": "female"}, 2450),
    ({"age": 20, "height_cm": 160, "weight_kg": 78.25,
      "activity_level": "Sedentary"}, 2050),
])
def test_preserves_original_targets(changes, expected):
    assert estimate(changes)["estimated_daily_target"] == expected


@pytest.mark.parametrize("changes", [
    {"energy_equation": None}, {"age": 17}, {"goal": "invalid"},
    {"height_cm": 251}, {"weight_kg": 301}, {"activity_level": "unknown"},
    {"age": 78, "height_cm": 100, "weight_kg": 35,
     "activity_level": "Sedentary", "energy_equation": "female", "goal": "lose_weight"},
    {"age": 19, "height_cm": 250, "weight_kg": 300, "activity_level": "High"},
])
def test_unsupported_profiles_keep_manual_target_available(changes):
    assert estimate(changes)["estimated_daily_target"] is None


@pytest.mark.parametrize("changes", [
    {"age": "23"}, {"age": True}, {"weight_kg": []}, {"activity_level": {}},
])
def test_malformed_input_is_rejected(changes):
    response = client.post("/api/calories/estimate", json={**PROFILE, **changes})
    assert response.status_code == 422


def test_bmi_without_other_inputs():
    result = client.post("/api/calories/estimate", json={"height_cm": 175, "weight_kg": 75}).json()
    assert result == {"bmi": 24.5, "bmr": None, "maintenance_calories": None,
                      "estimated_daily_target": None}


def test_bmr_without_activity_or_goal():
    result = estimate({"activity_level": None, "goal": None})
    assert result["bmr"] == 1734
    assert result["maintenance_calories"] is None
    assert result["estimated_daily_target"] is None


def test_maintenance_without_goal():
    result = estimate({"goal": None})
    assert result["maintenance_calories"] == 2687
    assert result["estimated_daily_target"] is None


def test_missing_fields():
    response = client.post("/api/calories/estimate", json={})
    assert response.status_code == 200
    assert all(value is None for value in response.json().values())
