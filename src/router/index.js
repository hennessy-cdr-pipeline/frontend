import { createWebHistory, createRouter } from "vue-router"

const routes = [
    { path: "/", redirect: "/generation" },
    { path: "/generation", name: "generation", component: () => import("@/views/GenerationView.vue") },
    { path: "/mediation", redirect: "/generation" },
    { path: "/udr-queries", name: "udr-queries", component: () => import("@/views/UdrQueriesView.vue") },
]

const router = createRouter({
    history: createWebHistory(),
    routes,
})

export default router
