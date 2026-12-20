import { ApiError, request, usesMockApi } from "./client.js"
import { getMockSubscriberUdr, listMockMonthlyUdr } from "./mockUdr.js"
import { validateMsisdn } from "./msisdn.js"

const path = "/api/v1/udr"
const INT64_MAX = (1n << 63n) - 1n
const reportMonthPattern = /^[0-9]{4}-(0[1-9]|1[0-2])$/
const utcDateTimeWithoutZonePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/
const unsignedDecimalIntegerPattern = /^\d+$/

function validateMonth(month) {
    if (!reportMonthPattern.test(month)) {
        throw new ApiError(400, "INVALID_REQUEST", "Укажите отчётный месяц в формате ГГГГ-ММ.")
    }
}

function utcBoundary(value) {
    if (!utcDateTimeWithoutZonePattern.test(value)) {
        throw new ApiError(400, "INVALID_REQUEST", "Укажите обе границы периода в UTC.")
    }

    const dateTime = value.length === 16 ? `${value}:00` : value
    const timestamp = new Date(`${dateTime}Z`)
    if (Number.isNaN(timestamp.getTime()) || timestamp.toISOString().slice(0, 19) !== dateTime) {
        throw new ApiError(400, "INVALID_REQUEST", "Укажите корректные даты и время в UTC.")
    }
    return `${dateTime}Z`
}

function periodQuery({ month, from, to }) {
    if (month !== undefined) {
        validateMonth(month)
        if (from !== undefined || to !== undefined) {
            throw new ApiError(400, "INVALID_REQUEST", "Укажите месяц или границы периода.")
        }
        return { month }
    }
    if (from === undefined && to === undefined) return {}

    const start = utcBoundary(from)
    const end = utcBoundary(to)
    if (start >= end) {
        throw new ApiError(400, "INVALID_REQUEST", "Конец периода должен быть позже начала.")
    }
    return { from: start, to: end }
}

function filterQuery({ type = "", direction = "", roaming = "" }) {
    if (!["", "voice", "sms"].includes(type)) {
        throw new ApiError(400, "INVALID_REQUEST", "Неизвестный тип услуги.")
    }
    if (!["", "incoming", "outgoing"].includes(direction)) {
        throw new ApiError(400, "INVALID_REQUEST", "Неизвестное направление.")
    }
    if (roaming !== "" && typeof roaming !== "boolean") {
        throw new ApiError(400, "INVALID_REQUEST", "Некорректное значение фильтра роуминга.")
    }
    return Object.fromEntries(Object.entries({ type, direction, roaming }).filter(([, value]) => value !== ""))
}

function runQuery(runId) {
    if (runId === undefined) return {}
    const id = Number.isSafeInteger(runId) ? String(runId) : runId
    const value = typeof id === "string" && unsignedDecimalIntegerPattern.test(id) ? BigInt(id) : 0n
    if (value < 1n || value > INT64_MAX) {
        throw new ApiError(400, "INVALID_REQUEST", "run_id должен быть положительным целым числом в диапазоне int64.")
    }
    return { run_id: value.toString() }
}

export async function getMonthlyUdr(options, signal) {
    const { month } = options
    validateMonth(month)

    const params = { month, ...filterQuery(options), ...runQuery(options.runId) }
    const query = new URLSearchParams(params)
    const text = usesMockApi
        ? JSON.stringify(await listMockMonthlyUdr(params), null, 2)
        : await request(`${path}?${query}`, { signal, raw: true })
    const { items } = JSON.parse(text) ?? {}
    if (!Array.isArray(items)) {
        throw new ApiError(200, "INVALID_RESPONSE", "Сервер вернул отчёт в неожиданном формате.")
    }

    // Keep the original text so preview and download preserve every int64 digit.
    return { text, count: items.length }
}

export async function getSubscriberUdr(msisdn, options, signal) {
    validateMsisdn(msisdn)

    const params = { ...periodQuery(options), ...filterQuery(options), ...runQuery(options.runId) }
    const query = new URLSearchParams(params).toString()
    const endpoint = `${path}/${encodeURIComponent(msisdn)}`
    const text = usesMockApi
        ? JSON.stringify(await getMockSubscriberUdr(msisdn, params), null, 2)
        : await request(query ? `${endpoint}?${query}` : endpoint, { signal, raw: true })
    const report = JSON.parse(text)
    if (report?.msisdn !== msisdn) {
        throw new ApiError(200, "INVALID_RESPONSE", "Сервер вернул отчёт в неожиданном формате.")
    }

    return { text }
}
