import { supabase } from './supabase.js'

export const goals = {
  lose_weight: 'Lose Weight',
  maintain_weight: 'Maintain Weight',
  gain_muscle: 'Gain Muscle',
}

export async function loadAccountRecord(table, userId) {
  const { data, error } = await supabase.from(table).select('*').eq('user_id', userId).maybeSingle()
  if (error) throw error
  return data
}

export async function saveAccountRecord(table, userId, values) {
  const { error } = await supabase.from(table).upsert(
    { ...values, user_id: userId, updated_at: new Date().toISOString() },
    { onConflict: 'user_id' },
  )
  if (error) throw error
}

export async function authenticatedApi(path, { method = 'GET', body, signal } = {}) {
  const { data, error } = await supabase.auth.getSession()
  if (error) throw error
  if (!data.session?.access_token) throw new Error('Sign in to continue.')
  const response = await fetch(path, {
    method, signal,
    headers: {
      Authorization: `Bearer ${data.session.access_token}`,
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const result = await response.json()
  if (!response.ok) {
    throw new Error(typeof result.detail === 'string' ? result.detail : `Request failed (HTTP ${response.status}).`)
  }
  return result
}
