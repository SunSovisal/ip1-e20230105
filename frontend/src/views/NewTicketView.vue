<script setup lang="ts">
import TicketForm from '@/components/TicketForm.vue'
import {
  cleanDraft,
  emptyTicketDraft,
  validateTicketDraft,
  type TicketDraft,
  type TicketErrors,
} from '@/lib/ticketForm'
import { ApiError } from '@/services/http'
import { createTicket } from '@/services/ticket'
import { useAuthStore } from '@/stores/auth'
import { useCatalogStore } from '@/stores/catalog'
import { useDraftStore } from '@/stores/drafts'
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()
const catalog = useCatalogStore()
const drafts = useDraftStore()
const userId = useAuthStore().currentUser?.id

const DRAFT_KEY = 'ticket-new'
const draft = ref<TicketDraft>(drafts.take<TicketDraft>(userId, DRAFT_KEY) ?? emptyTicketDraft())
const errors = ref<TicketErrors>({})
const imageName = ref('')
const imageInvalid = ref(false)
const submitting = ref(false)
const serverError = ref('')

// only checked, the prototype does not store the file
function onImage(file: File | null) {
  imageName.value = file?.name ?? ''
  const allowed = ['image/png', 'image/jpeg', 'image/webp']
  imageInvalid.value = !!file && (!allowed.includes(file.type) || file.size > 2 * 1024 * 1024)
}

function validate() {
  const next = validateTicketDraft(draft.value)
  if (imageName.value && imageInvalid.value) {
    next.image = 'Use one png, jpg, jpeg, or webp file of at most 2 MB.'
  }
  errors.value = next
  return Object.keys(next).length === 0
}

async function onSubmit() {
  if (!validate()) return
  submitting.value = true
  serverError.value = ''
  try {
    const ticket = await createTicket(cleanDraft(draft.value))
    router.push({ name: 'ticket-detail', params: { id: ticket.id } })
  } catch (err) {
    if (err instanceof ApiError && err.status === 401 && userId) {
      drafts.keep(userId, DRAFT_KEY, draft.value)
    }
    serverError.value =
      err instanceof ApiError ? err.message : 'Could not create the ticket. Try again.'
  } finally {
    submitting.value = false
  }
}

onMounted(() => catalog.load())
</script>

<template>
  <main class="page">
    <div class="page-head">
      <div>
        <h1 class="page-title">New ticket</h1>
        <p class="muted">Say what is wrong and where. Staff will reply on the ticket.</p>
      </div>
    </div>
    <TicketForm
      v-model:draft="draft"
      mode="create"
      :categories="catalog.categories"
      :tags="catalog.tags"
      :errors="errors"
      :image-name="imageName"
      :submitting="submitting"
      :server-error="serverError || catalog.error"
      @image="onImage"
      @submit="onSubmit"
      @cancel="router.push({ name: 'tickets' })"
    />
  </main>
</template>
