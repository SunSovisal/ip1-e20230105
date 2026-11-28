# How the helpdesk frontend works

This walks through the Vue app in `frontend/src` one layer at a time. Read it in order: each part uses things explained in the part before it. The end of the file has the order you would build it in from an empty folder, and some questions to check yourself.

Last updated 2026-11-16, after Edit ticket, comments, and the agent inbox were added.

---

## 1. The big picture

There is no backend yet. The browser plays both parts:

```text
 View (.vue page)   — what the user sees; owns form drafts and errors
     │  calls
     ▼
 Pinia store        — data that more than one page shares (the ticket list, the signed-in user)
     │  calls
     ▼
 Service (.ts)      — pretends to be the API: checks the rules, reads and writes localStorage
     │
     ▼
 localStorage       — pretends to be the database
```

Why split it like this? Later the NestJS API replaces the **service** only. The service already behaves like an API: it waits a little (`delay`), takes the signed-in user, checks permissions, and throws an error with a message when a request is not allowed. When the real API exists, each service function becomes a `fetch` call, and the views and stores stay as they are.

There is one more layer that every other layer uses:

```text
 lib/*.ts   — plain functions with no Vue and no storage: filters, paging, tree paths, permission rules
 types/*.ts — the shapes of the data (Ticket, Comment, User …)
 mock/*.ts  — the starting data that is copied into localStorage the first time
```

Two rules hold everywhere:

1. **Props go down, events go up.** A parent passes data to a child as a prop. The child never changes the prop. It sends an event (`emit`) and the parent decides what to do.
2. **Each value has one owner.** The owner is the only one who stores it. Everyone else gets a copy through props or reads it from a store.

---

## 2. Start-up: `main.ts` and `App.vue`

```ts
const app = createApp(App)
app.use(createPinia())   // turns on stores
app.use(router)          // turns on <RouterView> and <RouterLink>
app.mount('#app')        // draws App.vue inside <div id="app"> in index.html
```

`App.vue` decides between two layouts:

```vue
<AppShell v-if="currentUser" :user="currentUser" @sign-out="signOut">
  <RouterView />
</AppShell>
<RouterView v-else />
```

- When someone is signed in, the page goes inside `AppShell`, the dark top bar.
- When nobody is signed in (Sign in and Register), there is no bar.
- `<RouterView />` is a gap that the router fills with the page for the current URL.
- `signOut()` clears the user (`auth.logout()`), then goes to the route named `login`.

`currentUser` comes from the auth store through `storeToRefs`. Without `storeToRefs`, pulling a value out of a store loses reactivity: the bar would not disappear on sign-out.

---

## 3. Types: the shape of the data (`types/`)

| File | What it describes |
|---|---|
| `user.ts` | `Role` is `'REQUESTER' \| 'AGENT' \| 'ADMIN'`. A `User` is `id, name, email, role`. An `Account` is a `User` plus `password`. Only the service sees `Account`. |
| `ticket.ts` | `TicketStatus` is `OPEN, IN_PROGRESS, RESOLVED, CLOSED`. `TicketPriority` is `LOW, MEDIUM, HIGH`. A `Ticket` has the text fields, `categoryId` and `categoryPath`, `tagIds`, an optional `area`, **`requesterId`** (who asked), **`assigneeId` and `assigneeName`** (who works on it). `requesterName` and `requesterEmail` are filled in by the service, the way an API joins tables. |
| `comment.ts` | `CommentVisibility` is `PUBLIC` or `INTERNAL`. A `Comment` stores `authorId`, `authorName`, `authorRole`, `visibility`, `body`, `createdAt`, and optionally `editedAt`, `editedByName`, `hidden`. |
| `catalog.ts` | `CatalogNode` is one node of the category tree or the tag tree: `id, name, parentId, active`. A root node has `parentId: null`. |

**Why does a comment store `authorRole`?** One rule says "a requester can edit their comment only until staff reply after it". To check that, we need to know whether a later comment came from staff, and the role is stored on the comment.

---

## 4. Plain helpers (`lib/`)

These are ordinary functions. They are easy to test because they have no Vue and no storage.

### `lib/catalog.ts`: trees

The category and tag trees are flat arrays where each node points to its parent (`parentId`).

