<script setup>
import hljs from "highlight.js/lib/core"
import json from "highlight.js/lib/languages/json"
import { computed } from "vue"

const props = defineProps({
    text: { type: String, required: true },
})

hljs.registerLanguage("json", json)

const formatted = computed(() => JSON.stringify(JSON.parse(props.text), null, 2))
const highlighted = computed(() => hljs.highlight(formatted.value, { language: "json" }).value)
</script>

<template>
    <pre
        class="overflow-auto rounded-lg bg-slate-950 p-4 text-sm text-slate-200"
        tabindex="0"
    ><code v-html="highlighted"></code></pre>
</template>

<style scoped>
:deep(.hljs-attr) {
    color: var(--color-sky-300);
}

:deep(.hljs-string) {
    color: var(--color-emerald-300);
}

:deep(.hljs-number) {
    color: var(--color-amber-300);
}

:deep(.hljs-literal) {
    color: var(--color-violet-300);
}
</style>
