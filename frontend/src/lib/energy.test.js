import { afterEach, expect, it, vi } from 'vitest'
import { fetchEnergyEstimate } from './energy.js'

const profile = { age: 23, height_cm: 175, weight_kg: 75, activity_level: 'Moderate', sex: 'male' }
const metrics = { bmi: 24.5, bmr: 1734, maintenance_calories: 2687, estimated_daily_target: 2700 }

afterEach(() => vi.unstubAllGlobals())

it('requests all metrics from FastAPI without sending unrelated profile data', async () => {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => metrics })
  vi.stubGlobal('fetch', fetchMock)
  const signal = new AbortController().signal
  await expect(fetchEnergyEstimate({ ...profile, name: 'Private', user_id: 'private' }, 'maintain_weight', signal)).resolves.toEqual(metrics)
  expect(fetchMock).toHaveBeenCalledWith('/api/calories/estimate', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ age: 23, height_cm: 175, weight_kg: 75, activity_level: 'Moderate', energy_equation: 'male', goal: 'maintain_weight' }), signal,
  })
})

it('supports partial results without a goal', async () => {
  const partial = { ...metrics, estimated_daily_target: null }
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => partial })
  vi.stubGlobal('fetch', fetchMock)
  await expect(fetchEnergyEstimate(profile, '')).resolves.toEqual(partial)
  expect(JSON.parse(fetchMock.mock.calls[0][1].body).goal).toBeNull()
})

it('skips requests for a missing profile', async () => {
  const fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  await expect(fetchEnergyEstimate(null, 'maintain_weight')).resolves.toBeNull()
  expect(fetchMock).not.toHaveBeenCalled()
})

it('reports API failures', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 503 }))
  await expect(fetchEnergyEstimate(profile, 'maintain_weight')).rejects.toThrow('HTTP 503')
})

it('rejects malformed estimate responses', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) }))
  await expect(fetchEnergyEstimate(profile, 'maintain_weight')).rejects.toThrow('Invalid calorie estimate response')
})

it.each([
  ['female', 'male', 'female'],
  ['male', 'female', 'male'],
  ['intersex', 'male', null],
  ['prefer_not_to_say', 'female', null],
  [null, 'male', null],
])('derives the equation from saved profile sex (%s)', async (sex, oldEquation, expected) => {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => metrics })
  vi.stubGlobal('fetch', fetchMock)
  await fetchEnergyEstimate({ ...profile, sex, energy_equation: oldEquation }, 'maintain_weight')
  expect(JSON.parse(fetchMock.mock.calls[0][1].body).energy_equation).toBe(expected)
})