- `catalogPath(id, nodes)` walks up from a node to the root and joins the names: `Hardware / Desktop`. The `seen` set stops an endless loop if the data ever has a cycle.
- `catalogOptions(nodes)` turns every node into `{ id, label }` for a select box, and adds `(inactive)` where needed.
- `categoryIdForPath(path, nodes)` goes the other way, from a path back to an id.
- `categoryAndDescendantIds(id, nodes)` returns a node and everything under it. The "Hardware" filter uses it so that it also matches "Hardware / Desktop".
- `catalogTreeRows(nodes)` puts the nodes in tree order with a `depth` (a parent, then its children, depth first). The picker uses it to indent children.

### `lib/ticketList.ts`: filters and paging

- `TicketFilterValue` is the filter state: `query, status, priority, categoryId, area, tagId`. `emptyTicketFilters()` returns one with nothing set.
- `matchesTicketFilters(ticket, filters, categories)` returns `true` when one ticket passes every filter that is set. A filter that is empty is skipped.
- `pageCountFor(total, size)` is `ceil(total / size)`, and at least 1.
- `pageOf(items, page, size)` returns the slice for one page.

My tickets and the Inbox list both do the same three steps: `filter(matchesTicketFilters)`, then `pageOf`, then `pageCountFor`.

### `lib/labels.ts`

`statusLabel('IN_PROGRESS')` gives `'In progress'`, and `priorityLabel` does the same for priorities. Each is a `switch` with no default, so TypeScript reports an error if a new status is added and not handled.

### `lib/permissions.ts`: who may do what (new)

This file is the rulebook. The views use it to show or hide buttons, and the service uses the same functions to refuse requests, so the two cannot disagree.

```ts
isStaff(role)            // AGENT or ADMIN
homeRouteName(role)      // 'inbox' for staff, 'tickets' for a requester
canSeeTicket(t, user)    // staff, or the person who asked
canEditTicket(t, user)   // staff always; the owner only while status is OPEN
canComment(t, user)      // staff always; the owner unless the ticket is CLOSED
canChangeComment(c, t, thread, user)
```

`canComment` decides whether the comment box appears at all. The spec doesn't say whether a requester may comment on a closed ticket, so this is our rule (see `DECISIONS.md`). **Resolved** still allows a reply: a requester cannot reopen a ticket, so a reply such as "still broken" is how they tell staff the fix didn't work. **Closed** is final, so the requester can only read it.

`canChangeComment` decides who can edit or hide a comment:

1. A hidden comment can never be changed again.
2. Staff can change any visible comment.
3. Otherwise you must be the author, the comment must be `PUBLIC`, and the ticket must be `OPEN`.
4. Finally, no public staff comment may come after yours (`other.id > comment.id`). Internal notes are not counted on purpose. If they were, a requester's Edit button would vanish for no visible reason, and that would reveal that a hidden note exists.

### `lib/authForm.ts`: register validation

- `validateRegister({ name, email, password })` returns `{ name?, email?, password? }`, one message per bad field.
- Name: required, 2–60 characters after trimming. Email: required and shaped like `something@something.something` with no spaces (`isEmail`). Password: required, 8–72 characters, and no space at the start or end (that is almost always a copy-paste mistake).
- Why 72? bcrypt, which the API will use to hash passwords, ignores everything after 72 bytes. Allowing longer passwords would quietly accept a typo past character 72.
- The limits are exported constants (`PASSWORD_MIN` …), so the form hint "At least 8 characters." can never drift from the rule.

`validateLogin({ email, password })` is much smaller on purpose. It checks only that the request makes sense: an email that is present and well formed, and a password that is present. It has **no length rule**. A length rule on sign-in would tell a stranger the password policy, and it would lock out anyone whose older password broke a newer rule. Whether the password is *right* is not a form question. The service answers it.

### `lib/ticketForm.ts`: the ticket draft (new)

- `TicketDraft` is the form data: `title, description, priority, categoryPath, area, tagIds`.
- `emptyTicketDraft()` starts a new ticket, and `draftFromTicket(ticket)` copies an existing ticket into a draft for editing.
- `validateTicketDraft(draft)` returns `{ title?: string, … }`, one message per bad field. An empty object means the draft is valid. These are the FR-08 rules: title 3–120 characters, description at least 10, a category is required, area empty or 2–80.
- `cleanDraft(draft)` trims the text before saving.

