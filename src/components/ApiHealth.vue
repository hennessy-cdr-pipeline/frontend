<script setup>
import { onMounted, onUnmounted, ref } from "vue"
import { usesMockApi } from "@/api/client.js"
import { getHealth } from "@/api/health.js"

const labels = {
    checking: "Проверка сервера…",
    ok: "Сервер доступен",
    unavailable: "Сервер недоступен",
    error: "Нет ответа от сервера",
}
const status = ref("checking")
const lifecycle = new AbortController()

async function checkHealth() {
    status.value = "checking"
    try {
        const response = await getHealth(lifecycle.signal)
        status.value = ["ok", "unavailable"].includes(response?.status) ? response.status : "error"
    } catch {
        if (!lifecycle.signal.aborted) status.value = "error"
    }
}

onMounted(checkHealth)
onUnmounted(() => lifecycle.abort())
</script>

<template>
    <div class="flex flex-wrap items-center gap-2 text-sm">
        <span v-if="usesMockApi" class="badge badge-outline">Демо-режим</span>
        <span
            role="status"
            :class="{ 'text-success': status === 'ok', 'text-error': status === 'error' || status === 'unavailable' }"
        >
            {{ labels[status] }}
        </span>
        <button type="button" class="btn btn-ghost btn-xs" :disabled="status === 'checking'" @click="checkHealth">
            Проверить связь
        </button>
    </div>
</template>
