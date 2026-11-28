import {
  createTicket,
  fetchTickets,
  TicketError,
  updateTicket,
  updateTicketWork,
  type NewTicketInput,
  type TicketEditInput,
  type TicketWorkInput,
} from '@/services/ticket'
import { useAuthStore } from '@/stores/auth'
import type { TicketSummary } from '@/types/ticket'
import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useTicketStore = defineStore('tickets', () => {
  const tickets = ref<TicketSummary[]>([])
  const loading = ref(false)
  const error = ref('')
  const auth = useAuthStore()

  function actor() {
    if (!auth.currentUser) throw new TicketError('Sign in first.')
    return auth.currentUser
  }

  // replace the ticket with the same id, or add it
  function remember<T extends TicketSummary>(ticket: T): T {
    const index = tickets.value.findIndex((item) => item.id === ticket.id)
    if (index === -1) tickets.value.push(ticket)
    else tickets.value[index] = ticket
    return ticket
  }

  async function loadTickets() {
    loading.value = true
    error.value = ''
    try {
      tickets.value = await fetchTickets(actor())
    } catch {
      error.value = 'Could not load tickets.'
    } finally {
      loading.value = false
    }
  }

  async function addTicket(input: NewTicketInput) {
    return remember(await createTicket(input, actor()))
  }

  async function editTicket(id: number, input: TicketEditInput) {
    return remember(await updateTicket(id, input, actor()))
  }

  async function setWork(id: number, input: TicketWorkInput) {
    return remember(await updateTicketWork(id, input, actor()))
  }

  return { tickets, loading, error, loadTickets, addTicket, editTicket, setWork }
})
