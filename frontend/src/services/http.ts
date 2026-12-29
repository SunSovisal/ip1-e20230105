import axios from 'axios'
import { clearSession, readSession } from '@/services/session'

// status 0 = no answer from the server
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? 'http://localhost:3000',
  timeout: 10_000,
  // role=AGENT&role=ADMIN, not role[]=AGENT
  paramsSerializer: { indexes: null },
})

let onSessionEnd = () => {}

// App.vue sends the user to sign in from here
export function whenSessionEnds(handler: () => void) {
  onSessionEnd = handler
}

http.interceptors.request.use((config) => {
  const session = readSession()
  if (session) config.headers.set('Authorization', `Bearer ${session.token}`)
  return config
})

http.interceptors.response.use(undefined, (error: unknown) => {
  if (!axios.isAxiosError(error)) throw error
  const status = error.response?.status ?? 0

  // compare tokens, so a late 401 cannot end a newer session
  const sent = error.config?.headers.get('Authorization')
  const session = readSession()
  if (status === 401 && session && sent === `Bearer ${session.token}`) {
    clearSession()
    onSessionEnd()
  }

  throw new ApiError(status, messageFor(status, error.response?.data))
})

function messageFor(status: number, body: unknown): string {
  if (status === 0) return 'Could not reach the server. Try again.'
  if (status >= 500) return 'Something went wrong on the server. Try again.'
  // validation errors come as a list, everything else as one string
  const message = (body as { message?: string | string[] } | undefined)?.message
  return (Array.isArray(message) ? message[0] : message) ?? 'The request failed.'
}
