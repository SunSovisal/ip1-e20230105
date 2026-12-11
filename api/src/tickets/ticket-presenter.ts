import { Injectable } from '@nestjs/common';
import { type AuthUser, isStaff } from '../auth/auth-user.js';
import type {
  CommentWithPeople,
  TicketWithDetail,
  TicketWithSummary,
} from './ticket-queries.js';
import type {
  CategoryRef,
  CommentView,
  TicketDetail,
  TicketSummary,
  TreeNode,
} from './ticket-views.js';

// Turns the rows Prisma returns into the response shapes from docs/api-contract.md.
// The category path needs the whole tree, which the service loads once per request.
@Injectable()
export class TicketPresenter {
  // "Hardware / Laptop": the ancestors' names plus the node's own
  path(id: number, tree: TreeNode[]): string {
    const names: string[] = [];
    let node: TreeNode | undefined = tree.find((row) => row.id === id);
    while (node) {
      names.unshift(node.name);
      const parentId: number | null = node.parentId;
      node =
        parentId == null ? undefined : tree.find((row) => row.id === parentId);
    }
    return names.join(' / ');
  }

  category(node: TreeNode, tree: TreeNode[]): CategoryRef {
    return {
      id: node.id,
      name: node.name,
      parentId: node.parentId,
      active: node.active,
      path: this.path(node.id, tree),
    };
  }

  summary(row: TicketWithSummary, tree: TreeNode[]): TicketSummary {
    return {
      id: row.id,
      title: row.title,
      status: row.status,
      priority: row.priority,
      area: row.area,
      category: this.category(row.category, tree),
      tags: row.tags.map(({ tag }) => ({
        id: tag.id,
        name: tag.name,
        parentId: tag.parentId,
        active: tag.active,
      })),
      requester: row.requester,
      assignee: row.assignee,
      hasImage: row.imageFileName != null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  detail(
    row: TicketWithDetail,
    tree: TreeNode[],
    user: AuthUser,
  ): TicketDetail {
    return {
      ...this.summary(row, tree),
      description: row.description,
      image: row.imageFileName
        ? {
            originalName: row.imageOriginalName ?? row.imageFileName,
            mimeType: row.imageMimeType ?? 'application/octet-stream',
            url: `/tickets/${row.id}/image`,
          }
        : null,
      // a requester never receives internal notes
      comments: row.comments
        .filter((comment) => isStaff(user) || comment.visibility === 'PUBLIC')
        .map((comment) => this.comment(comment, row, user)),
    };
  }

  // Staff may change any comment. The author of a PUBLIC comment may change it only while
  // the ticket is OPEN and no agent or admin comment (public or internal) came after it.
  canEdit(
    comment: CommentWithPeople,
    ticket: Pick<TicketWithDetail, 'status' | 'comments'>,
    user: AuthUser,
  ): boolean {
    if (comment.hiddenAt) return false;
    if (isStaff(user)) return true;
    if (comment.visibility !== 'PUBLIC' || comment.authorId !== user.id)
      return false;
    if (ticket.status !== 'OPEN') return false;
    return !ticket.comments.some(
      (other) => other.id > comment.id && isStaff(other.author),
    );
  }

  comment(
    row: CommentWithPeople,
    ticket: Pick<TicketWithDetail, 'status' | 'comments'>,
    user: AuthUser,
  ): CommentView {
    const hidden = row.hiddenAt != null;
    return {
      id: row.id,
      ticketId: row.ticketId,
      author: row.author,
      visibility: row.visibility,
      body: hidden ? null : row.body, // the text stays in the database, never in a response
      hidden,
      createdAt: row.createdAt.toISOString(),
      editedAt: row.editedAt?.toISOString() ?? null,
      editedBy: row.editedBy,
      canEdit: this.canEdit(row, ticket, user),
    };
  }
}
