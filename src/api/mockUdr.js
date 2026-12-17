import { ApiError } from "./client.js"
import { mockRuns } from "./mockRuns.js"
import { isSuccessfulRun } from "./runStages.js"

const controlDate = "2026-04-01"
const subscribers = [
    {
        msisdn: "79161234567",
        events: [
            { hour: 0, type: "voice", direction: "incoming", duration: 120 },
            { hour: 1, type: "voice", direction: "incoming", duration: 120, partner: "262-01" },
            { hour: 2, type: "voice", direction: "outgoing", duration: 120 },
        ],
    },
    {
        msisdn: "79001112233",
        events: [
            { hour: 1, type: "sms", direction: "incoming" },
            { hour: 3, type: "sms", direction: "outgoing", partner: "262-01" },
        ],
    },
    { msisdn: "79001112244", events: [] },
]

function monthlyPeriod(month) {
    const start = new Date(`${month}-01T00:00:00Z`)
    const end = new Date(start)
    end.setUTCMonth(end.getUTCMonth() + 1)
    return { from: start.toISOString(), to: end.toISOString() }
}

function eventsOnDate(events, date) {
    const midnight = Date.parse(`${date}T00:00:00Z`)
    return events.map((event) => ({ ...event, timestamp: midnight + event.hour * 3600000 }))
}

function reportEvents(events, config, period, filters) {
    const from = period.from === null ? -Infinity : Date.parse(period.from)
    const to = period.to === null ? Infinity : Date.parse(period.to)
    const samples = eventsOnDate(events, controlDate)

    // Apply generation limits before filtering so a filter cannot introduce extra events.
    if (config.start_date.slice(0, 7) !== controlDate.slice(0, 7)) {
        const voice = events.filter(({ type }) => type === "voice").slice(0, config.voice_count)
        const sms = events.filter(({ type }) => type === "sms").slice(0, config.sms_count)
        samples.push(...eventsOnDate([...voice, ...sms], config.start_date))
    }

    return samples.filter(
        ({ timestamp, type, direction, partner }) =>
            timestamp >= from &&
            timestamp < to &&
            (filters.type === undefined || filters.type === type) &&
            (filters.direction === undefined || filters.direction === direction) &&
            (filters.roaming === undefined || filters.roaming === Boolean(partner)),
    )
}

function report(subscriber, config, period, filters) {
    const events = reportEvents(subscriber.events, config, period, filters)
    const result = {
        msisdn: subscriber.msisdn,
        period,
        home_plmn: { mcc: "250", mnc: "01" },
        voice: {
            incoming: { events: 0, duration_sec: 0 },
            outgoing: { events: 0, duration_sec: 0 },
            failed_attempts: 0,
        },
        sms: { incoming: 0, outgoing: 0 },
        roaming: { events: 0, duration_sec: 0, partner_plmns: [] },
        source_record_count: events.length,
        duplicates_skipped: 0,
        partial_records_merged: 0,
        partials_incomplete: false,
        late_records_included: 0,
    }

    const partners = new Set()
    for (const { type, direction, duration = 0, partner } of events) {
        if (type === "voice") {
            const voice = result.voice[direction]
            voice.events++
            voice.duration_sec += duration
        } else {
            result.sms[direction]++
        }
        if (partner) {
            result.roaming.events++
            result.roaming.duration_sec += duration
            partners.add(partner)
        }
    }
    result.roaming.partner_plmns = [...partners]
    return result
}

async function reportConfig(runId) {
    const { items: runs } = await mockRuns.list()
    const selected =
        runId === undefined
            ? runs
                  .filter(isSuccessfulRun)
                  .reduce((latest, run) => (!latest || BigInt(run.run_id) > BigInt(latest.run_id) ? run : latest), null)
            : runs.find(({ run_id }) => String(run_id) === runId)
    if (!selected) {
        if (runId !== undefined) throw new ApiError(404, "NOT_FOUND", "Запуск не найден.")
        throw new ApiError(409, "INVALID_STATE", "Нет запусков с двумя успешными этапами.")
    }
    if (!isSuccessfulRun(selected)) {
        throw new ApiError(409, "INVALID_STATE", "Выбранный запуск ещё не прошёл оба этапа успешно.")
    }
    const { config } = await mockRuns.get(selected.run_id)
    return config
}

export async function listMockMonthlyUdr({ month, run_id, ...filters }) {
    const config = await reportConfig(run_id)
    const period = monthlyPeriod(month)
    const items = subscribers.map((subscriber) => report(subscriber, config, period, filters))
    return { items: items.filter(({ source_record_count }) => source_record_count > 0) }
}

export async function getMockSubscriberUdr(msisdn, { month, from = null, to = null, run_id, ...filters }) {
    const config = await reportConfig(run_id)
    const subscriber = subscribers.find((item) => item.msisdn === msisdn)
    if (!subscriber) throw new ApiError(404, "NOT_FOUND", "Абонент не найден.")

    return report(subscriber, config, month ? monthlyPeriod(month) : { from, to }, filters)
}
