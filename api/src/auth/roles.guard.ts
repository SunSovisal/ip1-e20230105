import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '../common/enums.js';
import { ROLES_KEY } from './auth.decorators.js';
import type { AuthUser } from './auth-user.js';

// Global guard, runs after JwtAuthGuard. A route with @Roles(...) answers 403 to any
// other role. Guards run before pipes, so this 403 comes before a 400 for the body
// and before any lookup (an unknown id still gets 403).
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!roles) return true;

    const { user } = context.switchToHttp().getRequest<{ user?: AuthUser }>();
    if (user && roles.includes(user.role)) return true;

    throw new ForbiddenException(
      roles.length === 1 && roles[0] === 'ADMIN'
        ? 'Only an admin can do this.'
        : 'Only agents and admins can do this.',
    );
  }
}
