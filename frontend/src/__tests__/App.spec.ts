import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App.vue'
import router from '../router'
import { fakeApi, pageOf, person, signedInAs, ticket, type Answer } from './fakeApi'

let wrapper: VueWrapper | undefined

const lists = {
  'GET /categories': {
    body: [{ id: 2, name: 'Desktop', parentId: null, active: true }],
  },
  'GET /tags': { body: [] },
  'GET /tickets/mine': { body: pageOf([ticket()]) },
  'GET /tickets': { body: pageOf([ticket()]) },
}

async function open(path: string) {
  await router.push(path)
  wrapper = mount(App, { global: { plugins: [createPinia(), router] } })
  await flushPromises()
  return wrapper
}

async function submit(view: VueWrapper) {
  await view.find('form').trigger('submit')
  await flushPromises()
}

// views load lazily, so a first visit takes longer than flushPromises
async function arriveAt(path: string) {
  await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe(path))
  await flushPromises()
}

describe('App', () => {
  beforeEach(async () => {
    localStorage.clear()
    fakeApi(lists)
    await router.push('/login')
  })

  afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
  })

  it('sends a visitor to sign in, then to the page they asked for', async () => {
    const view = await open('/tickets/new')
    expect(router.currentRoute.value.name).toBe('login')

    fakeApi({
      ...lists,
      'POST /auth/login': { body: { accessToken: 'token-1', user: person('REQUESTER') } },
    })
    await view.find('#login-email').setValue('e20230001@gmail.com')
    await view.find('#login-password').setValue('my-own-pass')
    await submit(view)
    await arriveAt('/tickets/new')
  })

  it('opens the inbox when an agent signs in from the start page', async () => {
    const view = await open('/')
    expect(router.currentRoute.value.fullPath).toBe('/login')

    fakeApi({
      ...lists,
      'POST /auth/login': { body: { accessToken: 'token-1', user: person('AGENT') } },
    })
    await view.find('#login-email').setValue('e20230105@gmail.com')
    await view.find('#login-password').setValue('my-own-pass')
    await submit(view)
    await arriveAt('/inbox')
  })

  it('shows only the change-password screen until the preset password is replaced', async () => {
    signedInAs(person('REQUESTER', { mustChangePassword: true }))
    const view = await open('/tickets')
    expect(router.currentRoute.value.name).toBe('change-password')
    expect(view.text()).toContain('Choose a new password')
    expect(view.text()).not.toContain('My tickets')
  })

  it('shows the shell and the tickets of the API after sign in', async () => {
    signedInAs(person('REQUESTER'))
    const view = await open('/tickets')
    expect(view.text()).toContain('My tickets')
    expect(view.text()).toContain('Sun Sovann')
    expect(view.text()).toContain('Desktop will not boot')
    expect(view.text()).not.toContain('Users')
  })

  it('shows Users for an admin and returns to sign in on sign out', async () => {
    signedInAs(person('ADMIN'))
    const view = await open('/tickets')
    expect(view.text()).toContain('Users')

    const signOut = view.findAll('button').find((button) => button.text() === 'Sign out')
    await signOut?.trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/login')
    expect(localStorage.getItem('helpdesk.session')).toBeNull()
    expect(view.find('.topbar').exists()).toBe(false)
  })

  it('keeps the list tab current while a ticket is open', async () => {
    fakeApi({ ...lists, 'GET /tickets/1': { body: ticket() } })
    signedInAs(person('REQUESTER'))
    const view = await open('/tickets/1')
    expect(view.findAll('.tab.current').map((tab) => tab.text())).toEqual(['My tickets'])
  })

  it('shows the board again after opening a ticket from it', async () => {
    fakeApi({ ...lists, 'GET /tickets/1': { body: ticket() }, 'GET /users': { body: [] } })
    signedInAs(person('AGENT'))
    const view = await open('/inbox')
    expect(view.find('.column').exists()).toBe(false)

    await view.find('.switch button').trigger('click')
    await flushPromises()
    await view.find('.column button').trigger('click')
    await arriveAt('/tickets/1')
    await view.find('.back').trigger('click')
    await arriveAt('/inbox')
    expect(view.findAll('.column')).toHaveLength(4)
    expect(view.find('.column').text()).toContain('Desktop will not boot')
  })

  it('keeps filters and page after opening a ticket, and drops them on sign out', async () => {
    const calls = fakeApi({
      ...lists,
      'GET /tickets/mine': { body: pageOf([ticket()], 12) },
      'GET /tickets/1': { body: ticket() },
    })
    const lastQuery = () =>
      calls.filter((call) => call.route === 'GET /tickets/mine').slice(-1)[0]?.query
    signedInAs(person('REQUESTER'))
    const view = await open('/tickets')
    await view.find('#ticket-search').setValue('boot')
    await vi.waitFor(() => expect(lastQuery()).toBe('q=boot&page=1&pageSize=5'))
    await flushPromises()
    await view.findAll('.pager button')[1]?.trigger('click')
    await flushPromises()

    await view.find('.title-btn').trigger('click')
    await arriveAt('/tickets/1')
    await view.find('.back').trigger('click')
    await arriveAt('/tickets')
    expect(lastQuery()).toBe('q=boot&page=2&pageSize=5')
    expect((view.find('#ticket-search').element as HTMLInputElement).value).toBe('boot')
    expect(view.text()).toContain('Page 2 of 3')

    await view.find('.signout').trigger('click')
    await arriveAt('/login')
    signedInAs(person('REQUESTER', { id: 9 }))
    await router.push('/tickets')
    await flushPromises()
    expect(lastQuery()).toBe('page=1&pageSize=5')
  })

  it('keeps a written ticket when the token expires, and gives it back after sign in', async () => {
    signedInAs(person('REQUESTER'))
    let create: Answer = { status: 401, body: { message: 'Sign in first.' } }
    const routes = {
      ...lists,
      'POST /tickets': () => create,
      'POST /auth/login': { body: { accessToken: 'token-2', user: person('REQUESTER') } },
      'GET /tickets/7': { body: ticket({ id: 7 }) },
    }
    const calls = fakeApi(routes)
    const view = await open('/tickets/new')
    await view.find('#title').setValue('Printer jam')
    await view.find('#description').setValue('Paper stays inside after every page.')
    await view.find('#category').trigger('focus')
    await view.find('[role="option"]').trigger('click')
    await submit(view)

    expect(router.currentRoute.value.name).toBe('login')
    expect(view.text()).toContain('Your session ended.')

    await view.find('#login-email').setValue('e20230001@gmail.com')
    await view.find('#login-password').setValue('my-own-pass')
    await submit(view)
    await arriveAt('/tickets/new')
    expect((view.find('#title').element as HTMLInputElement).value).toBe('Printer jam')

    create = { status: 201, body: ticket({ id: 7 }) }
    await submit(view)
    await arriveAt('/tickets/7')
    expect(calls.filter((call) => call.route === 'POST /tickets')[1]).toMatchObject({
      token: 'token-2',
      body: { title: 'Printer jam', categoryId: 2 },
    })
  })
})
