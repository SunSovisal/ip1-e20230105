import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { userSelect, type UserView } from '../users/users.service.js';
import type { AuthUser, TokenPayload } from './auth-user.js';
import type {
  ChangePasswordDto,
  LoginDto,
  RegisterDto,
} from './dto/auth.dto.js';

// One message for an unknown email and a wrong password, so the API does not
// reveal which emails have an account.
const WRONG_LOGIN = 'Wrong email or password.';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  // Always a REQUESTER, no token (decision 6: sign in next)
  async register(dto: RegisterDto): Promise<UserView> {
    const taken = await this.prisma.user.findUnique({
      where: { email: dto.email },
      select: { id: true },
    });
    if (taken) throw new ConflictException('Email already registered.');

    try {
      return await this.prisma.user.create({
        data: {
          name: dto.name,
          email: dto.email,
          passwordHash: await bcrypt.hash(dto.password, 10),
          role: 'REQUESTER',
          mustChangePassword: false,
        },
        select: userSelect,
      });
    } catch (error) {
      // two registrations with the same email at the same moment: the unique index decides
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Email already registered.');
      }
      throw error;
    }
  }

  // Works while mustChangePassword is true: the client needs the
  // token to reach POST /auth/change-password.
  async login(dto: LoginDto): Promise<{ accessToken: string; user: UserView }> {
    const found = await this.prisma.user.findUnique({
      where: { email: dto.email },
      select: { ...userSelect, passwordHash: true },
    });
    if (!found || !(await bcrypt.compare(dto.password, found.passwordHash))) {
      throw new UnauthorizedException(WRONG_LOGIN);
    }

    const { passwordHash: _hash, ...user } = found;
    const payload: TokenPayload = { sub: user.id };
    return { accessToken: await this.jwt.signAsync(payload), user };
  }

  // The guard already read the user
  me(user: AuthUser): UserView {
    return user;
  }

  // Only while the password is preset (seeded or reset by an admin)
  async changePassword(
    dto: ChangePasswordDto,
    user: AuthUser,
  ): Promise<UserView> {
    if (!user.mustChangePassword) {
      throw new ForbiddenException('Password already changed.');
    }
    if (dto.newPassword !== dto.confirmPassword) {
      throw new BadRequestException('The two passwords do not match.');
    }
    const studentId = user.email.split('@')[0]!.toLowerCase();
    if (dto.newPassword.toLowerCase() === studentId) {
      throw new BadRequestException(
        'Choose a password other than your student id.',
      );
    }

    // also covers a temporary password from an admin reset
    const { passwordHash } = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { passwordHash: true },
    });
    if (await bcrypt.compare(dto.newPassword, passwordHash)) {
      throw new BadRequestException(
        'Choose a password other than your current one.',
      );
    }

    return this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: await bcrypt.hash(dto.newPassword, 10),
        mustChangePassword: false,
      },
      select: userSelect,
    });
  }
}
