from math import floor

from pydantic import BaseModel, StrictFloat, StrictStr


ACTIVITY_FACTORS = {"Sedentary": 1.2, "Light": 1.375, "Moderate": 1.55, "High": 1.725}
GOAL_ADJUSTMENTS = {"lose_weight": -250, "maintain_weight": 0, "gain_muscle": 250}
EQUATION_OFFSETS = {"female": -161, "male": 5}


class CalorieEstimateInput(BaseModel):
    age: StrictFloat | None = None
    height_cm: StrictFloat | None = None
    weight_kg: StrictFloat | None = None
    activity_level: StrictStr | None = None
    energy_equation: StrictStr | None = None
    goal: StrictStr | None = None


class CalorieEstimateResponse(BaseModel):
    bmi: float | None = None
    bmr: int | None = None
    maintenance_calories: int | None = None
    estimated_daily_target: int | None = None


def calculate_energy(details: CalorieEstimateInput) -> CalorieEstimateResponse:
    result = CalorieEstimateResponse()
    height = details.height_cm
    weight = details.weight_kg
    age = details.age

    # BMI only needs height and weight. No body composition is inferred.
    if height is None or weight is None or not (100 <= height <= 250 and 35 <= weight <= 300):
        return result
    result.bmi = round(weight / (height / 100) ** 2, 1)

    # Mifflin–St Jeor: keep the existing supported ranges and equation choice.
    if age is None or not 19 <= age <= 78 or details.energy_equation not in EQUATION_OFFSETS:
        return result
    resting = 10 * weight + 6.25 * height - 5 * age + EQUATION_OFFSETS[details.energy_equation]
    result.bmr = floor(resting + 0.5)

    if details.activity_level not in ACTIVITY_FACTORS:
        return result
    maintenance = resting * ACTIVITY_FACTORS[details.activity_level]
    result.maintenance_calories = floor(maintenance + 0.5)

    if details.goal in GOAL_ADJUSTMENTS:
        # Use unrounded values and keep the old 50-calorie rounding rule.
        target = floor((maintenance + GOAL_ADJUSTMENTS[details.goal]) / 50 + 0.5) * 50
        if 1500 <= target <= 5000:
            result.estimated_daily_target = target
    return result
