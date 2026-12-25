import { ApiError } from "./client.js"
import { filterMockEvents, getMockEvents } from "./mockEvents.js"
import { getMockReportRun } from "./mockRuns.js"

function monthlyPeriod(month) {
    const start = new Date(`${month}-01T00:00:00Z`)
    const end = new Date(start)
    end.setUTCMonth(end.getUTCMonth() + 1)
    return { from: start.toISOString(), to: end.toISOString() }
}

function report(subscriber, events, period) {
    const result = {
        msisdn: subscriber.msisdn,
        period,
        home_plmn: { mcc: subscriber.mcc, mnc: subscriber.mnc },
        voice: {
            incoming: { events: 0, duration_sec: 0 },
            outgoing: { events: 0, duration_sec: 0 },
            failed_attempts: 0,
        },
        sms: { incoming: 0, outgoing: 0 },
        roaming: { events: 0, duration_sec: 0, partner_plmns: [] },
        source_record_count: 0,
        duplicates_skipped: 0,
        partial_records_merged: 0,
        partials_incomplete: false,
        late_records_included: 0,
    }

    const partners = new Set()
    for (const { event, partner, sourceRecords, duplicates, merged, incomplete, late } of events) {
        const { type, direction, duration_sec, roaming, cause_for_term } = event
        if (type === "voice") {
            const voice = result.voice[direction]
            voice.events++
            voice.duration_sec += duration_sec
            if (cause_for_term === "UNSUCCESSFUL_ATTEMPT" && !incomplete) result.voice.failed_attempts++
        } else {
            result.sms[direction]++
        }
        if (roaming) {
            result.roaming.events++
            result.roaming.duration_sec += duration_sec
            partners.add(partner)
        }
        result.source_record_count += sourceRecords
        result.duplicates_skipped += duplicates
        result.partial_records_merged += merged
        result.partials_incomplete ||= incomplete
        result.late_records_included += late
    }
    result.roaming.partner_plmns = [...partners].sort()
    return result
}

export async function listMockMonthlyUdr({ month, run_id, ...filters }) {
    const { config, subscribers } = getMockReportRun(run_id)
    const period = monthlyPeriod(month)
    const events = filterMockEvents(getMockEvents(config, subscribers), { ...period, ...filters })
    const bySubscriber = new Map()
    for (const item of events) {
        const { msisdn } = item.event
        if (!bySubscriber.has(msisdn)) bySubscriber.set(msisdn, [])
        bySubscriber.get(msisdn).push(item)
    }
    const items = subscribers.map((subscriber) => report(subscriber, bySubscriber.get(subscriber.msisdn) ?? [], period))
    return { items: items.filter(({ source_record_count }) => source_record_count > 0) }
}

export async function getMockSubscriberUdr(msisdn, { month, from = null, to = null, run_id, ...filters }) {
    const { config, subscribers } = getMockReportRun(run_id)
    const subscriber = subscribers.find((item) => item.msisdn === msisdn)
    if (!subscriber) throw new ApiError(404, "NOT_FOUND", "Абонент не найден.")

    const period = month ? monthlyPeriod(month) : { from, to }
    const events = filterMockEvents(getMockEvents(config, subscribers), { ...period, ...filters, msisdn })
    return report(subscriber, events, period)
}
