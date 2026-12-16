import { request, usesMockApi } from "./client.js"

let demoChecks = 0

export async function getHealth(signal) {
    if (usesMockApi) return { status: ++demoChecks % 4 === 0 ? "unavailable" : "ok" }
    return request("/health", { signal, acceptError: 503 })
}
