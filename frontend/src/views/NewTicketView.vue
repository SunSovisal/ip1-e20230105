<script setup lang="ts">
import TicketForm from '@/components/TicketForm.vue'
import {
  cleanDraft,
  emptyTicketDraft,
  validateTicketDraft,
  type TicketDraft,
  type TicketErrors,
} from '@/lib/ticketForm'
import { useTicketStore } from '@/stores/tickets'
import { ref } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()
const store = useTicketStore()

const draft = ref<TicketDraft>(emptyTicketDraft())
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
    const ticket = await store.addTicket(cleanDraft(draft.value))
    router.push({ name: 'ticket-detail', params: { id: ticket.id } })
  } catch {
    serverError.value = 'Could not create the ticket. Try again.'
  } finally {
    submitting.value = false
  }
}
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
      :errors="errors"
      :image-name="imageName"
      :submitting="submitting"
      :server-error="serverError"
      @image="onImage"
      @submit="onSubmit"
      @cancel="router.push({ name: 'tickets' })"
    />
  </main>
</template>
