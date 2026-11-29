import { useEffect, useState } from 'react'
import { loadAccountRecord, saveAccountRecord } from '../lib/account.js'

const measurements = [
  ['age', 'Age', 1, 120, 1],
  ['height_cm', 'Height (cm)', 1, 300, 0.1],
  ['weight_kg', 'Weight (kg)', 1, 700, 0.1],
]
const levels = [
  ['activity_level', 'Activity level', ['Sedentary', 'Light', 'Moderate', 'High']],
  ['experience_level', 'Experience level', ['Beginner', 'Intermediate', 'Advanced']],
]

export default function Profile({ userId }) {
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
      ...measurements.map(([name]) => [name, Number(values[name])]),
      ...levels.map(([name]) => [name, values[name]]),
    ])
    try {
      await saveAccountRecord('profiles', userId, fields)
      setMessage('Profile saved.')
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
      <button disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</button>
    </form>}
  </section>
}
