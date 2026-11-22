export interface RegisterDraft {
  name: string
  email: string
  password: string
}

export type RegisterField = keyof RegisterDraft

export type RegisterErrors = Partial<Record<RegisterField, string>>

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const NAME_MIN = 2
export const NAME_MAX = 60
export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 72

export function isEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim())
}

export function validateRegister(draft: RegisterDraft): RegisterErrors {
  const errors: RegisterErrors = {}
  const name = draft.name.trim()
  const email = draft.email.trim()

  if (!name) errors.name = 'Enter your name.'
  else if (name.length < NAME_MIN || name.length > NAME_MAX) {
    errors.name = `Name must be ${NAME_MIN} to ${NAME_MAX} characters.`
  }

  if (!email) errors.email = 'Enter your email.'
  else if (!isEmail(email)) errors.email = 'Enter a valid email, for example name@gmail.com.'

  if (!draft.password) errors.password = 'Choose a password.'
  else if (draft.password.length < PASSWORD_MIN) {
    errors.password = `Password must be at least ${PASSWORD_MIN} characters.`
  } else if (draft.password.length > PASSWORD_MAX) {
    errors.password = `Password must be at most ${PASSWORD_MAX} characters.`
  } else if (draft.password.trim() !== draft.password) {
    errors.password = 'Password cannot start or end with a space.'
  }

  return errors
}

export interface LoginDraft {
  email: string
  password: string
}

export type LoginErrors = Partial<Record<keyof LoginDraft, string>>

export function validateLogin(draft: LoginDraft): LoginErrors {
  const errors: LoginErrors = {}
  const email = draft.email.trim()
  if (!email) errors.email = 'Enter your email.'
  else if (!isEmail(email)) errors.email = 'Enter a valid email, for example name@gmail.com.'
  if (!draft.password) errors.password = 'Enter your password.'
  return errors
}
