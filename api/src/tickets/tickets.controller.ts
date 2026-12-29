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
  Query,
} from '@nestjs/common';
import type { AuthUser } from '../auth/auth-user.js';
import { Roles } from '../auth/auth.decorators.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { CreateTicketDto } from './dto/create-ticket.dto.js';
import { ListTicketsQuery } from './dto/list-tickets.query.js';
import { UpdateTicketDto } from './dto/update-ticket.dto.js';
import { TicketsService } from './tickets.service.js';

// Routes only: read the request, call the service, return what it gives.
// Every route needs a token (the global JwtAuthGuard); @Roles limits a route to some roles.
@Controller('tickets')
export class TicketsController {
  constructor(private readonly tickets: TicketsService) {}

  // 'mine' must come before ':id', or /tickets/mine would reach findOne and fail ParseIntPipe
  @Get('mine')
  listMine(@Query() query: ListTicketsQuery, @CurrentUser() user: AuthUser) {
    return this.tickets.listMine(query, user);
  }

  @Get()
  @Roles('AGENT', 'ADMIN')
  listAll(@Query() query: ListTicketsQuery) {
    return this.tickets.listAll(query);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tickets.findOne(id, user);
  }

  @Post()
  create(@Body() dto: CreateTicketDto, @CurrentUser() user: AuthUser) {
    return this.tickets.create(dto, user);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTicketDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tickets.update(id, dto, user);
  }

  @Delete(':id')
  @Roles('ADMIN')
  @HttpCode(204)
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.tickets.remove(id, user);
  }
}
