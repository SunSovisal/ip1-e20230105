import { http } from '@/services/http'
import { saveSession } from '@/services/session'
import type { TicketDetail, TicketPage } from '@/types/ticket'
import type { Role, User } from '@/types/user'
import { AxiosError, type AxiosResponse } from 'axios'

export interface Call {
  route: string // "GET /tickets"
  query: string
  body: unknown
  token: string | null
}

export interface Answer {
  status?: number
  body?: unknown
}

type Handler = Answer | ((call: Call) => Answer | Promise<Answer>)

// answers instead of the network: the real axios client, its interceptors and query strings still run
export function fakeApi(routes: Record<string, Handler>): Call[] {
  const calls: Call[] = []
  http.defaults.adapter = async (config) => {
    const url = new URL(http.getUri(config))
    const header = config.headers.get('Authorization')
    const call: Call = {
      route: `${config.method?.toUpperCase()} ${url.pathname}`,
      query: decodeURIComponent(url.search.slice(1)),
      body: typeof config.data === 'string' ? JSON.parse(config.data) : undefined,
      token: typeof header === 'string' ? header.replace('Bearer ', '') : null,
    }
    calls.push(call)
    const handler = routes[call.route]
    if (!handler) throw new Error(`fakeApi has no route ${call.route}`)
    const { status = 200, body } = typeof handler === 'function' ? await handler(call) : handler
    const response = { status, data: body, statusText: '', headers: {}, config } as AxiosResponse
    if (status >= 400) throw new AxiosError('failed', undefined, config, undefined, response)
    return response
  }
  return calls
}

export function person(role: Role, patch: Partial<User> = {}): User {
  return {
    id: 1,
    name: 'Sun Sovann',
    email: 'e20230001@gmail.com',
    role,
    mustChangePassword: false,
    ...patch,
  }
}

export function signedInAs(user: User, token = 'token-1') {
  saveSession({ token, user })
}

export function ticket(patch: Partial<TicketDetail> = {}): TicketDetail {
  return {
    id: 1,
    title: 'Desktop will not boot',
    description: 'The desktop in the lab stays on a black screen.',
    status: 'OPEN',
    priority: 'HIGH',
    area: 'J609',
    category: { id: 2, name: 'Desktop', parentId: 1, active: true, path: 'Hardware / Desktop' },
    tags: [],
    requester: person('REQUESTER'),
    assignee: null,
    hasImage: false,
    image: null,
    comments: [],
    createdAt: '2026-10-28T01:50:00.000Z',
    updatedAt: '2026-10-28T01:50:00.000Z',
    ...patch,
  }
}

export function pageOf(tickets: TicketDetail[], total = tickets.length): TicketPage {
  return { data: tickets, meta: { page: 1, pageSize: 5, total, totalPages: Math.ceil(total / 5) } }
}
