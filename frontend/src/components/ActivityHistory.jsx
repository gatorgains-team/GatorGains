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
    {selectedDate ? <h3>Workouts</h3> : <h2>Workout history</h2>}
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

export function WeightHistory({ userId, onWeightSaved }) {
  const { rows, setRows, error, setError } = useHistory('weight_logs', userId)
  const [weight, setWeight] = useState('')
  const [logging, setLogging] = useState(false)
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
      try {
        await onWeightSaved()
        setMessage('Weight entry saved.')
      } catch {
        setMessage('Weight entry saved. Refresh the page to update your profile.')
      }
      setWeight('')
      setLogging(false)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setPending(false)
    }
  }

  const difference = rows?.length > 1 ? rows[0].weight_kg - rows.at(-1).weight_kg : null
  return <section className="panel">

    <h2>Weight history</h2>
    <WeightChart rows={rows} />
    <form onSubmit={save}>
      <label>Date<input required name="log_date" type="date" defaultValue={localDateKey()}
        max={localDateKey()} disabled={pending} /></label>
      <label>Weight (kg)<input required type="number" min="1" max="700" step="0.1" disabled={pending}
        value={weight} onChange={(event) => setWeight(event.target.value)} /></label>
      <button disabled={pending || !rows}>{pending ? 'Saving…' : 'Save weight'}</button>
    </form>
    <p className="hint">Saving for a date replaces that day’s entry.</p>

    <div className="weight-history-header">
      <h2>Weight history</h2>
      <button type="button" className="secondary-button" disabled={pending || !rows}
        aria-expanded={logging} aria-controls="weight-entry-form"
        onClick={() => { setLogging(!logging); setWeight('') }}>
        {logging ? 'Cancel' : '+ Log weight'}
      </button>
    </div>
    <div id="weight-entry-form" hidden={!logging}>
      {logging && <>
        <form onSubmit={save}>
          <div className="weight-entry-fields">
            <label>Date<input required name="log_date" type="date" defaultValue={localDateKey()}
              max={localDateKey()} disabled={pending} /></label>
            <label>Weight (kg)<input required type="number" min="1" max="700" step="0.1" disabled={pending}
              value={weight} onChange={(event) => setWeight(event.target.value)} /></label>
          </div>
          <button disabled={pending || !rows}>{pending ? 'Saving…' : 'Save weight'}</button>
        </form>
        <p className="hint">Saving for a date replaces that day’s entry.</p>
      </>}
    </div>

    {message && <p role="status">{message}</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {!rows && !error && <p role="status">Loading weight history…</p>}
    {rows?.length === 0 && <p className="hint">No weight entries yet.</p>}
    {rows?.length > 0 && <>
      <div className="weight-latest">
        <strong>{Number(rows[0].weight_kg).toFixed(1)} kg</strong>
        <span className="hint">Latest entry · {formatDateKey(rows[0].log_date)}</span>
      </div>
      {difference !== null && <>
        <WeightTrend rows={rows} />
        <p className="hint">Change across displayed entries: {difference > 0 ? '+' : ''}{difference.toFixed(1)} kg</p>
      </>}
      <details className="weight-entries">
        <summary>View weight entries</summary>
        <ul className="meal-list">{rows.map((row) => <li key={row.log_date}>
          <span>{formatDateKey(row.log_date)}</span><strong>{row.weight_kg} kg</strong>
        </li>)}</ul>
      </details>
    </>}
  </section>
}



function WeightChart({ rows }) {
  
  if (!rows || rows.length === 0) return null


  const entries = [...rows].sort((a, b) =>
    a.log_date.localeCompare(b.log_date)
  )


  const weights = entries.map((row) => Number(row.weight_kg))

  const latest = weights[weights.length - 1]
  const difference = latest - weights[0]


  const minimum = Math.min(...weights) - 1
  const maximum = Math.max(...weights) + 1
  const range = maximum - minimum

  const width = 340
  const height = 180
  const padding = 35

 
  const points = entries.map((row, index) => ({
    x: entries.length === 1
      ? width / 2
      : padding + (index / (entries.length - 1))
        * (width - padding * 2),

    y: height - padding - ((Number(row.weight_kg) - minimum) / range) * (height - padding * 2),

    date: row.log_date, weight: Number(row.weight_kg)
  }))

  const line = points.map((point) =>  `${point.x},${point.y}` ).join(' ')

  return ( <div className="weight-dashboard">

  
      <div className="weight-stats">

        <div className="weight-stat">
          <span>Latest weight</span>
          <strong>{latest.toFixed(1)} kg</strong>
        </div>

        <div className="weight-stat">
          <span>Overall change</span>
          <strong>
            {difference > 0 ? '+' : ''}
            {difference.toFixed(1)} kg
          </strong>
        </div>

      </div>
      <svg
        className="weight-chart"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Recorded weight history"
      >

        {[0, 1, 2, 3, 4].map((index) => {const value = minimum + (range / 4) * index

          const y = height - padding - ((value - minimum) / range) * (height - padding * 2)

          return (
            <g key={index}>
              <line
                x1={padding}
                y1={y}
                x2={width - padding}
                y2={y}
                stroke="#dce7dd"
              />

              <text
                x={padding - 5}
                y={y + 4}
                textAnchor="end"
                fontSize="9"
                fill="#637b69"
              >
                {value.toFixed(1)}
              </text>
            </g>
          )
        })}

    
        <polyline points={line} fill="none" stroke="#236d45" strokeWidth="3" strokeLinejoin="round" />

        
        {points.map((point, index) => (
        <g key={point.date}>

            <circle 
            cx={point.x}
              cy={point.y}
              r="4"
              fill="#236d45"
            >
              <title>
                {formatDateKey(point.date)}:
                {point.weight} kg
              </title>
            </circle>

            {(index === 0 ||index === points.length - 1 || points.length <= 5) && (
              <text
                x={point.x}
                y={height - 12}
                textAnchor="middle"
                fontSize="10"
                fill="#637b69"
              >
                {point.date.slice(5).replace('-', '/')}
              </text>
            )}

          </g>
        ))}

      </svg>

    </div>
  )
}





