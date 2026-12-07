import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthUser } from './auth-user.js';

// TEMPORARY until login exists (M3, week 8). The caller says who they are with an
// `X-User-Id: 1` header, so the role and ownership rules can be built and tested now.
// M3 replaces this guard with a JWT guard that reads `Authorization: Bearer <token>`;
// controllers and services keep using @CurrentUser() unchanged.
@Injectable()
export class DevUserGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthUser }>();
    const id = Number(request.header('x-user-id'));
    const user = Number.isInteger(id)
      ? await this.prisma.user.findUnique({
          where: { id },
          select: { id: true, name: true, email: true, role: true },
        })
      : null;
    if (!user) throw new UnauthorizedException('Sign in first.');
    request.user = user;
    return true;
  }
}
