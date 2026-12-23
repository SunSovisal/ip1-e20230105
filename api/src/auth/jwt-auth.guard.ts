import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service.js';
import { ALLOW_PRESET_PASSWORD, IS_PUBLIC } from './auth.decorators.js';
import type { AuthUser, TokenPayload } from './auth-user.js';

// Global guard (registered in AuthModule): runs before every route.
// 1. @Public() routes pass.
// 2. 401 without a valid `Authorization: Bearer <token>`, or when its user no longer exists.
// 3. 403 while the user still has a preset password, except on @AllowPresetPassword() routes.
// The user is read from the database on every request, so a role change or a password
// reset counts at once, not only when the token expires.
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthUser }>();
    const id = await this.userIdFromToken(request);
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        mustChangePassword: true,
      },
    });
    if (!user) throw new UnauthorizedException('Sign in first.');

    if (
      user.mustChangePassword &&
      !this.reflector.getAllAndOverride<boolean>(ALLOW_PRESET_PASSWORD, targets)
    ) {
      throw new ForbiddenException('Change your password first.');
    }

    request.user = user;
    return true;
  }

  // missing, malformed, badly signed or expired token: all the same 401
  private async userIdFromToken(request: Request): Promise<number> {
    const [type, token] = request.header('authorization')?.split(' ') ?? [];
    if (type !== 'Bearer' || !token) {
      throw new UnauthorizedException('Sign in first.');
    }
    try {
      const payload = await this.jwt.verifyAsync<TokenPayload>(token);
      return payload.sub;
    } catch {
      throw new UnauthorizedException('Sign in first.');
    }
  }
}
