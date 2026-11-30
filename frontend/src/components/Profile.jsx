import { useState } from 'react'
import { saveAccountRecord } from '../lib/account.js'

const sexOptions = {
  female: 'Female',
  male: 'Male',
  intersex: 'Intersex',
  prefer_not_to_say: 'Prefer not to say',
}

export default function Profile({ userId, profile, onSaved, energyEstimate }) {
  const [values, setValues] = useState(profile ?? {})
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  function change(event) {
    const { name, value } = event.target
    setValues((previous) => {
      const next = { ...previous, [name]: value }
      if (name === 'sex') {
        // Suggest an equation, but let the user override it or choose manual targets.
        next.energy_equation = value === 'male' || value === 'female' ? value : ''
      }
      return next
    })
  }

  async function save(event) {
    event.preventDefault()
    setSaving(true)
    setMessage('')
    setError('')
    const fields = {
      name: values.name?.trim() || null,
      sex: values.sex || null,
      age: Number(values.age),
      height_cm: Number(values.height_cm),
      weight_kg: Number(values.weight_kg),
      activity_level: values.activity_level,
      experience_level: values.experience_level,
      energy_equation: values.energy_equation || null,
    }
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
    <form onSubmit={save}>
      <label>Name (optional)
        <input name="name" autoComplete="name" maxLength={100} value={values.name ?? ''} onChange={change} />
      </label>
      <label>Sex (optional)
        <select name="sex" value={values.sex ?? ''} onChange={change}>
          <option value="">Select an option</option>
          {Object.entries(sexOptions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label>Age
        <input required name="age" type="number" min="1" max="120" step="1"
          value={values.age ?? ''} onChange={change} />
      </label>
      <label>Height (cm)
        <input required name="height_cm" type="number" min="1" max="300" step="0.1"
          value={values.height_cm ?? ''} onChange={change} />
      </label>
      <label>Weight (kg)
        <input required name="weight_kg" type="number" min="1" max="700" step="0.1"
          value={values.weight_kg ?? ''} onChange={change} />
      </label>
      <label>Activity level
        <select required name="activity_level" value={values.activity_level ?? ''} onChange={change}>
          <option value="">Select a level</option>
          <option>Sedentary</option>
          <option>Light</option>
          <option>Moderate</option>
          <option>High</option>
        </select>
      </label>
      <label>Experience level
        <select required name="experience_level" value={values.experience_level ?? ''} onChange={change}>
          <option value="">Select a level</option>
          <option>Beginner</option>
          <option>Intermediate</option>
          <option>Advanced</option>
        </select>
      </label>
      <details>
        <summary>Calorie estimate equation: {sexOptions[values.energy_equation] ?? 'Manual target only'}</summary>
        <p className="hint">A male or female sex selection suggests an equation. You can change it or use a manual calorie target.</p>
        <label>Equation (optional)
          <select name="energy_equation" value={values.energy_equation ?? ''} onChange={change}>
            <option value="">Manual calorie target only</option>
            <option value="female">Female equation</option>
            <option value="male">Male equation</option>
          </select>
        </label>
      </details>
      <button disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</button>
    </form>
    <h3>Fitness estimates</h3>
    <p className="hint">Estimates from your saved measurements. BMI does not distinguish muscle from fat, and calorie needs vary.</p>
    {energyEstimate.pending && <p role="status">Calculating fitness estimates…</p>}
    {energyEstimate.error && <p className="error" role="alert">Unable to load fitness estimates.</p>}
    {!energyEstimate.pending && !energyEstimate.error && <>
      <p>BMI: {energyEstimate.metrics?.bmi ?? 'Not available'}</p>
      <p>Estimated BMR: {energyEstimate.metrics?.bmr != null ? `${energyEstimate.metrics.bmr} kcal/day` : 'Not available'}</p>
      <p>Estimated maintenance calories: {energyEstimate.metrics?.maintenance_calories != null ? `${energyEstimate.metrics.maintenance_calories} kcal/day` : 'Not available'}</p>
      <p className="hint">BMI estimates support heights of 100–250 cm and weights of 35–300 kg. BMR and calorie estimates also require age 19–78 and an equation. Maintenance calories require an activity level. Set your fitness goal in Nutrition.</p>
      <p className="hint">You can still save your profile and set a manual calorie target if estimates are unavailable.</p>
    </>}
  </section>
}
