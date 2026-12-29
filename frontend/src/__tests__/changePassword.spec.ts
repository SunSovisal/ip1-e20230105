import { presetPasswordFor, validateChangePassword } from '@/lib/authForm'
import { readSession } from '@/services/session'
import { useAuthStore } from '@/stores/auth'
import { createPinia, setActivePinia } from 'pinia'
import { describe, expect, it } from 'vitest'
import { fakeApi, person, signedInAs } from './fakeApi'

const email = 'e20230001@gmail.com'
const good = { newPassword: 'my-own-pass', confirmPassword: 'my-own-pass' }

describe('validateChangePassword', () => {
  it('takes the preset from the email', () => {
    expect(presetPasswordFor(' E20230001@Gmail.com ')).toBe('e20230001')
  })

  it('accepts a new matching password', () => {
    expect(validateChangePassword(good, email)).toEqual({})
  })

  it('refuses a missing field, a mismatch and the student id', () => {
    expect(
      Object.keys(validateChangePassword({ newPassword: '', confirmPassword: '' }, email)),
    ).toEqual(['newPassword', 'confirmPassword'])
    expect(
      validateChangePassword({ ...good, confirmPassword: 'other' }, email).confirmPassword,
    ).toMatch(/do not match/)
    const sameAsId = { newPassword: 'E20230001', confirmPassword: 'E20230001' }
    expect(validateChangePassword(sameAsId, email).newPassword).toMatch(/student id/)
  })
})

describe('auth store changePassword', () => {
  it('keeps the token and unblocks the user', async () => {
    localStorage.clear()
    signedInAs(person('REQUESTER', { mustChangePassword: true }))
    setActivePinia(createPinia())
    const calls = fakeApi({ 'POST /auth/change-password': { body: person('REQUESTER') } })
    const auth = useAuthStore()
    await auth.changePassword(good)
    expect(calls[0]).toMatchObject({ token: 'token-1', body: good })
    expect(auth.currentUser?.mustChangePassword).toBe(false)
    expect(readSession()).toEqual({ token: 'token-1', user: person('REQUESTER') })
  })
})
