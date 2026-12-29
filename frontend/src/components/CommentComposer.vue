<script setup lang="ts">
import type { CommentVisibility } from '@/types/comment'
import { ref } from 'vue'

export interface CommentDraft {
  body: string
  visibility: CommentVisibility
}

const props = defineProps<{
  allowInternal: boolean
  busy?: boolean
  initial?: CommentDraft | null
}>()

const emit = defineEmits<{
  submit: [body: string, visibility: CommentVisibility]
}>()

// unsent text and the Public / Internal choice live here
const body = ref(props.initial?.body ?? '')
const visibility = ref<CommentVisibility>(props.initial?.visibility ?? 'PUBLIC')

function send() {
  if (!body.value.trim()) return
  emit('submit', body.value, visibility.value)
}

// the view clears it after a save, so a failed send keeps the text
function clear() {
  body.value = ''
  visibility.value = 'PUBLIC'
}

defineExpose({ clear })
</script>

<template>
  <form class="composer" @submit.prevent="send">
    <div v-if="allowInternal" class="kind" role="radiogroup" aria-label="Who can see it">
      <label>
        <input v-model="visibility" type="radio" name="visibility" value="PUBLIC" />
        <span>Public reply</span>
      </label>
      <label>
        <input v-model="visibility" type="radio" name="visibility" value="INTERNAL" />
        <span>Internal note</span>
      </label>
    </div>
    <label class="label" for="new-comment">
      {{ visibility === 'INTERNAL' ? 'Internal note (staff only)' : 'Add a comment' }}
    </label>
    <textarea
      id="new-comment"
      v-model="body"
      class="input"
      :class="{ note: visibility === 'INTERNAL' }"
      rows="3"
      :placeholder="
        visibility === 'INTERNAL' ? 'Only agents and admins see this.' : 'Write a reply…'
      "
    />
    <div class="send">
      <button class="btn btn-primary" type="submit" :disabled="busy || !body.trim()">
        {{ busy ? 'Sending…' : visibility === 'INTERNAL' ? 'Add note' : 'Send' }}
      </button>
    </div>
  </form>
</template>

<style scoped>
.composer {
  display: grid;
  gap: var(--space-2);
  border-top: 1px solid var(--color-line);
  padding-top: var(--space-4);
  margin-top: var(--space-2);
}

textarea {
  resize: vertical;
}

.note {
  border-left: 3px solid var(--status-progress);
}

.kind {
  display: flex;
  width: max-content;
}

.kind input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.kind span {
  display: block;
  padding: 4px 12px;
  border: 1px solid var(--color-line-strong);
  margin-left: -1px;
  font-size: 13px;
  background: var(--color-sheet);
  cursor: pointer;
}

.kind label:first-child span {
  margin-left: 0;
  border-radius: var(--radius-sm) 0 0 var(--radius-sm);
}

.kind label:last-child span {
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
}

.kind input:checked + span {
  position: relative;
  background: var(--color-primary-soft);
  border-color: var(--color-primary);
  color: var(--color-primary);
  font-weight: 600;
}

.kind input:focus-visible + span {
  position: relative;
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}

.send {
  display: flex;
  justify-content: flex-end;
}
</style>
