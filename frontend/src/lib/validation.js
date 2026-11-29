// Mirror the signup checks configured in Supabase Auth for immediate form feedback.
export function validateSignup(email, password) {
  const normalizedEmail = email.trim().toLowerCase()
  const errors = {}

  if (!normalizedEmail) {
    errors.email = 'Email is required.'
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    errors.email = 'Enter a valid email address.'
  } else if (normalizedEmail.split('@')[1] !== 'ufl.edu') {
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
