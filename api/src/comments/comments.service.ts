import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { type AuthUser, isStaff } from '../auth/auth-user.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TicketPresenter } from '../tickets/ticket-presenter.js';
import { userRefSelect } from '../tickets/ticket-queries.js';
import type { CommentView } from '../tickets/ticket-views.js';
import { TicketsService } from '../tickets/tickets.service.js';
import type { CreateCommentDto, UpdateCommentDto } from './dto/comment.dto.js';

const commentInclude = {
  author: { select: userRefSelect },
  editedBy: { select: userRefSelect },
} as const;

// Comments are read inside GET /tickets/:id. This service writes them, and reuses the
// ticket rules: who may see a ticket (TicketsService) and who may change a comment (TicketPresenter).
@Injectable()
export class CommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tickets: TicketsService,
    private readonly presenter: TicketPresenter,
  ) {}

  // POST /tickets/:id/comments
  async create(
    ticketId: number,
    dto: CreateCommentDto,
    user: AuthUser,
  ): Promise<CommentView> {
    const ticket = await this.tickets.findVisible(ticketId, user); // 404 if not yours
    const visibility = dto.visibility ?? 'PUBLIC';
    if (visibility === 'INTERNAL' && !isStaff(user)) {
      throw new ForbiddenException(
        'Only agents and admins can write internal notes.',
      );
    }
    // a requester cannot reply on a CLOSED ticket; RESOLVED still takes replies (DECISIONS)
    if (!isStaff(user) && ticket.status === 'CLOSED') {
      throw new BadRequestException('This ticket is closed.');
    }

    const comment = await this.prisma.comment.create({
      data: { ticketId, authorId: user.id, body: dto.body, visibility },
      include: commentInclude,
    });
    return this.presenter.comment(
      comment,
      { status: ticket.status, comments: [...ticket.comments, comment] },
      user,
    );
  }

  // PATCH /comments/:id: createdAt stays, editedAt and editedBy are set
  async update(
    id: number,
    dto: UpdateCommentDto,
    user: AuthUser,
  ): Promise<CommentView> {
    const ticket = await this.findChangeable(id, user);
    const comment = await this.prisma.comment.update({
      where: { id },
      data: { body: dto.body, editedAt: new Date(), editedById: user.id },
      include: commentInclude,
    });
    const thread = ticket.comments.map((other) =>
      other.id === id ? comment : other,
    );
    return this.presenter.comment(
      comment,
      { status: ticket.status, comments: thread },
      user,
    );
  }

  // DELETE /comments/:id hides the comment: the row and its text stay (for the activity log),
  // and the API never returns that text again
  async hide(id: number, user: AuthUser): Promise<void> {
    await this.findChangeable(id, user);
    await this.prisma.comment.update({
      where: { id },
      data: { hiddenAt: new Date(), hiddenById: user.id },
    });
  }

  // 404 unknown or on a ticket you cannot see, 409 already hidden, 403 when canEdit is false
  // (an internal note, someone else's comment, or a closed edit window).
  // Returns the ticket with its whole thread.
  private async findChangeable(id: number, user: AuthUser) {
    const row = await this.prisma.comment.findUnique({
      where: { id },
      select: { ticketId: true },
    });
    const notFound = new NotFoundException(`Comment ${id} not found`);
    if (!row) throw notFound;
    // a comment on someone else's ticket gives the same 404 as an unknown comment
    const ticket = await this.tickets
      .findVisible(row.ticketId, user)
      .catch((error: unknown) => {
        throw error instanceof NotFoundException ? notFound : error;
      });
    const comment = ticket.comments.find((other) => other.id === id);
    if (!comment) throw notFound;

    if (comment.hiddenAt)
      throw new ConflictException(`Comment ${id} is already removed.`);
    if (!this.presenter.canEdit(comment, ticket, user)) {
      throw new ForbiddenException('You cannot change this comment.');
    }
    return ticket;
  }
}
