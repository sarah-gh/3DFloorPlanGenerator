import { createRouter, createWebHistory } from 'vue-router'
import Home from '../legacy/views/Home.vue'
import FloorPlanEditor from '../legacy/views/FloorPlanEditor.vue'

const routes = [
  {
    path: '/',
    name: 'Home',
    component: Home,
  },
  {
    path: '/editor',
    name: 'FloorPlanEditor',
    component: FloorPlanEditor,
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

export default router
