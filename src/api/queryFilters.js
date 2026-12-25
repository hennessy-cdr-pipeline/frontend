import { ApiError } from "./client.js"

export const int64Max = (1n << 63n) - 1n
const unsignedDecimalIntegerPattern = /^\d+$/
const utcDateTimeWithoutZonePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/
const rfc3339Pattern = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(\.\d+)?(Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/

export function normalizeRunId(runId) {
    const id = Number.isSafeInteger(runId) || typeof runId === "bigint" ? String(runId) : runId
    const value = typeof id === "string" && unsignedDecimalIntegerPattern.test(id) ? BigInt(id) : 0n
    if (value < 1n || value > int64Max) {
        throw new ApiError(400, "INVALID_REQUEST", "run_id должен быть положительным целым числом в диапазоне int64.")
    }
    return value.toString()
}

export function parseQueryDateTime(value) {
    let text = value
    if (typeof value === "string" && utcDateTimeWithoutZonePattern.test(value)) {
        text = value.length === 16 ? `${value}:00Z` : `${value}Z`
    }
    const match = typeof text === "string" ? rfc3339Pattern.exec(text) : null
    if (!match) throw new ApiError(400, "INVALID_REQUEST", "Укажите корректные даты и время в RFC 3339.")

    const [, local, fraction = "", zone] = match
    const calendar = new Date(`${local}Z`)
    const milliseconds = Date.parse(`${local}${zone}`)
    if (
        Number.isNaN(calendar.getTime()) ||
        calendar.toISOString().slice(0, 19) !== local ||
        !Number.isFinite(milliseconds)
    ) {
        throw new ApiError(400, "INVALID_REQUEST", "Укажите корректные даты и время в RFC 3339.")
    }

    const utc = new Date(milliseconds).toISOString()
    if (utc.length !== 24) throw new ApiError(400, "INVALID_REQUEST", "Дата выходит за диапазон RFC 3339.")

    // The server represents timestamps with nanosecond precision.
    const digits = fraction.slice(1, 10).replace(/0+$/, "")
    return {
        text: `${utc.slice(0, 19)}${digits ? `.${digits}` : ""}Z`,
        nanoseconds: BigInt(milliseconds) * 1000000n + BigInt(digits.padEnd(9, "0")),
    }
}

export function rangeQuery({ from, to }) {
    if (from === undefined && to === undefined) return {}
    if (from === undefined || to === undefined) {
        throw new ApiError(400, "INVALID_REQUEST", "Укажите обе границы периода.")
    }
    const start = parseQueryDateTime(from)
    const end = parseQueryDateTime(to)
    if (start.nanoseconds >= end.nanoseconds) {
        throw new ApiError(400, "INVALID_REQUEST", "Конец периода должен быть позже начала.")
    }
    return { from: start.text, to: end.text }
}

export function filterQuery({ type = "", direction = "", roaming = "" }) {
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
