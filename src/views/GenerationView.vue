<script setup>
import { onMounted, onUnmounted, reactive, ref } from "vue"
import { defectFields } from "@/api/defectConfig.js"
import { runsApi } from "@/api/runs.js"
import { daysMax, daysMin, defaultDays, defaultSeed, int32Max, validateRunConfig } from "@/api/runConfig.js"
import { findCancelableStage } from "@/api/runStages.js"
import DefectConfigEditor from "@/components/DefectConfigEditor.vue"
import JsonPreview from "@/components/JsonPreview.vue"
import LoadProfileEditor from "@/components/LoadProfileEditor.vue"
import { downloadJson } from "@/utils/downloadJson.js"

const form = reactive({
    seed: String(defaultSeed),
    voice_count: 600,
    sms_count: 400,
    start_date: "",
    days: 30,
    clean: false,
})
const customLoadProfile = ref(false)
const loadProfile = ref({})
const defects = ref(Object.fromEntries(defectFields.map(({ name }) => [name, ""])))
const countFields = [
    { name: "voice_count", label: "Количество звонков за весь период", min: 0, max: int32Max, required: true },
    { name: "sms_count", label: "Количество SMS за весь период", min: 0, max: int32Max, required: true },
    {
        name: "days",
        label: "Количество дней",
        min: daysMin,
        max: daysMax,
        placeholder: `По умолчанию ${defaultDays}`,
        required: false,
    },
]
const statuses = {
    pending: { label: "В ожидании", color: "badge-ghost" },
    running: { label: "В процессе", color: "badge-info" },
    succeeded: { label: "Завершено", color: "badge-success" },
    canceled: { label: "Отменено", color: "badge-ghost" },
    failed: { label: "Ошибка", color: "badge-error" },
}
const stageNames = { generation: "Генерация", mediation: "Медиация" }
const retryLabels = { generation: "Перезапустить генерацию", mediation: "Перезапустить медиацию" }
const dateFormatter = new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Moscow",
})

const runs = ref([])
const refreshing = ref(false)
const listError = ref("")
const listLoaded = ref(false)
const creating = ref(false)
const createError = ref("")
const announcement = ref("")
const actions = reactive(new Map())
const actionErrors = reactive(new Map())
const details = ref(null)
const manifest = ref(null)
const manifestDialog = ref(null)
const lifecycle = new AbortController()
const unconfirmedCreates = new Map()
const actionTimers = new Map()
let listRequest
let poll

function generation(run) {
    return run.stages.find(({ stage }) => stage === "generation")
}

async function refreshRuns() {
    window.clearTimeout(poll)
    listRequest?.abort()
    const controller = new AbortController()
    listRequest = controller
    refreshing.value = true
    try {
        const { items } = await runsApi.list(controller.signal)
        if (controller.signal.aborted) return

        runs.value = [...items].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
        listLoaded.value = true
        listError.value = ""
        for (const [id, action] of actions) {
            if (!action.accepted) continue
            const run = items.find(({ run_id }) => run_id === id)
            const stage = run?.stages.find(({ stage }) => stage === action.stageName)
            if (!stage || stage.status !== action.status || stage.attempt !== action.attempt) clearAction(id)
        }
    } catch (error) {
        if (!controller.signal.aborted) listError.value = `Не удалось обновить историю. ${error.message}`
    } finally {
        if (listRequest === controller && !controller.signal.aborted) {
            refreshing.value = false
            schedulePoll()
        }
    }
}

function schedulePoll() {
    window.clearTimeout(poll)
    if (!refreshing.value && !document.hidden && runs.value.some((run) => findCancelableStage(run.stages))) {
        poll = window.setTimeout(refreshRuns, 3000)
    }
}

onMounted(() => {
    document.addEventListener("visibilitychange", schedulePoll)
    refreshRuns()
})

onUnmounted(() => {
    document.removeEventListener("visibilitychange", schedulePoll)
    window.clearTimeout(poll)
    for (const timer of actionTimers.values()) window.clearTimeout(timer)
    listRequest?.abort()
    lifecycle.abort()
})

