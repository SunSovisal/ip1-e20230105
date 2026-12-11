import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { randomInt } from 'node:crypto';
import { type AuthUser, isStaff } from '../auth/auth-user.js';
import type { Role } from '../common/enums.js';
import { plural } from '../common/tree.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ChangeRoleDto, ListUsersQuery } from './dto/users.dto.js';

// What the API returns for a user. Never passwordHash.
export const userSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  mustChangePassword: true,
} as const;

export interface UserView {
  id: number;
  name: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
}

// no 0/O or 1/l/I, so an admin can read the password out without mistakes
const TEMP_ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  // GET /users: the Staff page and the assignee picker
  findAll(query: ListUsersQuery, user: AuthUser): Promise<UserView[]> {
    if (!isStaff(user)) {
      throw new ForbiddenException('Only agents and admins can list users.');
    }
    return this.prisma.user.findMany({
      where: query.role ? { role: { in: query.role } } : undefined,
      select: userSelect,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
  }

  // PATCH /users/:id/role: requester <-> agent, admin only
  async changeRole(
    id: number,
    dto: ChangeRoleDto,
    user: AuthUser,
  ): Promise<UserView> {
    const target = await this.adminActsOnSomeoneElse(
      id,
      user,
      'change your own role',
    );
    if (target.role === 'ADMIN') {
      throw new BadRequestException("An admin's role cannot be changed.");
    }
    // tickets assigned to an agent must stay with an agent or admin
    if (dto.role === 'REQUESTER') {
      const open = await this.prisma.ticket.count({
        where: { assigneeId: id, status: { not: 'CLOSED' } },
      });
      if (open > 0) {
        throw new BadRequestException(
          `${target.name} still has ${plural(open, 'assigned ticket', 'assigned tickets')} that ${open === 1 ? 'is' : 'are'} not closed.`,
        );
      }
    }
    return this.prisma.user.update({
      where: { id },
      data: { role: dto.role },
      select: userSelect,
    });
  }

  // POST /users/:id/reset-password: a random temporary password, shown once, stored as a hash.
  // mustChangePassword sends the user to the change-password screen at the next sign in.
  async resetPassword(
    id: number,
    user: AuthUser,
  ): Promise<{ user: UserView; temporaryPassword: string }> {
    await this.adminActsOnSomeoneElse(id, user, 'reset your own password here');
    const temporaryPassword = Array.from(
      { length: 10 },
      () => TEMP_ALPHABET[randomInt(TEMP_ALPHABET.length)],
    ).join('');
    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        passwordHash: await bcrypt.hash(temporaryPassword, 10),
        mustChangePassword: true,
      },
      select: userSelect,
    });
    return { user: updated, temporaryPassword };
  }

  // 403 for a non-admin, 404 for an unknown id, 400 for your own account
  private async adminActsOnSomeoneElse(
    id: number,
    user: AuthUser,
    what: string,
  ) {
    if (user.role !== 'ADMIN') {
      throw new ForbiddenException('Only an admin can do this.');
    }
    const target = await this.prisma.user.findUnique({
      where: { id },
      select: userSelect,
    });
    if (!target) throw new NotFoundException(`User ${id} not found`);
    if (target.id === user.id) {
      throw new BadRequestException(`You cannot ${what}.`);
    }
    return target;
  }
}
