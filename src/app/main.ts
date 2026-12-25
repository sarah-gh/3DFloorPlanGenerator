import { createApp } from 'vue'
import { createPinia } from 'pinia'
import '@/ui/theme.css'
import { loadAutosave, startAutosave } from '@/features/project/autosave'
import { useProjectStore } from '@/stores/project'
import App from './App.vue'
import router from './router'

const app = createApp(App)
app.use(createPinia())
app.use(router)

const saved = loadAutosave()
if (saved) useProjectStore().open(saved)
startAutosave()

app.mount('#app')
