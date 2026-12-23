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
} from '@nestjs/common';
import { Roles } from '../auth/auth.decorators.js';
import { CreateNodeDto, UpdateNodeDto } from '../common/tree.js';
import { TagsService } from './tags.service.js';

@Controller('tags')
export class TagsController {
  constructor(private readonly tags: TagsService) {}

  @Get()
  findAll() {
    return this.tags.findAll();
  }

  // reading is for everyone (the pickers); changing is for staff
  @Post()
  @Roles('AGENT', 'ADMIN')
  create(@Body() dto: CreateNodeDto) {
    return this.tags.create(dto);
  }

  @Patch(':id')
  @Roles('AGENT', 'ADMIN')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateNodeDto) {
    return this.tags.update(id, dto);
  }

  @Delete(':id')
  @Roles('AGENT', 'ADMIN')
  @HttpCode(204)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.tags.remove(id);
  }
}
