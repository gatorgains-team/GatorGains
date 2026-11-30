import { useEffect, useRef, useState } from 'react'
import { supabase, signUp, logIn, logOut } from './lib/supabase.js'
import { validateSignup } from './lib/validation.js'
import { localDateKey, shiftDateKey, formatDateKey } from './lib/dateUtils.js'
import { getMealsForDate, saveMeal, updateMeal, deleteMeal } from './lib/mealLogs.js'
import ProgressTab from './components/progressTab.jsx'
import { authenticatedApi, goals, loadAccountRecord, saveAccountRecord } from './lib/account.js'
import Profile from './components/Profile.jsx'
import Workout from './components/Workout.jsx'
import { CalorieHistory, WeightHistory, WorkoutHistory } from './components/ActivityHistory.jsx'
import { ManageContent, MealIdeas, WorkoutPlans } from './components/SharedContent.jsx'
import { useCalorieEstimate } from './lib/energy.js'
import './styles/journal.css'


export default function App() {
  const [apiStatus, setApiStatus] = useState('Checking…')

  // Signup is validated in the browser; Supabase handles actual account creation.
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState({})
  const [signupMessage, setSignupMessage] = useState('')
  const [signupPending, setSignupPending] = useState(false)

  //these track if the student is signing up or logging back in, who is already signed in and if an authentication request is beign processed
  const [authMode, setAuthMode] = useState('signup') // 'signup' or 'login'
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [loginMessage, setLoginMessage] = useState('')
  const [loginPending, setLoginPending] = useState(false)



  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/health', { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.json()
      })
      .then((data) => setApiStatus(data.status === 'ok' ? 'Connected' : 'Unexpected response'))
      .catch((error) => {
        if (error.name !== 'AbortError') setApiStatus('Offline — start the backend')
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false)
      return
    }

    let active = true

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return
    
    if (error){
      setLoginMessage(error.message)
    } else {
      setUser(data.session?.user ?? null)
    }

    setAuthLoading(false)
    })

    const { data: { subscription } } =
      supabase.auth.onAuthStateChange((_event, session) => {
        if (active) {
          setUser(session?.user ?? null)
          setAuthLoading(false)
        }
      })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

