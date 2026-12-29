import type { ChangePasswordDraft } from '@/lib/authForm'
import { http } from '@/services/http'
import type { Session } from '@/services/session'
import type { User } from '@/types/user'

export interface RegisterInput {
  name: string
  email: string
  password: string
}

export async function login(email: string, password: string): Promise<Session> {
  const { data } = await http.post<{ accessToken: string; user: User }>('/auth/login', {
    email,
    password,
  })
  return { token: data.accessToken, user: data.user }
}

// no token in the answer: the visitor signs in next
export async function register(input: RegisterInput): Promise<User> {
  return (await http.post<User>('/auth/register', input)).data
}

export async function fetchMe(): Promise<User> {
  return (await http.get<User>('/auth/me')).data
}

export async function changePassword(draft: ChangePasswordDraft): Promise<User> {
  return (await http.post<User>('/auth/change-password', draft)).data
}
