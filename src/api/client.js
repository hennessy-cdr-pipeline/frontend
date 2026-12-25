const env = import.meta.env ?? {}
const base = env.VITE_API_BASE_URL?.trim().replace(/\/+$/, "") ?? ""

export const usesMockApi = env.VITE_API_MODE ? env.VITE_API_MODE === "mock" : !base

export class ApiError extends Error {
    constructor(status, code, message) {
        super(message)
        this.status = status
        this.code = code
    }
}

export function stringifyRun(value, space) {
    // The form stores int64 seeds outside the safe Number range as decimal strings.
    return JSON.stringify(
        value,
        (key, item) => (key === "seed" && typeof item === "string" ? JSON.rawJSON(item) : item),
        space,
    )
}

export function parseJson(text) {
    return JSON.parse(text, (_key, value, context) => {
        const source = context?.source
        return typeof value === "number" && !Number.isSafeInteger(value) && /^-?\d+$/.test(source) ? source : value
    })
}

export async function request(path, { method = "GET", body, signal, raw = false, acceptError } = {}) {
    const url = base + path
    const timeout = AbortSignal.timeout(15000)
    const serialized = body === undefined ? undefined : stringifyRun(body)
    const headers = { Accept: "application/json" }
    if (serialized !== undefined) headers["Content-Type"] = "application/json"

    let response, text
    try {
        response = await fetch(url, {
            method,
            body: serialized,
            headers,
            signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
            cache: "no-store",
        })
        text = await response.text()
    } catch (error) {
        if (signal?.aborted) throw error
        if (timeout.aborted) throw new ApiError(0, "TIMEOUT", "Сервер не ответил вовремя.")
        throw new ApiError(0, "NETWORK_ERROR", "Не удалось связаться с сервером.")
    }

    if (response.status === 204) return raw ? "" : null

    let data
    try {
        data = raw && response.ok ? JSON.parse(text) : parseJson(text)
    } catch {
        if (!response.ok) throw new ApiError(response.status, null, `HTTP ${response.status}`)
        throw new ApiError(response.status, "INVALID_RESPONSE", "Сервер вернул некорректный JSON.")
    }
    if (!response.ok && response.status !== acceptError) {
        throw new ApiError(response.status, data?.code, data?.message || `HTTP ${response.status}`)
    }
    return raw ? text : data
}
