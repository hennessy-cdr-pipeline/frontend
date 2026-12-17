import { ApiError } from "./client.js"
import { mockRuns } from "./mockRuns.js"

const controlDate = "2026-04-01"
const subscribers = [
    { msisdn: "79161234567", callHours: [0, 1, 2], messageHours: [] },
    { msisdn: "79001112233", callHours: [], messageHours: [1, 3] },
    { msisdn: "79001112244", callHours: [], messageHours: [] },
]

function monthlyPeriod(month) {
    const start = new Date(`${month}-01T00:00:00Z`)
    const end = new Date(start)
    end.setUTCMonth(end.getUTCMonth() + 1)
    return { from: start.toISOString(), to: end.toISOString() }
}

function report(subscriber, config, period) {
    const from = period.from === null ? -Infinity : Date.parse(period.from)
    const to = period.to === null ? Infinity : Date.parse(period.to)
    const startsInControlMonth = config.start_date.slice(0, 7) === controlDate.slice(0, 7)

    function countOnDate(hours, date) {
        const midnight = Date.parse(`${date}T00:00:00Z`)
        return hours.filter((hour) => {
            const timestamp = midnight + hour * 3600000
            return timestamp >= from && timestamp < to
        }).length
    }

    function countEvents(hours, limit) {
        const controlCount = countOnDate(hours, controlDate)
        // Every successful mock run has the same April records for manual checks.
        if (startsInControlMonth) return controlCount
        return controlCount + countOnDate(hours.slice(0, limit), config.start_date)
    }
    const calls = countEvents(subscriber.callHours, config.voice_count)
    const messages = countEvents(subscriber.messageHours, config.sms_count)

    return {
        msisdn: subscriber.msisdn,
        period,
        home_plmn: { mcc: "250", mnc: "01" },
        voice: {
            incoming: { events: calls, duration_sec: calls * 120 },
            outgoing: { events: 0, duration_sec: 0 },
            failed_attempts: 0,
        },
        sms: { incoming: 0, outgoing: messages },
        roaming: { events: 0, duration_sec: 0, partner_plmns: [] },
        source_record_count: calls + messages,
        duplicates_skipped: 0,
        partial_records_merged: 0,
        partials_incomplete: false,
        late_records_included: 0,
    }
}

async function latestSuccessfulConfig() {
    const { items: runs } = await mockRuns.list()
    const successful = runs.filter(({ stages }) =>
        ["generation", "mediation"].every((name) =>
            stages.some(({ stage, status }) => stage === name && status === "succeeded"),
        ),
    )
    if (!successful.length) throw new ApiError(409, "INVALID_STATE", "Нет запусков с двумя успешными этапами.")

    const latest = successful.reduce((left, right) => (left.run_id > right.run_id ? left : right))
    const { config } = await mockRuns.get(latest.run_id)
    return config
}

export async function listMockMonthlyUdr(month) {
    const config = await latestSuccessfulConfig()
    const period = monthlyPeriod(month)
    const items = subscribers.map((subscriber) => report(subscriber, config, period))
    return { items: items.filter(({ source_record_count }) => source_record_count > 0) }
}

export async function getMockSubscriberUdr(msisdn, { month, from = null, to = null }) {
    const config = await latestSuccessfulConfig()
    const subscriber = subscribers.find((item) => item.msisdn === msisdn)
    if (!subscriber) throw new ApiError(404, "NOT_FOUND", "Абонент не найден.")

    return report(subscriber, config, month ? monthlyPeriod(month) : { from, to })
}