// Display only recorded weights, with calendar dates spaced proportionally.
function WeightTrend({ rows }) {
  const entries = [...rows].reverse()
  const weights = entries.map((row) => Number(row.weight_kg))
  const min = Math.min(...weights)
  const max = Math.max(...weights)
  const range = Math.max(max - min, 1)
  const low = (min + max - range) / 2
  const first = Date.parse(entries[0].log_date)
  const last = Date.parse(entries.at(-1).log_date)
  const points = entries.map((row, index) => ({
    x: 8 + 304 * (Date.parse(row.log_date) - first) / Math.max(last - first, 1),
    y: 82 - 70 * (weights[index] - low) / range,
  }))
  const latest = points.at(-1)
  return <>
    <svg className="weight-trend" viewBox="0 0 320 94" role="img"
      aria-label={`Recorded weight trend from ${weights[0]} to ${weights.at(-1)} kilograms`}>
      <path d="M8 12 H312 M8 47 H312 M8 82 H312" fill="none" stroke="#dce7df" />
      <polyline points={points.map(({ x, y }) => `${x},${y}`).join(' ')}
        fill="none" stroke="#236d45" strokeWidth="2" strokeLinejoin="round" />
      <circle cx={latest.x} cy={latest.y} r="3.5" fill="#236d45" />
    </svg>
    <div className="weight-trend-dates hint">
      <span>{entries[0].log_date}</span><span>{entries.at(-1).log_date}</span>
    </div>
  </>
}


export function CalorieHistory({ userId, selectedDate, dailyTarget = 2000 }) {
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const start = shiftDateKey(selectedDate, -6)

  useEffect(() => {
    let current = true
    setError('')
    setResult(null)
    loadCalorieHistory(userId, start, selectedDate).then((totals) => {
      if (current) setResult({ selectedDate, totals })
    }).catch((failure) => {
      if (current) setError(failure.message)
    })
    return () => { current = false }
  }, [userId, start, selectedDate])

  const days = Array.from({ length: 7 }, (_, index) => shiftDateKey(start, index))

const calorieTotals = new Map(
  Object.entries(result?.totals ?? {})
)

const maxCalories = Math.max(
  1,
  dailyTarget,
  ...days.map((date) => calorieTotals.get(date) ?? 0)
)
  const maxCalories = Math.max(1, dailyTarget, ...days.map((date) => result?.totals?.[date] ?? 0))

  return (
    <section className="panel">
      <h2>Seven-day calorie history</h2>
      <p className="hint">Track your calorie intake over the last seven days.</p>
      {error && <p className="error" role="alert">{error}</p>}
      {!error && result?.selectedDate !== selectedDate && (
        <p role="status">Loading calorie history…</p>
      )}
      {!error && result?.selectedDate === selectedDate && (
        <>
          <div className="calorie-chart-scroll" role="region" aria-label="Seven-day calorie chart" tabIndex={0}>
            <div className="calorie-chart">
              <div className="calorie-target-line"
                style={{ bottom: `${(dailyTarget / maxCalories) * 100}%` }} />
              {days.map((date) => {
feature/user-profile
                const hasMeals = calorieTotals.has(date)
                const calories = calorieTotals.get(date) ?? 0

                const hasMeals = Object.hasOwn(result.totals, date)
                const calories = result.totals[date] ?? 0
 main
                const percentage = (calories / maxCalories) * 100
                const description = `${formatDateKey(date)}: ${hasMeals ? `${calories} cal` : 'No meals logged'}`
                return (
                  <div className="calorie-chart-column" key={date} title={description}>
                    <div className="calorie-bar-area">
                      <div className={`calorie-bar ${date === selectedDate ? 'selected-bar' : ''}`}
                        style={{ height: `${percentage}%` }} />
                      <span className="calorie-bar-value" style={{ bottom: `calc(${percentage}% + 4px)` }}>
                        {hasMeals ? calories.toLocaleString() : '—'}
                      </span>
                    </div>
                    <span className="calorie-chart-date">{date.slice(5).replace('-', '/')}</span>
                  </div>
                )
              })}
            </div>
          </div>
          <div className="calorie-chart-legend">
            <span><span className="legend-square" />Calories consumed</span>
            <span><span className="legend-square selected-square" />Selected day</span>
          </div>
          <p className="hint">Daily calorie target: {dailyTarget.toLocaleString()} cal</p>
        </>
      )}
    </section>
  )
}
