import { ApiError, request, usesMockApi } from "./client.js"
import { getMockSubscriberUdr, listMockMonthlyUdr } from "./mockUdr.js"
import { validateMsisdn } from "./msisdn.js"
import { filterQuery, normalizeRunId, rangeQuery } from "./queryFilters.js"

const path = "/api/v1/udr"
const reportMonthPattern = /^[0-9]{4}-(0[1-9]|1[0-2])$/

function validateMonth(month) {
    if (!reportMonthPattern.test(month)) {
        throw new ApiError(400, "INVALID_REQUEST", "Укажите отчётный месяц в формате ГГГГ-ММ.")
    }
}

function periodQuery({ month, from, to }) {
    if (month !== undefined) {
        validateMonth(month)
        if (from !== undefined || to !== undefined) {
            throw new ApiError(400, "INVALID_REQUEST", "Укажите месяц или границы периода.")
        }
        return { month }
    }
    return rangeQuery({ from, to })
}

function runQuery(runId) {
    if (runId === undefined) return {}
    return { run_id: normalizeRunId(runId) }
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
