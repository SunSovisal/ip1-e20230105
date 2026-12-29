import { http } from '@/services/http'
import type { CatalogNode } from '@/types/catalog'

export async function fetchCategories(): Promise<CatalogNode[]> {
  return (await http.get<CatalogNode[]>('/categories')).data
}

export async function fetchTags(): Promise<CatalogNode[]> {
  return (await http.get<CatalogNode[]>('/tags')).data
}
