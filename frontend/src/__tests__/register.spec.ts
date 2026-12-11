import { validateRegister } from '@/lib/authForm'
import { register } from '@/services/auth'
import { beforeEach, describe, expect, it } from 'vitest'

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

describe('register service', () => {
  beforeEach(() => localStorage.clear())

  it('refuses a bad body even if the form is skipped', async () => {
    await expect(register({ ...good, email: 'not-an-email' })).rejects.toThrow(/valid email/)
    await expect(register({ ...good, password: '123' })).rejects.toThrow(/at least 8/)
  })

  it('creates a requester, and refuses the same email twice', async () => {
    const user = await register({ ...good, email: ' Dara@Gmail.com ' })
    expect(user.role).toBe('REQUESTER')
    expect(user.email).toBe('dara@gmail.com')
    expect(user).not.toHaveProperty('password')
    // register does not sign in: no session until POST /auth/login
    expect(localStorage.getItem('helpdesk.session')).toBeNull()
    await expect(register(good)).rejects.toThrow(/already exists/)
  })
})
