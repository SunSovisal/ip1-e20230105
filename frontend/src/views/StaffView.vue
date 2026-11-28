<script setup lang="ts">
import { useAuthStore } from '@/stores/auth'
import type { User } from '@/types/user'
import { onMounted, ref } from 'vue'

const auth = useAuthStore()
const people = ref<User[]>([])
const error = ref('')
const notice = ref('')

function roleLabel(role: User['role']) {
  if (role === 'AGENT') return 'Agent'
  if (role === 'ADMIN') return 'Admin'
  return 'Requester'
}

function load() {
  people.value = auth.staff()
}

onMounted(load)

// PATCH /users/:id/role: requester <-> agent, admins come from the seed
async function setRole(person: User, role: User['role']) {
  error.value = ''
  notice.value = ''
  try {
    await auth.changeRole(person.id, role)
    notice.value = `${person.name} is now ${role === 'AGENT' ? 'an agent' : 'a requester'}.`
    load()
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Could not update this account.'
  }
}

// for a user who forgot their password: a temporary password, new password at next sign in
async function resetPassword(person: User) {
  error.value = ''
  notice.value = ''
  try {
    const reset = await auth.resetPassword(person.id)
    notice.value = `Temporary password for ${person.name}: ${reset.temporaryPassword}. Give it to them now: it is shown only once, and they must choose a new password when they sign in.`
    load()
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Could not reset this password.'
  }
}
</script>

<template>
  <main class="page">
    <div class="page-head">
      <div>
        <h1 class="page-title">Staff</h1>
        <p class="muted">
          Admins can turn a requester into an agent and back, and reset a forgotten password to a
          temporary one. Admin accounts come from the seed.
        </p>
      </div>
    </div>
    <p v-if="error" class="banner banner-error">{{ error }}</p>
    <p v-else-if="notice" class="banner">{{ notice }}</p>
    <div class="surface">
      <table class="table staff">
        <thead>
          <tr>
            <th>Name</th>
            <th>Email</th>
            <th>Role</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="person in people" :key="person.id">
            <td>{{ person.name }}</td>
            <td class="muted">{{ person.email }}</td>
            <td>
              <span class="role" :class="`role-${person.role.toLowerCase()}`">
                {{ roleLabel(person.role) }}
              </span>
            </td>
            <td>
              <div class="actions">
                <span v-if="person.mustChangePassword" class="muted pending">Password pending</span>
                <button
                  v-else-if="person.id !== auth.currentUser?.id"
                  class="btn btn-small"
                  type="button"
                  @click="resetPassword(person)"
                >
                  Reset password
                </button>
                <button
                  v-if="person.role === 'REQUESTER'"
                  class="btn btn-small"
                  type="button"
                  @click="setRole(person, 'AGENT')"
                >
                  Make agent
                </button>
                <button
                  v-else-if="person.role === 'AGENT' && person.id !== auth.currentUser?.id"
                  class="btn btn-small"
                  type="button"
                  @click="setRole(person, 'REQUESTER')"
                >
                  Make requester
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </main>
</template>
<style scoped>
.staff :deep(tbody tr) {
  cursor: default;
}
.staff :deep(tbody tr:hover) {
  background: none;
}
td {
  vertical-align: middle;
}
td:last-child {
  text-align: right;
}
.actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
  align-items: center;
}
.pending {
  font-size: 13px;
}
.role {
  font-size: 13px;
}
.role-agent,
.role-admin {
  font-weight: 600;
}
.surface {
  overflow-x: auto;
}
</style>
