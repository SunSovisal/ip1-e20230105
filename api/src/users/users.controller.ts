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
  UseGuards,
} from '@nestjs/common';
import type { AuthUser } from '../auth/auth-user.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { DevUserGuard } from '../auth/dev-user.guard.js';
import { ChangeRoleDto, ListUsersQuery } from './dto/users.dto.js';
import { UsersService } from './users.service.js';

@Controller('users')
@UseGuards(DevUserGuard)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  findAll(@Query() query: ListUsersQuery, @CurrentUser() user: AuthUser) {
    return this.users.findAll(query, user);
  }

  @Patch(':id/role')
  changeRole(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ChangeRoleDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.users.changeRole(id, dto, user);
  }

  // POST creates nothing here, so it answers 200 instead of the default 201
  @Post(':id/reset-password')
  @HttpCode(200)
  resetPassword(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.users.resetPassword(id, user);
  }
}
