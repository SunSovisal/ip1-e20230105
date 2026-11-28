<script setup lang="ts">
import { dateLabel } from '@/lib/labels'
import type { Comment } from '@/types/comment'
import { ref } from 'vue'

const props = defineProps<{
  comment: Comment
  canEdit: boolean
  canHide: boolean
  busy?: boolean
}>()

const emit = defineEmits<{
  save: [id: number, body: string]
  hide: [id: number]
}>()

// only the editor state lives here, the comment belongs to the view
const editing = ref(false)
const draft = ref('')

function startEdit() {
  draft.value = props.comment.body ?? ''
  editing.value = true
}

function save() {
  if (!draft.value.trim()) return
  emit('save', props.comment.id, draft.value)
  editing.value = false
}
</script>

<template>
  <article class="comment" :class="{ internal: comment.visibility === 'INTERNAL' }">
    <p class="meta">
      <strong>{{ comment.author.name }}</strong>
      <span v-if="comment.visibility === 'INTERNAL'" class="badge status-in_progress"
        >Internal</span
      >
      <span class="muted">{{ dateLabel(comment.createdAt) }}</span>
      <span v-if="comment.editedBy && !comment.hidden" class="muted">
        · edited by {{ comment.editedBy.name }}
      </span>
      <span v-if="!editing && (canEdit || canHide)" class="tools">
        <button v-if="canEdit" class="btn-link" type="button" :disabled="busy" @click="startEdit">
          Edit
        </button>
        <button
          v-if="canHide"
          class="btn-link"
          type="button"
          :disabled="busy"
          @click="emit('hide', comment.id)"
        >
          Hide
        </button>
      </span>
    </p>
    <p v-if="comment.hidden" class="body removed muted">Comment removed</p>
    <form v-else-if="editing" class="editor" @submit.prevent="save">
      <label class="visually-hidden" :for="`edit-${comment.id}`">Edit comment</label>
      <textarea :id="`edit-${comment.id}`" v-model="draft" class="input" rows="3" />
      <div class="editor-actions">
        <button class="btn btn-small" type="button" @click="editing = false">Cancel</button>
        <button class="btn btn-primary btn-small" type="submit" :disabled="!draft.trim()">
          Save
        </button>
      </div>
    </form>
    <p v-else class="body">{{ comment.body }}</p>
  </article>
</template>

<style scoped>
.comment {
  border-top: 1px solid var(--color-line);
  padding: var(--space-4) 0 var(--space-3);
}

.internal {
  border-left: 3px solid var(--status-progress);
  padding-left: var(--space-3);
}

.meta {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-2);
  margin-bottom: var(--space-1);
  font-size: 14px;
}

.tools {
  display: flex;
  gap: var(--space-3);
  margin-left: auto;
}

.body {
  max-width: 65ch;
  white-space: pre-line;
}

.removed {
  font-style: italic;
}

.editor {
  display: grid;
  gap: var(--space-2);
  max-width: 65ch;
}

.editor textarea {
  resize: vertical;
}

.editor-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-2);
}

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
}
</style>
