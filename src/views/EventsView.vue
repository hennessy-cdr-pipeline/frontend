<script setup>
import { computed, onUnmounted, reactive, ref, watch } from "vue"
import { useRoute } from "vue-router"
import { getRunEvents } from "@/api/events.js"
import { msisdnPattern } from "@/api/msisdn.js"
import { parseQueryDateTime } from "@/api/queryFilters.js"
import JsonPreview from "@/components/JsonPreview.vue"
import { downloadJson } from "@/utils/downloadJson.js"

const route = useRoute()
const form = reactive({
    runId: "",
    msisdn: "",
    period: "all-time",
    from: "",
    to: "",
    type: "",
    direction: "",
    roaming: "",
    limit: 100,
})
const options = computed(() => ({
    ...(form.msisdn ? { msisdn: form.msisdn } : {}),
    ...(form.period === "range" ? { from: form.from, to: form.to } : {}),
    type: form.type,
    direction: form.direction,
    roaming: form.roaming,
    limit: form.limit,
}))
const columns = ["record_id", "msisdn", "type", "direction", "start_time", "duration_sec", "roaming", "cause_for_term"]
const result = ref(null)
const page = ref(1)
const view = ref("table")
const loading = ref(false)
const error = ref("")
let request

function resetResults() {
    request?.abort()
    request = undefined
    loading.value = false
    error.value = ""
    result.value = null
    page.value = 1
}

function displayValue(event, field) {
    if (field === "start_time") return parseQueryDateTime(event.start_time).text
    if (field === "duration_sec" && (event.type === "sms" || event.cause_for_term === "UNSUCCESSFUL_ATTEMPT")) {
        return 0
    }
    return String(event[field])
}

async function loadPage(next = false) {
    if (loading.value || (next && (!result.value || result.value.next_cursor === null))) return
    const controller = new AbortController()
    request = controller
    loading.value = true
    error.value = ""
    const params = { ...options.value }
    if (next) params.cursor = result.value.next_cursor
    else {
        result.value = null
        page.value = 1
    }

    try {
        const response = await getRunEvents(form.runId, params, controller.signal)
        if (controller.signal.aborted) return
        result.value = response
        if (next) page.value++
    } catch (reason) {
        if (controller.signal.aborted) return
        if (reason.status === 404) error.value = "Запуск не найден. Проверьте run_id."
        else if (reason.status === 409)
            error.value = "События недоступны. Выбранный запуск должен успешно пройти генерацию и медиацию."
        else error.value = reason.message
    } finally {
        if (request === controller) {
            loading.value = false
            request = undefined
        }
    }
}

function downloadPage() {
    downloadJson(result.value.text, `events-run-${result.value.run_id}-page-${page.value}.json`)
}

watch([() => form.runId, options], resetResults, { flush: "sync" })
watch(
    () => route.query.run_id,
    (id) => {
        resetResults()
        form.runId = typeof id === "string" ? id : ""
        if (id !== undefined) loadPage()
    },
    { immediate: true },
)
onUnmounted(() => request?.abort())
</script>

