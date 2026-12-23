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
import { CategoriesService } from './categories.service.js';

@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  findAll() {
    return this.categories.findAll();
  }

  // reading is for everyone (the pickers); changing is for staff
  @Post()
  @Roles('AGENT', 'ADMIN')
  create(@Body() dto: CreateNodeDto) {
    return this.categories.create(dto);
  }

  @Patch(':id')
  @Roles('AGENT', 'ADMIN')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateNodeDto) {
    return this.categories.update(id, dto);
  }

  @Delete(':id')
  @Roles('AGENT', 'ADMIN')
  @HttpCode(204)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.categories.remove(id);
  }
}
