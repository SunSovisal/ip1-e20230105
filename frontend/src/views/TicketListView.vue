<script setup lang="ts">
import TicketPager from '@/components/TicketPager.vue'
import TicketCard from '@/components/TicketCard.vue'
import TicketFilters from '@/components/TicketFilters.vue'
import TicketTable from '@/components/TicketTable.vue'
import { useTicketPages } from '@/composables/useTicketPages'
import { catalogOptions } from '@/lib/catalog'
import { useCatalogStore } from '@/stores/catalog'
import { useTicketStore } from '@/stores/tickets'
import { storeToRefs } from 'pinia'
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'

const { tickets, total, pageCount, loading, error } = storeToRefs(useTicketStore())
const { filters, page, onFilters, onPage } = useTicketPages('mine')
const catalog = useCatalogStore()
const router = useRouter()

const categories = computed(() => catalogOptions(catalog.categories))
const tags = computed(() => catalogOptions(catalog.tags))

function onOpen(id: number) {
  router.push({ name: 'ticket-detail', params: { id } })
}

onMounted(() => catalog.load())
</script>

<template>
  <main class="page">
    <div class="page-head">
      <div>
        <h1 class="page-title">My tickets</h1>
        <p v-if="!loading && !error" class="muted">
          {{ total }} {{ total === 1 ? 'ticket' : 'tickets' }}
        </p>
      </div>
      <RouterLink class="btn btn-primary" :to="{ name: 'ticket-new' }">New ticket</RouterLink>
    </div>

    <div class="surface board">
      <TicketFilters
        :value="filters"
        :categories="categories"
        :tags="tags"
        @update:value="onFilters"
      />

      <p v-if="error || catalog.error" class="banner banner-error inset">
        {{ error || catalog.error }}
      </p>
      <div v-else-if="loading && tickets.length === 0" class="empty">Loading tickets…</div>
      <div v-else-if="tickets.length === 0" class="empty">No tickets match these filters.</div>
      <template v-else>
        <div class="table-wrap">
          <TicketTable :tickets="tickets" variant="mine" @open="onOpen" />
        </div>
        <div class="cards">
          <TicketCard v-for="ticket in tickets" :key="ticket.id" :ticket="ticket" @open="onOpen" />
        </div>
      </template>
    </div>

    <TicketPager v-if="!error" :page="page" :page-count="pageCount" @change="onPage" />
  </main>
</template>

<style scoped>
.inset {
  margin: var(--space-4);
}

.table-wrap {
  overflow-x: auto;
}

.cards {
  display: none;
}

@media (max-width: 720px) {
  .table-wrap {
    display: none;
  }

  .cards {
    display: block;
    padding: var(--space-3);
  }
}
</style>
