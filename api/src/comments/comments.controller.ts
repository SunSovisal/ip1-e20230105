import {
  Body,
  Controller,
  Delete,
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
import { CommentsService } from './comments.service.js';
import { CreateCommentDto, UpdateCommentDto } from './dto/comment.dto.js';

// Two route prefixes: a new comment belongs to a ticket, an existing one has its own id.
@Controller()
@UseGuards(DevUserGuard)
export class CommentsController {
  constructor(private readonly comments: CommentsService) {}

  @Post('tickets/:id/comments')
  create(
    @Param('id', ParseIntPipe) ticketId: number,
    @Body() dto: CreateCommentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.comments.create(ticketId, dto, user);
  }

  @Patch('comments/:id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCommentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.comments.update(id, dto, user);
  }

  @Delete('comments/:id')
  @HttpCode(204)
  hide(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.comments.hide(id, user);
  }
}
