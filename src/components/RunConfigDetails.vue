<script setup>
import { computed } from "vue"
import { defectFields } from "@/api/defectConfig.js"
import { weekdays } from "@/api/loadProfile.js"

const props = defineProps({
    config: { type: Object, required: true },
    seed: { type: [Number, String], required: true },
})

const fromManifest = computed(() => Object.hasOwn(props.config, "window"))
const scheduleRows = computed(() =>
    Object.entries(weekdays).flatMap(([day, label]) =>
        (props.config.load_profile?.[day] ?? []).map((interval) => ({ day, label, ...interval })),
    ),
)
</script>

<template>
    <dl class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div>
            <dt class="text-base-content/70">Дата начала (МСК)</dt>
            <dd>{{ config.start_date ?? "—" }}</dd>
        </div>
        <div>
            <dt class="text-base-content/70">Количество дней</dt>
            <dd>{{ config.days ?? "—" }}</dd>
        </div>
        <div>
            <dt class="text-base-content/70">Seed</dt>
            <dd>{{ config.seed ?? seed }}</dd>
        </div>
        <div>
            <dt class="text-base-content/70">Звонки</dt>
            <dd>{{ config.voice_count ?? "—" }}</dd>
        </div>
        <div>
            <dt class="text-base-content/70">SMS</dt>
            <dd>{{ config.sms_count ?? "—" }}</dd>
        </div>
        <div>
            <dt class="text-base-content/70">Чистые данные</dt>
            <dd>{{ config.clean === undefined ? "—" : config.clean ? "Да" : "Нет" }}</dd>
        </div>
        <div v-if="config.window !== undefined">
            <dt class="text-base-content/70">Окно группировки файлов</dt>
            <dd>{{ config.window }}</dd>
        </div>
        <div v-if="config.subscribers_sha256 !== undefined" class="min-w-0 lg:col-span-2">
            <dt class="text-base-content/70">SHA-256 справочника абонентов</dt>
            <dd class="break-all">{{ config.subscribers_sha256 }}</dd>
        </div>
    </dl>

    <section class="mt-3 space-y-2 border-t border-base-300 pt-3" aria-label="Сохранённое расписание нагрузки">
        <h4 class="font-semibold">Недельное расписание нагрузки (МСК)</h4>
        <p v-if="config.load_profile === undefined" class="text-base-content/70">
            {{ fromManifest ? "Настройки расписания не сохранены." : "Штатное расписание." }}
        </p>
        <p v-else-if="scheduleRows.length === 0" class="text-base-content/70">Равномерная нагрузка.</p>
        <div v-else class="overflow-x-auto">
            <table class="table table-sm" aria-label="Интервалы нагрузки">
                <thead>
                    <tr>
                        <th scope="col">День недели</th>
                        <th scope="col">Начало</th>
                        <th scope="col">Конец</th>
                        <th scope="col">Рост, %</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="row in scheduleRows" :key="`${row.day}-${row.from}`">
                        <td>{{ row.label }}</td>
                        <td>{{ row.from }}</td>
                        <td>{{ row.to }}</td>
                        <td>{{ row.increase_percent ?? "—" }}</td>
                    </tr>
                </tbody>
            </table>
        </div>
    </section>

    <section class="mt-3 space-y-2 border-t border-base-300 pt-3" aria-label="Сохранённые доли дефектов">
        <h4 class="font-semibold">Доли дефектов</h4>
        <p v-if="config.clean" class="text-base-content/70">Режим «Чистые данные» отключает все дефекты.</p>
        <p v-if="fromManifest && config.defects === undefined" class="text-base-content/70">
            Настройки долей дефектов не сохранены.
        </p>
        <dl v-else class="grid gap-3 sm:grid-cols-2">
            <div v-for="field in defectFields" :key="field.name">
                <dt class="text-base-content/70">{{ field.label }}</dt>
                <dd>
                    {{ config.defects?.[field.name] !== undefined ? `${config.defects[field.name]}%` : "Не задано" }}
                </dd>
            </div>
        </dl>
    </section>
</template>
