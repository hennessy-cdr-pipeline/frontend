import { ApiError, parseJson, request, usesMockApi } from "./client.js"
import { listMockRunEvents } from "./mockEvents.js"
import { validateMsisdn } from "./msisdn.js"
import { filterQuery, int64Max, normalizeRunId, parseQueryDateTime, rangeQuery } from "./queryFilters.js"

const queryFields = ["msisdn", "from", "to", "type", "direction", "roaming", "limit", "cursor"]
const causes = ["NORMAL_RELEASE", "UNSUCCESSFUL_ATTEMPT", "ABNORMAL_RELEASE", "PARTIAL_RECORD"]

function eventsQuery(options) {
    if (
        !options ||
        typeof options !== "object" ||
        Array.isArray(options) ||
        Object.keys(options).some((field) => !queryFields.includes(field))
    ) {
        throw new ApiError(400, "INVALID_REQUEST", "Некорректные параметры запроса событий.")
    }

    const { msisdn, limit, cursor } = options
    const params = { ...rangeQuery(options), ...filterQuery(options) }
    if (msisdn !== undefined) {
        validateMsisdn(msisdn)
        params.msisdn = msisdn
    }
    if (limit !== undefined) {
        if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
            throw new ApiError(400, "INVALID_REQUEST", "Размер страницы должен быть целым числом от 1 до 1000.")
        }
        params.limit = limit
    }
    if (cursor !== undefined) {
        if (typeof cursor !== "string" || cursor.length === 0) {
            throw new ApiError(400, "INVALID_REQUEST", "Курсор должен быть непустой строкой.")
        }
        params.cursor = cursor
    }
    return params
}

function isEvent(item) {
    const duration = Number.isSafeInteger(item?.duration_sec) ? String(item.duration_sec) : item?.duration_sec
    if (
        typeof item?.record_id !== "string" ||
        item.record_id.length === 0 ||
        !["voice", "sms"].includes(item.type) ||
        !["incoming", "outgoing"].includes(item.direction) ||
        typeof item.roaming !== "boolean" ||
        !causes.includes(item.cause_for_term) ||
        typeof duration !== "string" ||
        !/^\d+$/.test(duration) ||
        BigInt(duration) > int64Max ||
        typeof item.start_time !== "string" ||
        !/(Z|[+-]\d{2}:\d{2})$/.test(item.start_time)
    ) {
        return false
    }

    try {
        validateMsisdn(item.msisdn)
        parseQueryDateTime(item.start_time)
        return true
    } catch {
        return false
    }
}

export async function getRunEvents(runId, options = {}, signal) {
    const id = normalizeRunId(runId)
    const params = eventsQuery(options)
    const query = new URLSearchParams(params).toString()
    const endpoint = `/api/v1/runs/${encodeURIComponent(id)}/events`

    const text = usesMockApi
        ? JSON.stringify({ ...listMockRunEvents(id, params), run_id: JSON.rawJSON(id) }, null, 2)
        : await request(query ? `${endpoint}?${query}` : endpoint, { signal, raw: true })

    const data = parseJson(text)
    if (
        String(data?.run_id) !== id ||
        !Array.isArray(data?.items) ||
        data.items.length > (params.limit ?? 100) ||
        !data.items.every(isEvent) ||
        (data.next_cursor !== null && (typeof data.next_cursor !== "string" || data.next_cursor.length === 0))
    ) {
        throw new ApiError(200, "INVALID_RESPONSE", "Сервер вернул страницу событий в неожиданном формате.")
    }

    return { text, run_id: data.run_id, items: data.items, next_cursor: data.next_cursor }
}
