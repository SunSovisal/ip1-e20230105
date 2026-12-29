import { validateLogin } from '@/lib/authForm'
import { ApiError } from '@/services/http'
import { readSession } from '@/services/session'
import { useAuthStore } from '@/stores/auth'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { fakeApi, person, signedInAs } from './fakeApi'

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

describe('auth store login', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('shows the message of the API and saves nothing on a wrong password', async () => {
    fakeApi({ 'POST /auth/login': { status: 401, body: { message: 'Wrong email or password.' } } })
    const auth = useAuthStore()
    await expect(auth.login('e20230105@gmail.com', 'nope')).rejects.toThrow(ApiError)
    expect(auth.error).toBe('Wrong email or password.')
    expect(readSession()).toBeNull()
  })

  it('saves the token and the user, never the password', async () => {
    const user = person('AGENT')
    const calls = fakeApi({ 'POST /auth/login': { body: { accessToken: 'abc', user } } })
    const auth = useAuthStore()
    await auth.login(' e20230105@gmail.com ', 'my-own-pass')
    expect(calls[0]?.body).toEqual({ email: 'e20230105@gmail.com', password: 'my-own-pass' })
    expect(auth.currentUser).toEqual(user)
    expect(readSession()).toEqual({ token: 'abc', user })
    expect(JSON.stringify({ ...localStorage })).not.toContain('my-own-pass')
  })
})

describe('auth store refresh', () => {
  beforeEach(() => {
    localStorage.clear()
    signedInAs(person('REQUESTER'))
    setActivePinia(createPinia())
  })

  it('takes a role changed since the last visit', async () => {
    fakeApi({ 'GET /auth/me': { body: person('AGENT') } })
    const auth = useAuthStore()
    await auth.refresh()
    expect(auth.currentUser?.role).toBe('AGENT')
    expect(readSession()).toEqual({ token: 'token-1', user: person('AGENT') })
  })

  it('signs out on an expired token, but not when the server is down', async () => {
    const auth = useAuthStore()
    fakeApi({ 'GET /auth/me': { status: 500 } })
    await auth.refresh()
    expect(auth.currentUser?.id).toBe(1)
    fakeApi({ 'GET /auth/me': { status: 401 } })
    await auth.refresh()
    expect(auth.currentUser).toBeNull()
    expect(readSession()).toBeNull()
  })
})
