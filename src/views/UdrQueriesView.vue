<script setup>
import { computed, onUnmounted, reactive, ref } from "vue"
import { msisdnPattern } from "@/api/msisdn.js"
import { getMonthlyUdr, getSubscriberUdr } from "@/api/udr.js"
import JsonPreview from "@/components/JsonPreview.vue"
import SubscriberCreate from "@/components/SubscriberCreate.vue"
import SubscriberDirectory from "@/components/SubscriberDirectory.vue"
import SubscriberLookup from "@/components/SubscriberLookup.vue"
import { downloadJson } from "@/utils/downloadJson.js"

const filterFields = [
    {
        name: "type",
        label: "Тип услуги",
        options: [
            { value: "voice", label: "Звонки" },
            { value: "sms", label: "SMS" },
        ],
    },
    {
        name: "direction",
        label: "Направление",
        options: [
            { value: "incoming", label: "Входящие" },
            { value: "outgoing", label: "Исходящие" },
        ],
    },
    {
        name: "roaming",
        label: "Роуминг",
        options: [
            { value: true, label: "В роуминге" },
            { value: false, label: "Вне роуминга" },
        ],
    },
]
const form = reactive({
    scope: "all",
    msisdn: "",
    period: "month",
    month: "",
    from: "",
    to: "",
    runId: "",
    filters: { type: "", direction: "", roaming: "" },
})
const individual = computed(() => form.scope === "subscriber")
const showMonth = computed(() => !individual.value || form.period === "month")
const parameters = computed(() => {
    const period = showMonth.value
        ? { month: form.month }
        : form.period === "range"
          ? { from: form.from, to: form.to }
          : {}
    const options = { ...period, ...form.filters }
    if (form.runId) options.runId = form.runId
    return individual.value ? { msisdn: form.msisdn, ...options } : options
})
const requestKey = computed(() => JSON.stringify(parameters.value))
const pendingKey = ref(null)
const error = ref("")
const result = ref(null)
const catalogRevision = ref(0)
const invalidatedSubscriber = ref(null)
let request

function describePeriod({ month, from, to }) {
    if (month) return `за ${month}`
    if (from && to) return `с ${from.replace("T", " ")} до ${to.replace("T", " ")} (UTC)`
    return "за всё время"
}

async function loadReport() {
    const key = requestKey.value
    if (key === pendingKey.value) return
    const submitted = parameters.value
    const { msisdn, ...options } = submitted

    request?.abort()
    const controller = new AbortController()
    request = controller
    pendingKey.value = key
    error.value = ""
    result.value = null

    try {
        const report =
            msisdn === undefined
                ? await getMonthlyUdr(options, controller.signal)
                : await getSubscriberUdr(msisdn, options, controller.signal)
        if (controller.signal.aborted) return

        const subject = msisdn ? ` абонента ${msisdn}` : ""
        const filePeriod = options.month || (options.from ? "period" : "all-time")
        const runSuffix = options.runId ? `-run-${options.runId}` : ""
        const filters = filterFields
            .map(({ name, options: values }) => values.find(({ value }) => value === options[name])?.label)
            .filter(Boolean)
        result.value = {
            ...report,
            title: `Отчёт${subject} ${describePeriod(options)}`,
            filename: `udr-${msisdn ?? "all"}-${filePeriod}${runSuffix}.json`,
            criteria: [options.runId ? `run_id: ${options.runId}` : "Последний успешный запуск", ...filters],
        }
    } catch (reason) {
        if (!controller.signal.aborted) error.value = reason.message
    } finally {
        if (request === controller) pendingKey.value = null
    }
}

onUnmounted(() => request?.abort())
</script>

<template>
    <div class="space-y-6">
        <h1 class="text-2xl font-semibold tracking-tight">UDR запросы</h1>

        <section class="rounded-2xl border border-base-300 bg-base-100 p-5 shadow-sm sm:p-8">
            <h2 class="text-xl font-semibold">{{ individual ? "UDR одного абонента" : "UDR всех абонентов" }}</h2>

            <form class="mt-4 flex flex-wrap items-end gap-3" @submit.prevent="loadReport">
                <label class="fieldset pb-0">
                    <span class="text-sm font-medium">Абоненты</span>
                    <select v-model="form.scope" name="scope" class="select">
                        <option value="all">Все абоненты</option>
                        <option value="subscriber">Один абонент</option>
                    </select>
                </label>
                <template v-if="individual">
                    <label class="fieldset pb-0">
                        <span class="text-sm font-medium">Номер абонента (MSISDN)</span>
                        <input
                            v-model.trim="form.msisdn"
                            class="input w-full"
                            name="msisdn"
                            inputmode="numeric"
                            :pattern="msisdnPattern"
                            maxlength="15"
                            title="От 1 до 15 цифр без знака +"
                            required
                        />
                    </label>
                    <label class="fieldset pb-0">
                        <span class="text-sm font-medium">Период</span>
                        <select v-model="form.period" name="period" class="select">
                            <option value="month">Месяц</option>
                            <option value="range">Произвольный период</option>
                            <option value="all-time">Всё время</option>
                        </select>
                    </label>
                </template>
                <label v-if="showMonth" class="fieldset pb-0">
                    <span class="text-sm font-medium">Отчётный месяц (UTC)</span>
                    <input
                        v-model="form.month"
                        class="input w-full"
                        type="month"
                        name="month"
                        placeholder="ГГГГ-ММ"
                        required
                    />
                </label>
                <template v-else-if="form.period === 'range'">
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
                    <span class="text-sm font-medium">Запуск (run_id)</span>
                    <input
                        v-model.trim="form.runId"
                        class="input w-full"
                        type="text"
                        name="run_id"
                        inputmode="numeric"
                        pattern="[0-9]+"
                        placeholder="Последний успешный"
                        title="Введите числовой ID запуска"
                    />
                </label>
                <label v-for="field in filterFields" :key="field.name" class="fieldset pb-0">
                    <span class="text-sm font-medium">{{ field.label }}</span>
                    <select v-model="form.filters[field.name]" :name="field.name" class="select">
                        <option value="">Все</option>
                        <option v-for="option in field.options" :key="option.value" :value="option.value">
                            {{ option.label }}
                        </option>
                    </select>
                </label>
                <button class="btn btn-primary" type="submit" :disabled="pendingKey === requestKey">
                    Получить UDR
                </button>
            </form>

            <p v-if="pendingKey" class="mt-4 text-sm" role="status">Загрузка отчёта…</p>
            <p v-else-if="error" class="mt-4 text-sm text-error" role="alert">{{ error }}</p>

            <div v-if="result" class="mt-5 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <h3 class="font-semibold">{{ result.title }}</h3>
                    <button
                        class="btn btn-outline btn-sm"
                        type="button"
                        @click="downloadJson(result.text, result.filename)"
                    >
                        Скачать JSON
                    </button>
                </div>
                <p class="text-sm text-base-content/70">{{ result.criteria.join(" · ") }}</p>
                <p v-if="result.count === 0" class="text-sm" role="status">По выбранным условиям данных нет.</p>
                <JsonPreview :text="result.text" class="max-h-96" aria-label="JSON-ответ UDR" />
            </div>
        </section>
        <SubscriberCreate @refresh-catalog="catalogRevision++" />
        <SubscriberDirectory
            :refresh-version="catalogRevision"
            @invalidate-subscriber="invalidatedSubscriber = { msisdn: $event }"
        />
        <SubscriberLookup :invalidated-subscriber="invalidatedSubscriber" />
    </div>
</template>
