const activityFactors = { Sedentary: 1.2, Light: 1.375, Moderate: 1.55, High: 1.725 }
const goalAdjustment = { lose_weight: -250, maintain_weight: 0, gain_muscle: 250 }
const equationOffsets = { female: -161, male: 5 }

export function estimateCalories(profile, goal) {
  const { age, height_cm, weight_kg: weight, activity_level, energy_equation } = profile ?? {}
  if (!Number.isFinite(age) || age < 19 || age > 78 || !Number.isFinite(height_cm) ||
      height_cm < 100 || height_cm > 250 || !Number.isFinite(weight) || weight < 35 || weight > 300 ||
      !Object.hasOwn(activityFactors, activity_level) || !Object.hasOwn(goalAdjustment, goal) ||
      !Object.hasOwn(equationOffsets, energy_equation)) return null

  // Mifflin–St Jeor resting expenditure, adjusted for activity and goal.
  const resting = 10 * weight + 6.25 * height_cm - 5 * age + equationOffsets[energy_equation]
  const estimate = Math.round((resting * activityFactors[activity_level] + goalAdjustment[goal]) / 50) * 50
  return estimate >= 1500 && estimate <= 5000 ? estimate : null
}
