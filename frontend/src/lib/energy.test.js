import { expect, it } from 'vitest'
import { estimateCalories } from './energy.js'

const profile = { age: 23, height_cm: 175, weight_kg: 75, activity_level: 'Moderate', energy_equation: 'male' }

it('estimates a target from profile, selected goal, and an updated profile weight', () => {
  expect(estimateCalories(profile, 'maintain_weight')).toBe(2700)
  expect(estimateCalories(profile, 'lose_weight')).toBe(2450)
  expect(estimateCalories(profile, 'gain_muscle')).toBe(2950)
  expect(estimateCalories({ ...profile, weight_kg: 80 }, 'maintain_weight')).toBe(2750)
  expect(estimateCalories({ ...profile, activity_level: 'Light' }, 'maintain_weight')).toBe(2400)
})

it('keeps manual targets available for incomplete and unsupported inputs', () => {
  expect(estimateCalories(null, 'maintain_weight')).toBeNull()
  expect(estimateCalories({ ...profile, energy_equation: null }, 'maintain_weight')).toBeNull()
  expect(estimateCalories({ ...profile, age: 17 }, 'maintain_weight')).toBeNull()
  expect(estimateCalories(profile, 'invalid')).toBeNull()
})
