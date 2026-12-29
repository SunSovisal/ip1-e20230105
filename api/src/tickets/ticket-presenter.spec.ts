import type { AuthUser } from '../auth/auth-user.js';
import { TicketPresenter } from './ticket-presenter.js';
import type { CommentWithPeople } from './ticket-queries.js';

// Unit tests: no database, just the presenter with hand-made rows
describe('TicketPresenter', () => {
  const presenter = new TicketPresenter();
  const requester: AuthUser = {
    id: 1,
    name: 'Sun Sovann',
    email: 'e20230001@gmail.com',
    role: 'REQUESTER',
    mustChangePassword: false,
  };
  const agent = {
    id: 2,
    name: 'Sun Sovisal',
    email: 'e20230105@gmail.com',
    role: 'AGENT' as const,
  };
  const tree = [
    { id: 6, name: 'Software', parentId: null, active: true },
    { id: 7, name: 'Account access', parentId: 6, active: true },
  ];

  const comment = (
    id: number,
    author: { id: number; name: string; email: string; role: AuthUser['role'] },
    patch: Partial<CommentWithPeople> = {},
  ): CommentWithPeople => ({
    id,
    ticketId: 1,
    body: 'text',
    visibility: 'PUBLIC',
    createdAt: new Date('2026-10-28T02:10:00.000Z'),
    editedAt: null,
    hiddenAt: null,
    authorId: author.id,
    author,
    editedById: null,
    editedBy: null,
    hiddenById: null,
    ...patch,
  });

  it('builds the category path from the root down', () => {
    expect(presenter.path(7, tree)).toBe('Software / Account access');
    expect(presenter.path(6, tree)).toBe('Software');
  });

  it('never sends the text of a hidden comment', () => {
    const hidden = comment(1, requester, {
      hiddenAt: new Date(),
      hiddenById: 2,
    });
    const view = presenter.comment(
      hidden,
      { status: 'OPEN', comments: [hidden] },
      requester,
    );
    expect(view).toMatchObject({ body: null, hidden: true, canEdit: false });
  });

  it('closes the author’s edit window after a staff comment, even an internal one', () => {
    const mine = comment(10, requester);
    const internal = comment(11, agent, { visibility: 'INTERNAL' });
    expect(
      presenter.canEdit(mine, { status: 'OPEN', comments: [mine] }, requester),
    ).toBe(true);
    expect(
      presenter.canEdit(
        mine,
        { status: 'OPEN', comments: [mine, internal] },
        requester,
      ),
    ).toBe(false);
  });
});
