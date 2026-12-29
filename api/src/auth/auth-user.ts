import type { Role } from '../common/enums.js';

// Who is calling. Set on the request by JwtAuthGuard, read with @CurrentUser().
export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
}

// What the signed token carries: only the user id. Role and name are read from the
// database on every request, so they are never out of date.
export interface TokenPayload {
  sub: number;
}

export function isStaff(user: { role: Role }): boolean {
  return user.role === 'AGENT' || user.role === 'ADMIN';
}
