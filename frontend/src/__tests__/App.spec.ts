import { login } from '@/services/auth'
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

  it('shows the shell after sign in', async () => {
    await login('requester@helpdesk.test', 'requester123')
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
    await login('admin@helpdesk.test', 'admin123')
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
