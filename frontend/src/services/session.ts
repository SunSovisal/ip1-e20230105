import type { User } from '@/types/user'

// the only place that touches the token
const SESSION_KEY = 'helpdesk.session'

export interface Session {
  token: string
  user: User
}

export function readSession(): Session | null {
  const saved = localStorage.getItem(SESSION_KEY)
  if (!saved) return null
  try {
    const session = JSON.parse(saved) as Partial<Session> | null
    // sessions from the mock version have no token
    return session?.token && session.user ? { token: session.token, user: session.user } : null
  } catch {
    return null
  }
}

export function saveSession(session: Session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session))
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY)
}
