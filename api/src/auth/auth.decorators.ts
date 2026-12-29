import { SetMetadata } from '@nestjs/common';
import type { Role } from '../common/enums.js';

// Metadata the two global guards read. Every route needs a token unless it says otherwise.

export const IS_PUBLIC = 'isPublic';
// `@Public()`: no token needed (register and login)
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const ALLOW_PRESET_PASSWORD = 'allowPresetPassword';
// `@AllowPresetPassword()`: still reachable while mustChangePassword is true
// (GET /auth/me and POST /auth/change-password)
export const AllowPresetPassword = () =>
  SetMetadata(ALLOW_PRESET_PASSWORD, true);

export const ROLES_KEY = 'roles';
// `@Roles('AGENT', 'ADMIN')`: only these roles may call the route, checked before
// the body is validated or anything is looked up (403 even for an unknown id)
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
