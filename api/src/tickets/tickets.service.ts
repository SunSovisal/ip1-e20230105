import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { type AuthUser, isStaff } from '../auth/auth-user.js';
import type { Page } from '../common/page.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateTicketDto } from './dto/create-ticket.dto.js';
import type { ListTicketsQuery } from './dto/list-tickets.query.js';
import type { UpdateTicketDto } from './dto/update-ticket.dto.js';
import { TicketPresenter } from './ticket-presenter.js';
import { detailInclude, summaryInclude } from './ticket-queries.js';
import type { TicketDetail, TicketSummary, TreeNode } from './ticket-views.js';

const treeSelect = {
  id: true,
  name: true,
  parentId: true,
  active: true,
} as const;

// The ticket rules from docs/api-contract.md.
// throws Nest exceptions, and Nest turns them into status codes.
@Injectable()
export class TicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presenter: TicketPresenter,
  ) {}

  // GET /tickets/mine: only tickets the caller requested
  listMine(
    query: ListTicketsQuery,
    user: AuthUser,
  ): Promise<Page<TicketSummary>> {
    return this.list(query, { requesterId: user.id });
  }

  // GET /tickets: the inbox, staff only
  listAll(
    query: ListTicketsQuery,
    user: AuthUser,
  ): Promise<Page<TicketSummary>> {
    if (!isStaff(user)) {
      throw new ForbiddenException(
        'Only agents and admins can list every ticket.',
      );
    }
    return this.list(query, {});
  }

  async findOne(id: number, user: AuthUser): Promise<TicketDetail> {
    const ticket = await this.findVisible(id, user);
    return this.presenter.detail(ticket, await this.categoryTree(), user);
  }

  async create(dto: CreateTicketDto, user: AuthUser): Promise<TicketDetail> {
    const tree = await this.categoryTree();
    this.requireAvailable(dto.categoryId, tree, 'Category');
    const tagIds = await this.checkTags(dto.tagIds ?? [], []);

    // the ticket and its TicketTag rows are written in one statement: all or nothing
    const ticket = await this.prisma.ticket.create({
      data: {
        title: dto.title,
        description: dto.description,
        priority: dto.priority,
        area: dto.area ?? null,
        categoryId: dto.categoryId,
        requesterId: user.id, // status OPEN and no assignee come from the schema defaults
        tags: { create: tagIds.map((tagId) => ({ tagId })) },
      },
      select: { id: true },
    });
    // read it back outside the write: Prisma wraps a nested write in a transaction, and an
    // `include` there runs its queries side by side on one connection (the pg warning)
    return this.presenter.detail(
      await this.findVisible(ticket.id, user),
      tree,
      user,
    );
  }

  async update(
    id: number,
    dto: UpdateTicketDto,
    user: AuthUser,
  ): Promise<TicketDetail> {
    const ticket = await this.findVisible(id, user);
    const tree = await this.categoryTree();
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
    if (!content && !work) return this.presenter.detail(ticket, tree, user); // {} changes nothing

    // a category already on the ticket may stay even if it is now inactive
    if (dto.categoryId !== undefined && dto.categoryId !== ticket.categoryId) {
      this.requireAvailable(dto.categoryId, tree, 'Category');
    }
    const current = ticket.tags.map((link) => link.tagId);
    const tagIds =
      dto.tagIds === undefined
        ? null
        : await this.checkTags(dto.tagIds, current);
    if (dto.assigneeId != null) await this.requireAssignee(dto.assigneeId);

    // assigning an OPEN ticket moves it to IN_PROGRESS, unless a status is sent too
    const newlyAssigned =
      dto.assigneeId != null && dto.assigneeId !== ticket.assigneeId;
    const status =
      dto.status ??
      (newlyAssigned && ticket.status === 'OPEN' ? 'IN_PROGRESS' : undefined);

    const updated = await this.prisma.ticket.update({
      where: { id },
      data: {
        title: dto.title,
        description: dto.description,
        area: dto.area === undefined ? undefined : (dto.area ?? null),
        categoryId: dto.categoryId,
        assigneeId: dto.assigneeId,
        status,
        // replace the tag links: delete the old ones, create the new ones, in the same update
        tags: tagIds
          ? { deleteMany: {}, create: tagIds.map((tagId) => ({ tagId })) }
          : undefined,
      },
      select: { id: true },
    });
    return this.presenter.detail(
      await this.findVisible(updated.id, user),
      tree,
      user,
    );
  }

  // DELETE /tickets/:id: admin only. The database deletes its comments and tag links (Cascade).
  // The role is checked first, like the roles guard will in M3: every non-admin gets 403.
  async remove(id: number, user: AuthUser): Promise<void> {
    if (user.role !== 'ADMIN')
      throw new ForbiddenException('Only an admin can delete a ticket.');
    await this.findVisible(id, user);
    await this.prisma.ticket.delete({ where: { id } });
  }

  // Every ticket route goes through here, and so do comments (CommentsService).
  // Someone else's ticket gives the same 404 as an unknown id, so a requester
  // cannot learn which tickets exist
  async findVisible(id: number, user: AuthUser) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id },
      include: detailInclude,
    });
    if (!ticket || (!isStaff(user) && ticket.requesterId !== user.id)) {
      throw new NotFoundException(`Ticket ${id} not found`);
    }
    return ticket;
  }

  private async list(
    query: ListTicketsQuery,
    allowed: Prisma.TicketWhereInput,
  ): Promise<Page<TicketSummary>> {
    const tree = await this.categoryTree();
    const where: Prisma.TicketWhereInput = {
      ...allowed,
      title: query.q ? { contains: query.q, mode: 'insensitive' } : undefined,
      status: query.status,
      priority: query.priority,
      categoryId:
        query.categoryId === undefined
          ? undefined
          : { in: this.withDescendants(query.categoryId, tree) },
      tags:
        query.tagId === undefined
          ? undefined
          : { some: { tagId: query.tagId } },
      area: query.area
        ? { contains: query.area, mode: 'insensitive' }
        : undefined,
    };

    // two separate queries, each on its own pooled connection. A transaction here sent the
    // relation queries side by side on one connection, which pg warns about (an error in pg 9).
    const [total, rows] = await Promise.all([
      this.prisma.ticket.count({ where }),
      this.prisma.ticket.findMany({
        where,
        include: summaryInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], // newest first
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);

    return {
      data: rows.map((row) => this.presenter.summary(row, tree)),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    };
  }

  // the trees are small: one query loads a whole tree, then paths and checks run in memory
  private categoryTree(): Promise<TreeNode[]> {
    return this.prisma.category.findMany({ select: treeSelect });
  }

  private withDescendants(rootId: number, tree: TreeNode[]): number[] {
    const ids = new Set([rootId]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const node of tree) {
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
    return [...ids];
  }

  // a node can be chosen when it and every ancestor are active
  private requireAvailable(id: number, tree: TreeNode[], label: string): void {
    let node: TreeNode | undefined = tree.find((row) => row.id === id);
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
  private async checkTags(ids: number[], current: number[]): Promise<number[]> {
    const unique = [...new Set(ids)];
    const added = unique.filter((id) => !current.includes(id));
    if (added.length > 0) {
      const tree = await this.prisma.tag.findMany({ select: treeSelect });
      for (const id of added) this.requireAvailable(id, tree, 'Tag');
    }
    return unique;
  }

  private async requireAssignee(id: number): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { role: true },
    });
    if (!user || user.role === 'REQUESTER') {
      throw new BadRequestException('Assignee must be an agent or admin.');
    }
  }
}
