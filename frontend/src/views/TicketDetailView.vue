<script setup lang="ts">
import CommentComposer from '@/components/CommentComposer.vue'
import CommentItem from '@/components/CommentItem.vue'
import { catalogPath } from '@/lib/catalog'
import { priorityLabel, statusLabel } from '@/lib/labels'
import { canComment, canEditTicket, isStaff, ownerOf } from '@/lib/permissions'
import { tagNodes } from '@/mock/tags'
import {
  addComment,
  editComment,
  fetchTicket,
  hideComment,
  listAssignees,
  TICKET_STATUSES,
  TicketError,
} from '@/services/ticket'
import { useAuthStore } from '@/stores/auth'
import { useTicketStore } from '@/stores/tickets'
import type { Comment, CommentVisibility } from '@/types/comment'
import type { TicketDetail, TicketStatus } from '@/types/ticket'
import { storeToRefs } from 'pinia'
import { computed, ref, watch } from 'vue'

const props = defineProps<{
  id: string
}>()

const { currentUser } = storeToRefs(useAuthStore())
const ticketStore = useTicketStore()

const ticket = ref<TicketDetail | null>(null)
const comments = ref<Comment[]>([])
const loading = ref(true)
const error = ref('')

const staff = computed(() => isStaff(currentUser.value?.role))

async function load() {
  const user = currentUser.value
  if (!user) return
  loading.value = true
  error.value = ''
  try {
    const id = Number(props.id)
    show(await fetchTicket(id, user))
    resetWork()
  } catch {
    error.value = 'Could not load this ticket.'
  } finally {
    loading.value = false
  }
}

// GET /tickets/:id includes the comments, so one answer fills the whole page
function show(detail: TicketDetail | null) {
  ticket.value = detail
  comments.value = detail?.comments ?? []
}

const tagLabels = computed(() =>
  (ticket.value?.tags ?? []).map((tag) => catalogPath(tag.id, tagNodes)).filter(Boolean),
)

const canEdit = computed(
  () =>
    !!ticket.value &&
    !!currentUser.value &&
    canEditTicket(ownerOf(ticket.value), currentUser.value),
)

// staff actions bar
const assignees = listAssignees()
const workAssignee = ref<number | null>(null)
const workStatus = ref<TicketStatus>('OPEN')
const workSaving = ref(false)
const workMessage = ref('')
const workError = ref('')

function resetWork() {
  workAssignee.value = ticket.value?.assignee?.id ?? null
  workStatus.value = ticket.value?.status ?? 'OPEN'
}

const workChanged = computed(
  () =>
    !!ticket.value &&
    (workAssignee.value !== (ticket.value.assignee?.id ?? null) ||
      workStatus.value !== ticket.value.status),
)

async function saveWork() {
  if (!ticket.value) return
  workSaving.value = true
  workMessage.value = ''
  workError.value = ''
  try {
    show(
      await ticketStore.setWork(ticket.value.id, {
        assigneeId: workAssignee.value,
        status: workStatus.value,
      }),
    )
    resetWork()
    workMessage.value = 'Saved.'
  } catch (err) {
    workError.value = err instanceof TicketError ? err.message : 'Could not save.'
  } finally {
    workSaving.value = false
  }
}

const composer = ref<InstanceType<typeof CommentComposer> | null>(null)
const canPost = computed(
  () =>
    !!ticket.value && !!currentUser.value && canComment(ownerOf(ticket.value), currentUser.value),
)
const commentBusy = ref(false)
const commentError = ref('')

// a new comment can lock older ones (canEdit), so reload the thread after each change
async function reloadComments() {
  if (!ticket.value || !currentUser.value) return
  show(await fetchTicket(ticket.value.id, currentUser.value))
}

async function runComment(action: () => Promise<void>) {
  commentBusy.value = true
  commentError.value = ''
  try {
    await action()
  } catch (err) {
    commentError.value = err instanceof TicketError ? err.message : 'Could not save the comment.'
  } finally {
    commentBusy.value = false
  }
}

function onSubmit(body: string, visibility: CommentVisibility) {
  return runComment(async () => {
    if (!ticket.value || !currentUser.value) return
    await addComment(ticket.value.id, body, visibility, currentUser.value)
    composer.value?.clear()
    await reloadComments()
  })
}

function onSave(id: number, body: string) {
  return runComment(async () => {
    if (!currentUser.value) return
    await editComment(id, body, currentUser.value)
    await reloadComments()
  })
}

function onHide(id: number) {
  return runComment(async () => {
    if (!currentUser.value) return
    await hideComment(id, currentUser.value)
    await reloadComments()
  })
}

watch(() => props.id, load, { immediate: true })
</script>

