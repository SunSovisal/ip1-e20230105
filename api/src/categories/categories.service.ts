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

// The category tree. Reading is open to every signed-in user (the ticket pickers need it);
// changing it is for agents and admins.
@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  // GET /categories: every node, active or not. The client hides inactive ones in pickers.
  findAll(): Promise<TreeNode[]> {
    return this.prisma.category.findMany({
      select: treeSelect,
      orderBy: { id: 'asc' },
    });
  }

  async create(dto: CreateNodeDto, user: AuthUser): Promise<TreeNode> {
    this.requireStaff(user);
    const parentId = dto.parentId ?? null;
    if (parentId !== null) {
      const parent = await this.prisma.category.findUnique({
        where: { id: parentId },
      });
      if (!parent) {
        throw new BadRequestException(`Category ${parentId} does not exist.`);
      }
    }
    await this.requireUniqueName(dto.name, parentId);
    return this.prisma.category.create({
      data: { name: dto.name, parentId }, // a new node is active (schema default)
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
    // an inactive category stays on old tickets; only the pickers leave it out
    return this.prisma.category.update({
      where: { id },
      data: { name: dto.name, active: dto.active },
      select: treeSelect,
    });
  }

  // Only a leaf with no tickets can go. The database would refuse too (onDelete: Restrict),
  // but checking first gives a clear 400 with the reason instead of a 500.
  async remove(id: number, user: AuthUser): Promise<void> {
    this.requireStaff(user);
    await this.findNode(id);
    const children = await this.prisma.category.count({
      where: { parentId: id },
    });
    if (children > 0) {
      throw new BadRequestException(
        `Category has ${plural(children, 'child category', 'child categories')}.`,
      );
    }
    const tickets = await this.prisma.ticket.count({
      where: { categoryId: id },
    });
    if (tickets > 0) {
      throw new BadRequestException(
        `Category is used by ${plural(tickets, 'ticket', 'tickets')}.`,
      );
    }
    await this.prisma.category.delete({ where: { id } });
  }

  // ---- helpers

  private requireStaff(user: AuthUser): void {
    if (!isStaff(user)) {
      throw new ForbiddenException(
        'Only agents and admins can change categories.',
      );
    }
  }

  private async findNode(id: number) {
    const node = await this.prisma.category.findUnique({ where: { id } });
    if (!node) throw new NotFoundException(`Category ${id} not found`);
    return node;
  }

  // no two siblings with the same name, ignoring case (decision 3)
  private async requireUniqueName(
    name: string,
    parentId: number | null,
    exceptId?: number,
  ): Promise<void> {
    const twin = await this.prisma.category.findFirst({
      where: {
        parentId,
        name: { equals: name, mode: 'insensitive' },
        id: exceptId === undefined ? undefined : { not: exceptId },
      },
    });
    if (twin) {
      throw new ConflictException(
        `A category named "${twin.name}" already exists here.`,
      );
    }
  }
}
