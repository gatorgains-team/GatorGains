from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator

from .supabase_api import AdminSession, CurrentSession

router = APIRouter(prefix="/api")
CATALOG = "/rest/v1/exercises"
FIELDS = "id,name,instructions,equipment,difficulty,muscle_group,emphasis,sets,reps,seconds"


class WorkoutRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    duration: Literal[15, 30]
    equipment: Literal["none", "dumbbells", "gym"]
    goal: Literal["lose_weight", "maintain_weight", "gain_muscle"]
    experience: Literal["beginner", "intermediate", "advanced"] | None = None


class ExerciseUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    instructions: str = Field(min_length=1, max_length=2000)


class ExerciseDetails(ExerciseUpdate):
    name: str = Field(min_length=1, max_length=100)
    equipment: Literal["none", "dumbbells", "gym"]
    difficulty: Literal["beginner", "intermediate", "advanced"]
    muscle_group: str = Field(min_length=1, max_length=100)
    emphasis: Literal["strength", "conditioning"]
    sets: int = Field(ge=1, le=5)
    reps: int | None = Field(default=None, ge=1, le=40)
    seconds: int | None = Field(default=None, ge=5, le=120)

    @model_validator(mode="after")
    def check_measurement(self):
        if (self.reps is None) == (self.seconds is None):
            raise ValueError("Enter either repetitions or seconds.")
        return self


@router.get("/me")
def get_role(session: CurrentSession):
    return {"role": session.role()}


@router.post("/workouts/recommend")
def recommend(workout: WorkoutRequest, session: CurrentSession):
    equipment = {
        "none": "eq.none",
        "dumbbells": "in.(none,dumbbells)",
        "gym": "in.(none,dumbbells,gym)",
    }
    difficulty_filters = {
        "beginner": "eq.beginner",
        "intermediate": "in.(beginner,intermediate)",
        "advanced": None,
        None: "in.(beginner,intermediate)",
    }
    allowed = {
        "beginner": {"beginner"},
        "intermediate": {"beginner", "intermediate"},
        "advanced": {"beginner", "intermediate", "advanced"},
        None: {"beginner", "intermediate"},
    }
    difficulty_filter = difficulty_filters[workout.experience]
    exercises = session.request("GET", CATALOG, params={
        "select": FIELDS,
        "equipment": equipment[workout.equipment],
        "order": "name.asc,id.asc",
        **({"difficulty": difficulty_filter} if difficulty_filter else {}),
    })
    by_emphasis = {"strength": [], "conditioning": []}
    exercises = [exercise for exercise in exercises if exercise["difficulty"] in allowed[workout.experience]]
    difficulty_order = {"advanced": 0, "intermediate": 1, "beginner": 2}
    exercises.sort(key=lambda exercise: (
        exercise["equipment"] != workout.equipment,
        difficulty_order[exercise["difficulty"]] if workout.experience else 0,
    ))
    for exercise in exercises:
        by_emphasis[exercise["emphasis"]].append(exercise)
    plan = {
        "lose_weight": ("conditioning", "strength", "conditioning"),
        "maintain_weight": ("strength", "conditioning", "strength"),
        "gain_muscle": ("strength", "strength", "conditioning"),
    }[workout.goal]
    if workout.duration == 30:
        plan *= 2

    selected = []
    remaining_seconds = workout.duration * 60
    for emphasis in plan:
        other = "conditioning" if emphasis == "strength" else "strength"
        for candidate in by_emphasis[emphasis] + by_emphasis[other]:
            if candidate in selected:
                continue
            work = candidate["seconds"] or candidate["reps"] * 3
            estimate = candidate["sets"] * (work + 30)
            if estimate <= remaining_seconds:
                selected.append(candidate)
                remaining_seconds -= estimate
                break
    return {"duration": workout.duration, "exercises": selected}


@router.get("/admin/exercises")
def list_exercises(session: AdminSession):
    return session.request("GET", CATALOG, params={"select": FIELDS, "order": "name.asc"})


@router.patch("/admin/exercises/{exercise_id}")
def update_exercise(exercise_id: UUID, update: ExerciseDetails | ExerciseUpdate, session: AdminSession):
    result = session.request(
        "PATCH", CATALOG,
        params={"id": f"eq.{exercise_id}", "select": FIELDS},
        json=update.model_dump(),
        headers={"Prefer": "return=representation"},
    )
    if not result:
        raise HTTPException(404, "Exercise not found or access changed.")
    return result[0]


@router.post("/admin/exercises", status_code=201)
def create_exercise(exercise: ExerciseDetails, session: AdminSession):
    result = session.request(
        "POST", CATALOG, params={"select": FIELDS},
        json=exercise.model_dump(), headers={"Prefer": "return=representation"},
    )
    return result[0]


@router.delete("/admin/exercises/{exercise_id}")
def delete_exercise(exercise_id: UUID, session: AdminSession):
    result = session.request(
        "DELETE", CATALOG, params={"id": f"eq.{exercise_id}", "select": "id"},
        headers={"Prefer": "return=representation"},
    )
    if not result:
        raise HTTPException(404, "Exercise not found or access changed.")
    return result[0]
