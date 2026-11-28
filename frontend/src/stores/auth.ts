import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  AuthError,
  changeRole as changeRoleRequest,
  changePassword as changePasswordRequest,
  listUsers,
  login as loginRequest,
  logout as logoutRequest,
  readSession,
  register as registerRequest,
  resetPassword as resetPasswordRequest,
  type RegisterInput,
} from '@/services/auth'
import type { ChangePasswordDraft } from '@/lib/authForm'
import type { Role, User } from '@/types/user'

export const useAuthStore = defineStore('auth', () => {
  const currentUser = ref<User | null>(readSession())
  const error = ref('')

  async function login(email: string, password: string) {
    error.value = ''
    try {
      currentUser.value = await loginRequest(email, password)
    } catch (err) {
      error.value = err instanceof AuthError ? err.message : 'Could not sign in.'
      throw err
    }
  }

  async function register(input: RegisterInput) {
    error.value = ''
    try {
      // the new account is not signed in: the view sends the visitor to sign in
      return await registerRequest(input)
    } catch (err) {
      error.value = err instanceof AuthError ? err.message : 'Could not register'
      throw err
    }
  }

  function logout() {
    logoutRequest()
    currentUser.value = null
  }

  function staff() {
    return listUsers()
  }

  async function changeRole(userId: number, role: Role) {
    if (!currentUser.value) throw new AuthError('Sign in first.')
    return changeRoleRequest(currentUser.value, userId, role)
  }

  async function changePassword(draft: ChangePasswordDraft) {
    if (!currentUser.value) throw new AuthError('Sign in first.')
    currentUser.value = await changePasswordRequest(currentUser.value.id, draft)
  }

  async function resetPassword(userId: number) {
    if (!currentUser.value) throw new AuthError('Sign in first.')
    return resetPasswordRequest(currentUser.value, userId)
  }

  return {
    currentUser,
    error,
    login,
    register,
    logout,
    staff,
    changeRole,
    changePassword,
    resetPassword,
  }
})
