import {
  validateChangePassword,
  validateLogin,
  validateRegister,
  type ChangePasswordDraft,
} from '@/lib/authForm'
import { users as seedUsers } from '@/mock/users'
import { openAssignmentCount } from '@/services/ticket'
import type { Account, Role, User } from '@/types/user'

const USERS_KEY = 'helpdesk.users'
const SESSION_KEY = 'helpdesk.session'

export interface RegisterInput {
  name: string
  email: string
  password: string
}

export class AuthError extends Error {}

// what the API returns: never the password
function publicUser(account: Account): User {
  return {
    id: account.id,
    name: account.name,
    email: account.email,
    role: account.role,
    mustChangePassword: account.mustChangePassword ?? false,
  }
}

function copySeed(): Account[] {
  return seedUsers.map((account) => ({ ...account }))
}

function readUsers(): Account[] {
  const saved = localStorage.getItem(USERS_KEY)
  if (!saved) {
    const fresh = copySeed()
    localStorage.setItem(USERS_KEY, JSON.stringify(fresh))
    return fresh
  }
  return JSON.parse(saved) as Account[]
}

function saveUsers(accounts: Account[]) {
  localStorage.setItem(USERS_KEY, JSON.stringify(accounts))
}

function delay<T>(value: T, ms = 200): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms))
}

export function readSession(): User | null {
  const saved = localStorage.getItem(SESSION_KEY)
  if (!saved) return null
  const user = JSON.parse(saved) as Omit<User, 'mustChangePassword'> & Partial<User>
  // sessions saved before mustChangePassword existed read as false
  return { ...user, mustChangePassword: user.mustChangePassword ?? false }
}

export async function login(email: string, password: string): Promise<User> {
  // bad body = 400, check before looking up the account
  const problem = Object.values(validateLogin({ email, password }))[0]
  if (problem) throw new AuthError(problem)
  const account = readUsers().find(
    (item) => item.email === email.trim().toLowerCase() && item.password === password,
  )
  if (!account) throw new AuthError('Wrong email or password.')
  const user = publicUser(account)
  localStorage.setItem(SESSION_KEY, JSON.stringify(user))
  return delay(user)
}

export async function register(input: RegisterInput): Promise<User> {
  // bad body = 400, first field message is the error
  const problem = Object.values(validateRegister(input))[0]
  if (problem) throw new AuthError(problem)
  const accounts = readUsers()
  const email = input.email.trim().toLowerCase()
  if (accounts.some((item) => item.email === email)) {
    throw new AuthError('An account with this email already exists.')
  }
  const account: Account = {
    id: Math.max(...accounts.map((item) => item.id)) + 1,
    name: input.name.trim(),
    email,
    password: input.password,
    role: 'REQUESTER',
    mustChangePassword: false, // a visitor chose their own password
  }
  accounts.push(account)
  saveUsers(accounts)
  // 201 with the new user and no token: the visitor signs in next (decision 6)
  return delay(publicUser(account))
}

function saveSession(user: User) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(user))
}

// POST /auth/change-password: only while mustChangePassword is true (FR-50)
export async function changePassword(userId: number, draft: ChangePasswordDraft): Promise<User> {
  const accounts = readUsers()
  const account = accounts.find((item) => item.id === userId)
  if (!account) throw new AuthError('Sign in first.')
  if (!account.mustChangePassword) throw new AuthError('Password already changed.')
  const problem = Object.values(validateChangePassword(draft, account.email))[0]
  if (problem) throw new AuthError(problem)
  if (draft.newPassword === account.password) {
    throw new AuthError('Choose a password that is different from the temporary one.')
  }
  account.password = draft.newPassword
  account.mustChangePassword = false
  saveUsers(accounts)
  const user = publicUser(account)
  saveSession(user)
  return delay(user)
}

// No 0/O or 1/l/I, so the admin can read it out without mistakes
const TEMP_ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function temporaryPassword(length = 10): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length))
  return Array.from(bytes, (byte) => TEMP_ALPHABET[byte % TEMP_ALPHABET.length]).join('')
}

export interface PasswordReset {
  user: User
  temporaryPassword: string // shown to the admin once, never stored in plain text by the real API
}

// POST /users/:id/reset-password: admin only. The account gets a random temporary password and
// must choose a new one at the next sign in (the change-password screen, FR-50).
export async function resetPassword(actor: User, userId: number): Promise<PasswordReset> {
  if (actor.role !== 'ADMIN') throw new AuthError('Only an admin can reset a password.')
  if (actor.id === userId) throw new AuthError('You cannot reset your own password here.')
  const accounts = readUsers()
  const account = accounts.find((item) => item.id === userId)
  if (!account) throw new AuthError('Account not found.')
  const password = temporaryPassword()
  account.password = password
  account.mustChangePassword = true
  saveUsers(accounts)
  return delay({ user: publicUser(account), temporaryPassword: password })
}

export function logout() {
  localStorage.removeItem(SESSION_KEY)
}

export function listUsers(): User[] {
  return readUsers().map(publicUser)
}

// PATCH /users/:id/role (FR-52): admin only, between REQUESTER and AGENT. Admins come from the seed.
export async function changeRole(actor: User, userId: number, role: Role): Promise<User> {
  if (actor.role !== 'ADMIN') throw new AuthError('Only an admin can change a role.')
  if (actor.id === userId) throw new AuthError('You cannot change your own role.')
  if (role !== 'REQUESTER' && role !== 'AGENT') {
    throw new AuthError('A role can only be changed to requester or agent.')
  }
  const accounts = readUsers()
  const account = accounts.find((item) => item.id === userId)
  if (!account) throw new AuthError('Account not found.')
  if (account.role === 'ADMIN') throw new AuthError("An admin's role cannot be changed here.")
  const open = role === 'REQUESTER' ? openAssignmentCount(account.id) : 0
  if (open > 0) {
    throw new AuthError(`${account.name} still has ${open} assigned tickets that are not closed.`)
  }
  account.role = role
  saveUsers(accounts)
  return delay(publicUser(account))
}
