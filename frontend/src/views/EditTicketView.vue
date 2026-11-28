<script setup lang="ts">
import TicketForm from '@/components/TicketForm.vue'
import { statusLabel } from '@/lib/labels'
import { canEditTicket, ownerOf } from '@/lib/permissions'
import {
  cleanDraft,
  draftFromTicket,
  validateTicketDraft,
  type TicketDraft,
  type TicketErrors,
} from '@/lib/ticketForm'
import { fetchTicket, TicketError } from '@/services/ticket'
import { useAuthStore } from '@/stores/auth'
import { useTicketStore } from '@/stores/tickets'
import type { TicketDetail } from '@/types/ticket'
import { storeToRefs } from 'pinia'
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

const props = defineProps<{
  id: string
}>()

const router = useRouter()
const store = useTicketStore()
const { currentUser } = storeToRefs(useAuthStore())

const ticket = ref<TicketDetail | null>(null)
const draft = ref<TicketDraft | null>(null)
const errors = ref<TicketErrors>({})
const loading = ref(true)
const submitting = ref(false)
const serverError = ref('')

const allowed = computed(
  () =>
    !!ticket.value &&
    !!currentUser.value &&
    canEditTicket(ownerOf(ticket.value), currentUser.value),
)

async function load() {
  loading.value = true
  ticket.value = currentUser.value ? await fetchTicket(Number(props.id), currentUser.value) : null
  draft.value = ticket.value ? draftFromTicket(ticket.value) : null
  errors.value = {}
  loading.value = false
}

function backToTicket() {
  router.push({ name: 'ticket-detail', params: { id: props.id } })
}

async function onSubmit() {
  if (!draft.value) return
  errors.value = validateTicketDraft(draft.value)
  if (Object.keys(errors.value).length > 0) return
  submitting.value = true
  serverError.value = ''
  try {
    await store.editTicket(Number(props.id), cleanDraft(draft.value))
    backToTicket()
  } catch (err) {
    serverError.value =
      err instanceof TicketError ? err.message : 'Could not save the ticket. Try again.'
  } finally {
    submitting.value = false
  }
}

watch(() => props.id, load, { immediate: true })
</script>

<template>
  <main class="page">
    <RouterLink class="back" :to="{ name: 'ticket-detail', params: { id } }"
      >← Back to ticket</RouterLink
    >
    <div v-if="loading" class="surface empty">Loading ticket…</div>
    <p v-else-if="!ticket" class="banner banner-error">Ticket not found.</p>
    <template v-else>
      <div class="page-head">
        <div>
          <p class="muted mono">#{{ ticket.id }}</p>
          <h1 class="page-title">
            Edit ticket
            <span class="badge" :class="`status-${ticket.status.toLowerCase()}`">
              {{ statusLabel(ticket.status) }}
            </span>
          </h1>
        </div>
      </div>
      <p v-if="!allowed" class="banner banner-error">Only open tickets can be edited.</p>
      <TicketForm
        v-else-if="draft"
        v-model:draft="draft"
        mode="edit"
        :errors="errors"
        :submitting="submitting"
        :server-error="serverError"
        @submit="onSubmit"
        @cancel="backToTicket"
      />
    </template>
  </main>
</template>

<style scoped>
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

.page-title {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.page-title .badge {
  font-weight: 400;
}
</style>
