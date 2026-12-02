import { describe, expect, it } from 'vitest'
import { validateSignup, isProfileComplete, isGoalComplete } from './validation.js'

describe('validateSignup', () => {
  it('accepts a student email and adequate password', () => {
    expect(validateSignup(' Student@UFL.edu ', 'example-password1')).toEqual({
      valid: true,
      errors: {},
      email: 'student@ufl.edu',
    })
  })

  it('requires both fields', () => {
    const result = validateSignup('', '')
    expect(result.errors).toHaveProperty('email')
    expect(result.errors).toHaveProperty('password')
  })

  it('rejects non-college emails', () => {
    expect(validateSignup('student@gmail.com', 'example-password').errors.email).toBeTruthy()
  })

  it.each(['student@example.edu', 'student@dept.ufl.edu', 'student@ufl.edu.example'])(
    'rejects addresses outside the exact UF domain (%s)', (email) => {
      expect(validateSignup(email, 'example-password1').errors.email).toBe('Use your @ufl.edu email address.')
    },
  )

  it('rejects malformed emails', () => {
    expect(validateSignup('not-an-email', 'example-password').errors.email).toBeTruthy()
  })

  it.each(['@ufl.edu', 'student@', 'student@@ufl.edu', 'student@ufl', 'student@.edu', 'student@ufl.', 'stu dent@ufl.edu'])(
    'rejects malformed email (%s)', (email) => {
      expect(validateSignup(email, 'example-password1').errors.email).toBe('Enter a valid email address.')
    },
  )

  it('rejects a long malformed domain without backtracking', () => {
    const email = 'student@' + 'a.'.repeat(20000) + 'invalid domain'
    expect(validateSignup(email, 'example-password1').errors.email).toBe('Enter a valid email address.')
  })

  it('rejects short passwords', () => {
    expect(validateSignup('student@ufl.edu', 'short').errors.password).toBeTruthy()
  })
  
  it('rejects passwords without letters', () => {
    const result = validateSignup('student@ufl.edu', '12345678')
    expect(result.errors.password).toBe('Password must contain at least one letter.')
  })

  it('rejects passwords without numbers', () => {
    const result = validateSignup('student@ufl.edu', 'passwordonly')
    expect(result.errors.password).toBe('Password must contain at least one number.')
  })
})

describe('required profile setup', () => {
  const profile = {
    name: 'Student', sex: 'male', age: 22, height_cm: 168, weight_kg: 63,
    activity_level: 'Light', experience_level: 'Intermediate',
  }
  it('accepts a complete profile', () => expect(isProfileComplete(profile)).toBe(true))
  it('rejects a missing profile', () => expect(isProfileComplete(null)).toBe(false))
  it.each(Object.keys(profile))('requires %s', (field) => {
    expect(isProfileComplete({ ...profile, [field]: null })).toBe(false)
  })
  it('rejects invalid measurements and blank names', () => {
    expect(isProfileComplete({ ...profile, age: 0 })).toBe(false)
    expect(isProfileComplete({ ...profile, weight_kg: 701 })).toBe(false)
    expect(isProfileComplete({ ...profile, name: '  ' })).toBe(false)
  })
  it('permits the existing nondisclosure option', () => {
    expect(isProfileComplete({ ...profile, sex: 'prefer_not_to_say' })).toBe(true)
  })
  it('requires a saved goal and valid calorie target', () => {
    expect(isGoalComplete('maintain_weight', 2150)).toBe(true)
    expect(isGoalComplete('', 2000)).toBe(false)
    expect(isGoalComplete('maintain_weight', null)).toBe(false)
    expect(isGoalComplete('maintain_weight', 0)).toBe(false)
  })
})
