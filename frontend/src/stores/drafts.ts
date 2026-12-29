import { defineStore } from 'pinia'
import { ref } from 'vue'

interface KeptDraft {
  userId: number
  key: string
  value: unknown
}

// text that was not saved because the token expired, given back after signing in again
export const useDraftStore = defineStore('drafts', () => {
  const kept = ref<KeptDraft | null>(null)

  function keep(userId: number, key: string, value: unknown) {
    kept.value = { userId, key, value }
  }

  function take<T>(userId: number | undefined, key: string): T | null {
    const found = kept.value
    if (!found || found.key !== key) return null
    kept.value = null
    return found.userId === userId ? (found.value as T) : null
  }

  return { keep, take }
})
