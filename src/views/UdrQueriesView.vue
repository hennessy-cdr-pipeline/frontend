<script setup>
import { onUnmounted, ref } from "vue"
import { getMonthlyUdr } from "@/api/udr.js"
import JsonPreview from "@/components/JsonPreview.vue"
import { downloadJson } from "@/utils/downloadJson.js"

const month = ref("")
const loadingMonth = ref("")
const error = ref("")
const result = ref(null)
let request

async function loadReport() {
    const submittedMonth = month.value
    if (loadingMonth.value && submittedMonth === loadingMonth.value) return

    request?.abort()
    const controller = new AbortController()
    request = controller
    loadingMonth.value = submittedMonth
    error.value = ""
    result.value = null

    try {
        const report = await getMonthlyUdr(submittedMonth, controller.signal)
        if (!controller.signal.aborted) result.value = { ...report, month: submittedMonth }
    } catch (reason) {
        if (!controller.signal.aborted) error.value = reason.message
    } finally {
        if (request === controller) loadingMonth.value = ""
    }
}

onUnmounted(() => request?.abort())
</script>

<template>
    <div class="space-y-6">
        <h1 class="text-2xl font-semibold tracking-tight">UDR запросы</h1>

        <section class="rounded-2xl border border-base-300 bg-base-100 p-5 shadow-sm sm:p-8">
            <h2 class="text-xl font-semibold">UDR всех абонентов</h2>

            <form class="mt-4 flex flex-wrap items-end gap-3" @submit.prevent="loadReport">
                <label class="fieldset pb-0">
                    <span class="text-sm font-medium">Отчётный месяц (UTC)</span>
                    <input
                        v-model="month"
                        class="input w-full"
                        type="month"
                        name="month"
                        placeholder="ГГГГ-ММ"
                        required
                    />
                </label>
                <button class="btn btn-primary" type="submit" :disabled="loadingMonth !== '' && month === loadingMonth">
                    Получить UDR
                </button>
            </form>

            <p v-if="loadingMonth" class="mt-4 text-sm" role="status">Загрузка отчёта за {{ loadingMonth }}…</p>
            <p v-else-if="error" class="mt-4 text-sm text-error" role="alert">{{ error }}</p>

            <div v-if="result" class="mt-5 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <h3 class="font-semibold">Отчёт за {{ result.month }}</h3>
                    <button
                        class="btn btn-outline btn-sm"
                        type="button"
                        @click="downloadJson(result.text, `udr-all-${result.month}.json`)"
                    >
                        Скачать JSON
                    </button>
                </div>
                <p v-if="result.count === 0" class="text-sm" role="status">За этот месяц данных нет.</p>
                <JsonPreview :text="result.text" class="max-h-96" aria-label="JSON-ответ UDR" />
            </div>
        </section>
    </div>
</template>
