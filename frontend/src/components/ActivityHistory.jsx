import { useEffect, useState } from 'react'
import { formatDateKey, localDateKey, shiftDateKey } from '../lib/dateUtils.js'
import { loadCalorieHistory, loadHistory, saveWeight, saveWorkout } from '../lib/activity.js'

function useHistory(table, userId, selectedDate) {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    loadHistory(table, userId, selectedDate).then((data) => {
      if (active) setRows(data)
    }).catch((failure) => { if (active) setError(failure.message) })
    return () => { active = false }
  }, [table, userId, selectedDate])
  return { rows, setRows, error, setError }
}

export function WorkoutHistory({ userId, routine, selectedDate }) {
  const { rows, setRows, error, setError } = useHistory('workout_logs', userId, selectedDate)
  const [draft, setDraft] = useState(null)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const blank = () => ({ log_date: localDateKey(), title: '', duration: '', notes: '' })

  async function save(event) {
    event.preventDefault()
    const date = new FormData(event.currentTarget).get('log_date')
    const title = draft.title.trim()
    if (!title || pending) return
    setPending(true)
    setError('')
    setMessage('')
    try {
      const entry = await saveWorkout(userId, {
        title, log_date: date, duration: Number(draft.duration), notes: draft.notes.trim(),
      }, draft.id)
      setRows((current) => [entry, ...(current ?? []).filter(({ id }) => id !== entry.id)]
        .sort((a, b) => b.log_date.localeCompare(a.log_date)))
      setDraft(null)
      setMessage('Workout saved.')
    } catch (failure) {
      setError(failure.message)
    } finally {
      setPending(false)
    }
  }

  return <section className="panel" id="workout-history">
    <h2>{selectedDate ? 'Completed workouts for this day' : 'Workout history'}</h2>
    {!selectedDate && <div className="journal-date-nav">
      <button type="button" disabled={pending || !rows} onClick={() => setDraft(blank())}>Log a workout</button>
      {routine && <button type="button" disabled={pending || !rows} onClick={() => setDraft({
        ...blank(), title: routine.title ?? `${routine.duration}-minute routine`,
        duration: routine.duration, notes: routine.notes,
      })}>Log this routine as completed</button>}
    </div>}
    {draft && <form key={draft.id ?? 'new'} onSubmit={save}>
      <fieldset disabled={pending}>
        <label>Workout name<input required maxLength={100} value={draft.title}
          onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
        <label>Date completed<input required name="log_date" type="date" max={localDateKey()}
          defaultValue={draft.log_date} /></label>
        <label>Minutes<input required type="number" min="1" max="300" value={draft.duration}
          onChange={(event) => setDraft({ ...draft, duration: event.target.value })} /></label>
        <label>Notes<textarea maxLength={2000} value={draft.notes}
          onChange={(event) => setDraft({ ...draft, notes: event.target.value })} /></label>
        <button disabled={!draft.title.trim()}>{pending ? 'Saving…' : 'Save workout'}</button>
        <button type="button" className="secondary-button" onClick={() => setDraft(null)}>Cancel</button>
      </fieldset>
    </form>}
    {error && <p className="error" role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {!rows && !error && <p role="status">Loading workout history…</p>}
    {rows?.length === 0 && <p>No completed workouts recorded.</p>}
    {rows?.length > 0 && <ul className="meal-list">{rows.map((row) => <li key={row.id}>
      <div><strong>{row.title}</strong><p>{formatDateKey(row.log_date)} · {row.duration} min</p>
        {row.notes && <p className="preserve-lines">{row.notes}</p>}</div>
      {!selectedDate && <button type="button" className="text-button" disabled={pending}
        onClick={() => setDraft(row)}>Edit</button>}
    </li>)}</ul>}
  </section>
}

export function WeightHistory({ userId }) {
  const { rows, setRows, error, setError } = useHistory('weight_logs', userId)
  const [weight, setWeight] = useState('')
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')

  async function save(event) {
    event.preventDefault()
    const date = new FormData(event.currentTarget).get('log_date')
    setPending(true)
    setError('')
    setMessage('')
    try {
      const entry = await saveWeight(userId, date, Number(weight))
      setRows((current) => [entry, ...(current ?? []).filter((row) => row.log_date !== date)]
        .sort((a, b) => b.log_date.localeCompare(a.log_date)))
      setMessage('Weight entry saved.')
      setWeight('')
    } catch (failure) {
      setError(failure.message)
    } finally {
      setPending(false)
    }
  }

  const difference = rows?.length > 1 ? rows[0].weight_kg - rows.at(-1).weight_kg : null
  return <section className="panel">
    <h2>Weight history</h2>
    <form onSubmit={save}>
      <label>Date<input required name="log_date" type="date" defaultValue={localDateKey()}
        max={localDateKey()} disabled={pending} /></label>
      <label>Weight (kg)<input required type="number" min="1" max="700" step="0.1" disabled={pending}
        value={weight} onChange={(event) => setWeight(event.target.value)} /></label>
      <button disabled={pending || !rows}>{pending ? 'Saving…' : 'Save weight'}</button>
    </form>
    <p className="hint">Saving for a date replaces that day’s entry.</p>
    {message && <p role="status">{message}</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {!rows && !error && <p role="status">Loading weight history…</p>}
    {rows?.length === 0 && <p>No weight entries yet.</p>}
    {difference !== null && <p>Change across displayed entries: {difference > 0 ? '+' : ''}{difference.toFixed(1)} kg</p>}
    {rows?.length > 0 && <ul className="meal-list">{rows.map((row) => <li key={row.log_date}>
      <span>{formatDateKey(row.log_date)}</span><strong>{row.weight_kg} kg</strong>
    </li>)}</ul>}
  </section>
}

export function CalorieHistory({ userId, selectedDate }) {
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const start = shiftDateKey(selectedDate, -6)
  useEffect(() => {
    let current = true
    setError('')
    loadCalorieHistory(userId, start, selectedDate).then((totals) => {
      if (current) setResult({ selectedDate, totals })
    }).catch((failure) => { if (current) setError(failure.message) })
    return () => { current = false }
  }, [userId, start, selectedDate])
  const days = Array.from({ length: 7 }, (_, index) => shiftDateKey(start, index))
  return <section className="panel">
    <h2>Seven-day calorie history</h2>
    {error && <p className="error" role="alert">{error}</p>}
    {!error && result?.selectedDate !== selectedDate && <p role="status">Loading calorie history…</p>}
    {!error && result?.selectedDate === selectedDate && <ul className="meal-list">{days.map((date) => <li key={date}>
      <span>{formatDateKey(date)}</span><span>{Object.hasOwn(result.totals, date) ? `${result.totals[date]} cal` : 'No meals logged'}</span>
    </li>)}</ul>}
  </section>
}
