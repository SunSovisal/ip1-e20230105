import { Injectable } from '@nestjs/common';
import { type AuthUser, isStaff } from '../auth/auth-user.js';
import { DataStore } from '../data/data-store.js';
import type { CommentRow, TicketRow, TreeNodeRow } from '../data/rows.js';
import type {
  CategoryRef,
  CommentView,
  TicketDetail,
  TicketSummary,
  TreeNode,
  UserRef,
} from './ticket-views.js';

// Turns rows into the response shapes. With Prisma, most of this becomes an `include`
// on the query; the rules (path, hidden text, canEdit) stay here.
@Injectable()
export class TicketPresenter {
  constructor(private readonly store: DataStore) {}

  userRef(id: number): UserRef {
    const user = this.store.users.find((row) => row.id === id);
    if (!user) return { id, name: 'Unknown', email: '', role: 'REQUESTER' };
    return { id: user.id, name: user.name, email: user.email, role: user.role };
  }

  // "Hardware / Laptop": the ancestors' names plus the node's own (FR-31)
  path(id: number, tree: TreeNodeRow[]): string {
    const names: string[] = [];
    let node: TreeNodeRow | undefined = tree.find((row) => row.id === id);
    while (node) {
      names.unshift(node.name);
      const parentId: number | null = node.parentId;
      node =
        parentId == null ? undefined : tree.find((row) => row.id === parentId);
    }
    return names.join(' / ');
  }

  category(id: number): CategoryRef {
    const node = this.store.categories.find((row) => row.id === id);
    const base: TreeNode = node
      ? {
          id: node.id,
          name: node.name,
          parentId: node.parentId,
          active: node.active,
        }
      : { id, name: 'Unknown', parentId: null, active: false };
    return { ...base, path: this.path(id, this.store.categories) };
  }

  tagsOf(ticketId: number): TreeNode[] {
    return this.store.ticketTags
      .filter((link) => link.ticketId === ticketId)
      .flatMap((link) => this.store.tags.filter((tag) => tag.id === link.tagId))
      .map((tag) => ({
        id: tag.id,
        name: tag.name,
        parentId: tag.parentId,
        active: tag.active,
      }));
  }

  summary(row: TicketRow): TicketSummary {
    return {
      id: row.id,
      title: row.title,
      status: row.status,
      priority: row.priority,
      area: row.area,
      category: this.category(row.categoryId),
      tags: this.tagsOf(row.id),
      requester: this.userRef(row.requesterId),
      assignee: row.assigneeId == null ? null : this.userRef(row.assigneeId),
      hasImage: false, // images come with the upload step
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  detail(row: TicketRow, user: AuthUser): TicketDetail {
    const thread = this.store.comments
      .filter((comment) => comment.ticketId === row.id)
      .sort((a, b) => a.id - b.id);
    return {
      ...this.summary(row),
      description: row.description,
      image: null,
      // a requester never receives internal notes (FR-42)
      comments: thread
        .filter((comment) => isStaff(user) || comment.visibility === 'PUBLIC')
        .map((comment) => this.comment(comment, row, thread, user)),
    };
  }

  // FR-43 / FR-44: staff may change any comment. The author of a PUBLIC comment may change it
  // only while the ticket is OPEN and no agent or admin comment (public or internal) came after it.
  canEdit(
    comment: CommentRow,
    ticket: TicketRow,
    thread: CommentRow[],
    user: AuthUser,
  ): boolean {
    if (comment.hiddenAt) return false;
    if (isStaff(user)) return true;
    if (comment.visibility !== 'PUBLIC' || comment.authorId !== user.id)
      return false;
    if (ticket.status !== 'OPEN') return false;
    return !thread.some(
      (other) =>
        other.id > comment.id &&
        this.userRef(other.authorId).role !== 'REQUESTER',
    );
  }

  comment(
    row: CommentRow,
    ticket: TicketRow,
    thread: CommentRow[],
    user: AuthUser,
  ): CommentView {
    const hidden = row.hiddenAt != null;
    return {
      id: row.id,
      ticketId: row.ticketId,
      author: this.userRef(row.authorId),
      visibility: row.visibility,
      body: hidden ? null : row.body,
      hidden,
      createdAt: row.createdAt.toISOString(),
      editedAt: row.editedAt?.toISOString() ?? null,
      editedBy: row.editedById == null ? null : this.userRef(row.editedById),
      canEdit: this.canEdit(row, ticket, thread, user),
    };
  }
}
