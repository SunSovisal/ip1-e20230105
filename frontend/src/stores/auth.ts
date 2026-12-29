import type { ChangePasswordDraft } from '@/lib/authForm'
import {
  changePassword as changePasswordRequest,
  fetchMe,
  login as loginRequest,
  register as registerRequest,
  type RegisterInput,
} from '@/services/auth'
import { ApiError } from '@/services/http'
import { readSession, saveSession } from '@/services/session'
import type { User } from '@/types/user'
import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useAuthStore = defineStore('auth', () => {
  const currentUser = ref<User | null>(readSession()?.user ?? null)
  const error = ref('')

  // same token, newer user
  function remember(user: User) {
    const session = readSession()
    if (session) saveSession({ ...session, user })
    currentUser.value = user
  }

  // once at app start: the role or password may have changed since the last visit
  async function refresh() {
    if (!readSession()) return
    try {
      remember(await fetchMe())
    } catch {
      // a 401 already cleared the session, with the server down the saved user stays
      currentUser.value = readSession()?.user ?? null
    }
  }

  async function login(email: string, password: string) {
    error.value = ''
    try {
      const session = await loginRequest(email.trim(), password)
      saveSession(session)
      currentUser.value = session.user
    } catch (err) {
      error.value = err instanceof ApiError ? err.message : 'Could not sign in.'
      throw err
    }
  }

  async function register(input: RegisterInput) {
    error.value = ''
    try {
      // the new account is not signed in: the view sends the visitor to sign in
      return await registerRequest(input)
    } catch (err) {
      error.value = err instanceof ApiError ? err.message : 'Could not register.'
      throw err
    }
  }

  async function changePassword(draft: ChangePasswordDraft) {
    remember(await changePasswordRequest(draft))
  }

  return { currentUser, error, refresh, login, register, changePassword }
})
