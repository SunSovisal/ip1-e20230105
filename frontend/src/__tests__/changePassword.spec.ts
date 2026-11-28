import { presetPasswordFor, validateChangePassword } from '@/lib/authForm'
import { changePassword, listUsers, login, resetPassword } from '@/services/auth'
import { beforeEach, describe, expect, it } from 'vitest'

const email = 'e20230001@gmail.com'
const good = { newPassword: 'my-own-pass', confirmPassword: 'my-own-pass' }

describe('validateChangePassword', () => {
  it('takes the preset from the email', () => {
    expect(presetPasswordFor(' E20230001@Gmail.com ')).toBe('e20230001')
  })

  it('accepts a new matching password', () => {
    expect(validateChangePassword(good, email)).toEqual({})
  })

  it('refuses a missing field, a mismatch and the student id', () => {
    expect(
      Object.keys(validateChangePassword({ newPassword: '', confirmPassword: '' }, email)),
    ).toEqual(['newPassword', 'confirmPassword'])
    expect(
      validateChangePassword({ ...good, confirmPassword: 'other' }, email).confirmPassword,
    ).toMatch(/do not match/)
    const sameAsId = { newPassword: 'E20230001', confirmPassword: 'E20230001' }
    expect(validateChangePassword(sameAsId, email).newPassword).toMatch(/student id/)
  })
})

describe('first sign in and admin reset', () => {
  beforeEach(() => localStorage.clear())

  it('changes the preset password once, then refuses a second change', async () => {
    const user = await login(email, 'e20230001')
    expect(user.mustChangePassword).toBe(true)
    const changed = await changePassword(user.id, good)
    expect(changed.mustChangePassword).toBe(false)
    await expect(changePassword(user.id, good)).rejects.toThrow('Password already changed.')
    await expect(login(email, 'e20230001')).rejects.toThrow('Wrong email or password.')
    expect((await login(email, 'my-own-pass')).mustChangePassword).toBe(false)
  })

  it('gives an admin a one-time temporary password for a forgotten one', async () => {
    const requester = await login(email, 'e20230001')
    await changePassword(requester.id, good)
    const admin = await login('e20230002@gmail.com', 'e20230002')
    const agent = await login('e20230105@gmail.com', 'e20230105')

    await expect(resetPassword(agent, requester.id)).rejects.toThrow('Only an admin')
    await expect(resetPassword(admin, admin.id)).rejects.toThrow('your own password')

    const reset = await resetPassword(admin, requester.id)
    expect(reset.user.mustChangePassword).toBe(true)
    expect(reset.temporaryPassword).toMatch(/^[a-zA-Z2-9]{10}$/)
    expect(reset.temporaryPassword).not.toBe(
      (await resetPassword(admin, requester.id)).temporaryPassword,
    )
    expect(listUsers().some((user) => 'password' in user)).toBe(false)
  })

  it('signs in with the temporary password once, then needs a different new one', async () => {
    const admin = await login('e20230002@gmail.com', 'e20230002')
    const { temporaryPassword } = await resetPassword(admin, 1)
    await expect(login(email, 'my-own-pass')).rejects.toThrow('Wrong email or password.')

    const user = await login(email, temporaryPassword)
    expect(user.mustChangePassword).toBe(true)
    const same = { newPassword: temporaryPassword, confirmPassword: temporaryPassword }
    await expect(changePassword(user.id, same)).rejects.toThrow('different from the temporary')
    expect((await changePassword(user.id, good)).mustChangePassword).toBe(false)
  })
})