function createConfig() {
    const { seed, days, voice_count, sms_count, start_date, clean } = form
    const config = { voice_count, sms_count, start_date, clean }
    if (days !== "") config.days = days
    if (seed !== "") config.seed = seed
    if (customLoadProfile.value) {
        config.load_profile = Object.fromEntries(
            Object.entries(loadProfile.value).map(([day, intervals]) => [
                day,
                intervals.map((interval) => ({ ...interval })),
            ]),
        )
    }
    if (!clean) {
        const selectedDefects = Object.fromEntries(Object.entries(defects.value).filter(([, value]) => value !== ""))
        if (Object.keys(selectedDefects).length > 0) config.defects = selectedDefects
    }

    const error = validateRunConfig(config)
    if (error) throw new Error(error)
    if (seed !== "") {
        const value = BigInt(seed)
        const number = Number(value)
        config.seed = Number.isSafeInteger(number) ? number : value.toString()
    }
    return config
}

function uncertainResult(error) {
    return error.status === 0 || error.status >= 500 || error.code === "INVALID_RESPONSE"
}

async function startGeneration() {
    if (creating.value) return
    creating.value = true
    createError.value = ""
    announcement.value = ""
    let fingerprint
    try {
        const config = createConfig()
        fingerprint = JSON.stringify(config)
        let requestId = unconfirmedCreates.get(fingerprint)
        if (!requestId) {
            const bytes = crypto.getRandomValues(new Uint8Array(16))
            requestId = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")
            unconfirmedCreates.set(fingerprint, requestId)
        }
        const { run_id } = await runsApi.create({ request_id: requestId, config }, lifecycle.signal)
        if (lifecycle.signal.aborted) return

        unconfirmedCreates.delete(fingerprint)
        announcement.value = `Запуск принят (run_id: ${run_id})`
        await refreshRuns()
    } catch (error) {
        if (lifecycle.signal.aborted) return
        if (fingerprint && uncertainResult(error)) {
            createError.value = `${error.message} Результат неизвестен. Повторите отправку с теми же параметрами, чтобы проверить запрос.`
            await refreshRuns()
        } else {
            unconfirmedCreates.delete(fingerprint)
            createError.value = error.message
        }
    } finally {
        creating.value = false
    }
}

function clearAction(id) {
    window.clearTimeout(actionTimers.get(id))
    actionTimers.delete(id)
    actions.delete(id)
}

async function changeRun(run, operation, stage) {
    const id = run.run_id
    const target = operation === "cancel" ? findCancelableStage(run.stages) : stage
    if (actions.has(id) || !target || (operation === "retry" && target.status !== "failed")) return

    const action = {
        operation,
        accepted: false,
        stageName: target.stage,
        status: target.status,
        attempt: target.attempt,
    }
    actions.set(id, action)
    actionErrors.delete(id)
    announcement.value = ""
    try {
        if (operation === "cancel") await runsApi.cancel(id, lifecycle.signal)
        else await runsApi.retry(id, action.stageName, lifecycle.signal)
        if (lifecycle.signal.aborted) return

        action.accepted = true
        actionTimers.set(
            id,
            window.setTimeout(() => {
                clearAction(id)
                actionErrors.set(
                    id,
                    "Сервер ещё не подтвердил изменение состояния. Обновите список перед повтором действия.",
                )
            }, 15000),
        )
        announcement.value =
            operation === "cancel"
                ? `Отмена №${id} принята`
                : `Повтор этапа «${stageNames[action.stageName]}» для запуска №${id} принят`
    } catch (error) {
        if (lifecycle.signal.aborted) return
        clearAction(id)
        actionErrors.set(
            id,
            uncertainResult(error)
                ? `${error.message} Результат действия неизвестен. Проверьте текущий статус.`
                : error.message,
        )
    }
    await refreshRuns()
}

async function toggleDetails(id) {
    if (details.value?.id === id) {
        details.value = null
        return
    }
    const state = reactive({ id, data: null, error: "" })
    details.value = state
    try {
        state.data = await runsApi.get(id, lifecycle.signal)
    } catch (error) {
        if (!lifecycle.signal.aborted) state.error = error.message
    }
}

async function openManifest(id) {
    const state = reactive({ id, content: "", error: "", loading: true })
    manifest.value = state
    if (!manifestDialog.value.open) manifestDialog.value.showModal()
    try {
        state.content = await runsApi.manifest(id, lifecycle.signal)
    } catch (error) {
        if (!lifecycle.signal.aborted) state.error = error.message
    } finally {
        state.loading = false
    }
}

function downloadManifest() {
    const { id, content } = manifest.value
    downloadJson(content, `manifest-${id}.json`)
}
</script>

