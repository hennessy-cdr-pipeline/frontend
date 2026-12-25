<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue"
import ApiHealth from "@/components/ApiHealth.vue"

const themeStorageKey = "cdr-theme"
const systemPreference = window.matchMedia("(prefers-color-scheme: dark)")
const systemTheme = ref(systemPreference.matches ? "dark" : "light")
const storedTheme = localStorage.getItem(themeStorageKey)
const preferredTheme = ref(["light", "dark"].includes(storedTheme) ? storedTheme : null)
const theme = computed(() => preferredTheme.value ?? systemTheme.value)

function systemThemeChanged(event) {
    systemTheme.value = event.matches ? "dark" : "light"
}

function toggleTheme() {
    preferredTheme.value = theme.value === "dark" ? "light" : "dark"
    localStorage.setItem(themeStorageKey, preferredTheme.value)
}

watch(theme, (value) => (document.documentElement.dataset.theme = value), { immediate: true })
onMounted(() => systemPreference.addEventListener("change", systemThemeChanged))
onUnmounted(() => systemPreference.removeEventListener("change", systemThemeChanged))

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
                <div class="ms-auto flex flex-wrap items-center justify-end gap-3">
                    <button type="button" class="btn btn-outline btn-sm shrink-0" @click="toggleTheme">
                        {{ theme === "dark" ? "Светлая тема" : "Тёмная тема" }}
                    </button>
                    <ApiHealth class="justify-end" />
                </div>
            </div>
        </header>

        <main class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8"><RouterView /></main>
    </div>
</template>