New ticket and Edit ticket both use these functions, so the rules exist in one place only.

---

## 5. Services: the fake API (`services/`)

### Reading and saving pattern

Each service keeps an array in memory and copies it to `localStorage` after every change:

```ts
const tickets: Ticket[] = readList(TICKETS_KEY, seed, isValid)
function saveTickets() { localStorage.setItem(TICKETS_KEY, JSON.stringify(tickets)) }
```

`readList` loads the saved JSON. If nothing is saved yet, the JSON is broken, or it has an older shape (for example tickets saved before `requesterId` existed), it falls back to the mock seed and saves that instead. This is why an old browser cache does not crash the app.

`delay(value, ms)` returns a Promise that resolves after a short wait. It makes the mock behave like a network call, so loading states actually show up and every caller has to use `await`.

### `services/auth.ts`

- `readSession()` returns the signed-in `User` from `helpdesk.session`, or `null`.
- `login(email, password)` first runs `validateLogin` (a malformed request is a 400 from the API, checked before any account lookup). Then it finds the matching account (email trimmed and lowercased), saves the session **without the password**, and returns the user. A wrong password and an unknown email throw the **same** `AuthError`, "Wrong email or password.". Two different messages would let anyone test which emails have accounts.
- `register(input)` first runs `validateRegister` and throws the first message as an `AuthError`. The page already checked the form, but the service must not trust the page: the real API will answer a bad body with 400 whatever the browser sent. Then it refuses a duplicate email (compared lowercased), always creates a `REQUESTER` (the form has no role field), and signs the new user in.
- `logout()` removes the session.
- `listUsers()` returns everyone without passwords.
- `promoteToAgent(actor, userId)` lets an admin turn a requester into an agent.

### `services/ticket.ts` (rewritten)

Every function takes **`actor`**, the signed-in user. A real API would read the user from the JWT. Here the caller passes it in.

| Function | What it does | Rules it checks |
|---|---|---|
| `fetchTickets(actor)` | the list | a requester gets only their own tickets; staff get all |
| `fetchTicket(id, actor)` | one ticket or `null` | someone else's ticket also returns `null`, the same answer as a missing id (FR-12) |
| `createTicket(input, actor)` | new ticket | status `OPEN`, `requesterId = actor.id`, nobody assigned, repeated tag ids removed |
| `updateTicket(id, input, actor)` | edit text, category, tags, area | `canEditTicket`, otherwise "Only open tickets can be edited." |
| `updateTicketWork(id, {assigneeId, status}, actor)` | assign and/or change status | staff only; the assignee must be staff; assigning an `OPEN` ticket moves it to `IN_PROGRESS` |
| `listAssignees()` | agents and admins | used for the Assignee select |
| `fetchComments(ticketId, actor)` | the thread in time order | a requester gets no `INTERNAL` comments; a hidden comment comes back with an empty body |
| `addComment(ticketId, body, visibility, actor)` | new comment | `canComment`, otherwise "This ticket is closed."; the body cannot be empty; only staff can post `INTERNAL` |
| `editComment(id, body, actor)` | change the text | `canChangeComment`; sets `editedAt` and `editedByName` |
| `hideComment(id, actor)` | hide | `canChangeComment`; the text stays in storage (standing in for the activity log) but is never returned |

Small helpers inside the file:

- `present(ticket)` returns a **copy** with the requester's name and email added. It returns a copy so that a view can never accidentally change the service's own array.
- `presentComment(c)` blanks the body of a hidden comment.
- `visibleTicket(id, actor)` finds a ticket or throws "Ticket not found.". Every comment function calls it first, so you cannot comment on a ticket you are not allowed to see.
- `requireStaff(actor)` throws unless the actor is an agent or admin.

Errors are `TicketError`. A view catches them and shows `err.message`, the same way it would show a 400 or 403 message from the real API.

---

## 6. Stores: shared state (`stores/`)

A Pinia store is one shared object that any component can use. Stores here are written as a "setup function": `ref` values are the state, functions are the actions, and you `return` what other code may use.

### `stores/auth.ts`

- State: `currentUser` (starts as `readSession()`, so a page reload keeps you signed in) and `error`.
- Actions: `login`, `register`, `logout`, `staff`, `promote`. Each one calls the service and updates `currentUser`.

### `stores/tickets.ts`