<template>
    <div class="space-y-6">
        <section class="rounded-2xl border border-base-300 bg-base-100 p-5 shadow-sm sm:p-8">
            <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
                <h1 class="text-2xl font-semibold tracking-tight">Генерация и медиация</h1>
            </div>

            <form class="mt-5 space-y-5" @submit.prevent="startGeneration">
                <div class="grid gap-x-5 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
                    <label class="fieldset">
                        <span class="text-sm font-medium">Дата начала (МСК)</span>
                        <input
                            v-model="form.start_date"
                            class="input w-full"
                            type="date"
                            name="start_date"
                            max="9999-12-31"
                            required
                        />
                    </label>
                    <label v-for="field in countFields" :key="field.name" class="fieldset">
                        <span class="text-sm font-medium">{{ field.label }}</span>
                        <input
                            v-model="form[field.name]"
                            class="input w-full"
                            type="number"
                            :name="field.name"
                            :min="field.min"
                            :max="field.max"
                            :placeholder="field.placeholder"
                            :required="field.required"
                            step="1"
                        />
                    </label>
                    <label class="fieldset">
                        <span class="text-sm font-medium">Seed</span>
                        <input
                            v-model.trim="form.seed"
                            class="input w-full"
                            name="seed"
                            inputmode="numeric"
                            maxlength="20"
                            :placeholder="`По умолчанию ${defaultSeed}`"
                        />
                    </label>
                    <label class="flex items-center gap-3 self-end py-2 text-sm font-medium">
                        <input v-model="form.clean" class="checkbox checkbox-primary" type="checkbox" name="clean" />
                        Чистые данные
                    </label>
                </div>

                <LoadProfileEditor v-model="loadProfile" v-model:enabled="customLoadProfile" />
                <DefectConfigEditor v-model="defects" :clean="form.clean" />

                <div class="flex flex-wrap items-center gap-3">
                    <button class="btn btn-primary" type="submit" :disabled="creating">
                        <span v-if="creating" class="loading loading-spinner loading-sm" aria-hidden="true"></span>
                        Запустить генерацию
                    </button>
                    <p class="text-sm" role="status">{{ announcement }}</p>
                    <p v-if="createError" class="text-sm text-error" role="alert">{{ createError }}</p>
                </div>
            </form>
        </section>

        <section
            class="rounded-2xl border border-base-300 bg-base-100 p-5 shadow-sm sm:p-8"
            aria-labelledby="run-history"
        >
            <div class="flex flex-wrap items-center justify-between gap-3">
                <h2 id="run-history" class="text-xl font-semibold">Все генерации</h2>
                <button class="btn btn-outline btn-sm" type="button" :disabled="refreshing" @click="refreshRuns">
                    Обновить список
                </button>
            </div>

            <p v-if="listError" class="mt-4 text-sm text-error" role="alert">{{ listError }}</p>
            <p v-else-if="!listLoaded" class="mt-4 text-sm text-base-content/70" role="status">Загрузка запусков…</p>
            <p v-else-if="runs.length === 0" class="mt-4 text-sm text-base-content/70">Запусков пока нет.</p>

            <ul v-if="runs.length" class="mt-4 divide-y divide-base-300">
                <li v-for="run in runs" :key="run.run_id" class="py-4 last:pb-0">
                    <div class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                        <div>
                            <h3 class="font-semibold">Запуск (run_id: {{ run.run_id }})</h3>
                            <time class="text-xs text-base-content/70" :datetime="run.created_at">
                                {{ dateFormatter.format(new Date(run.created_at)) }} (МСК)
                            </time>
                        </div>
                        <div class="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                class="btn btn-ghost btn-sm"
                                :aria-expanded="details?.id === run.run_id"
                                @click="toggleDetails(run.run_id)"
                            >
                                {{ details?.id === run.run_id ? "Скрыть детали" : "Детали" }}
                            </button>
                            <button
                                v-if="findCancelableStage(run.stages)"
                                type="button"
                                class="btn btn-outline btn-error btn-sm"
                                :disabled="actions.has(run.run_id)"
                                @click="changeRun(run, 'cancel')"
                            >
                                {{ actions.get(run.run_id)?.operation === "cancel" ? "Отмена…" : "Прервать" }}
                            </button>
                            <button
                                v-for="stage in run.stages.filter(({ status }) => status === 'failed')"
                                :key="stage.stage"
                                type="button"
                                class="btn btn-outline btn-sm"
                                :disabled="actions.has(run.run_id)"
                                @click="changeRun(run, 'retry', stage)"
                            >
                                {{
                                    actions.get(run.run_id)?.operation === "retry" &&
                                    actions.get(run.run_id)?.stageName === stage.stage
                                        ? "Повтор…"
                                        : retryLabels[stage.stage]
                                }}
                            </button>
                            <button
                                v-if="generation(run)?.status === 'succeeded'"
                                type="button"
                                class="btn btn-outline btn-sm"
                                @click="openManifest(run.run_id)"
                            >
                                Манифест
                            </button>
                        </div>
                    </div>

                    <ul class="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
                        <li v-for="stage in run.stages" :key="stage.stage" class="min-w-0 text-sm">
                            <span class="mr-2">{{ stageNames[stage.stage] ?? stage.stage }}</span>
                            <span class="badge badge-sm" :class="statuses[stage.status]?.color">
                                {{ statuses[stage.status]?.label ?? stage.status }}
                            </span>
                            <p v-if="stage.last_error" class="mt-1 break-words text-error">{{ stage.last_error }}</p>
                        </li>
                    </ul>
                    <p v-if="actionErrors.has(run.run_id)" class="mt-2 text-sm text-error" role="alert">
                        {{ actionErrors.get(run.run_id) }}
                    </p>

                    <div v-if="details?.id === run.run_id" class="mt-4 rounded-lg bg-base-200 p-4 text-sm">
                        <p v-if="details.error" role="alert" class="text-error">{{ details.error }}</p>
                        <template v-else-if="details.data">
                            <dl class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                <div>
                                    <dt class="text-base-content/70">Дата начала</dt>
                                    <dd>{{ details.data.config.start_date }}</dd>
                                </div>
                                <div>
                                    <dt class="text-base-content/70">Количество дней</dt>
                                    <dd>{{ details.data.config.days ?? "—" }}</dd>
                                </div>
                                <div>
                                    <dt class="text-base-content/70">Seed</dt>
                                    <dd>{{ run.seed }}</dd>
                                </div>
                                <div>
                                    <dt class="text-base-content/70">Звонки</dt>
                                    <dd>{{ details.data.config.voice_count }}</dd>
                                </div>
                                <div>
                                    <dt class="text-base-content/70">SMS</dt>
                                    <dd>{{ details.data.config.sms_count }}</dd>
                                </div>
                                <div>
                                    <dt class="text-base-content/70">Чистые данные</dt>
                                    <dd>{{ details.data.config.clean ? "Да" : "Нет" }}</dd>
                                </div>
                            </dl>
                            <ul class="mt-3 space-y-1 border-t border-base-300 pt-3">
                                <li v-for="stage in run.stages" :key="stage.stage">
                                    <strong>{{ stageNames[stage.stage] ?? stage.stage }}</strong>
                                    · попыток: {{ stage.attempt }} · записей: {{ stage.records_count }} · файлов:
                                    {{ stage.files_count }}
                                </li>
                            </ul>
                        </template>
                        <p v-else role="status">Загрузка деталей…</p>
                    </div>
                </li>
            </ul>
        </section>

        <dialog ref="manifestDialog" class="modal" aria-labelledby="manifest-title" @close="manifest = null">
            <div class="modal-box max-w-4xl">
                <h2 id="manifest-title" class="text-lg font-semibold">Манифест запуска №{{ manifest?.id }}</h2>
                <p v-if="manifest?.loading" class="mt-4 text-sm" role="status">Загрузка манифеста…</p>
                <p v-else-if="manifest?.error" class="mt-4 text-sm text-error" role="alert">{{ manifest.error }}</p>
                <JsonPreview
                    v-else-if="manifest?.content"
                    :text="manifest.content"
                    class="mt-4 max-h-[50vh]"
                    aria-label="Содержимое манифеста"
                />
                <div class="modal-action flex-wrap">
                    <button
                        v-if="manifest?.error"
                        type="button"
                        class="btn btn-outline"
                        @click="openManifest(manifest.id)"
                    >
                        Повторить запрос
                    </button>
                    <button v-if="manifest?.content" type="button" class="btn btn-primary" @click="downloadManifest">
                        Скачать JSON
                    </button>
                    <form method="dialog"><button type="submit" class="btn">Закрыть</button></form>
                </div>
            </div>
            <form method="dialog" class="modal-backdrop">
                <button type="submit" aria-label="Закрыть манифест"></button>
            </form>
        </dialog>
    </div>
</template>
