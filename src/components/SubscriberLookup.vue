<script setup>
import { onUnmounted, ref } from "vue"
import { msisdnPattern } from "@/api/msisdn.js"
import { getSubscriber } from "@/api/subscribers.js"
import JsonPreview from "@/components/JsonPreview.vue"

const msisdn = ref("")
const result = ref(null)
const loading = ref(false)
const error = ref("")
const lifecycle = new AbortController()

async function loadSubscriber() {
    if (loading.value) return
    const number = msisdn.value
    loading.value = true
    error.value = ""
    result.value = null

    try {
        const response = await getSubscriber(number, lifecycle.signal)
        if (!lifecycle.signal.aborted) result.value = { ...response, msisdn: number }
    } catch (reason) {
        if (!lifecycle.signal.aborted) {
            error.value = reason.status === 404 ? "Абонент не найден." : reason.message
        }
    } finally {
        loading.value = false
    }
}

onUnmounted(() => lifecycle.abort())
</script>

<template>
    <section
        class="rounded-2xl border border-base-300 bg-base-100 p-5 shadow-sm sm:p-8"
        aria-labelledby="subscriber-lookup"
    >
        <h2 id="subscriber-lookup" class="text-xl font-semibold">Информация об абоненте</h2>

        <form class="mt-4 flex flex-wrap items-end gap-3" @submit.prevent="loadSubscriber">
            <label class="fieldset pb-0">
                <span class="text-sm font-medium">Номер абонента (MSISDN)</span>
                <input
                    v-model.trim="msisdn"
                    class="input w-full"
                    name="msisdn"
                    inputmode="numeric"
                    :pattern="msisdnPattern"
                    title="От 1 до 15 цифр без знака +"
                    required
                />
            </label>
            <button type="submit" class="btn btn-primary" :disabled="loading">Найти абонента</button>
        </form>

        <p v-if="loading" class="mt-4 text-sm" role="status">Поиск абонента…</p>
        <p v-else-if="error" class="mt-4 text-sm text-error" role="alert">{{ error }}</p>

        <div v-if="result" class="mt-5 space-y-3">
            <h3 class="font-semibold">Абонент {{ result.msisdn }}</h3>
            <JsonPreview :text="result.text" class="max-h-96" aria-label="JSON-ответ по абоненту" />
        </div>
    </section>
</template>
