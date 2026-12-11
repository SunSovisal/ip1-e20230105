import { changeRole, login, register } from '@/services/auth'
import { beforeEach, describe, expect, it } from 'vitest'

describe('admin role change (FR-52)', () => {
  beforeEach(() => localStorage.clear())

  it('turns a requester into an agent and back', async () => {
    const admin = await login('e20230002@gmail.com', 'e20230002')
    const dara = await register({
      name: 'Dara Chan',
      email: 'dara@gmail.com',
      password: 'longenough',
    })
    expect((await changeRole(admin, dara.id, 'AGENT')).role).toBe('AGENT')
    expect((await changeRole(admin, dara.id, 'REQUESTER')).role).toBe('REQUESTER')
  })

  it('refuses non-admins, your own role, admin targets and the ADMIN role', async () => {
    const admin = await login('e20230002@gmail.com', 'e20230002')
    const agent = await login('e20230105@gmail.com', 'e20230105')
    await expect(changeRole(agent, 1, 'AGENT')).rejects.toThrow('Only an admin')
    await expect(changeRole(admin, admin.id, 'AGENT')).rejects.toThrow('your own role')
    await expect(changeRole(admin, 1, 'ADMIN')).rejects.toThrow('requester or agent')
    await expect(changeRole({ ...admin, id: 99 }, admin.id, 'AGENT')).rejects.toThrow(
      "admin's role",
    )
  })

  it('keeps an agent who still has open tickets assigned', async () => {
    const admin = await login('e20230002@gmail.com', 'e20230002')
    // the seeded agent (id 2) is assigned tickets 2, 3 and 6, none of them closed
    await expect(changeRole(admin, 2, 'REQUESTER')).rejects.toThrow('still has 3 assigned tickets')
  })
})
