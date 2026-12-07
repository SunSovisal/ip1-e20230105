import type {
  CommentVisibility,
  Role,
  TicketPriority,
  TicketStatus,
} from '../common/enums.js';

// The response shapes from docs/api-contract.md ("Response shapes"). Dates go out as ISO strings.

export interface UserRef {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export interface TreeNode {
  id: number;
  name: string;
  parentId: number | null;
  active: boolean;
}

export interface CategoryRef extends TreeNode {
  path: string; // "Hardware / Laptop"
}

export interface TicketSummary {
  id: number;
  title: string;
  status: TicketStatus;
  priority: TicketPriority;
  area: string | null;
  category: CategoryRef;
  tags: TreeNode[];
  requester: UserRef;
  assignee: UserRef | null;
  hasImage: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CommentView {
  id: number;
  ticketId: number;
  author: UserRef;
  visibility: CommentVisibility;
  body: string | null; // null when hidden
  hidden: boolean;
  createdAt: string;
  editedAt: string | null;
  editedBy: UserRef | null;
  canEdit: boolean;
}

export interface TicketDetail extends TicketSummary {
  description: string;
  image: { originalName: string; mimeType: string; url: string } | null;
  comments: CommentView[];
}
