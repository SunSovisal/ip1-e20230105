// A category or tag node, as GET /categories and GET /tags return it
export interface CatalogNode {
  id: number
  name: string
  parentId: number | null
  active: boolean
}

// The category inside a ticket response: the node plus its full path
export interface CategoryRef extends CatalogNode {
  path: string // e.g. "Hardware / Laptop"
}

export interface CatalogOption {
  id: number
  label: string
}
