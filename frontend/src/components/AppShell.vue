<script setup lang="ts">
import logo from '@/assets/logo.png'
import { homeRouteName, isStaff } from '@/lib/permissions'
import type { Role } from '@/types/user'
import { computed } from 'vue'
import { useRoute } from 'vue-router'

const props = defineProps<{
  user: { name: string; role: Role }
}>()

const emit = defineEmits<{
  signOut: []
}>()

const route = useRoute()

const links = computed(() => {
  if (!isStaff(props.user.role)) {
    return [
      { name: 'tickets', label: 'My tickets' },
      { name: 'ticket-new', label: 'New ticket' },
    ]
  }
  const inbox = { name: 'inbox', label: 'Inbox' }
  return props.user.role === 'ADMIN' ? [inbox, { name: 'users', label: 'Users' }] : [inbox]
})

// an open ticket belongs to the list it came from
const current = computed(() =>
  route.name === 'ticket-detail' || route.name === 'ticket-edit'
    ? homeRouteName(props.user.role)
    : route.name,
)

const roleLabel = computed(() => {
  if (props.user.role === 'AGENT') return 'Agent'
  if (props.user.role === 'ADMIN') return 'Admin'
  return 'Requester'
})
</script>

<template>
  <header class="topbar">
    <div class="inner">
      <RouterLink class="brand" :to="{ name: homeRouteName(user.role) }">
        <img class="logo" :src="logo" alt="" width="44" height="44" />
        <span>
          <strong>Helpdesk</strong>
          <span class="school">Institut de Technologie du Cambodge</span>
        </span>
      </RouterLink>
      <nav class="tabs" aria-label="Main">
        <RouterLink
          v-for="link in links"
          :key="link.name"
          class="tab"
          :class="{ current: link.name === current }"
          :to="{ name: link.name }"
        >
          {{ link.label }}
        </RouterLink>
      </nav>
      <div class="user">
        <span class="who">
          <strong>{{ user.name }}</strong>
          <!-- the seeded admin is named Admin, once is enough -->
          <span v-if="user.name !== roleLabel">{{ roleLabel }}</span>
        </span>
        <button class="signout" type="button" @click="emit('signOut')">Sign out</button>
      </div>
    </div>
  </header>
  <slot />
</template>

<style scoped>
.topbar {
  background: var(--color-bar);
  color: var(--color-bar-text);
  font-size: 14px;
}

/* same width and side padding as .page, so the logo sits above the page title */
.inner {
  display: flex;
  align-items: stretch;
  gap: var(--space-6);
  max-width: var(--page-max);
  min-height: 68px;
  margin: 0 auto;
  padding: 0 var(--space-5);
}

.brand {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--space-3);
  color: inherit;
  text-decoration: none;
}

.brand strong,
.who strong {
  display: block;
  color: #fff;
  line-height: 1.3;
}

.brand strong {
  font-size: 17px;
  font-weight: 650;
}

.school {
  font-size: 12.5px;
}

.logo {
  flex: none;
  border-radius: 50%;
  background: #fff;
}

.tabs {
  display: flex;
  align-items: flex-end;
  gap: var(--space-1);
}

.tab {
  position: relative;
  padding: 10px var(--space-4);
  border-radius: var(--radius) var(--radius) 0 0;
  color: var(--color-bar-text);
  font-size: 15px;
  text-decoration: none;
}

.tab:hover {
  background: var(--color-bar-hover);
  color: #fff;
}

/* the page's own colour, so the tab and the page read as one sheet */
.tab.current {
  background: var(--color-paper);
  color: var(--color-primary);
  font-weight: 600;
}

.tab.current::before,
.tab.current::after {
  content: '';
  position: absolute;
  bottom: 0;
  width: var(--radius);
  height: var(--radius);
}

.tab.current::before {
  right: 100%;
  background: radial-gradient(circle at 0 0, transparent var(--radius), var(--color-paper) 0);
}

.tab.current::after {
  left: 100%;
  background: radial-gradient(circle at 100% 0, transparent var(--radius), var(--color-paper) 0);
}

.user {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-4);
  flex: 1;
  min-width: 0;
}

.who {
  min-width: 0;
  font-size: 12.5px;
  text-align: right;
}

.who strong {
  overflow: hidden;
  font-size: 14px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.signout {
  flex: none;
  border: 0;
  border-radius: var(--radius-sm);
  padding: 7px 14px;
  background: var(--color-bar-hover);
  color: #fff;
  white-space: nowrap;
  cursor: pointer;
}

.signout:hover {
  background: #fff;
  color: var(--color-primary);
}

.brand:focus-visible,
.tab:focus-visible,
.signout:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 2px;
}

.tab.current:focus-visible {
  outline-color: var(--color-primary);
  outline-offset: -4px;
}

@media (max-width: 860px) {
  .school {
    display: none;
  }
}

@media (max-width: 720px) {
  .inner {
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-4);
    min-height: 0;
    padding: var(--space-2) var(--space-4) 0;
  }

  .tabs {
    order: 3;
    width: 100%;
  }
}
</style>
