<script setup>
import { defectFields } from "@/api/defectConfig.js"

const defects = defineModel({ type: Object, required: true })
defineProps({ clean: { type: Boolean, required: true } })
</script>

<template>
    <fieldset class="space-y-4 rounded-lg border border-base-content/30 p-4">
        <legend class="px-2 text-base font-semibold">Доли дефектов</legend>

        <p v-if="clean" class="text-sm text-base-content/70">
            Режим «Чистые данные» отключает все четыре дефекта. Введённые значения сохранятся при переключении режима.
        </p>
        <p v-else class="text-sm text-base-content/70">
            Укажите целевые доли дефектов от 0 до 100%. Пустое поле оставляет штатное значение, 0 отключает дефект.
        </p>

        <div class="grid gap-x-5 gap-y-3 sm:grid-cols-2">
            <label v-for="field in defectFields" :key="field.name" class="fieldset content-start">
                <span class="text-sm font-medium">{{ field.label }}, %</span>
                <input
                    v-model.number="defects[field.name]"
                    class="input w-full"
                    type="number"
                    :name="`defects.${field.name}`"
                    min="0"
                    max="100"
                    step="any"
                    :placeholder="`По умолчанию ${field.defaultPercent}`"
                    :disabled="clean"
                />
                <span class="text-xs text-base-content/70">{{ field.description }}</span>
            </label>
        </div>
    </fieldset>
</template>
