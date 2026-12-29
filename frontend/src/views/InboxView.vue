<script setup lang="ts">
import KanbanColumn from '@/components/KanbanColumn.vue'
import TicketCard from '@/components/TicketCard.vue'
import TicketFilters from '@/components/TicketFilters.vue'
import TicketPager from '@/components/TicketPager.vue'
import TicketTable from '@/components/TicketTable.vue'
import { useTicketPages } from '@/composables/useTicketPages'
import { catalogOptions } from '@/lib/catalog'
import { ApiError } from '@/services/http'
import { updateTicketWork } from '@/services/ticket'
import { useCatalogStore } from '@/stores/catalog'
import { useTicketStore } from '@/stores/tickets'
import type { TicketStatus } from '@/types/ticket'
import { storeToRefs } from 'pinia'
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

const store = useTicketStore()
const { tickets, total, pageCount, loading, error, columns, boardError } = storeToRefs(store)
const { filters, page, load, onFilters, onPage } = useTicketPages('all')
const catalog = useCatalogStore()
const router = useRouter()

// remembered in the browser, so it is the same after opening a ticket or a refresh
const VIEW_KEY = 'helpdesk.inboxView'
const view = ref<'list' | 'board'>(localStorage.getItem(VIEW_KEY) === 'board' ? 'board' : 'list')
const moveError = ref('')

const categories = computed(() => catalogOptions(catalog.categories))
const tags = computed(() => catalogOptions(catalog.tags))

const boardTotal = computed(() => columns.value.reduce((sum, column) => sum + column.total, 0))

// the other view may have changed tickets, so load again on every switch
watch(view, (next) => {
  localStorage.setItem(VIEW_KEY, next)
  return next === 'board' ? store.loadBoard() : load()
})

// a drop is the same as picking that status on the ticket page
async function onMove(id: number, status: TicketStatus) {
  moveError.value = ''
  try {
    await updateTicketWork(id, { status })
  } catch (err) {
    moveError.value = err instanceof ApiError ? err.message : 'Could not move the ticket.'
  }
  await store.loadBoard()
}

function onOpen(id: number) {
  router.push({ name: 'ticket-detail', params: { id } })
}

onMounted(() => {
  catalog.load()
  if (view.value === 'board') store.loadBoard()
})
</script>

<template>
  <main class="page" :class="{ wide: view === 'board' }">
    <div class="page-head">
      <div>
        <h1 class="page-title">Inbox</h1>
        <p v-if="view === 'board'" class="muted">
          <template v-if="columns.length">
            {{ boardTotal }} {{ boardTotal === 1 ? 'ticket' : 'tickets' }} · drag a card to change
            its status
          </template>
        </p>
        <p v-else-if="!loading && !error" class="muted">
          {{ total }} {{ total === 1 ? 'ticket' : 'tickets' }}
        </p>
      </div>
      <div class="switch" role="group" aria-label="Inbox view">
        <button type="button" :aria-pressed="view === 'board'" @click="view = 'board'">
          Board
        </button>
        <button type="button" :aria-pressed="view === 'list'" @click="view = 'list'">List</button>
      </div>
    </div>

    <template v-if="view === 'list'">
      <p v-if="error || catalog.error" class="banner banner-error">{{ error || catalog.error }}</p>
      <div class="surface">
        <TicketFilters
          :value="filters"
          :categories="categories"
          :tags="tags"
          @update:value="onFilters"
        />
        <div v-if="loading && tickets.length === 0" class="empty">Loading tickets…</div>
        <div v-else-if="tickets.length === 0" class="empty">No tickets match these filters.</div>
        <template v-else>
          <div class="table-wrap">
            <TicketTable :tickets="tickets" variant="inbox" @open="onOpen" />
          </div>
          <div class="cards">
            <TicketCard
              v-for="ticket in tickets"
              :key="ticket.id"
              :ticket="ticket"
              show-requester
              @open="onOpen"
            />
          </div>
        </template>
      </div>
      <TicketPager :page="page" :page-count="pageCount" @change="onPage" />
    </template>

    <template v-else>
      <p v-if="moveError || boardError" class="banner banner-error">
        {{ moveError || boardError }}
      </p>
      <div v-if="columns.length === 0 && !boardError" class="surface empty">Loading tickets…</div>
      <div v-else class="board">
        <KanbanColumn
          v-for="column in columns"
          :key="column.status"
          :status="column.status"
          :tickets="column.tickets"
          :total="column.total"
          @open="onOpen"
          @move="onMove"
        />
      </div>
    </template>
  </main>
</template>

<style scoped>
.wide {
  max-width: 1280px;
}

.switch {
  display: flex;
}

.switch button {
  padding: 6px 14px;
  border: 1px solid var(--color-line-strong);
  margin-left: -1px;
  background: var(--color-sheet);
  font-size: 14px;
  cursor: pointer;
}

.switch button:first-child {
  margin-left: 0;
  border-radius: var(--radius-sm) 0 0 var(--radius-sm);
}

.switch button:last-child {
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
}

.switch button[aria-pressed='true'] {
  position: relative;
  background: var(--color-primary-soft);
  border-color: var(--color-primary);
  color: var(--color-primary);
  font-weight: 600;
}

.switch button:focus-visible {
  position: relative;
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}

.banner {
  margin-bottom: var(--space-4);
}

.table-wrap {
  overflow-x: auto;
}

.cards {
  display: none;
}

.board {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--space-3);
  /* fills the window under the page head, so an almost empty column is still easy to drop on */
  min-height: calc(100vh - 220px);
}

@media (max-width: 900px) {
  .board {
    min-height: 0;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 720px) {
  .table-wrap {
    display: none;
  }

  .cards {
    display: block;
    padding: var(--space-3);
  }

  .board {
    grid-template-columns: 1fr;
  }
}
</style>
