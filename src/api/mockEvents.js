import { ApiError } from "./client.js"
import { getMockReportRun } from "./mockRuns.js"
import { parseQueryDateTime } from "./queryFilters.js"

const controlDate = "2026-04-01"
const millisecondsPerHour = 60 * 60 * 1000
const millisecondsPerDay = 24 * millisecondsPerHour
const controlSamples = {
    79161234567: [
        { hour: 0, type: "voice", direction: "incoming", duration: 120 },
        { hour: 1, type: "voice", direction: "incoming", duration: 120, partner: "262-01" },
        { hour: 2, type: "voice", direction: "outgoing", duration: 120 },
        { day: 1, hour: 9, type: "voice", direction: "outgoing", cause: "UNSUCCESSFUL_ATTEMPT", duplicates: 1 },
        {
            day: 1,
            hour: 10,
            type: "voice",
            direction: "incoming",
            duration: 360,
            cause: "ABNORMAL_RELEASE",
            sourceRecords: 2,
            merged: 2,
            late: 1,
        },
        {
            day: 1,
            hour: 11,
            type: "voice",
            direction: "outgoing",
            duration: 60,
            cause: "PARTIAL_RECORD",
            sourceRecords: 2,
            merged: 2,
            incomplete: true,
        },
    ],
    79001112233: [
        { hour: 1, type: "sms", direction: "incoming" },
        { hour: 3, type: "sms", direction: "outgoing", partner: "262-01" },
    ],
    79001112244: [],
}

const newSubscriberSamples = [
    { hour: 0, type: "voice", direction: "outgoing", duration: 90 },
    { hour: 1, type: "sms", direction: "incoming" },
]

function limitedSamples(samples, config) {
    const voice = samples.filter(({ type }) => type === "voice").slice(0, config.voice_count)
    const sms = samples.filter(({ type }) => type === "sms").slice(0, config.sms_count)
    return [...voice, ...sms]
}

function eventsOnDate(msisdn, samples, date) {
    const midnight = Date.parse(`${date}T00:00:00Z`)
    return samples.map((sample, index) => {
        const cause = sample.cause ?? "NORMAL_RELEASE"
        const timestamp = midnight + (sample.day ?? 0) * millisecondsPerDay + sample.hour * millisecondsPerHour
        return {
            event: {
                record_id: `cdr-${msisdn}-${date}-${String(index + 1).padStart(3, "0")}`,
                msisdn,
                type: sample.type,
                direction: sample.direction,
                start_time: new Date(timestamp).toISOString(),
                duration_sec: sample.type === "sms" || cause === "UNSUCCESSFUL_ATTEMPT" ? 0 : sample.duration,
                roaming: Boolean(sample.partner),
                cause_for_term: cause,
            },
            partner: sample.partner,
            sourceRecords: sample.sourceRecords ?? 1,
            duplicates: sample.duplicates ?? 0,
            merged: sample.merged ?? 0,
            incomplete: sample.incomplete ?? false,
            late: sample.late ?? 0,
        }
    })
}

export function getMockEvents(config, subscribers) {
    const events = subscribers.flatMap(({ msisdn }) => {
        const samples = controlSamples[msisdn]
        if (samples === undefined) {
            return eventsOnDate(msisdn, limitedSamples(newSubscriberSamples, config), config.start_date)
        }

        const controls = eventsOnDate(msisdn, samples, controlDate)
        if (config.start_date.slice(0, 7) !== controlDate.slice(0, 7)) {
            const startSamples = limitedSamples(samples, config).map((sample) => ({ ...sample, day: 0 }))
            controls.push(...eventsOnDate(msisdn, startSamples, config.start_date))
        }
        return controls
    })

    return events.sort(
        ({ event: a }, { event: b }) =>
            a.start_time.localeCompare(b.start_time) || a.record_id.localeCompare(b.record_id),
    )
}

export function filterMockEvents(events, { msisdn, from, to, type, direction, roaming }) {
    const start = from == null ? null : parseQueryDateTime(from).nanoseconds
    const end = to == null ? null : parseQueryDateTime(to).nanoseconds

    return events.filter(({ event }) => {
        const timestamp = BigInt(Date.parse(event.start_time)) * 1000000n
        return (
            (msisdn === undefined || msisdn === event.msisdn) &&
            (start === null || timestamp >= start) &&
            (end === null || timestamp < end) &&
            (type === undefined || type === event.type) &&
            (direction === undefined || direction === event.direction) &&
            (roaming === undefined || roaming === event.roaming)
        )
    })
}

function makeCursor(context, recordId) {
    return btoa(JSON.stringify([context, recordId]))
        .replaceAll("+", "-")
        .replaceAll("/", "_")
        .replace(/=+$/, "")
}

function invalidCursor() {
    return new ApiError(400, "INVALID_REQUEST", "Некорректный курсор для выбранного запуска или фильтров.")
}

function readCursor(cursor, context) {
    try {
        const [, recordId] = JSON.parse(atob(cursor.replaceAll("-", "+").replaceAll("_", "/")))
        if (typeof recordId !== "string" || makeCursor(context, recordId) !== cursor) throw invalidCursor()
        return recordId
    } catch {
        throw invalidCursor()
    }
}

export function listMockRunEvents(runId, { limit = 100, cursor, ...filters }) {
    const context = JSON.stringify([
        runId,
        filters.msisdn,
        filters.from,
        filters.to,
        filters.type,
        filters.direction,
        filters.roaming,
    ])
    const recordId = cursor === undefined ? undefined : readCursor(cursor, context)
    const { config, subscribers } = getMockReportRun(runId)
    const events = filterMockEvents(getMockEvents(config, subscribers), filters).map(({ event }) => event)
    const position = recordId === undefined ? -1 : events.findIndex((event) => event.record_id === recordId)
    if (recordId !== undefined && position === -1) throw invalidCursor()

    const items = events.slice(position + 1, position + 1 + limit)
    return {
        run_id: Number.isSafeInteger(Number(runId)) ? Number(runId) : runId,
        items,
        next_cursor: position + 1 + items.length < events.length ? makeCursor(context, items.at(-1).record_id) : null,
    }
}
