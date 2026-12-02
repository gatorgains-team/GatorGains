import { useState } from 'react'
import { goals, saveAccountRecord } from '../lib/account.js'
import { isProfileComplete, isGoalComplete } from '../lib/validation.js'
import { useCalorieEstimate } from '../lib/energy.js'

const sexOptions = {
  female: 'Female',
  male: 'Male',
  intersex: 'Intersex',
  prefer_not_to_say: 'Prefer not to say',
}

export default function Profile({ userId, profile, goal, manualTarget, useEstimate, onSaved, onGoalSaved, onboarding = false }) {
  const [values, setValues] = useState(profile ?? {})
  const [goalInput, setGoalInput] = useState(goal)
  const [estimateInput, setEstimateInput] = useState(useEstimate)
  const [targetInput, setTargetInput] = useState(String(manualTarget))
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(onboarding || !profile)

  function resetDraft() {
    setValues(profile ?? {})
    setGoalInput(goal)
    setEstimateInput(useEstimate)
    setTargetInput(String(manualTarget))
    setMessage('')
    setError('')
  }

  function startEditing() {
    resetDraft()
    setEditing(true)
  }

  function cancelEditing() {
    resetDraft()
    setEditing(false)
  }

  function change(event) {
    const { name, value } = event.target
    setValues((previous) => ({ ...previous, [name]: value }))
  }

  const fields = {
    name: values.name?.trim() || '',
    sex: values.sex || '',
    age: Number(values.age) || null,
    height_cm: Number(values.height_cm) || null,
    weight_kg: Number(values.weight_kg) || null,
    activity_level: values.activity_level,
    experience_level: values.experience_level,
    energy_equation: values.sex === 'male' || values.sex === 'female' ? values.sex : null,
  }
  const energyEstimate = useCalorieEstimate(fields, goalInput)
  const manualValue = Number(targetInput)
  const target = estimateInput ? energyEstimate.target
    : Number.isInteger(manualValue) && manualValue >= 1 && manualValue <= 2147483647 ? manualValue : null

  async function save(event) {
    event.preventDefault()
    if (!editing || saving) return
    setMessage('')
    setError('')
    if (!isProfileComplete(fields)) {
      setError('Complete all profile fields with valid values.')
      return
    }
    if (!isGoalComplete(goalInput, target) || (estimateInput && energyEstimate.pending)) {
      setError('Choose a fitness goal and a valid daily calorie target.')
      return
    }
    const settings = { goal: goalInput, daily_calorie_target: target, use_estimated_target: estimateInput }
    setSaving(true)
    let profileSaved = false
    try {
      await saveAccountRecord('profiles', userId, fields)
      profileSaved = true
      if (!onboarding) onSaved(fields)
      await saveAccountRecord('fitness_goals', userId, settings)
      if (onboarding) onSaved(fields)
      onGoalSaved(settings)
      setMessage('Changes saved.')
      setEditing(false)
    } catch (failure) {
      setError(profileSaved ? `Profile saved, but goals were not saved: ${failure.message}. Try saving again.` : failure.message)
    } finally {
      setSaving(false)
    }
  }


  return (<section className="panel profile-panel">
      <h2>Your Profile</h2>

      <p className="hint">
        Manage your personal information and fitness preferences.
      </p>

      {error && <p className="error" role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}

      {!values && !error && (<p role="status">Loading profile…</p>)}

      {values && (<form className="profile-form" onSubmit={save}>
          <div className="profile-section">
            <h3>Personal Information</h3>
            <label>
              Name (optional)
              <input
                name="name"
                autoComplete="name"
                maxLength={100}
                value={values.name ?? ''}
                onChange={change}
              />
            </label>
            <div className="profile-grid">
              <label>
                Age
                <input
                  required
                  name="age"
                  type="number"
                  min={1}
                  max={120}
                  step={1}
                  value={values.age ?? ''}
                  onChange={change}
                />
              </label>

              <label>
                Sex (optional)
                <select
                  name="sex"
                  value={values.sex ?? ''}
                  onChange={change}
                >
                  <option value="">Select an option</option>

                  {Object.entries(sexOptions).map(
                    ([value, label]) => ( <option key={value} value={value}> {label}
                      </option>
                    )
                  )}
                </select>
              </label>

            </div>
          </div>
          <div className="profile-section">
            <h3>Body Measurements</h3>
            <div className="profile-grid">
              {measurements .filter(([name]) => name !== 'age') .map(([name, label, min, max, step]) => (<label key={name}> {label}

                    <input
                      required
                      name={name}
                      type="number"
                      min={min}
                      max={max}
                      step={step}
                      value={name === 'height_cm' ? values.height_cm ?? '' : values.weight_kg ?? ''}
                      onChange={change}
                    />
                  </label>
                ))}

            </div>
          </div>
          <div className="profile-section">
            <h3>Fitness Preferences</h3>
            <div className="profile-grid">
              {levels.map(([name, label, options]) => (
                <label key={name}>
                  {label}
                  <select
                    required
                    name={name}
                    value={values[name] ?? ''}
                    onChange={change}
                  >
                    <option value="">Select a level</option>

                    {options.map((option) => ( <option key={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </label>
              ))}

            </div>

            <label>
              Calorie estimate equation (optional)

              <select
                name="energy_equation"
                value={values.energy_equation ?? ''}
                onChange={change}
              >
                <option value="">
                  Manual calorie target only
                </option>

                <option value="female">
                  Female equation
                </option>

                <option value="male">
                  Male equation
                </option>
              </select>
            </label>

          </div>

          {/* Save Profile Button */}
          <button
            type="submit"
            className="profile-save-button"
            disabled={saving}
          >
            {saving ? 'Saving…' : 'Save profile'}
          </button>

        </form>
      )}

    </section>
  )
}

  return <>
  {!onboarding && (
  <section className="panel profile-summary" aria-label="Fitness estimates">
    <div className="profile-summary-header">
      <span className="profile-initial" aria-hidden="true">{fields.name ? fields.name[0].toUpperCase() : '?'}</span>
      <div>
        <h2>{fields.name || 'Your profile'}</h2>
        <p>{[goals[goalInput], values.experience_level].filter(Boolean).join(' · ') || 'Set your fitness goals'}</p>
      </div>
    </div>
    {energyEstimate.pending && <p role="status">Calculating fitness estimates…</p>}
    {energyEstimate.error && <p className="error" role="alert">Unable to load fitness estimates.</p>}
    <dl className="fitness-estimates">
        <div>
          <dt>BMI</dt>
          <dd>{energyEstimate.metrics?.bmi?.toLocaleString() ?? 'Not available'}</dd>
        </div>
        <div>
          <dt>BMR</dt>
          <dd>{energyEstimate.metrics?.bmr?.toLocaleString() ?? 'Not available'}
            {energyEstimate.metrics?.bmr != null && <small>kcal/day</small>}
          </dd>
        </div>
        <div>
          <dt>Maintenance</dt>
          <dd>{energyEstimate.metrics?.maintenance_calories?.toLocaleString() ?? 'Not available'}
            {energyEstimate.metrics?.maintenance_calories != null && <small>kcal/day</small>}
          </dd>
        </div>
        <div className="daily-target-card">
          <dt>Daily target</dt>
          <dd>{estimateInput && energyEstimate.pending ? '…' : target?.toLocaleString() ?? 'Not available'}
            {target !== null && <small>kcal/day</small>}
          </dd>
        </div>
      </dl>
    <p className="profile-summary-note">Estimates based on your profile information.</p>
    <details className="fitness-estimate-info">
      <summary>About these estimates</summary>
      <p className="hint">Estimates from your profile measurements. BMI does not distinguish muscle from fat, and calorie needs vary.</p>
      <p className="hint">BMI estimates support heights of 100–250 cm and weights of 35–300 kg. BMR and calorie estimates also require age 19–78 and supported profile information. Maintenance calories require an activity level.</p>
      <p className="hint">You can still save your profile and set a manual calorie target if estimates are unavailable.</p>
    </details>
  </section>
  )}
  <section className="panel">
    <div className="profile-view-header">
      <h2>{onboarding ? 'Complete your profile' : 'Profile'}</h2>
      {!editing && <button type="button" className="secondary-button" onClick={startEditing}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" />
        </svg>
        Edit profile
      </button>}
    </div>
    {onboarding && <p className="hint">Fill in all fields and save your fitness goal and daily calorie target to get started.</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {editing ? (
      <form onSubmit={save}>
        <h3 className="profile-group-title">Personal information</h3>
        <div className="profile-row">
          <label>Name
            <input disabled={saving} required name="name" autoComplete="name" maxLength={100} value={values.name ?? ''} onChange={change} />
          </label>
          <label>Sex
            <select disabled={saving} required name="sex" value={values.sex ?? ''} onChange={change}>
              <option value="">Select an option</option>
              {Object.entries(sexOptions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
        <h3 className="profile-group-title">Biometrics</h3>
        <div className="profile-row profile-row-three">
          <label>Age
            <input disabled={saving} required name="age" type="number" min="1" max="120" step="1"
              value={values.age ?? ''} onChange={change} />
          </label>
          <label>Height (cm)
            <input disabled={saving} required name="height_cm" type="number" min="1" max="300" step="0.1"
              value={values.height_cm ?? ''} onChange={change} />
          </label>
          <label>Weight (kg)
            <input disabled={saving} required name="weight_kg" type="number" min="1" max="700" step="0.1"
              value={values.weight_kg ?? ''} onChange={change} />
          </label>
        </div>
        <h3 className="profile-group-title">Fitness background</h3>
        <div className="profile-row">
          <label>Activity level
            <select disabled={saving} required name="activity_level" value={values.activity_level ?? ''} onChange={change}>
              <option value="">Select a level</option>
              <option>Sedentary</option>
              <option>Light</option>
              <option>Moderate</option>
              <option>High</option>
            </select>
          </label>
          <label>Experience level
            <select disabled={saving} required name="experience_level" value={values.experience_level ?? ''} onChange={change}>
              <option value="">Select a level</option>
              <option>Beginner</option>
              <option>Intermediate</option>
              <option>Advanced</option>
            </select>
          </label>
        </div>
        <h3 className="profile-group-title">Fitness goals</h3>
        <div className="profile-row">
          <label>Fitness goal
            <select required value={goalInput} disabled={saving} onChange={(event) => setGoalInput(event.target.value)}>
              <option value="">Choose a goal</option>
              {Object.entries(goals).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <div>
            <label>Daily Calorie Target
              <select value={estimateInput ? 'calculated' : 'manual'} disabled={saving}
                onChange={(event) => setEstimateInput(event.target.value === 'calculated')}>
                <option value="calculated">Calculated</option>
                <option value="manual">Manual Input</option>
              </select>
            </label>
            {!estimateInput && <label>Calories per day
              <input required type="number" min="1" max="2147483647" step="1" value={targetInput}
                disabled={saving} onChange={(event) => setTargetInput(event.target.value)} />
            </label>}
          </div>
        </div>
        {onboarding && estimateInput && energyEstimate.pending && <p role="status">Calculating calorie target…</p>}
        {onboarding && estimateInput && !energyEstimate.pending && target !== null && <p>Calculated daily target: <strong>{target.toLocaleString()} kcal/day</strong></p>}
        {estimateInput && !energyEstimate.pending && target === null && <p className="hint" role="status">Complete the profile and choose a goal for a calculated target, or select Manual Input.</p>}
        <div className="profile-edit-actions">
          {profile && !onboarding && <button type="button" className="secondary-button" disabled={saving} onClick={cancelEditing}>Cancel</button>}
          <button type="submit" disabled={saving || (estimateInput && (energyEstimate.pending || target === null))}>
            {saving ? 'Saving…' : onboarding ? 'Complete setup' : 'Save changes'}
          </button>
        </div>
      </form>
    ) : (
      <div className="profile-readonly">
        {[
          ['Personal information', [['Name', profile?.name], ['Sex', sexOptions[profile?.sex]]]],
          ['Biometrics', [
            ['Age', profile?.age],
            ['Height', profile?.height_cm == null ? null : `${profile.height_cm} cm`],
            ['Weight', profile?.weight_kg == null ? null : `${profile.weight_kg} kg`],
          ]],
          ['Fitness background', [['Activity level', profile?.activity_level], ['Experience level', profile?.experience_level]]],
          ['Fitness goals', [['Fitness goal', goals[goal]], ['Daily Calorie Target', useEstimate ? 'Calculated' : 'Manual Input']]],
        ].map(([title, entries]) => (
          <div key={title} className="profile-readonly-group">
            <h3 className="profile-group-title">{title}</h3>
            <dl className={entries.length === 3 ? 'profile-row profile-row-three' : 'profile-row'}>
              {entries.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value ?? 'Not set'}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    )}
  </section>
  </>
}