//this validated student registration and makes an account with Supabase
  async function handleSignup(event) {
    event.preventDefault()
    if (signupPending) return
    setSignupMessage('')
    const result = validateSignup(email, password)
    setErrors(result.errors)
    if (!result.valid) return

    if (!supabase) {
      setSignupMessage('Form checks passed. Supabase is not configured, so no account was created.')
      return
    }

    setSignupPending(true)
    try {
      const { error } = await signUp(result.email, password)
      if (error) throw error
      setSignupMessage('Signup request accepted. Check your email if confirmation is enabled.')
      setPassword('')
    } catch (error) {
      setSignupMessage(`Signup failed: ${error.message}`)
    } finally {
      setSignupPending(false)
    }
  }



  //LOGIN 
  async function handleLogin(event) {
    event.preventDefault()
    if (loginPending) return

    setLoginMessage('')

    if (!email.trim() || !password.trim()) {
      setLoginMessage('Please enter your email and password.')
      return
    }

    setLoginPending(true)

    try{
      const {error } = await logIn(email.trim(), password)
      if (error) throw error

      setLoginMessage('Login successful!')
      setPassword('')
    }catch (error) {
      setLoginMessage(`Login failed: ${error.message}`)
    }finally {
      setLoginPending(false)
      }
    }


    //this signs out the current user and clears the login form of the app
    async function handleLogout() {
      setLoginMessage('')

      try {
        const { error } = await logOut()
        if (error) throw error

        setUser(null)
        setEmail('')
        setPassword('')
        setAuthMode('login')
      } catch (error) {
        setLoginMessage(`Logout failed: ${error.message}`)
      }
    }

  return (
    <main className="container">
      <p className="eyebrow">College fitness &amp; nutrition</p>
      <h1>GatorGains</h1>
      <p className="lede">Track your fitness, nutrition, and daily progress all in one place.</p>
    {!authLoading && !user && (
      <section className="panel" aria-labelledby="auth-title">
        <h2 id="auth-title">
          {user ? 'My Account' : authMode === 'signup'? 'Student Signup' : 'Student Login'}
        </h2>
        {authLoading ? (
          <p>Checking authentication..</p>
        ) : user ? (
          <div>
            <p>Welcome to GatorGains!</p>
            <p>Logged in as: {user.email}</p>

            <button type="button" onClick={handleLogout}>Logout</button>
          </div>
        ) : (
          <>
            <div className="auth-toggle">
              <button type="button"
              className={authMode === 'signup' ? '' : 'secondary-button'}
              onClick={() => {
                setAuthMode('signup')
                setErrors({})
                setLoginMessage('')
                setSignupMessage('')
              }}
              >
                Signup
              </button>

              <button type="button"
              className={authMode === 'login' ? '' : 'secondary-button'}
              onClick={() => {
                setAuthMode('login')
                setErrors({})
                setLoginMessage('')
                setSignupMessage('')
              }}
              >
                Login
              </button>
            </div>
            <form 
            onSubmit={authMode === 'signup' ? handleSignup : handleLogin}
            noValidate
            > 
            {authMode === 'signup' && <p className="hint">Use your UF email. The GatorGains team must verify your current student status before you sign up.</p>}
            <label htmlFor="email">{authMode === 'signup' ? 'UF email' : 'Email'}</label>
            <input id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="student@ufl.edu"
            aria-invalid={authMode === 'signup' && Boolean(errors.email)}
          />
          {authMode === 'signup' && errors.email && (
            <p className="error" role="alert">{errors.email}</p>
          )}
          <label htmlFor="password">Password</label>
          <input id="password"
          type="password"
          autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Enter password"
          aria-invalid={authMode === 'signup' && Boolean(errors.password)}
          />
          {authMode === 'signup' && errors.password && (
            <p className="error" role="alert">{errors.password}</p>
          )}
          <button type="submit"
          disabled={signupPending || loginPending}
          > 
          {authMode ==='signup' ? signupPending ? 'Creating Account...' : 'Create Account'
          : loginPending ? 'Logging In...' : 'Log In'}
          </button>
          {authMode === 'signup' && signupMessage && (
            <p className="message" role="status">{signupMessage}</p>
          )}
          {authMode === 'login' && loginMessage && (
            <p className="message" role="status">{loginMessage}</p>
          )}
          </form>
        </>
      )}
    </section>
  )}
      {!authLoading && user && <Dashboard key={user.id} user={user} handleLogout={handleLogout} />}
      <p className="dev-status">Python API: <strong>{apiStatus}</strong> · Supabase: <strong>{supabase ? 'Configured' : 'Not configured'}</strong></p>
    </main>
  )
}

