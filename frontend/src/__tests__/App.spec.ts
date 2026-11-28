import { changePassword, login } from '@/services/auth'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../App.vue'
import router from '../router'

let wrapper: VueWrapper | undefined

function mountApp() {
  wrapper = mount(App, {
    global: { plugins: [createPinia(), router] },
  })
  return wrapper
}

describe('App', () => {
  beforeEach(async () => {
    localStorage.clear()
    await router.push('/login')
    await router.isReady()
  })

  afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
  })

  it('sends a visitor to sign in', async () => {
    await router.push('/tickets')
    await router.isReady()
    const view = mountApp()
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('login')
    expect(view.text()).toContain('Sign in')
  })

  // seeded accounts start with their preset password, so they change it first
  async function signInAs(email: string) {
    const user = await login(email, email.split('@')[0] ?? '')
    await changePassword(user.id, {
      newPassword: 'new-password-1',
      confirmPassword: 'new-password-1',
    })
  }

  it('shows only the change-password screen until the preset password is replaced', async () => {
    await login('e20230001@gmail.com', 'e20230001')
    await router.push('/tickets')
    await router.isReady()
    const view = mountApp()
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('change-password')
    expect(view.text()).toContain('Choose a new password')
    expect(view.text()).not.toContain('My tickets')
  })

  it('shows the shell after sign in', async () => {
    await signInAs('e20230001@gmail.com')
    await router.push('/tickets')
    await router.isReady()
    const view = mountApp()
    await flushPromises()

    expect(view.text()).toContain('My tickets')
    expect(view.text()).toContain('Sun Sovann')
    expect(view.text()).toContain('Requester')
    expect(view.text()).not.toContain('Staff')
  })

  it('shows Staff for an admin and returns to sign in on sign out', async () => {
    await signInAs('e20230002@gmail.com')
    await router.push('/tickets')
    await router.isReady()
    const view = mountApp()
    await flushPromises()

    expect(view.text()).toContain('Staff')

    const signOut = view.findAll('button').find((button) => button.text() === 'Sign out')
    expect(signOut).toBeTruthy()
    await signOut?.trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('login')
    expect(view.text()).toContain('Sign in')
  })
})
