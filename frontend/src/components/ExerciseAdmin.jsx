import { useEffect, useState } from 'react'
import { authenticatedApi } from '../lib/account.js'

export default function ExerciseAdmin() {
  const [exercises, setExercises] = useState(null)
  const [selected, setSelected] = useState('')
  const [instructions, setInstructions] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    authenticatedApi('/api/admin/exercises', { signal: controller.signal })
      .then(setExercises)
      .catch((failure) => {
        if (!controller.signal.aborted) setError(failure.message)
      })
    return () => controller.abort()
  }, [])

  async function save(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const updated = await authenticatedApi(`/api/admin/exercises/${selected}`, {
        method: 'PATCH', body: { instructions: instructions.trim() },
      })
      setExercises((rows) => rows.map((row) => row.id === updated.id ? updated : row))
      setInstructions(updated.instructions)
      setMessage('Exercise instructions saved.')
    } catch (failure) {
      setError(failure.message)
    } finally {
      setSaving(false)
    }
  }

  return <section className="panel">
    <h2>Manage exercises</h2>
    {error && <p className="error" role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {!exercises && !error && <p role="status">Loading exercises…</p>}
    {exercises?.length === 0 && <p>No exercises in the catalog.</p>}
    {exercises?.length > 0 && <form onSubmit={save}>
      <label>Exercise
        <select value={selected} disabled={saving} onChange={(event) => {
          const id = event.target.value
          setSelected(id)
          setInstructions(exercises.find((exercise) => exercise.id === id)?.instructions ?? '')
          setMessage('')
          setError('')
        }}>
          <option value="">Choose an exercise</option>
          {exercises.map((exercise) => <option key={exercise.id} value={exercise.id}>{exercise.name}</option>)}
        </select>
      </label>
      {selected && <>
        <label>Instructions
          <textarea required maxLength={2000} disabled={saving} value={instructions}
            onChange={(event) => setInstructions(event.target.value)} />
        </label>
        <button disabled={saving || !instructions.trim()}>{saving ? 'Saving…' : 'Save instructions'}</button>
      </>}
    </form>}
  </section>
}
