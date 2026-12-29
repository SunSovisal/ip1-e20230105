import { clearSession } from '@/services/session'
import { useAuthStore } from '@/stores/auth'
import { useTicketStore } from '@/stores/tickets'
import { useRouter, type LocationQueryRaw } from 'vue-router'

export function useSignOut() {
  const auth = useAuthStore()
  const tickets = useTicketStore()
  const router = useRouter()

  return async (query: LocationQueryRaw = {}) => {
    clearSession()
    // redirect before currentUser is null, or the open page is drawn again without a user
    await router.push({ name: 'login', query })
    auth.currentUser = null
    tickets.forgetLists()
  }
}