- State: `tickets`, `loading`, `error`.
- `actor()` reads the signed-in user from the auth store, so views don't have to pass it in.
- `remember(ticket)` replaces the ticket with the same id in the list, or adds it if it's new. Every action that changes a ticket ends with it, so My tickets and the Inbox show the change straight away, without a reload.
- Actions: `loadTickets()`, `addTicket(input)`, `editTicket(id, input)`, `setWork(id, {assigneeId, status})`.

Comments are **not** in a store. Only the ticket page shows them, so that page keeps them itself ("Pinia only for data more than one screen shares").

---

## 7. Router and the guard (`router/index.ts`)

Each route maps a URL to a page. `component: () => import(...)` loads the page only when it is first visited ("lazy loading"). That's why a page can be blank for a moment the first time you open it in dev mode. `props: true` passes the `:id` from the URL to the page as a prop called `id`, which is a string.

| Path | Name | Meta |
|---|---|---|
| `/` | redirect | sends you to `homeRouteName(role)` |
| `/login`, `/register` | `login`, `register` | `guest: true` |
| `/tickets` | `tickets` | |
| `/tickets/new` | `ticket-new` | |
| `/tickets/:id` | `ticket-detail` | |
| `/tickets/:id/edit` | `ticket-edit` | |
| `/inbox` | `inbox` | `staff: true` |
| `/staff` | `staff` | `admin: true` |
| anything else | `not-found` | |

`router.beforeEach` runs before every navigation:

```ts
const user = readSession()                          // read localStorage, not the store
if (to.meta.guest) return user ? home : true        // signed-in people skip Sign in
if (!user) return { name: 'login' }                 // everything else needs a session
if (to.meta.staff && !isStaff(user.role)) return { name: 'tickets' }
if (to.meta.admin && user.role !== 'ADMIN') return home
return true
```

It reads `readSession()` and not the Pinia store because the guard runs outside components. Also, `logout()` clears storage first, so the guard always sees the true state.

The guard only hides pages. The **service** is what actually protects the data. A requester who forced their way onto `/tickets/7/edit` would still get "Only open tickets can be edited." from `updateTicket`.

---

## 8. Components (`components/`)

### `AppShell.vue`

- Props: `user` (`name`, `role`). Event: `signOut`.
- Draws the logo (which links to your home page), the nav, your name with a role tag, and Sign out. Then `<slot />`, which is where `App.vue` puts the page.
- The nav depends on the role: a requester sees **My tickets** and **New ticket**; an agent sees **Inbox**; an admin sees **Inbox** and **Staff**.
- `router-link-exact-active` is a class the router adds to the link for the current page. The CSS gives it the underline.

### `TicketFilters.vue` and `FilterSelect.vue`

- `TicketFilters` gets `value` (the current filters) and emits `update:value` with a **new** object: `update(patch)` makes `{ ...props.value, ...patch }`. It never changes the prop.
- "Clear filters" emits `emptyTicketFilters()`.
- `FilterSelect` is a custom dropdown (button plus list). It supports arrow keys, Enter, Space, and Esc, and it closes on a click outside. It listens for `pointerdown` on the whole document, adding the listener in `onMounted` and removing it in `onBeforeUnmount` so it doesn't leak.

### `TicketTable.vue`

- Props: `tickets`, `variant: 'mine' | 'inbox'`. Event: `open(id)`.
- The `inbox` variant adds a Requester column. Clicking a row or the title emits `open`. `@click.stop` on the title button stops the click from also reaching the row, so it doesn't fire twice.

### `TicketCard.vue`

- The same information as a table row, shaped as a card for phone widths and the board. The optional `showRequester` prop adds the requester's name (used by the inbox).

### `TicketPager.vue`

- Props: `page`, `pageCount`. Event: `change(page)`. Previous and Next buttons that turn off at the ends.

### `CatalogPicker.vue`

A searchable tree dropdown. It works with `v-model`, which means it takes the `modelValue` prop and emits `update:modelValue`.

