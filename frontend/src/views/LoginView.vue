<script setup lang="ts">
import logo from '@/assets/logo.png'
import { validateLogin, type LoginErrors } from '@/lib/authForm'
import { useAuthStore } from '@/stores/auth'
import { onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

// after register: say so and fill in the email
const registered = route.query.registered === '1'
const expired = route.query.expired === '1'

const draft = reactive({
  email: typeof route.query.email === 'string' ? route.query.email : '',
  password: '',
})
const fieldErrors = ref<LoginErrors>({})
const tried = ref(false)
const submitting = ref(false)

onMounted(() => {
  auth.error = ''
})

// quiet until the first submit, then check on every change
watch(draft, () => {
  if (tried.value) fieldErrors.value = validateLogin(draft)
})

async function onSubmit() {
  tried.value = true
  auth.error = ''
  fieldErrors.value = validateLogin(draft)
  if (Object.keys(fieldErrors.value).length > 0) return
  submitting.value = true
  try {
    await auth.login(draft.email, draft.password)
    // '/' redirects to the home page of the role
    const next = route.query.next
    await router.push(typeof next === 'string' && next.startsWith('/') ? next : '/')
  } catch {
    // auth.error shows the banner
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
        <h1 class="page-title">Sign in</h1>
        <p class="muted">Use the email you registered with.</p>
      </div>
      <p v-if="auth.error" class="banner banner-error">{{ auth.error }}</p>
      <p v-else-if="registered" class="banner">Account created. Sign in to continue.</p>
      <p v-else-if="expired" class="banner">Your session ended. Sign in again to continue.</p>
      <div class="field">
        <label class="label" for="login-email">Email</label>
        <input
          id="login-email"
          v-model="draft.email"
          class="input"
          :class="{ invalid: fieldErrors.email }"
          type="email"
          autocomplete="username"
          :aria-invalid="!!fieldErrors.email"
          aria-describedby="login-email-error"
        />
        <p v-if="fieldErrors.email" id="login-email-error" class="field-error">
          {{ fieldErrors.email }}
        </p>
      </div>
      <div class="field">
        <label class="label" for="login-password">Password</label>
        <input
          id="login-password"
          v-model="draft.password"
          class="input"
          :class="{ invalid: fieldErrors.password }"
          type="password"
          autocomplete="current-password"
          :aria-invalid="!!fieldErrors.password"
          aria-describedby="login-password-error"
        />
        <p v-if="fieldErrors.password" id="login-password-error" class="field-error">
          {{ fieldErrors.password }}
        </p>
      </div>
      <button class="btn btn-primary" type="submit" :disabled="submitting">
        {{ submitting ? 'Signing in…' : 'Sign in' }}
      </button>
    </form>
    <p class="auth-switch">
      No account? <RouterLink :to="{ name: 'register' }">Register</RouterLink>
    </p>
  </main>
</template>
