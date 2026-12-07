import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { type AuthUser, isStaff } from '../auth/auth-user.js';
import { type Page, paginate } from '../common/page.js';
import { DataStore } from '../data/data-store.js';
import type { TicketRow, TreeNodeRow } from '../data/rows.js';
import type { CreateTicketDto } from './dto/create-ticket.dto.js';
import type { ListTicketsQuery } from './dto/list-tickets.query.js';
import type { UpdateTicketDto } from './dto/update-ticket.dto.js';
import { TicketPresenter } from './ticket-presenter.js';
import type { TicketDetail, TicketSummary } from './ticket-views.js';

// The ticket rules from docs/api-contract.md. Nothing here knows about HTTP:
// it throws Nest exceptions, and Nest turns them into status codes.
@Injectable()
export class TicketsService {
  constructor(
    private readonly store: DataStore,
    private readonly presenter: TicketPresenter,
  ) {}

  // GET /tickets/mine: only tickets the caller requested 
  listMine(query: ListTicketsQuery, user: AuthUser): Page<TicketSummary> {
    return this.list(query, (ticket) => ticket.requesterId === user.id);
  }

  // GET /tickets: the inbox, staff only 
  listAll(query: ListTicketsQuery, user: AuthUser): Page<TicketSummary> {
    if (!isStaff(user)) {
      throw new ForbiddenException(
        'Only agents and admins can list every ticket.',
      );
    }
    return this.list(query, () => true);
  }

  findOne(id: number, user: AuthUser): TicketDetail {
    return this.presenter.detail(this.findVisible(id, user), user);
  }

  create(dto: CreateTicketDto, user: AuthUser): TicketDetail {
    this.requireAvailable(dto.categoryId, this.store.categories, 'Category');
    const tagIds = this.checkTags(dto.tagIds ?? [], []);
    const now = new Date();
    const ticket: TicketRow = {
      id: this.store.nextId(this.store.tickets),
      title: dto.title,
      description: dto.description,
      priority: dto.priority,
      status: 'OPEN', // FR-07
      area: dto.area ?? null,
      categoryId: dto.categoryId,
      requesterId: user.id,
      assigneeId: null,
      createdAt: now,
      updatedAt: now,
    };
    this.store.tickets.push(ticket);
    this.store.ticketTags.push(
      ...tagIds.map((tagId) => ({ ticketId: ticket.id, tagId })),
    );
    return this.presenter.detail(ticket, user);
  }

  update(id: number, dto: UpdateTicketDto, user: AuthUser): TicketDetail {
    const ticket = this.findVisible(id, user);
    const staff = isStaff(user);

    // undefined = field not sent. null is a value (clear the area, unassign).
    const content =
      dto.title !== undefined ||
      dto.description !== undefined ||
      dto.area !== undefined ||
      dto.categoryId !== undefined ||
      dto.tagIds !== undefined;
    const work = dto.status !== undefined || dto.assigneeId !== undefined;

    if (work && !staff) {
      throw new ForbiddenException(
        'Only agents and admins can change the status or the assignee.',
      );
    }
    if (content && !staff && ticket.status !== 'OPEN') {
      throw new BadRequestException('Only open tickets can be edited.');
    }

    // a category already on the ticket may stay even if it is now inactive
    if (dto.categoryId !== undefined && dto.categoryId !== ticket.categoryId) {
      this.requireAvailable(dto.categoryId, this.store.categories, 'Category');
    }
    const current = this.tagIdsOf(ticket.id);
    const tagIds =
      dto.tagIds === undefined ? current : this.checkTags(dto.tagIds, current);
    if (dto.assigneeId != null) this.requireAssignee(dto.assigneeId);

    if (!content && !work) return this.presenter.detail(ticket, user); // {} changes nothing

    if (dto.title !== undefined) ticket.title = dto.title;
    if (dto.description !== undefined) ticket.description = dto.description;
    if (dto.area !== undefined) ticket.area = dto.area ?? null;
    if (dto.categoryId !== undefined) ticket.categoryId = dto.categoryId;
    if (dto.tagIds !== undefined) {
      this.store.ticketTags = this.store.ticketTags.filter(
        (link) => link.ticketId !== ticket.id,
      );
      this.store.ticketTags.push(
        ...tagIds.map((tagId) => ({ ticketId: ticket.id, tagId })),
      );
    }

    // assigning an OPEN ticket moves it to IN_PROGRESS, unless a status is sent too
    const newlyAssigned =
      dto.assigneeId != null && dto.assigneeId !== ticket.assigneeId;
    if (dto.assigneeId !== undefined) ticket.assigneeId = dto.assigneeId;
    if (dto.status !== undefined) ticket.status = dto.status;
    else if (newlyAssigned && ticket.status === 'OPEN')
      ticket.status = 'IN_PROGRESS';

    ticket.updatedAt = new Date();
    return this.presenter.detail(ticket, user);
  }

