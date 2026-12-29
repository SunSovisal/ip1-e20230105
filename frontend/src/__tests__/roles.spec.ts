import UsersView from '@/views/UsersView.vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { fakeApi, person, signedInAs, type Answer } from './fakeApi'

const admin = person('ADMIN', { id: 3, name: 'Admin' })
const agent = person('AGENT', { id: 2, name: 'Sun Sovisal' })
const requester = person('REQUESTER')

async function openUsers(routes: Record<string, Answer>) {
  signedInAs(admin)
  const calls = fakeApi({ 'GET /users': { body: [admin, agent, requester] }, ...routes })
  const view = mount(UsersView, { global: { plugins: [createPinia()] } })
  await flushPromises()
  const click = async (name: string, label: string) => {
    const row = view.findAll('tbody tr').find((item) => item.text().includes(name))
    await row
      ?.findAll('button')
      .find((button) => button.text() === label)
      ?.trigger('click')
    await flushPromises()
  }
  return { view, calls, click }
}

describe('Users screen', () => {
  beforeEach(() => localStorage.clear())

  it('makes a requester an agent', async () => {
    const { view, calls, click } = await openUsers({
      'PATCH /users/1/role': { body: { ...requester, role: 'AGENT' } },
    })
    await click('Sun Sovann', 'Make agent')
    expect(calls.find((call) => call.route === 'PATCH /users/1/role')?.body).toEqual({
      role: 'AGENT',
    })
    expect(view.text()).toContain('Sun Sovann is now an agent.')
  })

  it('shows why the API refused a role change', async () => {
    const message = 'Sun Sovisal still has 3 assigned tickets that are not closed.'
    const { view, click } = await openUsers({
      'PATCH /users/2/role': { status: 400, body: { message } },
    })
    await click('Sun Sovisal', 'Make requester')
    expect(view.find('.banner-error').text()).toBe(message)
  })

  it('shows a temporary password after a reset', async () => {
    const { view, click } = await openUsers({
      'POST /users/1/reset-password': {
        body: { user: requester, temporaryPassword: 'abcdeFGH23' },
      },
    })
    await click('Sun Sovann', 'Reset password')
    expect(view.text()).toContain('abcdeFGH23')
  })

  it('can reset again while the last temporary password is unused', async () => {
    const waiting = { ...requester, mustChangePassword: true }
    const { view, click } = await openUsers({
      'GET /users': { body: [waiting, admin] },
      'POST /users/1/reset-password': { body: { user: waiting, temporaryPassword: 'secondTry2' } },
    })
    await click('Sun Sovann', 'Reset password')
    expect(view.text()).toContain('secondTry2')
  })

  it('lists admins first, then agents, then requesters', async () => {
    const { view } = await openUsers({ 'GET /users': { body: [requester, agent, admin] } })
    expect(view.findAll('.name').map((name) => name.text())).toEqual([
      'Admin (you)',
      'Sun Sovisal',
      'Sun Sovann',
    ])
  })

  it('offers no action on your own account', async () => {
    const { view } = await openUsers({})
    expect(view.findAll('tbody tr')[0]?.findAll('button')).toHaveLength(0)
  })
})
