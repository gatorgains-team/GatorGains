import { useEffect, useState } from 'react'
import { loadAccountRecord, saveAccountRecord } from '../lib/account.js'

const sexOptions = {
  female: 'Female',
  male: 'Male',
  intersex: 'Intersex',
  prefer_not_to_say: 'Prefer not to say',
}

const measurements = [
  ['age', 'Age', 1, 120, 1],
  ['height_cm', 'Height (cm)', 1, 300, 0.1],
  ['weight_kg', 'Weight (kg)', 1, 700, 0.1],
]
const levels = [
  ['activity_level', 'Activity level', ['Sedentary', 'Light', 'Moderate', 'High']],
  ['experience_level', 'Experience level', ['Beginner', 'Intermediate', 'Advanced']],
]

export default function Profile({ userId, onSaved, energyEstimate }) {
  const [values, setValues] = useState(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let current = true
    loadAccountRecord('profiles', userId).then((row) => {
      if (current) setValues(row ?? {})
    }).catch((failure) => {
      if (current) setError(failure.message)
    })
    return () => { current = false }
  }, [userId])

  function change(event) {
    const { name, value } = event.target
    setValues((previous) => ({ ...previous, [name]: value }))
  }

  async function save(event) {
    event.preventDefault()
    setSaving(true)
    setMessage('')
    setError('')
    const fields = Object.fromEntries([
      ['name', values.name?.trim() || null],
      ['sex', values.sex || null],
      ...measurements.map(([name]) => [name, Number(values[name])]),
      ...levels.map(([name]) => [name, values[name]]),
      ['energy_equation', values.energy_equation || null],
    ])
    try {
      await saveAccountRecord('profiles', userId, fields)
      setMessage('Profile saved.')
      onSaved(fields)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setSaving(false)
    }
  }

  return <section className="panel">
    <h2>Profile</h2>
    {error && <p className="error" role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {!values && !error && <p role="status">Loading profile…</p>}
    {values && <form onSubmit={save}>
      <label>Name (optional)
        <input name="name" autoComplete="name" maxLength={100} value={values.name ?? ''} onChange={change} />
      </label>
      <label>Sex (optional)
        <select name="sex" value={values.sex ?? ''} onChange={change}>
          <option value="">Select an option</option>
          {Object.entries(sexOptions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {measurements.map(([name, label, min, max, step]) => <label key={name}>
        {label}
        <input required name={name} type="number" min={min} max={max} step={step}
          value={values[name] ?? ''} onChange={change} />
      </label>)}
      {levels.map(([name, label, options]) => <label key={name}>
        {label}
        <select required name={name} value={values[name] ?? ''} onChange={change}>
          <option value="">Select a level</option>
          {options.map((option) => <option key={option}>{option}</option>)}
        </select>
      </label>)}
      <label>Calorie estimate equation (optional)
        <select name="energy_equation" value={values.energy_equation ?? ''} onChange={change}>
          <option value="">Manual calorie target only</option>
          <option value="female">Female equation</option>
          <option value="male">Male equation</option>
        </select>
      </label>
      <button disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</button>
    </form>}
    <h3>Fitness estimates</h3>
    <p className="hint">Estimates from your saved measurements. BMI does not distinguish muscle from fat, and calorie needs vary.</p>
    {energyEstimate.pending && <p role="status">Calculating fitness estimates…</p>}
    {energyEstimate.error && <p className="error" role="alert">Unable to load fitness estimates.</p>}
    {!energyEstimate.pending && !energyEstimate.error && <>
      <p>BMI: {energyEstimate.metrics?.bmi ?? 'Not available'}</p>
      <p>Estimated BMR: {energyEstimate.metrics?.bmr != null ? `${energyEstimate.metrics.bmr} kcal/day` : 'Not available'}</p>
      <p>Estimated maintenance calories: {energyEstimate.metrics?.maintenance_calories != null ? `${energyEstimate.metrics.maintenance_calories} kcal/day` : 'Not available'}</p>
      <p className="hint">Save your measurements, choose a calorie estimate equation, and select an activity level to see all estimates. Set your fitness goal in Nutrition.</p>
    </>}
  </section>
}