  // DELETE /tickets/:id: admin only; also removes its comments and tag links (FR-45)
  remove(id: number, user: AuthUser): void {
    this.findVisible(id, user);
    if (user.role !== 'ADMIN')
      throw new ForbiddenException('Only an admin can delete a ticket.');
    this.store.tickets = this.store.tickets.filter((row) => row.id !== id);
    this.store.ticketTags = this.store.ticketTags.filter(
      (link) => link.ticketId !== id,
    );
    this.store.comments = this.store.comments.filter(
      (comment) => comment.ticketId !== id,
    );
  }

  // ---- helpers

  // Every ticket route goes through here. Someone else's ticket gives the same 404
  // as an unknown id, so a requester cannot learn which tickets exist (FR-12).
  private findVisible(id: number, user: AuthUser): TicketRow {
    const ticket = this.store.tickets.find((row) => row.id === id);
    if (!ticket || (!isStaff(user) && ticket.requesterId !== user.id)) {
      throw new NotFoundException(`Ticket ${id} not found`);
    }
    return ticket;
  }

  private list(
    query: ListTicketsQuery,
    allowed: (ticket: TicketRow) => boolean,
  ): Page<TicketSummary> {
    const q = query.q?.toLowerCase();
    const area = query.area?.toLowerCase();
    const categoryIds =
      query.categoryId === undefined
        ? null
        : this.withDescendants(query.categoryId);

    const rows = this.store.tickets
      .filter(allowed)
      .filter((t) => !q || t.title.toLowerCase().includes(q))
      .filter((t) => !query.status || t.status === query.status)
      .filter((t) => !query.priority || t.priority === query.priority)
      .filter((t) => !categoryIds || categoryIds.has(t.categoryId)) // and everything under it
      .filter(
        (t) =>
          query.tagId === undefined ||
          this.tagIdsOf(t.id).includes(query.tagId),
      )
      .filter((t) => !area || (t.area ?? '').toLowerCase().includes(area))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()); // newest first

    const page = paginate(rows, query.page, query.pageSize);
    return {
      ...page,
      data: page.data.map((row) => this.presenter.summary(row)),
    };
  }

  private tagIdsOf(ticketId: number): number[] {
    return this.store.ticketTags
      .filter((l) => l.ticketId === ticketId)
      .map((l) => l.tagId);
  }

  private withDescendants(rootId: number): Set<number> {
    const ids = new Set([rootId]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const node of this.store.categories) {
        if (
          node.parentId != null &&
          ids.has(node.parentId) &&
          !ids.has(node.id)
        ) {
          ids.add(node.id);
          grew = true;
        }
      }
    }
    return ids;
  }

  // a node can be chosen when it and every ancestor are active
  private requireAvailable(
    id: number,
    tree: TreeNodeRow[],
    label: string,
  ): void {
    let node: TreeNodeRow | undefined = tree.find((row) => row.id === id);
    if (!node) throw new BadRequestException(`${label} ${id} does not exist.`);
    while (node) {
      if (!node.active)
        throw new BadRequestException(`${label} ${id} is not available.`);
      const parentId: number | null = node.parentId;
      node =
        parentId == null ? undefined : tree.find((row) => row.id === parentId);
    }
  }

  // repeated ids are stored once; a tag added now must be active, one already there may stay
  private checkTags(ids: number[], current: number[]): number[] {
    const unique = [...new Set(ids)];
    for (const id of unique) {
      if (!current.includes(id))
        this.requireAvailable(id, this.store.tags, 'Tag');
    }
    return unique;
  }

  private requireAssignee(id: number): void {
    const user = this.store.users.find((row) => row.id === id);
    if (!user || user.role === 'REQUESTER') {
      throw new BadRequestException('Assignee must be an agent or admin.');
    }
  }
}
