import { validateRegister } from '@/lib/authForm'
import { readSession } from '@/services/session'
import { useAuthStore } from '@/stores/auth'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { fakeApi, person } from './fakeApi'

const good = { name: 'Dara Chan', email: 'dara@gmail.com', password: 'longenough' }

describe('validateRegister', () => {
  it('accepts a good draft', () => {
    expect(validateRegister(good)).toEqual({})
  })

  it('reports every empty field', () => {
    const errors = validateRegister({ name: '  ', email: '', password: '' })
    expect(Object.keys(errors).sort()).toEqual(['email', 'name', 'password'])
  })

  it('checks name length after trimming', () => {
    expect(validateRegister({ ...good, name: ' D ' }).name).toMatch(/2 to 60/)
    expect(validateRegister({ ...good, name: 'x'.repeat(61) }).name).toMatch(/2 to 60/)
  })

  it.each(['dara', 'dara@', 'dara@gmail', 'da ra@gmail.com', '@gmail.com'])(
    'rejects the email %s',
    (email) => {
      expect(validateRegister({ ...good, email }).email).toBeTruthy()
    },
  )

  it('checks password length and edge spaces', () => {
    expect(validateRegister({ ...good, password: 'short' }).password).toMatch(/at least 8/)
    expect(validateRegister({ ...good, password: 'x'.repeat(73) }).password).toMatch(/at most 72/)
    expect(validateRegister({ ...good, password: ' padded pass' }).password).toMatch(/space/)
  })
})

describe('auth store register', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('returns the new account without signing in', async () => {
    const calls = fakeApi({ 'POST /auth/register': { status: 201, body: person('REQUESTER') } })
    const auth = useAuthStore()
    expect((await auth.register(good)).role).toBe('REQUESTER')
    expect(calls[0]?.body).toEqual(good)
    expect(auth.currentUser).toBeNull()
    expect(readSession()).toBeNull()
  })

  it('shows the message of the API for a taken email', async () => {
    const message = 'Email already registered.'
    fakeApi({ 'POST /auth/register': { status: 409, body: { message } } })
    const auth = useAuthStore()
    await expect(auth.register(good)).rejects.toThrow(message)
    expect(auth.error).toBe(message)
  })
})
