<script setup lang="ts">
import CatalogPicker from '@/components/CatalogPicker.vue'
import { catalogPath, categoryIdForPath } from '@/lib/catalog'
import type { TicketDraft, TicketErrors } from '@/lib/ticketForm'
import { categoryNodes } from '@/mock/categories'
import { tagNodes } from '@/mock/tags'
import type { TicketPriority } from '@/types/ticket'
import { computed, ref } from 'vue'

// the view owns the draft, this form only shows it and emits changes
const props = defineProps<{
  draft: TicketDraft
  errors: TicketErrors
  mode: 'create' | 'edit'
  imageName?: string
  submitting?: boolean
  serverError?: string
}>()

const emit = defineEmits<{
  'update:draft': [draft: TicketDraft]
  submit: []
  cancel: []
  image: [file: File | null]
}>()

const priorities: { value: TicketPriority; label: string }[] = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
]

const imageInput = ref<HTMLInputElement | null>(null)

// emit a new draft with one field changed, never touch the prop
function set<K extends keyof TicketDraft>(key: K, value: TicketDraft[K]) {
  emit('update:draft', { ...props.draft, [key]: value })
}

function text(event: Event) {
  return (event.target as HTMLInputElement | HTMLTextAreaElement).value
}

// draft keeps the category path, the picker uses ids
const categoryId = computed<number | null>({
  get: () =>
    props.draft.categoryPath ? categoryIdForPath(props.draft.categoryPath, categoryNodes) : null,
  set: (id) => set('categoryPath', id == null ? '' : catalogPath(id, categoryNodes)),
})

function onImage(event: Event) {
  emit('image', (event.target as HTMLInputElement).files?.[0] ?? null)
}
</script>

<template>
  <form class="surface form" novalidate @submit.prevent="emit('submit')">
    <p v-if="serverError" class="banner banner-error">{{ serverError }}</p>
    <div class="field">
      <label class="label" for="title">Title</label>
      <input
        id="title"
        :value="draft.title"
        class="input"
        placeholder="e.g. Projector in J609 shows no signal"
        :class="{ invalid: errors.title }"
        @input="set('title', text($event))"
      />
      <p v-if="errors.title" class="field-error">{{ errors.title }}</p>
    </div>
    <div class="field">
      <label class="label" for="description">Description</label>
      <textarea
        id="description"
        :value="draft.description"
        class="input description"
        placeholder="What happened, what you expected, and what you already tried."
        :class="{ invalid: errors.description }"
        @input="set('description', text($event))"
      />
      <p v-if="errors.description" class="field-error">{{ errors.description }}</p>
    </div>
    <div class="row" :class="{ 'row-edit': mode === 'edit' }">
      <fieldset v-if="mode === 'create'" class="field plain">
        <legend class="label">Priority</legend>
        <div class="segmented">
          <label v-for="option in priorities" :key="option.value">
            <input
              type="radio"
              name="priority"
              :value="option.value"
              :checked="draft.priority === option.value"
              @change="set('priority', option.value)"
            />
            <span>{{ option.label }}</span>
          </label>
        </div>
      </fieldset>
      <div class="field">
        <label class="label" for="category">Category</label>
        <CatalogPicker
          id="category"
          v-model="categoryId"
          :nodes="categoryNodes"
          leaf-only
          :invalid="!!errors.categoryPath"
          placeholder="Choose a category"
        />
        <p v-if="errors.categoryPath" class="field-error">{{ errors.categoryPath }}</p>
      </div>
      <div class="field">
        <label class="label" for="area">Area <span class="muted">(optional)</span></label>
        <input
          id="area"
          :value="draft.area"
          class="input"
          placeholder="e.g. J609"
          :class="{ invalid: errors.area }"
          @input="set('area', text($event))"
        />
        <p v-if="errors.area" class="field-error">{{ errors.area }}</p>
      </div>
    </div>
    <div class="field">
      <label class="label" for="tags">Tags <span class="muted">(optional)</span></label>
      <CatalogPicker
        id="tags"
        :model-value="draft.tagIds"
        :nodes="tagNodes"
        multiple
        placeholder="Add tag…"
        @update:model-value="set('tagIds', $event as number[])"
      />
    </div>
    <div class="actions">
      <div v-if="mode === 'create'" class="attach">
        <label class="visually-hidden" for="image">Screenshot (optional)</label>
        <button
          class="btn btn-small"
          type="button"
          title="PNG, JPG, or WebP, up to 2 MB"
          aria-describedby="image-hint"
          @click="imageInput?.click()"
        >
          Attach screenshot
        </button>
        <span id="image-hint" class="muted file-name">{{
          imageName || 'Optional · PNG, JPG, WebP, 2 MB'
        }}</span>
        <input
          id="image"
          ref="imageInput"
          class="visually-hidden"
          type="file"
          tabindex="-1"
          accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
          @change="onImage"
        />
        <p v-if="errors.image" class="field-error">{{ errors.image }}</p>
      </div>
      <p v-else class="muted file-name">{{ imageName || 'No screenshot' }}</p>
      <div class="buttons">
        <button class="btn" type="button" @click="emit('cancel')">Cancel</button>
        <button class="btn btn-primary" type="submit" :disabled="submitting">
          <template v-if="mode === 'create'">{{
            submitting ? 'Creating…' : 'Create ticket'
          }}</template>
          <template v-else>{{ submitting ? 'Saving…' : 'Save changes' }}</template>
        </button>
      </div>
    </div>
  </form>
</template>

<style scoped>
.form {
  display: grid;
  gap: var(--space-4);
  max-width: 720px;
  padding: var(--space-5);
}

.row {
  display: grid;
  grid-template-columns: auto minmax(0, 1.5fr) minmax(0, 1fr);
  gap: var(--space-4);
  align-items: start;
}

.row-edit {
  grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
}

.plain {
  margin: 0;
  padding: 0;
  border: 0;
  min-width: 0;
}

.plain legend {
  padding: 0;
  margin-bottom: 6px;
}

.description {
  min-height: 110px;
  resize: vertical;
}

.segmented {
  display: flex;
}

.segmented label {
  flex: 1;
}

.segmented input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.segmented span {
  display: block;
  padding: 7px 10px;
  border: 1px solid var(--color-line-strong);
  margin-left: -1px;
  text-align: center;
  background: var(--color-sheet);
  cursor: pointer;
}

.segmented label:first-child span {
  margin-left: 0;
  border-radius: var(--radius-sm) 0 0 var(--radius-sm);
}

.segmented label:last-child span {
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
}

.segmented input:checked + span {
  position: relative;
  background: var(--color-primary-soft);
  border-color: var(--color-primary);
  color: var(--color-primary);
  font-weight: 600;
}

.segmented input:focus-visible + span {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
  position: relative;
}

.attach {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-3);
  min-width: 0;
}

.attach .field-error {
  flex-basis: 100%;
  margin: 0;
}

.file-name {
  font-size: 14px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 260px;
}

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding-top: var(--space-4);
  border-top: 1px solid var(--color-line);
}

.buttons {
  display: flex;
  gap: var(--space-2);
  margin-left: auto;
}

@media (max-width: 640px) {
  .row,
  .row-edit {
    grid-template-columns: 1fr;
  }
}
</style>
