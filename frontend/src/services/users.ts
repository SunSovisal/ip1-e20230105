import { http } from '@/services/http'
import type { Role, User } from '@/types/user'

export interface PasswordReset {
  user: User
  temporaryPassword: string // the API sends it only once
}

export async function fetchUsers(roles: Role[] = []): Promise<User[]> {
  return (await http.get<User[]>('/users', { params: { role: roles } })).data
}

export async function changeRole(id: number, role: Role): Promise<User> {
  return (await http.patch<User>(`/users/${id}/role`, { role })).data
}

export async function resetPassword(id: number): Promise<PasswordReset> {
  return (await http.post<PasswordReset>(`/users/${id}/reset-password`)).data
}
