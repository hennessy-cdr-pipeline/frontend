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
        class="overflow-auto rounded-lg border border-base-300 bg-base-200 p-4 text-sm text-base-content"
        tabindex="0"
    ><code v-html="highlighted"></code></pre>
</template>

<style scoped>
:deep(.hljs-attr) {
    color: light-dark(var(--color-sky-800), var(--color-sky-300));
}

:deep(.hljs-string) {
    color: light-dark(var(--color-emerald-800), var(--color-emerald-300));
}

:deep(.hljs-number) {
    color: light-dark(var(--color-amber-800), var(--color-amber-300));
}

:deep(.hljs-literal) {
    color: light-dark(var(--color-violet-800), var(--color-violet-300));
}
</style>