function Dashboard({ user, handleLogout }) {
  const [selectedDate, setSelectedDate] = useState(localDateKey)
  const [mealName, setMealName] = useState('')
  const [mealCalories, setMealCalories] = useState('')
  const [editingMeal, setEditingMeal] = useState(null)
  const [profile, setProfile] = useState(undefined)
  const [profileError, setProfileError] = useState('')
  const [routine, setRoutine] = useState(null)
  const [useEstimate, setUseEstimate] = useState(false)
  const [estimateInput, setEstimateInput] = useState(false)
  const [targetInput, setTargetInput] = useState('2000')
  const [manualTarget, setManualTarget] = useState(2000)
  const [goal, setGoal] = useState('')
  const [goalInput, setGoalInput] = useState('')
  const [goalReady, setGoalReady] = useState(false)
  const [goalSaving, setGoalSaving] = useState(false)
  const [goalError, setGoalError] = useState('')
  const [goalMessage, setGoalMessage] = useState('')
  const [role, setRole] = useState(null)
  const [meals, setMeals] = useState([])
  const [loadedMealsFor, setLoadedMealsFor] = useState(null)
  const [mealLoading, setMealLoading] = useState(false)
  const [summary, setSummary] = useState(null)
  const [summaryPending, setSummaryPending] = useState(false)
  const [summaryError, setSummaryError] = useState('')
  const [mealError, setMealError] = useState('')
  const [mealPending, setMealPending] = useState(false)
  const currentContextRef = useRef('')
  const currentContext = `${user?.id ?? ''}|${selectedDate}`
  currentContextRef.current = currentContext

  const [activeTab, setActiveTab] = useState('progress')
  const suggestedEstimate = useCalorieEstimate(profile, goalInput)
  const separateActiveEstimate = useCalorieEstimate(profile, goal, useEstimate && goal !== goalInput)
  const activeEstimate = goal === goalInput ? suggestedEstimate : separateActiveEstimate
  const suggestedTarget = suggestedEstimate.target
  const dailyTarget = (useEstimate && activeEstimate.target) || manualTarget
  const experience = profile?.experience_level?.toLowerCase()
  const savedExperience = ['beginner', 'intermediate', 'advanced'].includes(experience) ? experience : null

  useEffect(() => {
    let current = true
    loadAccountRecord('profiles', user.id).then((row) => {
      if (current) setProfile(row)
    }).catch((error) => {
      if (current) setProfileError(`Unable to load profile: ${error.message}`)
    })
    return () => { current = false }
  }, [user.id])

  useEffect(() => {
    let current = true
    loadAccountRecord('fitness_goals', user.id).then((row) => {
      if (!current) return
      const savedGoal = Object.hasOwn(goals, row?.goal) ? row.goal : ''
      const target = row?.daily_calorie_target > 0 ? row.daily_calorie_target : 2000
      setGoal(savedGoal)
      setGoalInput(savedGoal)
      setManualTarget(target)
      setUseEstimate(row?.use_estimated_target === true)
      setEstimateInput(row?.use_estimated_target === true)
      setTargetInput(String(target))
      setGoalReady(true)
    }).catch((error) => {
      if (current) setGoalError(`Unable to load fitness goals: ${error.message}`)
    })
    const controller = new AbortController()
    authenticatedApi('/api/me', { signal: controller.signal })
      .then((account) => { if (current) setRole(account.role) })
      .catch(() => { if (current) setRole(null) })
    return () => {
      current = false
      controller.abort()
    }
  }, [user.id])

  // Load only the selected date for the current account. Cancelling stale
  // results prevents a quick date/account switch showing someone else's data.
  useEffect(() => {
    if (!user?.id) {
      setMeals([])
      setLoadedMealsFor(null)
      setSummary(null)
      setMealError('')
      setMealLoading(false)
      return
    }
    let active = true
    const requestedContext = `${user.id}|${selectedDate}`
    setMealLoading(true)
    setLoadedMealsFor(null)
    setMeals([])
    setSummary(null)
    setMealError('')
    setEditingMeal(null)
    setMealName('')
    setMealCalories('')

    getMealsForDate(user.id, selectedDate)
      .then((savedMeals) => {
        if (!active) return
        setMeals(savedMeals)
        setLoadedMealsFor(requestedContext)
      })
      .catch((error) => {
        if (active) setMealError(`Unable to load meals: ${error.message}`)
      })
      .finally(() => {
        if (active) setMealLoading(false)
      })
    return () => { active = false }
  }, [user?.id, selectedDate])

  // Recalculate when saved meals or the applied target changes. No meals are
  // ever erased if FastAPI is offline; the summary just displays an error.
  useEffect(() => {
    if (!user?.id || loadedMealsFor !== `${user.id}|${selectedDate}`) {
      setSummary(null)
      setSummaryError('')
      setSummaryPending(false)
      return
    }
    let active = true
    const controller = new AbortController()
    setSummaryPending(true)
    setSummaryError('')
    fetchSummary(meals, dailyTarget, controller.signal)
      .then((result) => {
        if (active) setSummary(result)
      })
      .catch((error) => {
        if (active && error.name !== 'AbortError') {
          setSummary(null)
          setSummaryError(`Unable to calculate totals: ${error.message}`)
        }
      })
      .finally(() => {
        if (active) setSummaryPending(false)
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [user?.id, selectedDate, loadedMealsFor, meals, dailyTarget])

  async function fetchSummary(nextMeals, target, signal) {
    const response = await fetch('/api/calories/summary', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ meals: nextMeals, daily_target: target }),
      signal,
    })
    if (!response.ok) throw new Error(`Python API returned HTTP ${response.status}`)
    return response.json()
  }

  async function updateTarget(event) {
    event.preventDefault()
    if (!goalReady || goalSaving) return
    const value = estimateInput ? suggestedTarget : Number(targetInput)
    setGoalMessage('')
    if (estimateInput && suggestedEstimate.pending) return
    if (estimateInput && suggestedEstimate.error) {
      setGoalError('Unable to calculate a calorie estimate. Try again or enter a manual target.')
      return
    }
    if (estimateInput && suggestedTarget === null) {
      setGoalError('Complete the calorie estimate fields in Profile or enter a manual target.')
      return
    }
    if (!Object.hasOwn(goals, goalInput) || !Number.isInteger(value) || value < 1 || value > 2147483647) {
      setGoalError('Choose a fitness goal and enter a valid whole-number daily calorie target.')
      return
    }
    setGoalError('')
    setGoalSaving(true)
    try {
      await saveAccountRecord('fitness_goals', user.id, {
        goal: goalInput, daily_calorie_target: value, use_estimated_target: estimateInput,
      })
      setGoal(goalInput)
      setManualTarget(value)
      setTargetInput(String(value))
      setUseEstimate(estimateInput)
      setRoutine(null)
      setGoalMessage('Fitness goal and calorie target saved.')
    } catch (error) {
      setGoalError(error.message)
    } finally {
      setGoalSaving(false)
    }
  }

  async function submitMeal(event) {
    event.preventDefault()
    if (mealPending || mealLoading || loadedMealsFor !== currentContext) return
    const calories = Number(mealCalories)
    if (!mealName.trim() || mealCalories.trim() === '' || !Number.isSafeInteger(calories) || calories < 0 || calories > 2147483647) {
      setMealError('Enter a meal name and a nonnegative whole-number calorie amount.')
      return
    }
    const requestContext = currentContext
    const mealDate = selectedDate
    const userId = user.id
    setMealPending(true)
    setMealError('')
    try {
      const values = { name: mealName, calories }
      const saved = editingMeal ? await updateMeal(userId, editingMeal, values)
        : await saveMeal(userId, mealDate, values)
      if (currentContextRef.current === requestContext) {
        setMeals((current) => editingMeal
          ? current.map((meal) => meal.id === saved.id ? saved : meal)
          : [...current, saved])
        clearMealDraft()
      }
    } catch (error) {
      if (currentContextRef.current === requestContext) setMealError(`Meal not saved: ${error.message}`)
    } finally {
      setMealPending(false)
    }
  }

  function clearMealDraft() {
    setEditingMeal(null)
    setMealName('')
    setMealCalories('')
  }

  function logIdea(idea) {
    setEditingMeal(null)
    setMealName(idea.title)
    setMealCalories(String(idea.calories))
    setActiveTab('nutrition')
  }

  async function removeMeal(mealId) {
    if (mealPending || mealLoading || loadedMealsFor !== currentContext) return
    const requestContext = currentContext
    const userId = user.id
    setMealPending(true)
    setMealError('')
    try {
      await deleteMeal(userId, mealId)
      if (currentContextRef.current === requestContext) {
        setMeals((current) => current.filter((meal) => meal.id !== mealId))
        if (editingMeal === mealId) clearMealDraft()
      }
    } catch (error) {
      if (currentContextRef.current === requestContext) setMealError(`Meal not deleted: ${error.message}`)
    } finally {
      setMealPending(false)
    }
  }

  return (
  <>
  {/* Wlecome message and Logout button */}
  <div className="dashboard-header">
    <p>Welcome to GatorGains, {user.email}!</p>

    <button type="button" onClick={handleLogout}>Logout</button>
  </div>
      {/* Main navigation for GatorGains */}
      <nav className="main-nav" aria-label="Dashboard">
        {[
          ['progress', 'Progress'], ['nutrition', 'Nutrition'],
          ['profile', 'Profile'], ['workout', 'Workout'], ['mealIdeas', 'Meal ideas'],
          ...(role === 'admin' ? [['admin', 'Manage content']] : []),
        ].map(([tab, label]) => <button key={tab} type="button"
          className={activeTab === tab ? 'nav-button active' : 'nav-button'}
          aria-current={activeTab === tab ? 'page' : undefined}
          onClick={() => setActiveTab(tab)}>{label}</button>)}
          </nav>



      {useEstimate && activeEstimate.pending && <p role="status">Updating estimated calorie target… Using your saved target for now.</p>}
      {useEstimate && activeEstimate.error && <p className="error" role="alert">Calorie estimate unavailable. Using your saved target.</p>}

      {activeTab === 'progress' && (
        <>
        <DateNavigation date={selectedDate} setDate={setSelectedDate} disabled={mealPending} label="Progress date" />
        <ProgressTab
          summary={loadedMealsFor === currentContext ? summary : null}
          selectedDate={formatDateKey(selectedDate)}
          loading={mealLoading || summaryPending || (loadedMealsFor !== currentContext && !mealError)}
          error={mealError || summaryError}
        />
        <WorkoutHistory key={selectedDate} userId={user.id} selectedDate={selectedDate} />
        <WeightHistory userId={user.id} />
        <CalorieHistory userId={user.id} selectedDate={selectedDate} dailyTarget={dailyTarget} />
        </>
      )}

      {activeTab === 'profile' && <>
        {profileError && <p className="error" role="alert">{profileError}. Refresh the page to try again.</p>}
        {!profileError && profile === undefined && <p role="status">Loading profile…</p>}
        {!profileError && profile !== undefined && <Profile userId={user.id} profile={profile}
          energyEstimate={suggestedEstimate} onSaved={(values) => {
            setProfile(values)
            setRoutine(null)
          }} />}
      </>}
      {activeTab === 'workout' && <>
        <Workout key={`${goal}|${savedExperience}`} goal={goal} experience={savedExperience}
          onRoutine={setRoutine} openNutrition={() => setActiveTab('nutrition')} />
        <WorkoutHistory userId={user.id} routine={routine} />
        <WorkoutPlans onChoose={(plan) => {
          setRoutine({ duration: plan.duration, title: plan.title, notes: plan.instructions })
          document.getElementById('workout-history')?.scrollIntoView({ block: 'start' })
        }} />
      </>}
      {activeTab === 'mealIdeas' && <MealIdeas onLog={logIdea} />}
      {activeTab === 'admin' && role === 'admin' && <ManageContent />}

      {activeTab === 'nutrition' && (
      <section className="panel" aria-labelledby="meals-title">
        <h2 id="meals-title">Daily meal journal</h2>
        <DateNavigation date={selectedDate} setDate={setSelectedDate} disabled={mealPending} label="Meal journal date" />
        <p className="hint">Meals are saved to your account for the selected date.</p>
        <form onSubmit={submitMeal} noValidate>
          <label htmlFor="meal-name">Meal name</label>
          <input id="meal-name" value={mealName} onChange={(event) => setMealName(event.target.value)} placeholder="Lunch" />
          <label htmlFor="meal-calories">Calories</label>
          <input id="meal-calories" type="number" min="0" step="1" value={mealCalories}
            onChange={(event) => setMealCalories(event.target.value)} placeholder="450" />
          <button type="submit" disabled={mealPending || mealLoading || loadedMealsFor !== currentContext}>
            {mealPending ? 'Saving…' : editingMeal ? 'Save meal changes' : 'Add meal'}
          </button>
          {editingMeal && <button type="button" className="secondary-button" disabled={mealPending}
            onClick={clearMealDraft}>Cancel edit</button>}
        </form>

        <h3>Fitness goal and calorie target</h3>
        {goalError && <p className="error" role="alert">{goalError}</p>}
        {goalMessage && <p role="status">{goalMessage}</p>}
        {!goalReady && !goalError && <p role="status">Loading saved fitness goal…</p>}
        {goalReady && <form onSubmit={updateTarget}>
          <label htmlFor="fitness-goal">Fitness goal</label>
          <select id="fitness-goal" required value={goalInput} disabled={goalSaving}
            onChange={(event) => setGoalInput(event.target.value)}>
            <option value="">Choose a goal</option>
            {Object.entries(goals).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          {suggestedEstimate.pending
            ? <p role="status">Calculating calorie estimate…</p>
            : suggestedEstimate.error
              ? <p className="error" role="alert">Unable to calculate estimate: {suggestedEstimate.error}. You can still enter a manual target.</p>
              : suggestedTarget !== null
                ? <p className="hint">Estimated daily target from your profile and goal: {suggestedTarget} cal.</p>
                : <p className="hint">For an estimate, choose a goal and fill out the calorie equation fields in Profile.</p>}
          <label className="inline-check">
            <input type="checkbox" checked={estimateInput} disabled={goalSaving}
              onChange={(event) => setEstimateInput(event.target.checked)} />
            Use the estimate and update it when my profile or goal changes
          </label>
          {!estimateInput && <>
            <label htmlFor="daily-target">Daily calorie target</label>
            <input id="daily-target" required type="number" min="1" max="2147483647" step="1"
              value={targetInput} disabled={goalSaving} onChange={(event) => setTargetInput(event.target.value)} />
          </>}
          <button disabled={goalSaving || (estimateInput && (suggestedEstimate.pending || suggestedTarget === null))}>
            {goalSaving ? 'Saving…' : 'Save fitness goal'}
          </button>
        </form>}

        {mealLoading && <p role="status">Loading saved meals…</p>}
        {!mealLoading && loadedMealsFor === currentContext && meals.length === 0 && (
          <p className="hint">No meals recorded for this date.</p>
        )}
        {!mealLoading && loadedMealsFor === currentContext && meals.length > 0 && (
          <ul className="meal-list">
            {meals.map((meal) => (
              <li key={meal.id}>
                <span>{meal.name} — {meal.calories} cal</span>
                <div>
                  <button type="button" className="text-button" disabled={mealPending}
                    onClick={() => {
                      setEditingMeal(meal.id)
                      setMealName(meal.name)
                      setMealCalories(String(meal.calories))
                      document.getElementById('meal-name')?.focus()
                    }}>Edit</button>
                  <button type="button" className="text-button" disabled={mealPending}
                    onClick={() => removeMeal(meal.id)}>Remove</button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {summaryPending && <p role="status">Calculating daily total…</p>}
        {summary && !summaryPending && loadedMealsFor === currentContext && (
          <p className="totals" role="status">
            <strong>{summary.total_calories}</strong> eaten / {summary.daily_target} target ·{' '}
            <strong>{summary.remaining_calories}</strong> remaining
          </p>
        )}
        {summaryError && <p className="error" role="alert">{summaryError}</p>}
        {mealError && <p className="error" role="alert">{mealError}</p>}
      </section>
        )}
       </>
  )
}

function DateNavigation({ date, setDate, disabled, label }) {
  return (
    <nav className="date-navigation" aria-label={label}>
      <button type="button" className="date-arrow" disabled={disabled}
        aria-label="Previous Day" onClick={() => setDate((value) => shiftDateKey(value, -1))}>
        ◀
      </button>
      <input type="date" className="date-calendar" value={date} disabled={disabled}
        aria-label="Select date" onChange={(event) => {
          if (event.target.value) setDate(event.target.value)
        }} />
      <button type="button" className="date-arrow" disabled={disabled}
        aria-label="Next Day" onClick={() => setDate((value) => shiftDateKey(value, 1))}>
        ▶
      </button>
      <button type="button" className="date-today" disabled={disabled}
        onClick={() => setDate(localDateKey())}>
        Today
      </button>
    </nav>
  )
}
