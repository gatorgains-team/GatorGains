from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from .supabase_api import AdminSession, CurrentSession

router = APIRouter(prefix="/api")
CATALOG = "/rest/v1/exercises"
FIELDS = "id,name,instructions,equipment,difficulty,muscle_group,emphasis,sets,reps,seconds"


class WorkoutRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    duration: Literal[15, 30]
    equipment: Literal["none", "dumbbells", "gym"]
    goal: Literal["lose_weight", "maintain_weight", "gain_muscle"]


class ExerciseUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    instructions: str = Field(min_length=1, max_length=2000)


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
    exercises = session.request("GET", CATALOG, params={
        "select": FIELDS,
        "equipment": equipment[workout.equipment],
        "order": "name.asc,id.asc",
    })
    by_emphasis = {"strength": [], "conditioning": []}
    exercises.sort(key=lambda exercise: exercise["equipment"] != workout.equipment)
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
def update_exercise(exercise_id: UUID, update: ExerciseUpdate, session: AdminSession):
    result = session.request(
        "PATCH", CATALOG,
        params={"id": f"eq.{exercise_id}", "select": FIELDS},
        json=update.model_dump(),
        headers={"Prefer": "return=representation"},
    )
    if not result:
        raise HTTPException(404, "Exercise not found or access changed.")
    return result[0]