- With `multiple` (tags), the value is `number[]`, shown as pills with ×. Picking a tag toggles it.
- Without it (category), the value is one `number | null`, shown like a select. With `leafOnly`, a parent such as "Hardware" is a heading and cannot be picked.
- `rows` holds the active nodes in tree order. `items` is the full tree when the search is empty, and a flat list of matching paths while you type.
- `pickable` holds the indexes the keyboard may land on (it skips headings). `active` is your position in that list.
- Keys: ↑/↓ move, Enter picks (with `preventDefault` so it never submits the form), Esc closes, and Backspace on an empty search removes the last pill.
- `onFocusOut` closes the list only when focus leaves the whole picker (`relatedTarget` is outside the root).

### `TicketForm.vue` (new)

The fields shared by New ticket and Edit ticket.

- Props: `draft`, `errors`, `mode` (`'create' | 'edit'`), `imageName`, `submitting`, `serverError`.
- Events: `update:draft`, `submit`, `cancel`, `image(file)`.
- **It does not own the draft.** Each input uses `:value="draft.title"` with `@input`, and `set(key, value)` emits a whole new draft: `{ ...props.draft, [key]: value }`. Because the event is named `update:draft`, the parent can write `v-model:draft="draft"` and Vue wires the prop and the event together.
- The category picker needs an id, but the draft stores a path. A **writable computed** converts between them:

  ```ts
  const categoryId = computed({
    get: () => categoryIdForPath(props.draft.categoryPath, categoryNodes),
    set: (id) => set('categoryPath', catalogPath(id, categoryNodes)),
  })
  ```

  `v-model="categoryId"` on the picker reads through `get` and writes through `set`.
- `mode === 'edit'` hides the Priority control and the Attach screenshot button (the spec does not allow either on edit) and shows "Save changes".

### `CommentItem.vue` (new)

- Props: `comment`, `canEdit`, `canHide`, `busy`. Events: `save(id, body)`, `hide(id)`.
- It owns only the open editor (`editing`) and the text being typed (`draft`). Edit copies the body into `draft`. Save emits it and closes the editor. The parent saves it and passes back the updated comment.
- Internal notes get an orange left border and an "Internal" badge. A hidden comment shows *Comment removed*. An edited one shows "edited by …".

### `CommentComposer.vue` (new)

- Props: `allowInternal`, `busy`. Event: `submit(body, visibility)`.
- It owns the unsent text and the Public / Internal choice. The switch only appears when `allowInternal` is true (staff).
- It does **not** clear itself when you press Send. If the save fails, your text must still be there. Instead it uses `defineExpose({ clear })`, and the parent calls `composer.value?.clear()` after a successful save. This is the one place a parent calls a child function, through a template `ref`.

### `KanbanColumn.vue` (new)

- Props: `status`, `tickets`. Events: `open(id)`, `move(id, status)`.
- Uses the browser's own drag-and-drop:
  - `draggable="true"` on each card.
  - `dragstart` stores the ticket id in `event.dataTransfer`.
  - `dragover.prevent` on the column. Without `preventDefault` the browser refuses the drop.
  - `drop` reads the id back and emits `move(id, this column's status)`. A drop on the column the card came from is ignored.
- It keeps only the hover look (`over`, `dragging`). It does not change the ticket. `InboxView` does that.

---

## 9. Views: the pages (`views/`)

### `LoginView.vue` and `RegisterView.vue`

Form fields are local to the page. On submit they call the auth store. On success they go to `homeRouteName(role)`, so staff land on the Inbox. A failure from the service (wrong password, duplicate email) shows as the store's `error` in a banner above the form.

Both pages check their fields before sending anything. `LoginView` uses `validateLogin` and `RegisterView` uses `validateRegister`, in the same way. Here is `RegisterView`:

- It owns `draft` (name, email, password), `fieldErrors`, and `tried`.
- The form has `novalidate`, which turns off the browser's own popup bubbles. Our messages appear instead, under each field (`.field-error`), and the input gets the red `invalid` border.
- `onSubmit` sets `tried`, runs `validateRegister`, and stops if there are errors. Only a clean draft reaches `auth.register`.
- `watch(draft, …)` checks again on every keystroke, but only once `tried` is true. Before the first submit the person is not nagged while typing. After it, a message disappears as soon as the field is fixed.
- Each input has `aria-invalid` and `aria-describedby` pointing at its message, so a screen reader reads the error with the field.

### `TicketListView.vue`: My tickets

