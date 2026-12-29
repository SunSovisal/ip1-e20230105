export type Role = 'REQUESTER' | 'AGENT' | 'ADMIN'

// A person shown inside another object (ticket requester, assignee, comment author)
export interface UserRef {
  id: number
  name: string
  email: string
  role: Role
}

// The signed-in user, as login, register and GET /auth/me return it
export interface User extends UserRef {
  mustChangePassword: boolean
}
