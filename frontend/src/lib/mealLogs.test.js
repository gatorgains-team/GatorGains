import { beforeEach, expect, it, vi } from 'vitest'
import { getMealsForDate, saveMeal, updateMeal, deleteMeal } from './mealLogs.js'

const { from } = vi.hoisted(() => ({ from: vi.fn() }))
vi.mock('./supabase.js', () => ({ supabase: { from } }))

const day = '2026-11-29'
const row = { id: 'meal-1', meal_name: 'Lunch', calories: 450, log_date: day, logged_at: '2026-11-29T14:00:00Z' }
const meal = { id: row.id, name: row.meal_name, calories: row.calories, logDate: day, loggedAt: row.logged_at }

function query(result) {
  const builder = Object.fromEntries(['select', 'eq', 'order', 'insert', 'update', 'single', 'delete']
    .map((method) => [method, vi.fn().mockReturnThis()]))
  builder.then = (resolve) => Promise.resolve(result).then(resolve)
  from.mockReturnValue(builder)
  return builder
}

beforeEach(() => vi.resetAllMocks())

it('loads and maps meals scoped by owner and date', async () => {
  const builder = query({ data: [row] })
  await expect(getMealsForDate('member-1', day)).resolves.toEqual([meal])
  expect(from).toHaveBeenCalledWith('meal_logs')
  expect(builder.eq.mock.calls).toEqual([['user_id', 'member-1'], ['log_date', day]])
  expect(builder.order.mock.calls.map(([column]) => column)).toEqual(['logged_at', 'id'])
})

it('saves the owner, date, calories and trimmed name', async () => {
  const builder = query({ data: row })
  await expect(saveMeal('member-1', day, { name: ' Lunch ', calories: 450 })).resolves.toEqual(meal)
  expect(builder.insert).toHaveBeenCalledWith({
    user_id: 'member-1', log_date: day, meal_name: 'Lunch', calories: 450,
  })
  expect(builder.single).toHaveBeenCalledOnce()
})

it('deletes only the requested database ID belonging to the caller', async () => {
  const builder = query({ data: [{ id: row.id }] })
  await deleteMeal('member-1', row.id)
  expect(builder.delete).toHaveBeenCalledOnce()
  expect(builder.eq.mock.calls).toEqual([['user_id', 'member-1'], ['id', row.id]])
})

it('rejects unauthenticated access, invalid dates, and invalid calorie values before querying', async () => {
  await expect(getMealsForDate('', day)).rejects.toThrow()
  await expect(getMealsForDate('member-1', '2026-02-31')).rejects.toThrow()
  await expect(saveMeal('member-1', day, { name: 'Lunch', calories: -1 })).rejects.toThrow()
  await expect(deleteMeal('member-1', '')).rejects.toThrow()
  expect(from).not.toHaveBeenCalled()
})

it('propagates database errors and detects a missing delete', async () => {
  const error = new Error('Database unavailable')
  query({ error })
  await expect(getMealsForDate('member-1', day)).rejects.toBe(error)
  await expect(saveMeal('member-1', day, { name: 'Lunch', calories: 450 })).rejects.toBe(error)
  await expect(deleteMeal('member-1', row.id)).rejects.toBe(error)
  query({ data: [] })
  await expect(deleteMeal('member-1', row.id)).rejects.toThrow(/not found/)
})

it('updates meal fields without changing owner or date', async () => {
  const updated = { ...row, meal_name: 'Dinner', calories: 600 }
  const builder = query({ data: updated })
  await expect(updateMeal('member-1', row.id, { name: ' Dinner ', calories: 600 }))
    .resolves.toEqual({ ...meal, name: 'Dinner', calories: 600 })
  expect(builder.update).toHaveBeenCalledWith({ meal_name: 'Dinner', calories: 600 })
  expect(builder.eq.mock.calls).toEqual([['user_id', 'member-1'], ['id', row.id]])
})
