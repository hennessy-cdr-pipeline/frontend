import { mockRuns } from "./mockRuns.js"

const runsUrl = import.meta.env.VITE_RUNS_API_URL?.trim().replace(/\/+$/, "")
export const usesMockRuns = !runsUrl

function stringifyRun(value, space) {
    // Int64 seeds outside the safe integer range are kept as strings in UI state.
    return JSON.stringify(
        value,
        (key, item) => (key === "seed" && typeof item === "string" ? JSON.rawJSON(item) : item),
        space,
    )
}

function parseRun(text) {
    return JSON.parse(text, (_key, value, context) => {
        const source = context?.source
        return typeof value === "number" && !Number.isSafeInteger(value) && /^-?\d+$/.test(source) ? source : value
    })
}

async function request(path, { method = "GET", body, signal, raw = false } = {}) {
    const response = await fetch(`${runsUrl}${path}`, {
        method,
        body: body === undefined ? undefined : stringifyRun(body),
        headers:
            body === undefined
                ? { Accept: "application/json" }
                : {
                      Accept: "application/json",
                      "Content-Type": "application/json",
                  },
        signal,
        cache: "no-store",
    })
    const text = await response.text()
    if (!response.ok) {
        const message = parseErrorMessage(text)
        throw new Error(message || `HTTP ${response.status}`)
    }
    if (raw) return text
    return parseRun(text)
}

function parseErrorMessage(text) {
    try {
        return JSON.parse(text)?.message
    } catch {
        return ""
    }
}

const httpRuns = {
    list: (signal) => request("", { signal }),
    get: (id, signal) => request(`/${id}`, { signal }),
    create: (body, signal) => request("", { method: "POST", body, signal }),
    cancel: (id, signal) => request(`/${id}/cancel`, { method: "POST", signal }),
    retry: (id, stage, signal) => request(`/${id}/retry`, { method: "POST", body: { stage }, signal }),
    manifest: (id, signal) => request(`/${id}/manifest`, { signal, raw: true }),
}

export const runsApi = usesMockRuns
    ? { ...mockRuns, manifest: async (id) => stringifyRun(await mockRuns.manifest(id), 2) }
    : httpRuns
