import { useState } from 'react'
import { authenticatedApi, goals } from '../lib/account.js'

export default function Workout({ goal, experience, openProfile, onRoutine }) {
  const [duration, setDuration] = useState('15')
  const [equipment, setEquipment] = useState('none')
  const [result, setResult] = useState(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const routine = result?.goal === goal ? result.plan : null

  async function recommend(event) {
    event.preventDefault()
    setPending(true)
    setResult(null)
    onRoutine(null)
    setError('')
    try {
      const plan = await authenticatedApi('/api/workouts/recommend', {
        method: 'POST', body: { duration: Number(duration), equipment, goal, experience },
      })
      setResult({ goal, plan })
      if (plan.exercises.length) onRoutine({
        duration: plan.duration,
        notes: plan.exercises.map((exercise) =>
          `${exercise.name} · ${exercise.sets} sets · ${exercise.reps ? `${exercise.reps} reps` : `${exercise.seconds} sec`}`,
        ).join('\n'),
      })
    } catch (failure) {
      setError(failure.message)
    } finally {
      setPending(false)
    }
  }

  return <section className="panel">
    <h2>Workout</h2>
    {goal ? <form onSubmit={recommend}>
      <p>Fitness goal · {goals[goal]}{experience && ` · Experience: ${experience}`}</p>
      <label>Duration
        <select value={duration} disabled={pending} onChange={(event) => setDuration(event.target.value)}>
          <option value="15">15 minutes</option>
          <option value="30">30 minutes</option>
        </select>
      </label>
      <label>Equipment
        <select value={equipment} disabled={pending} onChange={(event) => setEquipment(event.target.value)}>
          <option value="none">None</option>
          <option value="dumbbells">Dumbbells</option>
          <option value="gym">Gym</option>
        </select>
      </label>
      <button type="submit" disabled={pending}>{pending ? 'Finding exercises…' : 'Get workout'}</button>
    </form> : <button type="button" onClick={openProfile}>Set a fitness goal in Profile</button>}
    {error && <p className="error" role="alert">{error}</p>}
    {routine?.exercises.length === 0 && <p role="status">No exercises match these preferences.</p>}
    {routine?.exercises.length > 0 && <>
      <h3>{routine.duration}-minute routine</h3>
      <ol className="exercise-list">{routine.exercises.map((exercise) => <li key={exercise.id}>
        <strong>{exercise.name}</strong>
        <p>{exercise.sets} sets · {exercise.reps ? `${exercise.reps} reps` : `${exercise.seconds} seconds`}</p>
        <p>{exercise.instructions}</p>
      </li>)}</ol>
    </>}
  </section>
}
