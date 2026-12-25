import { createRouter, createWebHistory } from 'vue-router'
import WorkspaceView from '@/features/workspace/WorkspaceView.vue'

export default createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'workspace', component: WorkspaceView },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})
