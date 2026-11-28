import type { Account } from '@/types/user'

// Seeded accounts (SPEC FR-25, FR-50): the email is <studentId>@gmail.com and the first password
// is that student id. mustChangePassword sends them to the change-password screen on first login.
// Replace these ids with the real ones and list them in the README.
export const users: Account[] = [
  {
    id: 1,
    name: 'Sun Sovann',
    email: 'e20230001@gmail.com',
    password: 'e20230001',
    role: 'REQUESTER',
    mustChangePassword: true,
  },
  {
    id: 2,
    name: 'Sun Sovisal',
    email: 'e20230105@gmail.com',
    password: 'e20230105',
    role: 'AGENT',
    mustChangePassword: true,
  },
  {
    id: 3,
    name: 'Admin',
    email: 'e20230002@gmail.com',
    password: 'e20230002',
    role: 'ADMIN',
    mustChangePassword: true,
  },
]
