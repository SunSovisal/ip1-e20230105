import { ApiError, http, whenSessionEnds } from '@/services/http'
import { readSession } from '@/services/session'
import { fetchUsers } from '@/services/users'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeApi, person, signedInAs } from './fakeApi'

const ended = vi.fn<() => void>()

beforeEach(() => {
  localStorage.clear()
  ended.mockClear()
  whenSessionEnds(ended)
})

describe('http client', () => {
  it('sends the token only when there is a session', async () => {
    const calls = fakeApi({ 'GET /auth/me': {} })
    await http.get('/auth/me')
    signedInAs(person('REQUESTER'))
    await http.get('/auth/me')
    expect(calls.map((call) => call.token)).toEqual([null, 'token-1'])
  })

  it('repeats a list parameter the way the API reads it', async () => {
    const calls = fakeApi({ 'GET /users': { body: [] } })
    await fetchUsers(['AGENT', 'ADMIN'])
    expect(calls[0]?.query).toBe('role=AGENT&role=ADMIN')
  })

  it('ends the session once when several requests get 401', async () => {
    signedInAs(person('REQUESTER'))
    fakeApi({ 'GET /tags': { status: 401 }, 'GET /categories': { status: 401 } })
    await Promise.allSettled([http.get('/tags'), http.get('/categories')])
    expect(readSession()).toBeNull()
    expect(ended).toHaveBeenCalledTimes(1)
  })

  it('keeps a newer session when an old request answers 401 late', async () => {
    signedInAs(person('REQUESTER'), 'old')
    fakeApi({
      'GET /tags': () => {
        signedInAs(person('REQUESTER'), 'new')
        return { status: 401 }
      },
    })
    await expect(http.get('/tags')).rejects.toThrow(ApiError)
    expect(readSession()?.token).toBe('new')
    expect(ended).not.toHaveBeenCalled()
  })

  it('turns every failure into one message', async () => {
    fakeApi({
      'GET /list': { status: 400, body: { message: ['first problem', 'second problem'] } },
      'GET /text': { status: 400, body: { message: 'This ticket is closed.' } },
      'GET /crash': { status: 500, body: { message: 'Internal server error' } },
    })
    await expect(http.get('/list')).rejects.toThrow('first problem')
    await expect(http.get('/text')).rejects.toThrow('This ticket is closed.')
    await expect(http.get('/crash')).rejects.toThrow('Something went wrong on the server')
  })

  it('ignores a session saved by the mock version', () => {
    localStorage.setItem('helpdesk.session', JSON.stringify(person('ADMIN')))
    expect(readSession()).toBeNull()
  })
})
