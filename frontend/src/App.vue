<script setup lang="ts">
import { storeToRefs } from 'pinia'
import AppShell from './components/AppShell.vue'
import { useSignOut } from './composables/useSignOut'
import { whenSessionEnds } from './services/http'
import { useAuthStore } from './stores/auth'
import { useRoute } from 'vue-router'

const auth = useAuthStore()
const { currentUser } = storeToRefs(auth)
const route = useRoute()
const signOut = useSignOut()

whenSessionEnds(() => signOut({ expired: '1', next: route.fullPath }))
</script>

<template>
  <AppShell
    v-if="currentUser && !currentUser.mustChangePassword && !route.meta.guest"
    :user="currentUser"
    @sign-out="signOut()"
  >
    <RouterView />
  </AppShell>
  <RouterView v-else />
</template>

<style scoped></style>
