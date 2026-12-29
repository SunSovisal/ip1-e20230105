<script setup lang="ts">
import { ApiError } from '@/services/http'
import {
  changeRole,
  fetchUsers,
  resetPassword as resetPasswordRequest,
  type PasswordReset,
} from '@/services/users'
import { useAuthStore } from '@/stores/auth'
import type { Role, User } from '@/types/user'
import { computed, onMounted, ref } from 'vue'

const auth = useAuthStore()
const people = ref<User[]>([])
const error = ref('')
const notice = ref('')
const reset = ref<PasswordReset | null>(null)

const ROLES: Role[] = ['ADMIN', 'AGENT', 'REQUESTER']
const ROLE_LABELS: Record<Role, string> = {
  ADMIN: 'Admin',
  AGENT: 'Agent',
  REQUESTER: 'Requester',
}

// admins, agents, requesters. inside a role the API order (by name) stays
const rows = computed(() =>
  [...people.value].sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role)),
)

function clearMessages() {
  error.value = ''
  notice.value = ''
  reset.value = null
}

async function load() {
  try {
    people.value = await fetchUsers()
  } catch (err) {
    error.value = err instanceof ApiError ? err.message : 'Could not load the accounts.'
  }
}

onMounted(load)

// PATCH /users/:id/role: requester <-> agent, admins come from the seed
async function setRole(person: User, role: Role) {
  clearMessages()
  try {
    await changeRole(person.id, role)
    notice.value = `${person.name} is now ${role === 'AGENT' ? 'an agent' : 'a requester'}.`
    await load()
  } catch (err) {
    error.value = err instanceof ApiError ? err.message : 'Could not update this account.'
  }
}

// for a user who forgot their password: a temporary password, new password at next sign in
async function resetPassword(person: User) {
  clearMessages()
  try {
    reset.value = await resetPasswordRequest(person.id)
    await load()
  } catch (err) {
    error.value = err instanceof ApiError ? err.message : 'Could not reset this password.'
  }
}
</script>

<template>
  <main class="page">
    <div class="page-head">
      <div>
        <h1 class="page-title">Users</h1>
        <p class="muted">Choose who is an agent, and reset forgotten passwords.</p>
      </div>
    </div>
    <p v-if="error" class="banner banner-error">{{ error }}</p>
    <p v-else-if="notice" class="banner">{{ notice }}</p>
    <div v-else-if="reset" class="banner">
      Temporary password for {{ reset.user.name }}:
      <strong class="mono temporary">{{ reset.temporaryPassword }}</strong>
      <p class="muted">
        Give it to them now, it is shown only once. They choose a new password when they sign in.
      </p>
    </div>
    <div class="surface">
      <table class="table users">
        <thead>
          <tr>
            <th>Person</th>
            <th>Role</th>
            <th>Password</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="person in rows" :key="person.id">
            <td>
              <div class="name">
                {{ person.name }}
                <span v-if="person.id === auth.currentUser?.id" class="muted">(you)</span>
              </div>
              <div class="muted">{{ person.email }}</div>
            </td>
            <td>
              <div class="setting">
                <span>{{ ROLE_LABELS[person.role] }}</span>
                <button
                  v-if="person.role === 'REQUESTER'"
                  class="btn btn-small"
                  type="button"
                  @click="setRole(person, 'AGENT')"
                >
                  Make agent
                </button>
                <button
                  v-else-if="person.role === 'AGENT'"
                  class="btn btn-small"
                  type="button"
                  @click="setRole(person, 'REQUESTER')"
                >
                  Make requester
                </button>
              </div>
            </td>
            <td>
              <div class="setting">
                <span v-if="person.mustChangePassword">Temporary password</span>
                <span v-else>Own password</span>
                <button
                  v-if="person.id !== auth.currentUser?.id"
                  class="btn btn-small"
                  type="button"
                  @click="resetPassword(person)"
                >
                  Reset password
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
.users {
  table-layout: fixed;
}

.users tbody tr {
  cursor: default;
}

.users tbody tr:hover {
  background: none;
}

.users td {
  vertical-align: middle;
  overflow-wrap: anywhere;
}

.name {
  font-weight: 600;
}

/* fixed first column, so the buttons line up in every row */
.setting {
  display: grid;
  grid-template-columns: 145px max-content;
  align-items: center;
  min-height: 28px;
}

.temporary {
  font-size: 16px;
  user-select: all;
}

@media (max-width: 720px) {
  .users thead {
    display: none;
  }

  .users tr {
    display: block;
    padding: var(--space-3) 0;
    border-bottom: 1px solid var(--color-line);
  }

  .users tbody tr:last-child {
    border-bottom: 0;
  }

  .users td {
    display: block;
    padding: var(--space-1) var(--space-4);
    border-bottom: 0;
  }
}
</style>
