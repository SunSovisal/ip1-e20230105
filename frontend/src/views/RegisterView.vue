<script setup lang="ts">
import logo from '@/assets/logo.png'
import { PASSWORD_MIN, validateRegister, type RegisterErrors } from '@/lib/authForm'
import { useAuthStore } from '@/stores/auth'
import { onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

const auth = useAuthStore()
const router = useRouter()

// the view owns the draft and field errors
const draft = reactive({ name: '', email: '', password: '' })
const fieldErrors = ref<RegisterErrors>({})
const tried = ref(false)
const submitting = ref(false)

onMounted(() => {
  auth.error = ''
})

// quiet until the first submit, then check on every change
watch(draft, () => {
  if (tried.value) fieldErrors.value = validateRegister(draft)
})

async function onSubmit() {
  tried.value = true
  fieldErrors.value = validateRegister(draft)
  if (Object.keys(fieldErrors.value).length > 0) return
  submitting.value = true
  try {
    const user = await auth.register({
      name: draft.name,
      email: draft.email,
      password: draft.password,
    })
    // register does not sign in: go to sign in with the email filled in
    await router.push({ name: 'login', query: { registered: '1', email: user.email } })
  } catch {
    // auth.error shows the banner, e.g. duplicate email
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
        <h1 class="page-title">Register</h1>
        <p class="muted">New accounts are requester accounts.</p>
      </div>
      <p v-if="auth.error" class="banner banner-error">{{ auth.error }}</p>
      <div class="field">
        <label class="label" for="register-name">Name</label>
        <input
          id="register-name"
          v-model="draft.name"
          class="input"
          :class="{ invalid: fieldErrors.name }"
          type="text"
          autocomplete="name"
          :aria-invalid="!!fieldErrors.name"
          aria-describedby="register-name-error"
        />
        <p v-if="fieldErrors.name" id="register-name-error" class="field-error">
          {{ fieldErrors.name }}
        </p>
      </div>
      <div class="field">
        <label class="label" for="register-email">Email</label>
        <input
          id="register-email"
          v-model="draft.email"
          class="input"
          :class="{ invalid: fieldErrors.email }"
          type="email"
          autocomplete="username"
          :aria-invalid="!!fieldErrors.email"
          aria-describedby="register-email-error"
        />
        <p v-if="fieldErrors.email" id="register-email-error" class="field-error">
          {{ fieldErrors.email }}
        </p>
      </div>
      <div class="field">
        <label class="label" for="register-password">Password</label>
        <input
          id="register-password"
          v-model="draft.password"
          class="input"
          :class="{ invalid: fieldErrors.password }"
          type="password"
          autocomplete="new-password"
          :aria-invalid="!!fieldErrors.password"
          aria-describedby="register-password-error"
        />
        <p v-if="fieldErrors.password" id="register-password-error" class="field-error">
          {{ fieldErrors.password }}
        </p>
        <p v-else id="register-password-error" class="muted hint">
          At least {{ PASSWORD_MIN }} characters.
        </p>
      </div>
      <button class="btn btn-primary" type="submit" :disabled="submitting">
        {{ submitting ? 'Creating…' : 'Create account' }}
      </button>
    </form>
    <p class="auth-switch">
      Already registered? <RouterLink :to="{ name: 'login' }">Sign in</RouterLink>
    </p>
  </main>
</template>

<style scoped>
.hint {
  margin: 0;
  font-size: 13px;
}
</style>
