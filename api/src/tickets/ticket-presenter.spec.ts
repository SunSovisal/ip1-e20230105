import { DataStore } from '../data/data-store.js';
import { TicketPresenter } from './ticket-presenter.js';

// Unit tests: no HTTP, just the presenter with a fresh in-memory store
describe('TicketPresenter', () => {
  const store = new DataStore();
  const presenter = new TicketPresenter(store);
  const requester = {
    id: 1,
    name: 'Sun Sovann',
    email: 'e20230001@gmail.com',
    role: 'REQUESTER' as const,
  };

  it('builds the category path from the root down', () => {
    expect(presenter.path(7, store.categories)).toBe(
      'Software / Account access',
    );
    expect(presenter.path(1, store.categories)).toBe('Hardware');
  });

  it('never sends the text of a hidden comment', () => {
    const ticket = store.tickets[0]!;
    const comment = {
      ...store.comments[0]!,
      hiddenAt: new Date(),
      hiddenById: 2,
    };
    const view = presenter.comment(comment, ticket, [comment], requester);
    expect(view).toMatchObject({ body: null, hidden: true, canEdit: false });
  });

  it('closes the author’s edit window after a staff comment, even an internal one', () => {
    const ticket = store.tickets[0]!; // OPEN, owned by user 1
    const mine = { ...store.comments[0]!, id: 10 };
    const internal = { ...store.comments[2]!, id: 11 }; // agent, INTERNAL
    expect(presenter.canEdit(mine, ticket, [mine], requester)).toBe(true);
    expect(presenter.canEdit(mine, ticket, [mine, internal], requester)).toBe(
      false,
    );
  });
});
