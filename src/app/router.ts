import { createRouter, createWebHistory } from 'vue-router'
import WorkspaceView from '@/features/workspace/WorkspaceView.vue'

export default createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'workspace', component: WorkspaceView },
    // The previous editor, kept reachable until the new one covers everything it did.
    {
      path: '/legacy',
      name: 'legacy',
      component: () => import('@/legacy/views/FloorPlanEditor.vue'),
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})
