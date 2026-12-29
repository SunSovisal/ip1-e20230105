import { fetchCategories, fetchTags } from '@/services/catalog'
import { ApiError } from '@/services/http'
import type { CatalogNode } from '@/types/catalog'
import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useCatalogStore = defineStore('catalog', () => {
  const categories = ref<CatalogNode[]>([])
  const tags = ref<CatalogNode[]>([])
  const error = ref('')

  async function load() {
    error.value = ''
    try {
      const [nextCategories, nextTags] = await Promise.all([fetchCategories(), fetchTags()])
      categories.value = nextCategories
      tags.value = nextTags
    } catch (err) {
      error.value = err instanceof ApiError ? err.message : 'Could not load categories and tags.'
    }
  }

  return { categories, tags, error, load }
})
