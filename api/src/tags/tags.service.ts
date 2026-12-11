import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { type AuthUser, isStaff } from '../auth/auth-user.js';
import {
  type CreateNodeDto,
  plural,
  type TreeNode,
  treeSelect,
  type UpdateNodeDto,
} from '../common/tree.js';
import { PrismaService } from '../prisma/prisma.service.js';

// The tag tree: the same rules as categories, except for delete.
@Injectable()
export class TagsService {
  constructor(private readonly prisma: PrismaService) {}

  // GET /tags: every node, active or not
  findAll(): Promise<TreeNode[]> {
    return this.prisma.tag.findMany({
      select: treeSelect,
      orderBy: { id: 'asc' },
    });
  }

  async create(dto: CreateNodeDto, user: AuthUser): Promise<TreeNode> {
    this.requireStaff(user);
    const parentId = dto.parentId ?? null;
    if (parentId !== null) {
      const parent = await this.prisma.tag.findUnique({
        where: { id: parentId },
      });
      if (!parent)
        throw new BadRequestException(`Tag ${parentId} does not exist.`);
    }
    await this.requireUniqueName(dto.name, parentId);
    return this.prisma.tag.create({
      data: { name: dto.name, parentId },
      select: treeSelect,
    });
  }

  async update(
    id: number,
    dto: UpdateNodeDto,
    user: AuthUser,
  ): Promise<TreeNode> {
    this.requireStaff(user);
    const node = await this.findNode(id);
    if (dto.name !== undefined) {
      await this.requireUniqueName(dto.name, node.parentId, id);
    }
    return this.prisma.tag.update({
      where: { id },
      data: { name: dto.name, active: dto.active },
      select: treeSelect,
    });
  }

  // A tag with children cannot go. One without children can, even when tickets use it:
  // the database removes its TicketTag rows (onDelete: Cascade), so it leaves every ticket.
  async remove(id: number, user: AuthUser): Promise<void> {
    this.requireStaff(user);
    await this.findNode(id);
    const children = await this.prisma.tag.count({ where: { parentId: id } });
    if (children > 0) {
      throw new BadRequestException(
        `Tag has ${plural(children, 'child tag', 'child tags')}.`,
      );
    }
    await this.prisma.tag.delete({ where: { id } });
  }

  // ---- helpers

  private requireStaff(user: AuthUser): void {
    if (!isStaff(user)) {
      throw new ForbiddenException('Only agents and admins can change tags.');
    }
  }

  private async findNode(id: number) {
    const node = await this.prisma.tag.findUnique({ where: { id } });
    if (!node) throw new NotFoundException(`Tag ${id} not found`);
    return node;
  }

  private async requireUniqueName(
    name: string,
    parentId: number | null,
    exceptId?: number,
  ): Promise<void> {
    const twin = await this.prisma.tag.findFirst({
      where: {
        parentId,
        name: { equals: name, mode: 'insensitive' },
        id: exceptId === undefined ? undefined : { not: exceptId },
      },
    });
    if (twin) {
      throw new ConflictException(
        `A tag named "${twin.name}" already exists here.`,
      );
    }
  }
}
