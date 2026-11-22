import { validateLogin } from '@/lib/authForm'
import { login } from '@/services/auth'
import { beforeEach, describe, expect, it } from 'vitest'

describe('validateLogin', () => {
  it('accepts any non-empty password with a valid email', () => {
    expect(validateLogin({ email: 'a@b.co', password: 'x' })).toEqual({})
  })

  it('reports empty fields and a malformed email', () => {
    expect(validateLogin({ email: '', password: '' })).toEqual({
      email: 'Enter your email.',
      password: 'Enter your password.',
    })
    expect(validateLogin({ email: 'agent', password: 'x' }).email).toMatch(/valid email/)
  })
})

describe('login service', () => {
  beforeEach(() => localStorage.clear())

  it('refuses a bad body before looking up the account', async () => {
    await expect(login('agent', 'agent123')).rejects.toThrow(/valid email/)
    await expect(login('agent@helpdesk.test', '')).rejects.toThrow('Enter your password.')
  })

  it('gives one message for a wrong password or an unknown email', async () => {
    await expect(login('agent@helpdesk.test', 'nope')).rejects.toThrow('Wrong email or password.')
    await expect(login('nobody@helpdesk.test', 'agent123')).rejects.toThrow(
      'Wrong email or password.',
    )
  })

  it('signs in with trimmed, any-case email and saves no password', async () => {
    const user = await login(' Agent@Helpdesk.test ', 'agent123')
    expect(user.role).toBe('AGENT')
    expect(localStorage.getItem('helpdesk.session')).not.toContain('agent123')
  })
})
