# Milestones

Short answers to the “explain your design” questions. Fill each section when that milestone is due. Tags: `m0` … `m5`.

## M0 Proposal (week 3)

**Which story did you cut from the MVP, and why?**

US-09 (activity log) moved to nice-to-have. Auth, tickets, comments, inbox, and category/tag trees already cover the core helpdesk loop for requester and agent. A full audit trail is useful for grading and ops, but it is not required to open, assign, and close a ticket, so cutting it keeps the first shippable scope smaller.

---

## M1 Frontend prototype (week 5)

**What state lives in the store and what stays inside a component? Why?**

The Pinia tickets store holds the shared ticket list (plus loading and error), because My tickets and New ticket both need it, create updates the list without another fetch. Form drafts, field errors, and the open ticket with its comments stay in their own views, because no other screen needs that data and it should reset when the user leaves. Cards only get props and emit events. The store talks to a service layer, so M3 can swap mocks for a real API without touching the UI.

---

## M2 Backend API (week 7)

**Why did you choose this relation (1-N or N-N) between two of your entities?**

Ticket and Tag are N-N: one ticket can carry several tags (Year 1, Building J) and one tag labels many tickets, so neither table can hold the foreign key. The join table TicketTag holds the pair, and its primary key is (ticketId, tagId), so the database itself refuses the same tag twice on a ticket. Ticket and Comment are 1-N instead: a comment belongs to exactly one ticket, so Comment.ticketId is enough, with onDelete Cascade so an admin delete removes the thread. Category and Ticket are also 1-N, because a ticket has exactly one category, but with onDelete Restrict, so PostgreSQL refuses to delete a category that tickets still use even if the service check were missing. Each relation is one line in DECISIONS.md.

---

## M3 Integrated app (week 9)

**Where is the token stored in the browser, and what attack does that choice protect against or expose?**

The token is in `localStorage`, under `helpdesk.session`, and only `services/session.ts` reads or writes it. Axios adds it to each request as an `Authorization: Bearer` header. This protects against CSRF: the browser never sends `localStorage` by itself, as it does with a cookie, so another site cannot make a request as the signed-in user. It exposes the token to XSS: any script that runs on our page can read it and use it from somewhere else. To lower that risk, Vue escapes the text users write (we never use `v-html`), and the token lasts 15 minutes. That limits the damage but does not prevent the theft. An HttpOnly cookie would hide the token from scripts, but it would need CSRF protection. We chose `localStorage` because it is simpler and the user stays signed in after a page refresh.

---

## M4 Feature complete (week 12)

**Pick one test. What bug would it catch?**

_(Answer when M4 is ready.)_

---

## M5 Deployed (week 14)

**What happens, step by step, between git push and your change being live?**

_(Answer when M5 is ready.)_
