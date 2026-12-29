import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import type { AuthUser } from '../auth/auth-user.js';
import { Roles } from '../auth/auth.decorators.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ChangeRoleDto, ListUsersQuery } from './dto/users.dto.js';
import { UsersService } from './users.service.js';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @Roles('AGENT', 'ADMIN')
  findAll(@Query() query: ListUsersQuery) {
    return this.users.findAll(query);
  }

  @Patch(':id/role')
  @Roles('ADMIN')
  changeRole(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ChangeRoleDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.users.changeRole(id, dto, user);
  }

  // POST creates nothing here, so it answers 200 instead of the default 201
  @Post(':id/reset-password')
  @Roles('ADMIN')
  @HttpCode(200)
  resetPassword(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.users.resetPassword(id, user);
  }
}
