import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { AuthUser } from '../auth/auth-user.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { DevUserGuard } from '../auth/dev-user.guard.js';
import { CreateNodeDto, UpdateNodeDto } from '../common/tree.js';
import { TagsService } from './tags.service.js';

@Controller('tags')
@UseGuards(DevUserGuard)
export class TagsController {
  constructor(private readonly tags: TagsService) {}

  @Get()
  findAll() {
    return this.tags.findAll();
  }

  @Post()
  create(@Body() dto: CreateNodeDto, @CurrentUser() user: AuthUser) {
    return this.tags.create(dto, user);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateNodeDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tags.update(id, dto, user);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.tags.remove(id, user);
  }
}
