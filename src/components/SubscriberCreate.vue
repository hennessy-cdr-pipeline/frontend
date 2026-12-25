<script setup>
import { onUnmounted, reactive, ref } from "vue"
import { createSubscriber, subscriberFields } from "@/api/subscribers.js"
import { subscriberDefaults, subscriberNumberFields, subscriberProfiles } from "@/api/subscriberConfig.js"
import JsonPreview from "@/components/JsonPreview.vue"

const emit = defineEmits(["refresh-catalog"])
const form = reactive(Object.fromEntries(subscriberFields.map((name) => [name, ""])))
const creating = ref(false)
const error = ref("")
const uncertain = ref(false)
const result = ref(null)
const lifecycle = new AbortController()

async function submitSubscriber() {
    if (creating.value) return
    creating.value = true
    error.value = ""
    uncertain.value = false
    result.value = null

    try {
        const body = Object.fromEntries(Object.entries(form).filter(([, value]) => value !== ""))
        const response = await createSubscriber(body, lifecycle.signal)
        if (lifecycle.signal.aborted) return

        result.value = response
        emit("refresh-catalog")
    } catch (reason) {
        if (lifecycle.signal.aborted) return
        uncertain.value = reason.status === 0 || reason.status >= 500 || reason.code === "INVALID_RESPONSE"
        error.value = uncertain.value
            ? `${reason.message} Результат создания неизвестен. Проверьте текущий справочник перед повтором.`
            : reason.message
    } finally {
        creating.value = false
    }
}

onUnmounted(() => lifecycle.abort())
</script>

<template>
    <section
        class="rounded-2xl border border-base-300 bg-base-100 p-5 shadow-sm sm:p-8"
        aria-labelledby="subscriber-create"
    >
        <h2 id="subscriber-create" class="text-xl font-semibold">Добавление абонента</h2>
        <p class="mt-2 text-sm text-base-content/70">Оставьте поля пустыми для автоматического заполнения.</p>

        <form class="mt-4 space-y-4" @submit.prevent="submitSubscriber">
            <fieldset :disabled="creating" class="grid gap-x-5 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
                <label v-for="field in subscriberNumberFields" :key="field.name" class="fieldset content-start">
                    <span class="text-sm font-medium">{{ field.label }}</span>
                    <input
                        v-model="form[field.name]"
                        class="input w-full"
                        :name="field.name"
                        inputmode="numeric"
                        :pattern="field.pattern"
                        :maxlength="field.maxlength"
                        :title="field.hint"
                        :placeholder="subscriberDefaults[field.name] ?? 'Автоматически'"
                    />
                    <span class="text-xs text-base-content/70">{{ field.hint }}</span>
                </label>
                <label class="fieldset content-start">
                    <span class="text-sm font-medium">Дата регистрации</span>
                    <input
                        v-model="form.registration_date"
                        class="input w-full"
                        type="date"
                        name="registration_date"
                        min="0001-01-01"
                        max="9999-12-31"
                    />
                    <span class="text-xs text-base-content/70">По умолчанию — текущая дата по Москве.</span>
                </label>
                <label class="fieldset content-start">
                    <span class="text-sm font-medium">Профиль абонента</span>
                    <select v-model="form.profile" class="select w-full" name="profile">
                        <option value="">Автоматически (private)</option>
                        <option v-for="profile in subscriberProfiles" :key="profile" :value="profile">
                            {{ profile }}
                        </option>
                    </select>
                </label>
            </fieldset>

            <div class="flex flex-wrap items-center gap-3">
                <button type="submit" class="btn btn-primary" :disabled="creating">Добавить абонента</button>
                <button v-if="uncertain" type="button" class="btn btn-outline" @click="emit('refresh-catalog')">
                    Проверить справочник
                </button>
                <p v-if="creating" class="text-sm" role="status">Добавление абонента…</p>
            </div>
        </form>

        <p v-if="error" class="mt-4 text-sm text-error" role="alert">{{ error }}</p>
        <div v-if="result" class="mt-5 space-y-3">
            <h3 class="font-semibold" role="status">Абонент {{ result.subscriber.msisdn }} добавлен.</h3>
            <JsonPreview :text="result.text" class="max-h-96" aria-label="JSON созданного абонента" />
        </div>
    </section>
</template>
