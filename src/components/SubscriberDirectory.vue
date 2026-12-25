<script setup>
import { onUnmounted, ref, watch } from "vue"
import { deleteSubscriber, listSubscribers, subscriberFields } from "@/api/subscribers.js"
import JsonPreview from "@/components/JsonPreview.vue"
import { downloadJson } from "@/utils/downloadJson.js"

const directory = ref(null)
const view = ref("table")
const loading = ref(false)
const error = ref("")
const props = defineProps({ refreshVersion: { type: Number, required: true } })
const emit = defineEmits(["invalidate-subscriber"])
const deletionDialog = ref(null)
const selectedMsisdn = ref("")
const deleting = ref(false)
const deletionMessage = ref("")
const deletionError = ref("")
const lifecycle = new AbortController()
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

function confirmDeletion(msisdn) {
    selectedMsisdn.value = msisdn
    deletionDialog.value.showModal()
}

function invalidateDirectory(msisdn) {
    request?.abort()
    request = undefined
    loading.value = false
    directory.value = null
    emit("invalidate-subscriber", msisdn)
}

async function removeSubscriber() {
    if (deleting.value) return
    const msisdn = selectedMsisdn.value
    deletionDialog.value.close()
    deleting.value = true
    deletionMessage.value = ""
    deletionError.value = ""

    try {
        await deleteSubscriber(msisdn, lifecycle.signal)
        if (lifecycle.signal.aborted) return
        deletionMessage.value = `Абонент ${msisdn} удалён.`
        invalidateDirectory(msisdn)
        await loadDirectory()
    } catch (reason) {
        if (lifecycle.signal.aborted) return
        if (reason.status === 404) {
            deletionError.value = `Абонент ${msisdn} уже отсутствует в справочнике.`
            invalidateDirectory(msisdn)
            await loadDirectory()
        } else if (reason.status === 0 || reason.status >= 500 || reason.code === "INVALID_RESPONSE") {
            deletionError.value = `${reason.message} Результат удаления неизвестен. Проверьте текущий справочник перед повтором.`
            invalidateDirectory(msisdn)
        } else {
            deletionError.value = reason.message
        }
    } finally {
        deleting.value = false
    }
}

watch(() => props.refreshVersion, loadDirectory)
onUnmounted(() => {
    lifecycle.abort()
    request?.abort()
})
</script>

<template>
    <section
        class="rounded-2xl border border-base-300 bg-base-100 p-5 shadow-sm sm:p-8"
        aria-labelledby="subscriber-directory"
    >
        <h2 id="subscriber-directory" class="text-xl font-semibold">Справочник абонентов</h2>

        <div class="mt-4 flex flex-wrap items-center gap-3">
            <button type="button" class="btn btn-primary" :disabled="loading || deleting" @click="loadDirectory">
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
                :disabled="loading || deleting"
                @click="downloadJson(directory.text, 'subscribers.json')"
            >
                Скачать JSON
            </button>
        </div>

        <p v-if="deleting" class="mt-4 text-sm" role="status">Удаление абонента…</p>
        <p v-if="deletionMessage" class="mt-4 text-sm" role="status">{{ deletionMessage }}</p>
        <p v-if="deletionError" class="mt-4 text-sm text-error" role="alert">{{ deletionError }}</p>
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
                            <th scope="col">Действия</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="subscriber in directory.items" :key="subscriber.msisdn">
                            <td v-for="field in subscriberFields" :key="field">{{ subscriber[field] }}</td>
                            <td>
                                <button
                                    type="button"
                                    class="btn btn-outline btn-error btn-sm"
                                    :disabled="loading || deleting"
                                    :aria-label="`Удалить абонента ${subscriber.msisdn}`"
                                    @click="confirmDeletion(subscriber.msisdn)"
                                >
                                    Удалить
                                </button>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>
        <dialog ref="deletionDialog" class="modal" aria-labelledby="subscriber-delete-title">
            <div class="modal-box">
                <h3 id="subscriber-delete-title" class="text-lg font-semibold">Удалить абонента?</h3>
                <p class="mt-3 text-sm">Номер {{ selectedMsisdn }} будет удалён из текущего справочника.</p>
                <div class="modal-action">
                    <form method="dialog"><button type="submit" class="btn" autofocus>Отмена</button></form>
                    <button type="button" class="btn btn-error" @click="removeSubscriber">Удалить</button>
                </div>
            </div>
        </dialog>
    </section>
</template>
