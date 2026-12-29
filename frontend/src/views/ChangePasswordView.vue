<script setup lang="ts">
import logo from '@/assets/logo.png'
import { useSignOut } from '@/composables/useSignOut'
import { validateChangePassword, type ChangePasswordErrors } from '@/lib/authForm'
import { homeRouteName } from '@/lib/permissions'
import { ApiError } from '@/services/http'
import { useAuthStore } from '@/stores/auth'
import { reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

// Shown instead of the app while the account still has a preset or temporary password (FR-50)
const auth = useAuthStore()
const router = useRouter()
const signOut = useSignOut()

const draft = reactive({ newPassword: '', confirmPassword: '' })
const fieldErrors = ref<ChangePasswordErrors>({})
const serverError = ref('')
const tried = ref(false)
const submitting = ref(false)

function check() {
  return validateChangePassword(draft, auth.currentUser?.email ?? '')
}

// quiet until the first submit, then check on every change
watch(draft, () => {
  if (tried.value) fieldErrors.value = check()
})

async function onSubmit() {
  tried.value = true
  serverError.value = ''
  fieldErrors.value = check()
  if (Object.keys(fieldErrors.value).length > 0) return
  submitting.value = true
  try {
    await auth.changePassword({ ...draft })
    await router.push({ name: homeRouteName(auth.currentUser?.role) })
  } catch (err) {
    serverError.value = err instanceof ApiError ? err.message : 'Could not change the password.'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <main class="auth-page">
    <form class="surface auth-card" novalidate @submit.prevent="onSubmit">
      <p class="auth-brand">
        <img class="logo" :src="logo" alt="ITC" width="40" height="40" />Helpdesk
      </p>
      <div>
        <h1 class="page-title">Choose a new password</h1>
        <p class="muted">
          You signed in to {{ auth.currentUser?.email }} with a preset or temporary password. Choose
          your own password to continue.
        </p>
      </div>
      <p v-if="serverError" class="banner banner-error">{{ serverError }}</p>
      <div class="field">
        <label class="label" for="new-password">New password</label>
        <input
          id="new-password"
          v-model="draft.newPassword"
          class="input"
          :class="{ invalid: fieldErrors.newPassword }"
          type="password"
          autocomplete="new-password"
          :aria-invalid="!!fieldErrors.newPassword"
          aria-describedby="new-password-error"
        />
        <p v-if="fieldErrors.newPassword" id="new-password-error" class="field-error">
          {{ fieldErrors.newPassword }}
        </p>
      </div>
      <div class="field">
        <label class="label" for="confirm-password">Confirm new password</label>
        <input
          id="confirm-password"
          v-model="draft.confirmPassword"
          class="input"
          :class="{ invalid: fieldErrors.confirmPassword }"
          type="password"
          autocomplete="new-password"
          :aria-invalid="!!fieldErrors.confirmPassword"
          aria-describedby="confirm-password-error"
        />
        <p v-if="fieldErrors.confirmPassword" id="confirm-password-error" class="field-error">
          {{ fieldErrors.confirmPassword }}
        </p>
      </div>
      <button class="btn btn-primary" type="submit" :disabled="submitting">
        {{ submitting ? 'Saving…' : 'Save and continue' }}
      </button>
    </form>
    <p class="auth-switch">
      Not you? <button class="btn-link" type="button" @click="signOut()">Sign out</button>
    </p>
  </main>
</template>
