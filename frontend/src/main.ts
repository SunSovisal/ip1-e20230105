import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import router from './router'
import { useAuthStore } from './stores/auth'
import './styles/theme.css'

const app = createApp(App)

app.use(createPinia())
// before the router: its first guard needs the fresh role and password state
await useAuthStore().refresh()
app.use(router)

app.mount('#app')
