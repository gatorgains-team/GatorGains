import { supabase } from './supabase.js'

export async function loadHistory(table, userId, selectedDate) {
  const query = supabase.from(table).select('*').eq('user_id', userId)
  if (selectedDate) query.eq('log_date', selectedDate)
  const { data, error } = await query.order('log_date', { ascending: false }).limit(90)
  if (error) throw error
  return data
}

export async function saveWorkout(userId, values, id) {
  const table = supabase.from('workout_logs')
  const query = id
    ? table.update(values).eq('user_id', userId).eq('id', id)
    : table.insert({ ...values, user_id: userId })
  const { data, error } = await query.select().single()
  if (error) throw error
  return data
}

export async function saveWeight(userId, logDate, weight) {
  const { data, error } = await supabase.from('weight_logs').upsert(
    { user_id: userId, log_date: logDate, weight_kg: weight },
    { onConflict: 'user_id,log_date' },
  ).select().single()
  if (error) throw error
  return data
}

export async function loadCalorieHistory(userId, startDate, endDate) {
  const { data, error } = await supabase.from('meal_logs').select('log_date,calories')
    .eq('user_id', userId).gte('log_date', startDate).lte('log_date', endDate)
  if (error) throw error
  return data.reduce((totals, meal) => {
    totals[meal.log_date] = (totals[meal.log_date] ?? 0) + meal.calories
    return totals
  }, {})
}