- `loadTickets()` runs on mount.
- `tickets` is a computed that keeps only `requesterId === currentUser.id`. Staff load every ticket into the same store, and this page must still show only what *you* asked for.
- It owns `filters` and `page`. Changing a filter resets to page 1.
- Shows a table on wide screens and cards under 720px. Both are rendered, and CSS hides one.

### `NewTicketView.vue`

- Owns `draft` (from `emptyTicketDraft()`), `errors`, `imageName`, `submitting`, `serverError`.
- `onImage(file)` only checks the type and size. The prototype does not store the file.
- `onSubmit`: validate, then `store.addTicket(cleanDraft(draft))`, then go to the new ticket's page.

### `EditTicketView.vue` (new)

- Prop `id` comes from the URL. `watch(() => props.id, load, { immediate: true })` loads now and loads again if the id changes while the page is open.
- `load()` fetches the ticket and makes a draft with `draftFromTicket`.
- `allowed` is `canEditTicket(ticket, currentUser)`. If it's false, the page shows "Only open tickets can be edited." instead of the form.
- `onSubmit`: validate, then `store.editTicket`, then go back to the ticket. A `TicketError` from the service is shown as `serverError`.

### `TicketDetailView.vue`: the ticket page for every role (rewritten)

The same page serves requesters and staff. `staff = isStaff(currentUser.role)` switches parts on and off.

**Loading.** `load()` fetches the ticket and then its comments, both with the current user. `null` means "Ticket not found." That covers a missing ticket and a ticket you may not see, and the two look identical.

**Edit button.** It shows only when `canEditTicket` is true.

**Staff actions bar** (shown only when `staff`):

- `workAssignee` and `workStatus` are copies of the ticket's values that the selects change. `resetWork()` copies them again from the ticket.
- `workChanged` turns Save on only when something actually changed.
- `saveWork()` calls `ticketStore.setWork(...)`, puts the returned ticket on the page (it may now be In progress), and shows "Saved."

**Comments.**

- `canPost` is `canComment(ticket, user)`. When it is false (a requester on a Closed ticket), the composer is replaced by "This ticket is closed. Open a new ticket if you still need help."
- `allowedOn(comment)` is `canChangeComment(...)` and gives `CommentItem` its `canEdit` and `canHide`.
- `runComment(action)` is a small wrapper that every comment action goes through: it turns on `busy`, clears the error, runs the action, and shows any `TicketError`. This keeps the three handlers short.
- `onSubmit` adds the comment, pushes it onto the list, and clears the composer.
- `onSave` and `onHide` replace the changed comment in the list (`replace(updated)`).

### `InboxView.vue` (new)

- Only staff reach it (route `meta.staff`), and the store holds every ticket for them.
- `view` is `'list' | 'board'`, switched by the two joined buttons. `aria-pressed` marks the current one, and the CSS styles it from that attribute.
- **List:** the same filter, page, and table steps as My tickets, with `variant="inbox"`.
- **Board:** `columns` groups the tickets by status, one `KanbanColumn` each. `onMove(id, status)` calls `store.setWork(id, { assigneeId: <unchanged>, status })`. That's the same call the ticket page's Save makes, so a drag follows exactly the same rules as choosing a status. Because the store's `remember` updates the list, the card moves columns by itself.

### `StaffView.vue` and `NotFoundView.vue`

- Staff lists everyone and has "Make agent" for requesters (admin only).
- Not found offers "Back to inbox" for staff and "Back to my tickets" for a requester.

---

## 10. Four flows from start to finish

**Signing in as an agent**

1. `LoginView` → `auth.login`.
2. `services/auth.login` finds the account and saves the session.
3. `currentUser` is set, so `App.vue` switches to `AppShell`.
4. `router.push({ name: 'inbox' })`, and the guard allows it because the user is staff.
5. `InboxView` mounts and calls `loadTickets()`.
6. `fetchTickets(agent)` returns every ticket.

**A requester edits their open ticket**

1. On the detail page, `canEditTicket` is true, so the Edit button shows.
2. Going to `/tickets/1/edit`, `load()` fills the draft.
3. Typing in `TicketForm` emits `update:draft`, and `v-model:draft` replaces the view's draft.
4. Save runs `validateTicketDraft`, which passes, and then `store.editTicket`.
5. `updateTicket` checks `canEditTicket` again, saves to localStorage, and returns the presented ticket.
6. `remember` updates the list, and the page goes back to the ticket.

**An agent assigns a ticket and leaves an internal note**

