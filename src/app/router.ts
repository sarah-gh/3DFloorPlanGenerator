import { createRouter, createWebHistory } from 'vue-router'
import WorkspaceView from '@/features/workspace/WorkspaceView.vue'

export default createRouter({
  // The app may live under a sub-path, as on GitHub Pages.
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'workspace', component: WorkspaceView },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})