<template>
  <main class="page detail">
    <RouterLink v-if="staff" class="back" :to="{ name: 'inbox' }">← Inbox</RouterLink>
    <RouterLink v-else class="back" :to="{ name: 'tickets' }">← My tickets</RouterLink>
    <div v-if="loading" class="surface empty">Loading ticket…</div>
    <p v-else-if="error" class="banner banner-error">{{ error }}</p>
    <p v-else-if="!ticket" class="banner banner-error">Ticket not found.</p>
    <template v-else>
      <form v-if="staff" class="surface work" @submit.prevent="saveWork">
        <div class="field">
          <label class="label" for="assignee">Assignee</label>
          <select id="assignee" v-model="workAssignee" class="input">
            <option :value="null">Unassigned</option>
            <option v-for="person in assignees" :key="person.id" :value="person.id">
              {{ person.name }}{{ person.id === currentUser?.id ? ' (me)' : '' }}
            </option>
          </select>
        </div>
        <div class="field">
          <label class="label" for="status">Status</label>
          <select id="status" v-model="workStatus" class="input">
            <option v-for="status in TICKET_STATUSES" :key="status" :value="status">
              {{ statusLabel(status) }}
            </option>
          </select>
        </div>
        <button class="btn btn-primary" type="submit" :disabled="workSaving || !workChanged">
          {{ workSaving ? 'Saving…' : 'Save' }}
        </button>
        <p v-if="workError" class="field-error work-note">{{ workError }}</p>
        <p v-else-if="workMessage && !workChanged" class="muted work-note">{{ workMessage }}</p>
      </form>

      <section class="surface panel">
        <div class="head">
          <p class="muted mono">#{{ ticket.id }}</p>
          <RouterLink
            v-if="canEdit"
            class="btn btn-small"
            :to="{ name: 'ticket-edit', params: { id: ticket.id } }"
          >
            Edit
          </RouterLink>
        </div>
        <h1 class="page-title">{{ ticket.title }}</h1>
        <div class="badges">
          <span class="badge" :class="`status-${ticket.status.toLowerCase()}`">
            {{ statusLabel(ticket.status) }}
          </span>
          <span class="dot" aria-hidden="true">·</span>
          <span class="priority" :class="`priority-${ticket.priority.toLowerCase()}`">
            {{ priorityLabel(ticket.priority) }} priority
          </span>
        </div>
        <dl class="meta">
          <template v-if="staff">
            <dt>Requester</dt>
            <dd>
              {{ ticket.requester.name }} <span class="muted">{{ ticket.requester.email }}</span>
            </dd>
          </template>
          <dt>Category</dt>
          <dd>{{ ticket.category.path }}</dd>
          <dt>Tags</dt>
          <dd>
            <template v-if="tagLabels.length">{{ tagLabels.join(', ') }}</template>
            <span v-else class="muted">None</span>
          </dd>
          <dt>Area</dt>
          <dd>
            <template v-if="ticket.area">{{ ticket.area }}</template>
            <span v-else class="muted">Not given</span>
          </dd>
          <dt>Assignee</dt>
          <dd>
            <template v-if="ticket.assignee">{{ ticket.assignee.name }}</template>
            <span v-else class="muted">Unassigned</span>
          </dd>
        </dl>
        <p class="prose">{{ ticket.description }}</p>
      </section>

      <section class="surface panel">
        <h2>
          Comments <span class="muted">{{ comments.length }}</span>
        </h2>
        <p v-if="commentError" class="banner banner-error">{{ commentError }}</p>
        <p v-if="comments.length === 0" class="muted none">No comments yet.</p>
        <CommentItem
          v-for="comment in comments"
          :key="comment.id"
          :comment="comment"
          :can-edit="comment.canEdit"
          :can-hide="comment.canEdit"
          :busy="commentBusy"
          @save="onSave"
          @hide="onHide"
        />
        <CommentComposer
          v-if="canPost"
          ref="composer"
          :allow-internal="staff"
          :busy="commentBusy"
          @submit="onSubmit"
        />
        <p v-else class="muted closed-note">
          This ticket is closed. Open a new ticket if you still need help.
        </p>
      </section>
    </template>
  </main>
</template>

<style scoped>
.detail {
  max-width: 800px;
}

.back {
  display: inline-block;
  margin-bottom: var(--space-4);
  font-size: 14px;
  color: var(--color-muted);
  text-decoration: none;
}

.back:hover {
  color: var(--color-primary);
}

.work {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--space-3);
  padding: var(--space-4);
  margin-bottom: var(--space-4);
}

.work .field {
  min-width: 180px;
}

.work-note {
  flex-basis: 100%;
  margin: 0;
}

.panel {
  padding: var(--space-5);
  margin-bottom: var(--space-4);
}

.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.badges {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin: var(--space-2) 0 var(--space-5);
}

.dot {
  color: var(--color-line-strong);
}

.meta {
  display: grid;
  grid-template-columns: 120px 1fr;
  gap: var(--space-2) var(--space-3);
  margin: 0 0 var(--space-4);
  padding-bottom: var(--space-4);
  border-bottom: 1px solid var(--color-line);
  font-size: 14px;
}

dt {
  color: var(--color-muted);
}

dd {
  margin: 0;
}

.prose {
  max-width: 65ch;
  white-space: pre-line;
}

h2 {
  font-size: 16px;
  font-weight: 600;
  margin-bottom: var(--space-2);
}

h2 .muted {
  font-weight: 400;
  margin-left: 4px;
}

.closed-note {
  border-top: 1px solid var(--color-line);
  padding-top: var(--space-4);
  margin-top: var(--space-2);
}

.none {
  padding: var(--space-2) 0;
}
</style>
