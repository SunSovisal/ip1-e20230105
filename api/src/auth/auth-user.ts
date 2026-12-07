import type { Role } from '../data/rows.js';

// Who is calling. Set on the request by the guard, read with @CurrentUser().
export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export function isStaff(user: AuthUser): boolean {
  return user.role === 'AGENT' || user.role === 'ADMIN';
}