1. In the actions bar, the agent picks an assignee and presses Save.
2. `setWork` runs. The ticket was `OPEN` and is now assigned, so it becomes `IN_PROGRESS`.
3. The agent switches the composer to Internal note, types, and sends.
4. `addComment(..., 'INTERNAL', agent)` saves the note, and the page pushes it onto the list.
5. When the requester opens the ticket, `fetchComments` filters the note out.

**A drag on the board**

1. `dragstart` stores the id.
2. `drop` on the Resolved column emits `move(4, 'RESOLVED')`.
3. `InboxView.onMove` calls `store.setWork(4, { assigneeId, status: 'RESOLVED' })`.
4. The service saves the change, and `remember` replaces ticket 4.
5. `columns` is computed again, so the card appears under Resolved.

---

## 11. Vue ideas used, in one place

| Idea | Where | In one sentence |
|---|---|---|
| `ref` | everywhere | a value Vue watches; read and write `.value` in script, and use it without `.value` in the template |
| `computed` | filters, columns, `canEdit` | a value worked out from other values, recalculated only when they change |
| writable `computed` (`get`/`set`) | `TicketForm.categoryId` | lets `v-model` translate between two shapes |
| `watch(..., { immediate: true })` | detail and edit pages | run `load()` now and again whenever the route id changes |
| `defineProps` / `defineEmits` | every component | the component's inputs and the events it can send |
| `v-model:draft` | `TicketForm` | short for `:draft="x" @update:draft="x = $event"` |
| `defineExpose` and a template `ref` | `CommentComposer.clear` | lets the parent call one function on the child |
| `storeToRefs` | views | takes values out of a store and keeps them reactive |
| `<slot />` | `AppShell` | where the parent's content is placed |
| route `meta` and `beforeEach` | router | marks pages and blocks visits that aren't allowed |
| lazy `import()` routes | router | a page's code loads only when it's first opened |
| `@click.stop`, `@submit.prevent`, `@dragover.prevent` | various | call `stopPropagation()` or `preventDefault()` for you |

---

## 12. If you rebuilt it from an empty folder

1. `npm create vue@latest` with TypeScript, Router, Pinia, and Vitest. Add `styles/theme.css` with the tokens and the shared classes (`.btn`, `.surface`, `.badge`, `.input`, `.table`).
2. **Types** first: `user.ts`, `ticket.ts`, `comment.ts`, `catalog.ts`.
3. **Mocks**: three users, a few tickets, comments, a category tree, and a tag tree.
4. **lib** functions, each with a unit test: `catalog`, `ticketList`, `labels`, `permissions`, `ticketForm`.
5. **Services**: `auth.ts` (session in localStorage), then `ticket.ts` with `readList`, `delay`, `actor` on every function, and `TicketError`.
6. **Stores**: `auth`, then `tickets` with `remember`.
7. **Router** with `meta` flags and the guard, then `App.vue` with the shell switch, then `AppShell`.
8. **Sign in and Register** (with `lib/authForm.ts` for their field checks), then **My tickets** (`TicketFilters`, `TicketTable`, `TicketCard`, `TicketPager`).
9. **`CatalogPicker`**, then **`TicketForm`**, then New ticket and Edit ticket on top of it.
10. **Ticket page**: details, then `CommentItem` and `CommentComposer`, then the staff actions bar.
11. **Inbox**: the list first (it reuses step 8), then `KanbanColumn` and the board.
12. Tests: `ticketRules.spec.ts` checks the rules through the service. `register.spec.ts` and `login.spec.ts` check the two auth forms. `App.spec.ts` checks the guard and the shell.

---

## 13. Check yourself

1. Why does `TicketForm` emit a new draft instead of setting `props.draft.title = …`?
2. A requester types `/tickets/6/edit` for a ticket that is In progress. What stops the save: the router, the view, or the service? (Answer: the view hides the form, and the service would refuse anyway. The router lets the page open.)
3. Why does `fetchTicket` return `null` for someone else's ticket instead of throwing "Forbidden"?
4. Why is the composer cleared by the parent and not by itself?
5. Why do internal notes not count when deciding whether a requester can still edit their comment?
6. Where would you change the code so that the real NestJS API is used? (Answer: only in `services/`. Swap each function body for a `fetch` with the Bearer token.)
