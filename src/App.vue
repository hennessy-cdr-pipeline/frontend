<script setup>
import ApiHealth from "@/components/ApiHealth.vue"

const sections = [
    { name: "generation", label: "Генерация и медиация", routerPath: "/generation" },
    { name: "udr-queries", label: "UDR запросы", routerPath: "/udr-queries" },
    { name: "events", label: "События", routerPath: "/events" },
]
</script>

<template>
    <div class="min-h-screen bg-base-200 text-base-content">
        <header class="border-b border-base-300 bg-base-100">
            <div
                class="navbar mx-auto min-h-20 max-w-7xl flex-wrap gap-x-8 gap-y-3 px-4 py-4 sm:px-6 lg:flex-nowrap lg:px-8"
            >
                <span class="shrink-0 text-lg font-bold tracking-tight sm:text-xl"> CDR UDR Frontend </span>

                <nav class="w-full lg:w-auto">
                    <div class="tabs tabs-border flex-nowrap overflow-x-auto">
                        <RouterLink
                            v-for="section in sections"
                            :key="section.name"
                            :to="section.routerPath"
                            class="tab whitespace-nowrap px-3 text-sm font-medium sm:px-4"
                            :class="$route.name === section.name ? 'tab-active' : ''"
                        >
                            {{ section.label }}
                        </RouterLink>
                    </div>
                </nav>
                <ApiHealth class="ms-auto justify-end" />
            </div>
        </header>

        <main class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8"><RouterView /></main>
    </div>
</template>
