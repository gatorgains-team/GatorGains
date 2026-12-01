import { useEffect, useState } from 'react'

// Only send the measurements and choices needed for the calculation.
function estimatePayload(profile, goal) {
  if (!profile) return null
  const { age, height_cm, weight_kg, activity_level, sex } = profile
  const energy_equation = sex === 'male' || sex === 'female' ? sex : null
  return { age, height_cm, weight_kg, activity_level, energy_equation, goal: goal || null }
}

async function requestEstimate(payload, signal) {
  const response = await fetch('/api/calories/estimate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  })
  if (!response.ok) throw new Error(`Python API returned HTTP ${response.status}`)
  const result = await response.json()
  for (const field of ['bmi', 'bmr', 'maintenance_calories', 'estimated_daily_target']) {
    if (result[field] !== null && !Number.isFinite(result[field])) {
      throw new Error('Invalid calorie estimate response')
    }
  }
  return result
}

export async function fetchEnergyEstimate(profile, goal, signal) {
  const payload = estimatePayload(profile, goal)
  return payload === null ? null : requestEstimate(payload, signal)
}

// Key requests by their inputs so an older response cannot overwrite a new one.
export function useCalorieEstimate(profile, goal, enabled = true) {
  const payload = enabled ? estimatePayload(profile, goal) : null
  const key = payload === null ? null : JSON.stringify(payload)
  const [result, setResult] = useState(null)

  useEffect(() => {
    if (key === null) return
    const controller = new AbortController()
    let active = true
    requestEstimate(JSON.parse(key), controller.signal)
      .then((metrics) => {
        if (active) setResult({ key, metrics, error: '' })
      })
      .catch((error) => {
        if (active && error.name !== 'AbortError') {
          setResult({ key, metrics: null, error: error.message })
        }
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [key])

  if (key === null) return { target: null, metrics: null, pending: false, error: '' }
  if (result?.key !== key) return { target: null, metrics: null, pending: true, error: '' }
  return {
    target: result.metrics?.estimated_daily_target ?? null,
    metrics: result.metrics,
    pending: false,
    error: result.error,
  }
}
