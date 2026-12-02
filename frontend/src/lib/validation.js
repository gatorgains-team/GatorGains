// Mirror the signup checks configured in Supabase Auth for immediate form feedback.
export function validateSignup(email, password) {
  const normalizedEmail = email.trim().toLowerCase()
  const [local, domain, extra] = normalizedEmail.split('@')
  const errors = {}

  if (!normalizedEmail) {
    errors.email = 'Email is required.'
  } else if (!local || !domain || extra !== undefined || /\s/.test(normalizedEmail) || !domain.slice(1, -1).includes('.')) {
    errors.email = 'Enter a valid email address.'
  } else if (domain !== 'ufl.edu') {
    errors.email = 'Use your @ufl.edu email address.'
  }

  if (!password) {
    errors.password = 'Password is required.'
  } else if (password.length < 8) {
    errors.password = 'Password must be at least 8 characters.'
  } else if (!/[a-zA-Z]/.test(password)) {
    errors.password = 'Password must contain at least one letter.'
  } else if (!/[0-9]/.test(password)) {
    errors.password = 'Password must contain at least one number.'
  }

  return { valid: Object.keys(errors).length === 0, errors, email: normalizedEmail }
}

// Match the existing profile form's required fields and ranges.
export function isProfileComplete(profile) {
  if (!profile) return false
  return Boolean(
    profile.name?.trim() && profile.name.trim().length <= 100 &&
    ['female', 'male', 'intersex', 'prefer_not_to_say'].includes(profile.sex) &&
    Number.isInteger(Number(profile.age)) && Number(profile.age) >= 1 && Number(profile.age) <= 120 &&
    Number(profile.height_cm) >= 1 && Number(profile.height_cm) <= 300 &&
    Number(profile.weight_kg) >= 1 && Number(profile.weight_kg) <= 700 &&
    ['Sedentary', 'Light', 'Moderate', 'High'].includes(profile.activity_level) &&
    ['Beginner', 'Intermediate', 'Advanced'].includes(profile.experience_level)
  )
}

export function isGoalComplete(goal, target) {
  return ['lose_weight', 'maintain_weight', 'gain_muscle'].includes(goal) &&
    Number.isInteger(Number(target)) && Number(target) >= 1 && Number(target) <= 2147483647
}
