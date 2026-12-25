<script setup>
import { peakEndPattern, peakStartPattern, weekdays } from "@/api/loadProfile.js"

const schedule = defineModel({ type: Object, required: true })
const enabled = defineModel("enabled", { type: Boolean, required: true })

function addInterval(day) {
    schedule.value[day] ??= []
    schedule.value[day].push({ from: "", to: "", increase_percent: "" })
}

function removeInterval(day, index) {
    schedule.value[day].splice(index, 1)
    if (schedule.value[day].length === 0) delete schedule.value[day]
}
</script>

<template>
    <fieldset class="space-y-4 rounded-lg border border-base-content/30 p-4">
        <legend class="px-2 text-base font-semibold">Недельное расписание нагрузки</legend>

        <label class="fieldset max-w-xs">
            <span class="text-sm font-medium">Режим расписания</span>
            <select v-model="enabled" name="load_profile_mode" class="select w-full">
                <option :value="false">Штатное расписание</option>
                <option :value="true">Пользовательское расписание</option>
            </select>
        </label>
        <p v-if="!enabled" class="text-sm text-base-content/70">
            Генератор использует штатные профили активности для будней и выходных.
        </p>

        <template v-else>
            <p class="text-sm text-base-content/70">
                Расписание повторяется каждую неделю по московскому времени (UTC+3) для звонков и SMS. Вне интервалов
                действует базовая нагрузка. Пустое расписание задаёт равномерное распределение. Общие количества звонков
                и SMS сохраняются. Значение 20 увеличивает активность на 20%. Конец суток — 24:00. Для пика через
                полночь добавьте отдельные интервалы в соседних днях.
            </p>

            <fieldset
                v-for="(label, day) in weekdays"
                :key="day"
                :aria-label="label"
                class="space-y-2 border-t border-base-300 pt-3"
            >
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <h3 class="font-medium">{{ label }}</h3>
                    <button
                        type="button"
                        class="btn btn-outline btn-sm"
                        :aria-label="`Добавить интервал: ${label}`"
                        @click="addInterval(day)"
                    >
                        Добавить интервал
                    </button>
                </div>
                <div
                    v-for="(interval, index) in schedule[day]"
                    :key="index"
                    class="grid grid-cols-2 items-end gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]"
                >
                    <label class="fieldset pb-0">
                        <span class="text-sm font-medium">Начало (включительно)</span>
                        <input
                            v-model="interval.from"
                            class="input w-full"
                            :name="`load_profile.${day}.${index}.from`"
                            :pattern="peakStartPattern"
                            placeholder="08:00"
                            title="ЧЧ:ММ, от 00:00 до 23:59"
                            maxlength="5"
                            required
                        />
                    </label>
                    <label class="fieldset pb-0">
                        <span class="text-sm font-medium">Конец (исключительно)</span>
                        <input
                            v-model="interval.to"
                            class="input w-full"
                            :name="`load_profile.${day}.${index}.to`"
                            :pattern="peakEndPattern"
                            placeholder="24:00"
                            title="ЧЧ:ММ, от 00:00 до 24:00"
                            maxlength="5"
                            required
                        />
                    </label>
                    <label class="fieldset pb-0">
                        <span class="text-sm font-medium">Рост активности, %</span>
                        <input
                            v-model.number="interval.increase_percent"
                            class="input w-full"
                            :name="`load_profile.${day}.${index}.increase_percent`"
                            type="number"
                            min="0"
                            step="any"
                            placeholder="20"
                            required
                        />
                    </label>
                    <button
                        type="button"
                        class="btn btn-outline btn-error"
                        :aria-label="`Удалить интервал ${index + 1}: ${label}`"
                        @click="removeInterval(day, index)"
                    >
                        Удалить
                    </button>
                </div>
            </fieldset>
        </template>
    </fieldset>
</template>
