import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'

const cookingOptions = ['No cooking', 'Microwave', 'Stovetop']
const equipmentOptions = ['none', 'dumbbells', 'gym']
const difficultyOptions = ['beginner', 'intermediate', 'advanced']
const titleField = ['title', 'Name', { max: 100 }]
const instructionsField = ['instructions', 'Instructions', { max: 2000, multiline: true }]
const groups = [
  {
    table: 'meal_ideas', label: 'Meal ideas',
    fields: [
      titleField, instructionsField, ['cooking', 'Cooking setup', { options: cookingOptions }],
      ['cost_cents', 'Estimated cost per serving (cents)', { min: 1, max: 10000 }],
      ['calories', 'Calories per serving', { min: 1, max: 3000 }],
      ['protein_g', 'Protein (g)', { min: 0, max: 300 }],
      ['carbs_g', 'Carbohydrates (g)', { min: 0, max: 500 }],
      ['fat_g', 'Fat (g)', { min: 0, max: 300 }],
    ],
  },
  {
    table: 'workout_plans', label: 'Workout plans',
    fields: [
      titleField, instructionsField,
      ['duration', 'Minutes', { options: [15, 30], numeric: true }],
      ['equipment', 'Equipment', { options: equipmentOptions }],
      ['difficulty', 'Difficulty', { options: difficultyOptions }],
    ],
  },
]

function useCatalog(table) {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let current = true
    supabase.from(table).select('*').order('title').then(({ data, error: failure }) => {
      if (!current) return
      if (failure) setError(failure.message)
      else setRows(data)
    })
    return () => { current = false }
  }, [table])
  return { rows, setRows, error, setError }
}

export function MealIdeas({ onLog }) {
  const { rows, error } = useCatalog('meal_ideas')
  const [cooking, setCooking] = useState('')
  const [budget, setBudget] = useState('')
  const ideas = rows?.filter((row) =>
    (!cooking || row.cooking === cooking) && (!budget || row.cost_cents <= Number(budget) * 100))
    .sort((a, b) => a.cost_cents - b.cost_cents)

  return <section className="panel">
    <h2>Affordable meal ideas</h2>
    <p className="hint">Estimated cost and nutrition per serving.</p>
    <label>Cooking setup<select value={cooking} onChange={(event) => setCooking(event.target.value)}>
      <option value="">Any setup</option>
      {cookingOptions.map((option) => <option key={option}>{option}</option>)}
    </select></label>
    <label>Maximum cost ($)<input type="number" min="0" step="0.25" value={budget}
      onChange={(event) => setBudget(event.target.value)} /></label>
    {error && <p className="error" role="alert">{error}</p>}
    {!rows && !error && <p role="status">Loading meal ideas…</p>}
    {ideas?.length === 0 && <p>No meal ideas match these filters.</p>}
    {ideas?.map((row) => <article key={row.id} className="content-card">
      <h3>{row.title}</h3>
      <p>${(row.cost_cents / 100).toFixed(2)} · {row.cooking} · {row.calories} cal</p>
      <p>Protein {row.protein_g} g · Carbs {row.carbs_g} g · Fat {row.fat_g} g</p>
      <p className="preserve-lines">{row.instructions}</p>
      <button type="button" className="secondary-button" onClick={() => onLog(row)}>Use in meal journal</button>
    </article>)}
  </section>
}

export function WorkoutPlans({ onChoose }) {
  const { rows, error } = useCatalog('workout_plans')
  return <section className="panel">
    <h2>Workout plans</h2>
    {error && <p className="error" role="alert">{error}</p>}
    {!rows && !error && <p role="status">Loading workout plans…</p>}
    {rows?.length === 0 && <p>No workout plans are available.</p>}
    {rows?.map((row) => <article key={row.id} className="content-card">
      <h3>{row.title}</h3>
      <p>{row.duration} min · {row.equipment === 'none' ? 'No equipment' : row.equipment} · {row.difficulty}</p>
      <p className="preserve-lines">{row.instructions}</p>
      <button type="button" className="secondary-button" onClick={() => onChoose(row)}>Choose plan to log</button>
    </article>)}
  </section>
}

function ContentEditor({ group }) {
  const { rows, setRows, error, setError } = useCatalog(group.table)
  const [draft, setDraft] = useState(null)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [confirmRemove, setConfirmRemove] = useState(false)

  async function changeContent(event) {
    event.preventDefault()
    const removing = event.nativeEvent.submitter?.value === 'remove'
    setMessage('')
    setError('')
    setPending(true)
    try {
      const table = supabase.from(group.table)
      const values = Object.fromEntries(group.fields.map(([name, , config]) => [
        name, config.numeric || config.min !== undefined ? Number(draft[name]) : draft[name].trim(),
      ]))
      const query = removing ? table.delete().eq('id', draft.id)
        : draft.id ? table.update(values).eq('id', draft.id) : table.insert(values)
      const { data, error: failure } = await query.select().single()
      if (failure) throw failure
      setRows((current) => (removing ? current.filter((row) => row.id !== data.id)
        : [...current.filter((row) => row.id !== data.id), data].sort((a, b) => a.title.localeCompare(b.title))))
      setDraft(removing ? null : data)
      setConfirmRemove(false)
      setMessage(removing ? 'Content removed.' : 'Content saved.')
    } catch (failure) {
      setError(failure.message)
    } finally {
      setPending(false)
    }
  }

  return <section className="panel">
    <h2>Manage {group.label.toLowerCase()}</h2>
    {error && <p className="error" role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {!rows && !error && <p role="status">Loading content…</p>}
    {rows && <label>Choose content
      <select disabled={pending} value={draft?.id ?? ''}
        onChange={(event) => {
          setDraft(rows.find((row) => row.id === event.target.value) ??
            Object.fromEntries(group.fields.map(([name]) => [name, ''])))
          setConfirmRemove(false)
          setMessage('')
          setError('')
        }}>
        <option value="">New item</option>
        {rows.map((row) => <option key={row.id} value={row.id}>{row.title}</option>)}
      </select>
    </label>}
    {rows && !draft && <button type="button" onClick={() => setDraft(
      Object.fromEntries(group.fields.map(([name]) => [name, ''])),
    )}>Create new item</button>}
    {draft && <form onSubmit={changeContent}>
      <fieldset disabled={pending}>
        {group.fields.map(([name, label, config]) => {
          const props = { required: true, value: draft[name],
            onChange: (event) => setDraft({ ...draft, [name]: event.target.value }) }
          return <label key={name}>{label}
            {config.options ? <select {...props}>
              <option value="">Select</option>
              {config.options.map((option) => <option key={option}>{option}</option>)}
            </select> : config.multiline ? <textarea {...props} maxLength={config.max} />
              : <input {...props} type={config.min === undefined ? 'text' : 'number'}
                min={config.min} max={config.max} maxLength={config.min === undefined ? config.max : undefined} />}
          </label>
        })}
        <button disabled={pending}>{pending ? 'Saving…' : 'Save content'}</button>
        {draft.id && !confirmRemove && <button type="button" className="secondary-button"
          onClick={() => setConfirmRemove(true)}>Remove item</button>}
        {confirmRemove && <>
          <p role="status">Remove {draft.title} from the shared catalog?</p>
          <button value="remove" formNoValidate>Confirm removal</button>
          <button type="button" className="secondary-button" onClick={() => setConfirmRemove(false)}>Cancel</button>
        </>}
      </fieldset>
    </form>}
  </section>
}

export function ManageContent() {
  return groups.map((group) => <ContentEditor key={group.table} group={group} />)
}
