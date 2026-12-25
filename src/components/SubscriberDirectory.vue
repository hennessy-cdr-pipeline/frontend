<script setup>
import { onUnmounted, ref, watch } from "vue"
import { listSubscribers, subscriberFields } from "@/api/subscribers.js"
import JsonPreview from "@/components/JsonPreview.vue"
import { downloadJson } from "@/utils/downloadJson.js"

const directory = ref(null)
const view = ref("table")
const loading = ref(false)
const error = ref("")
const props = defineProps({ refreshVersion: { type: Number, required: true } })
let request

async function loadDirectory() {
    request?.abort()
    const controller = new AbortController()
    request = controller
    loading.value = true
    error.value = ""
    try {
        const response = await listSubscribers(controller.signal)
        if (!controller.signal.aborted) directory.value = response
    } catch (reason) {
        if (!controller.signal.aborted) error.value = reason.message
    } finally {
        if (request === controller) loading.value = false
    }
}

watch(() => props.refreshVersion, loadDirectory)
onUnmounted(() => request?.abort())
</script>

<template>
    <section
        class="rounded-2xl border border-base-300 bg-base-100 p-5 shadow-sm sm:p-8"
        aria-labelledby="subscriber-directory"
    >
        <h2 id="subscriber-directory" class="text-xl font-semibold">Справочник абонентов</h2>

        <div class="mt-4 flex flex-wrap items-center gap-3">
            <button type="button" class="btn btn-primary" :disabled="loading" @click="loadDirectory">
                {{ directory ? "Обновить справочник" : "Получить справочник" }}
            </button>
            <div v-if="directory" class="join" role="group" aria-label="Вид справочника">
                <button
                    type="button"
                    class="join-item btn"
                    :class="{ 'btn-active': view === 'table' }"
                    :aria-pressed="view === 'table'"
                    @click="view = 'table'"
                >
                    Таблица
                </button>
                <button
                    type="button"
                    class="join-item btn"
                    :class="{ 'btn-active': view === 'json' }"
                    :aria-pressed="view === 'json'"
                    @click="view = 'json'"
                >
                    JSON
                </button>
            </div>
            <button
                v-if="directory"
                type="button"
                class="btn btn-outline"
                @click="downloadJson(directory.text, 'subscribers.json')"
            >
                Скачать JSON
            </button>
        </div>

        <p v-if="loading" class="mt-4 text-sm" role="status">Загрузка справочника…</p>
        <p v-else-if="error" class="mt-4 text-sm text-error" role="alert">{{ error }}</p>

        <div v-if="directory" class="mt-5 space-y-3">
            <p v-if="directory.items.length === 0" class="text-sm" role="status">Справочник пуст.</p>
            <JsonPreview
                v-if="view === 'json'"
                :text="directory.text"
                class="max-h-96"
                aria-label="JSON-ответ справочника"
            />
            <div v-else class="max-h-96 overflow-auto">
                <table class="table table-zebra" aria-label="Справочник абонентов">
                    <thead>
                        <tr>
                            <th v-for="field in subscriberFields" :key="field" scope="col">{{ field }}</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="subscriber in directory.items" :key="subscriber.msisdn">
                            <td v-for="field in subscriberFields" :key="field">{{ subscriber[field] }}</td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>
    </section>
</template>
