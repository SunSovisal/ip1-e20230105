<script setup lang="ts">
import KanbanColumn from '@/components/KanbanColumn.vue'
import TicketCard from '@/components/TicketCard.vue'
import TicketFilters from '@/components/TicketFilters.vue'
import TicketPager from '@/components/TicketPager.vue'
import TicketTable from '@/components/TicketTable.vue'
import { catalogOptions } from '@/lib/catalog'
import {
  emptyTicketFilters,
  matchesTicketFilters,
  pageCountFor,
  pageOf,
  TICKET_PAGE_SIZE,
  type TicketFilterValue,
} from '@/lib/ticketList'
import { categoryNodes } from '@/mock/categories'
import { tagNodes } from '@/mock/tags'
import { TICKET_STATUSES, TicketError } from '@/services/ticket'
import { useTicketStore } from '@/stores/tickets'
import type { TicketStatus } from '@/types/ticket'
import { storeToRefs } from 'pinia'
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

const store = useTicketStore()
// staff get every ticket in the store
const { tickets, loading, error } = storeToRefs(store)
const router = useRouter()

const view = ref<'list' | 'board'>('list')
const filters = ref<TicketFilterValue>(emptyTicketFilters())
const page = ref(1)
const moveError = ref('')

const categories = catalogOptions(categoryNodes)
const tags = catalogOptions(tagNodes)

const areas = computed(() =>
  [...new Set(tickets.value.map((ticket) => ticket.area).filter(Boolean) as string[])].sort(
    (a, b) => a.localeCompare(b),
  ),
)

const filtered = computed(() =>
  tickets.value.filter((ticket) => matchesTicketFilters(ticket, filters.value, categoryNodes)),
)
const pageCount = computed(() => pageCountFor(filtered.value.length, TICKET_PAGE_SIZE))
const pageTickets = computed(() => pageOf(filtered.value, page.value, TICKET_PAGE_SIZE))

function onFilters(value: TicketFilterValue) {
  filters.value = value
  page.value = 1
}

const columns = computed(() =>
  TICKET_STATUSES.map((status) => ({
    status,
    tickets: tickets.value.filter((ticket) => ticket.status === status),
  })),
)

// a drop is the same as picking that status on the ticket page
async function onMove(id: number, status: TicketStatus) {
  const ticket = tickets.value.find((item) => item.id === id)
  if (!ticket) return
  moveError.value = ''
  try {
    await store.setWork(id, { assigneeId: ticket.assignee?.id ?? null, status })
  } catch (err) {
    moveError.value = err instanceof TicketError ? err.message : 'Could not move the ticket.'
  }
}

function onOpen(id: number) {
  router.push({ name: 'ticket-detail', params: { id } })
}

onMounted(() => store.loadTickets())
</script>

<template>
  <main class="page" :class="{ wide: view === 'board' }">
    <div class="page-head">
      <div>
        <h1 class="page-title">Inbox</h1>
        <p v-if="!loading && !error" class="muted">
          <template v-if="view === 'list'">
            {{ filtered.length }} {{ filtered.length === 1 ? 'ticket' : 'tickets' }}
            <template v-if="filtered.length !== tickets.length">of {{ tickets.length }}</template>
          </template>
          <template v-else>
            {{ tickets.length }} tickets · drag a card to change its status
          </template>
        </p>
      </div>
      <div class="switch" role="group" aria-label="Inbox view">
        <button type="button" :aria-pressed="view === 'board'" @click="view = 'board'">
          Board
        </button>
        <button type="button" :aria-pressed="view === 'list'" @click="view = 'list'">List</button>
      </div>
    </div>

    <p v-if="error" class="banner banner-error">{{ error }}</p>
    <div v-else-if="loading" class="surface empty">Loading tickets…</div>

    <template v-else-if="view === 'list'">
      <div class="surface">
        <TicketFilters
          :value="filters"
          :categories="categories"
          :tags="tags"
          :areas="areas"
          @update:value="onFilters"
        />
        <div v-if="filtered.length === 0" class="empty">No tickets match these filters.</div>
        <template v-else>
          <div class="table-wrap">
            <TicketTable :tickets="pageTickets" variant="inbox" @open="onOpen" />
          </div>
          <div class="cards">
            <TicketCard
              v-for="ticket in pageTickets"
              :key="ticket.id"
              :ticket="ticket"
              show-requester
              @open="onOpen"
            />
          </div>
        </template>
      </div>
      <TicketPager :page="page" :page-count="pageCount" @change="page = $event" />
    </template>

    <template v-else>
      <p v-if="moveError" class="banner banner-error">{{ moveError }}</p>
      <div class="board">
        <KanbanColumn
          v-for="column in columns"
          :key="column.status"
          :status="column.status"
          :tickets="column.tickets"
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
  align-items: start;
}

@media (max-width: 900px) {
  .board {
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
