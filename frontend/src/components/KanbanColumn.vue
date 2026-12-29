<script setup lang="ts">
import TicketCard from '@/components/TicketCard.vue'
import { statusLabel } from '@/lib/labels'
import type { TicketStatus, TicketSummary } from '@/types/ticket'
import { ref } from 'vue'

const props = defineProps<{
  status: TicketStatus
  tickets: TicketSummary[]
  total: number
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

// moving over a card inside the column is not leaving it
function onDragLeave(event: DragEvent) {
  const column = event.currentTarget as HTMLElement
  if (!column.contains(event.relatedTarget as Node | null)) over.value = false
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
    :class="[`column-${status.toLowerCase()}`, { over }]"
    :aria-label="statusLabel(status)"
    @dragover.prevent="over = true"
    @dragleave="onDragLeave"
    @drop.prevent="onDrop"
  >
    <header class="column-head">
      <span class="badge" :class="`status-${status.toLowerCase()}`">{{ statusLabel(status) }}</span>
      <span class="muted">{{ total }}</span>
    </header>
    <div class="column-body">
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
      <p v-else-if="total > tickets.length" class="muted none">
        Newest {{ tickets.length }} shown. Use the list for the rest.
      </p>
    </div>
  </section>
</template>

<style scoped>
.column {
  min-width: 0;
  min-height: 160px;
  background: var(--color-soft);
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius);
  overflow: hidden;
}

.column.over {
  background: var(--color-primary-soft);
  outline: 2px dashed var(--color-primary);
  outline-offset: -1px;
}

.column-open {
  --column-color: var(--status-open);
}

.column-in_progress {
  --column-color: var(--status-progress);
}

.column-resolved {
  --column-color: var(--status-resolved);
}

.column-closed {
  --column-color: var(--status-closed);
}

.column-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-3);
  background: color-mix(in srgb, var(--column-color) 14%, var(--color-sheet));
  border-bottom: 1px solid var(--color-line-strong);
}

.column-body {
  padding: var(--space-2);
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
