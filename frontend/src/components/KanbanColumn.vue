<script setup lang="ts">
import TicketCard from '@/components/TicketCard.vue'
import { statusLabel } from '@/lib/labels'
import type { TicketStatus, TicketSummary } from '@/types/ticket'
import { ref } from 'vue'

const props = defineProps<{
  status: TicketStatus
  tickets: TicketSummary[]
}>()

const emit = defineEmits<{
  open: [id: number]
  move: [id: number, status: TicketStatus]
}>()

// only the hover look lives here, InboxView owns the status
const over = ref(false)
const dragging = ref<number | null>(null)

function onDragStart(event: DragEvent, id: number) {
  dragging.value = id
  event.dataTransfer?.setData('text/plain', String(id))
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
}

function onDrop(event: DragEvent) {
  over.value = false
  const id = Number(event.dataTransfer?.getData('text/plain'))
  if (!id) return
  // same column, nothing to do
  if (props.tickets.some((ticket) => ticket.id === id)) return
  emit('move', id, props.status)
}
</script>

<template>
  <section
    class="column"
    :class="{ over }"
    :aria-label="statusLabel(status)"
    @dragover.prevent="over = true"
    @dragleave="over = false"
    @drop.prevent="onDrop"
  >
    <header class="column-head">
      <span class="badge" :class="`status-${status.toLowerCase()}`">{{ statusLabel(status) }}</span>
      <span class="muted">{{ tickets.length }}</span>
    </header>
    <div
      v-for="ticket in tickets"
      :key="ticket.id"
      class="drag"
      :class="{ dragging: dragging === ticket.id }"
      draggable="true"
      @dragstart="onDragStart($event, ticket.id)"
      @dragend="dragging = null"
    >
      <TicketCard :ticket="ticket" show-requester @open="emit('open', $event)" />
    </div>
    <p v-if="tickets.length === 0" class="muted none">No tickets</p>
  </section>
</template>

<style scoped>
.column {
  min-width: 0;
  min-height: 160px;
  padding: var(--space-2);
  background: var(--color-soft);
  border: 1px dashed transparent;
  border-radius: var(--radius);
}

.column.over {
  border-color: var(--color-primary);
}

.column-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-1) var(--space-2) var(--space-2);
}

.drag {
  cursor: grab;
}

.drag.dragging {
  opacity: 0.9;
  box-shadow: var(--shadow);
}

.none {
  padding: var(--space-3) var(--space-2);
  font-size: 13px;
}
</style>