<template>
    <div class="space-y-6">
        <h1 class="text-2xl font-semibold tracking-tight">События</h1>
        <section class="rounded-2xl border border-base-300 bg-base-100 p-5 shadow-sm sm:p-8">
            <h2 class="text-xl font-semibold">Просмотр обработанных событий</h2>
            <form class="mt-4 flex flex-wrap items-end gap-3" @submit.prevent="loadPage()">
                <label class="fieldset pb-0">
                    <span class="text-sm font-medium">Запуск (run_id)</span>
                    <input
                        v-model.trim="form.runId"
                        class="input w-full"
                        name="run_id"
                        inputmode="numeric"
                        pattern="[0-9]+"
                        required
                    />
                </label>
                <label class="fieldset pb-0">
                    <span class="text-sm font-medium">Номер абонента (MSISDN)</span>
                    <input
                        v-model.trim="form.msisdn"
                        class="input w-full"
                        name="msisdn"
                        inputmode="numeric"
                        :pattern="msisdnPattern"
                        maxlength="15"
                        placeholder="Все абоненты"
                        title="От 1 до 15 цифр без знака +"
                    />
                </label>
                <label class="fieldset pb-0">
                    <span class="text-sm font-medium">Период</span>
                    <select v-model="form.period" name="period" class="select">
                        <option value="all-time">Всё время</option>
                        <option value="range">Произвольный период</option>
                    </select>
                </label>
                <template v-if="form.period === 'range'">
                    <label class="fieldset pb-0">
                        <span class="text-sm font-medium">Начало периода (UTC, включительно)</span>
                        <input
                            v-model="form.from"
                            class="input w-full"
                            type="datetime-local"
                            name="from"
                            step="1"
                            required
                        />
                    </label>
                    <label class="fieldset pb-0">
                        <span class="text-sm font-medium">Конец периода (UTC, исключительно)</span>
                        <input
                            v-model="form.to"
                            class="input w-full"
                            type="datetime-local"
                            name="to"
                            step="1"
                            required
                        />
                    </label>
                </template>
                <label class="fieldset pb-0">
                    <span class="text-sm font-medium">Тип услуги</span>
                    <select v-model="form.type" name="type" class="select">
                        <option value="">Все</option>
                        <option value="voice">Звонки</option>
                        <option value="sms">SMS</option>
                    </select>
                </label>
                <label class="fieldset pb-0">
                    <span class="text-sm font-medium">Направление</span>
                    <select v-model="form.direction" name="direction" class="select">
                        <option value="">Все</option>
                        <option value="incoming">Входящие</option>
                        <option value="outgoing">Исходящие</option>
                    </select>
                </label>
                <label class="fieldset pb-0">
                    <span class="text-sm font-medium">Роуминг</span>
                    <select v-model="form.roaming" name="roaming" class="select">
                        <option value="">Все</option>
                        <option :value="true">В роуминге</option>
                        <option :value="false">Вне роуминга</option>
                    </select>
                </label>
                <label class="fieldset pb-0">
                    <span class="text-sm font-medium">Размер страницы</span>
                    <input
                        v-model.number="form.limit"
                        class="input w-32"
                        name="limit"
                        type="number"
                        min="1"
                        max="1000"
                        step="1"
                        required
                    />
                </label>
                <button class="btn btn-primary" type="submit" :disabled="loading">Получить события</button>
            </form>

            <p v-if="loading" class="mt-4 text-sm" role="status">Загрузка событий…</p>
            <p v-if="error" class="mt-4 text-sm text-error" role="alert">{{ error }}</p>
            <div v-if="result" class="mt-5 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <h3 class="font-semibold">Запуск №{{ result.run_id }} · Страница {{ page }}</h3>
                    <div class="flex flex-wrap items-center gap-2">
                        <div class="join" role="group" aria-label="Вид событий">
                            <button
                                type="button"
                                class="join-item btn btn-sm"
                                :class="{ 'btn-active': view === 'table' }"
                                :aria-pressed="view === 'table'"
                                @click="view = 'table'"
                            >
                                Таблица
                            </button>
                            <button
                                type="button"
                                class="join-item btn btn-sm"
                                :class="{ 'btn-active': view === 'json' }"
                                :aria-pressed="view === 'json'"
                                @click="view = 'json'"
                            >
                                JSON
                            </button>
                        </div>
                        <button class="btn btn-outline btn-sm" type="button" @click="downloadPage">
                            Скачать JSON страницы
                        </button>
                    </div>
                </div>
                <p class="text-sm text-base-content/70">
                    В выгрузке текущей страницы: {{ result.items.length }} событий. Время начала — UTC.
                </p>
                <p v-if="result.items.length === 0" class="text-sm" role="status">По выбранным условиям событий нет.</p>
                <JsonPreview
                    v-if="view === 'json'"
                    :text="result.text"
                    class="max-h-96"
                    aria-label="JSON-ответ событий"
                />
                <div v-else class="max-h-96 overflow-auto">
                    <table class="table table-zebra" aria-label="Обработанные события">
                        <thead>
                            <tr>
                                <th v-for="field in columns" :key="field" scope="col">{{ field }}</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="event in result.items" :key="event.record_id">
                                <td v-for="field in columns" :key="field">{{ displayValue(event, field) }}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                    <button
                        class="btn btn-outline btn-sm"
                        type="button"
                        :disabled="loading || page === 1"
                        @click="loadPage()"
                    >
                        Первая страница
                    </button>
                    <button
                        class="btn btn-outline btn-sm"
                        type="button"
                        :disabled="loading || result.next_cursor === null"
                        @click="loadPage(true)"
                    >
                        Следующая страница
                    </button>
                    <span v-if="result.next_cursor === null" class="text-sm text-base-content/70"
                        >Последняя страница</span
                    >
                </div>
            </div>
        </section>
    </div>
</template>
